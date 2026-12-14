const express = require('express');
const pool = require('../db');
const verifierToken = require('../middleware/verifierToken');

const router = express.Router();

// Toutes les routes de ce fichier exigent d'être connecté.
router.use(verifierToken);

const NB_JOURS = 7;          // nombre de jours du graphique des ventes
const NB_JOURS_POPULAIRES = 30; // période pour les produits les plus vendus
const TOP = 5;               // taille des classements

// Donne les NB_JOURS dernières dates (la plus ancienne en premier) au format "2026-12-13",
// à partir de la date d'aujourd'hui lue dans la base.
function derniersJours(aujourdhui) {
  const [annee, mois, jour] = aujourdhui.split('-').map(Number);
  const jours = [];
  for (let i = NB_JOURS - 1; i >= 0; i--) {
    const d = new Date(Date.UTC(annee, mois - 1, jour - i));
    jours.push(d.toISOString().slice(0, 10));
  }
  return jours;
}

// GET /api/tableau-de-bord : tous les chiffres de l'écran d'accueil, en une seule demande
router.get('/', async (req, res) => {
  const u = req.utilisateur.id;
  try {
    const [
      [[date]],
      [[jour]],
      [parJour],
      [[stock]],
      [alertes],
      [[dettes]],
      [debiteurs],
      [populaires]
    ] = await Promise.all([
      // 0. la date d'aujourd'hui, selon la base
      pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS aujourdhui"),

      // 1. les ventes d'aujourd'hui
      pool.query(
        `SELECT COUNT(*) AS nombre_ventes,
                COALESCE(SUM(total), 0) AS total,
                COALESCE(SUM(CASE WHEN mode_paiement = 'comptant' THEN total END), 0) AS comptant,
                COALESCE(SUM(CASE WHEN mode_paiement = 'credit' THEN total END), 0) AS credit
         FROM ventes WHERE utilisateur_id = ? AND DATE(date_vente) = CURDATE()`, [u]),

      // 2. le total des ventes de chaque jour, sur les 7 derniers jours
      pool.query(
        `SELECT DATE_FORMAT(date_vente, '%Y-%m-%d') AS jour, SUM(total) AS total, COUNT(*) AS nombre_ventes
         FROM ventes
         WHERE utilisateur_id = ? AND DATE(date_vente) >= CURDATE() - INTERVAL ${NB_JOURS - 1} DAY
         GROUP BY DATE_FORMAT(date_vente, '%Y-%m-%d')`, [u]),

      // 3. le stock : nombre de produits et valeur totale (prix de vente x quantité)
      pool.query(
        `SELECT COUNT(*) AS nombre_produits,
                COALESCE(SUM(prix_vente * quantite_stock), 0) AS valeur
         FROM produits WHERE utilisateur_id = ?`, [u]),

      // 4. les produits dont le stock est au seuil d'alerte ou en dessous
      pool.query(
        `SELECT id, nom, quantite_stock, seuil_alerte FROM produits
         WHERE utilisateur_id = ? AND quantite_stock <= seuil_alerte
         ORDER BY quantite_stock, nom`, [u]),

      // 5. le total des dettes et le nombre de clients qui doivent
      pool.query(
        `SELECT COALESCE(SUM(solde), 0) AS total, COUNT(*) AS nombre_debiteurs
         FROM soldes_clients WHERE utilisateur_id = ? AND solde > 0`, [u]),

      // 6. les clients qui doivent le plus
      pool.query(
        `SELECT client_id AS id, nom, telephone, solde FROM soldes_clients
         WHERE utilisateur_id = ? AND solde > 0 ORDER BY solde DESC, nom LIMIT ${TOP}`, [u]),

      // 7. les produits les plus vendus sur 30 jours
      pool.query(
        `SELECT p.id, p.nom, SUM(l.quantite) AS quantite_vendue, SUM(l.quantite * l.prix_unitaire) AS chiffre_affaires
         FROM lignes_vente l
         JOIN ventes v ON v.id = l.vente_id
         JOIN produits p ON p.id = l.produit_id
         WHERE v.utilisateur_id = ? AND DATE(v.date_vente) >= CURDATE() - INTERVAL ${NB_JOURS_POPULAIRES - 1} DAY
         GROUP BY p.id, p.nom ORDER BY quantite_vendue DESC, p.nom LIMIT ${TOP}`, [u])
    ]);

    // Les jours sans vente doivent apparaître avec 0 (la base ne les renvoie pas).
    const totalParJour = new Map(parJour.map((l) => [l.jour, l]));
    const sept_jours = derniersJours(date.aujourdhui).map((j) => ({
      jour: j,
      total: Number(totalParJour.get(j)?.total || 0),
      nombre_ventes: Number(totalParJour.get(j)?.nombre_ventes || 0)
    }));

    res.json({
      date: date.aujourdhui,
      aujourdhui: {
        nombre_ventes: Number(jour.nombre_ventes),
        total: Number(jour.total),
        comptant: Number(jour.comptant),
        credit: Number(jour.credit)
      },
      sept_jours,
      stock: {
        nombre_produits: Number(stock.nombre_produits),
        valeur: Number(stock.valeur),
        nombre_en_alerte: alertes.length,
        produits_en_alerte: alertes.slice(0, TOP)
      },
      dettes: {
        total: Number(dettes.total),
        nombre_debiteurs: Number(dettes.nombre_debiteurs),
        plus_gros_debiteurs: debiteurs.map((d) => ({ ...d, solde: Number(d.solde) }))
      },
      produits_populaires: populaires.map((p) => ({
        id: p.id,
        nom: p.nom,
        quantite_vendue: Number(p.quantite_vendue),
        chiffre_affaires: Number(p.chiffre_affaires)
      }))
    });
  } catch (erreur) {
    console.error('Erreur tableau de bord :', erreur.message);
    res.status(500).json({ erreur: 'Erreur du serveur.' });
  }
});

module.exports = router;
