const express = require('express');
const pool = require('../db');
const verifierToken = require('../middleware/verifierToken');

const router = express.Router();

// Toutes les routes de ce fichier exigent d'être connecté.
router.use(verifierToken);

const ENTIER_MAX = 2147483647;      // limite de INT
const TOTAL_MAX_CENTIMES = 999999999999; // limite de DECIMAL(12,2), en centimes
const LIGNES_MAX = 100;             // nombre maximum de produits différents dans une vente

function idValide(valeur) {
  return /^\d{1,10}$/.test(valeur) ? Number(valeur) : null;
}

// Accepte un nombre ou un texte qui représente un nombre ("3").
function nombre(valeur) {
  if (typeof valeur === 'number') return valeur;
  if (typeof valeur === 'string' && valeur.trim() !== '') return Number(valeur);
  return NaN;
}

function erreurServeur(res, contexte, erreur) {
  console.error(`Erreur ${contexte} :`, erreur.message);
  res.status(500).json({ erreur: 'Erreur du serveur.' });
}

// Vérifie le contenu reçu. Renvoie { erreur } ou { valeurs }.
// Corps attendu :
// { "mode_paiement": "comptant" ou "credit", "client_id": 3 (facultatif pour comptant),
//   "lignes": [ { "produit_id": 5, "quantite": 2 }, ... ] }
function verifierVente(corps) {
  const mode = corps.mode_paiement === undefined ? 'comptant' : corps.mode_paiement;
  if (mode !== 'comptant' && mode !== 'credit') {
    return { erreur: 'Le mode de paiement doit être "comptant" ou "credit".' };
  }

  let clientId = null;
  if (corps.client_id !== undefined && corps.client_id !== null && corps.client_id !== '') {
    clientId = nombre(corps.client_id);
    if (!Number.isInteger(clientId) || clientId < 1 || clientId > ENTIER_MAX) {
      return { erreur: 'Client invalide.' };
    }
  }
  if (mode === 'credit' && clientId === null) {
    return { erreur: 'Une vente à crédit doit être liée à un client.' };
  }

  if (!Array.isArray(corps.lignes) || corps.lignes.length === 0) {
    return { erreur: 'La vente doit contenir au moins un produit.' };
  }
  if (corps.lignes.length > LIGNES_MAX) {
    return { erreur: `Une vente ne peut pas contenir plus de ${LIGNES_MAX} lignes.` };
  }

  // On regroupe les lignes qui concernent le même produit (2 + 3 = 5 pièces).
  const quantites = new Map();
  for (const ligne of corps.lignes) {
    if (ligne === null || typeof ligne !== 'object') {
      return { erreur: 'Chaque ligne doit contenir un produit et une quantité.' };
    }
    const produitId = nombre(ligne.produit_id);
    const quantite = nombre(ligne.quantite);
    if (!Number.isInteger(produitId) || produitId < 1 || produitId > ENTIER_MAX) {
      return { erreur: 'Produit invalide.' };
    }
    if (!Number.isInteger(quantite) || quantite < 1 || quantite > ENTIER_MAX) {
      return { erreur: 'La quantité doit être un nombre entier supérieur ou égal à 1.' };
    }
    const deja = quantites.get(produitId) || 0;
    if (deja + quantite > ENTIER_MAX) return { erreur: 'Quantité trop grande.' };
    quantites.set(produitId, deja + quantite);
  }

  return { valeurs: { mode, clientId, quantites } };
}

// Lit une vente avec ses lignes. Renvoie null si elle n'existe pas ou appartient à un autre commerçant.
async function lireVente(connexion, id, utilisateurId) {
  const [ventes] = await connexion.query(
    `SELECT v.id, v.date_vente, v.total, v.mode_paiement, v.client_id, c.nom AS client_nom
     FROM ventes v LEFT JOIN clients c ON c.id = v.client_id
     WHERE v.id = ? AND v.utilisateur_id = ?`,
    [id, utilisateurId]
  );
  if (!ventes[0]) return null;
  const [lignes] = await connexion.query(
    `SELECT l.produit_id, p.nom AS produit_nom, l.quantite, l.prix_unitaire,
            (l.quantite * l.prix_unitaire) AS sous_total
     FROM lignes_vente l JOIN produits p ON p.id = l.produit_id
     WHERE l.vente_id = ? ORDER BY l.id`,
    [id]
  );
  return { ...ventes[0], lignes };
}

// POST /api/ventes : enregistrer une vente
// Tout se fait en une seule opération (transaction) : si un produit manque,
// rien n'est enregistré et le stock n'est pas touché.
router.post('/', async (req, res) => {
  const { erreur, valeurs } = verifierVente(req.body || {});
  if (erreur) return res.status(400).json({ erreur });

  const utilisateurId = req.utilisateur.id;
  const connexion = await pool.getConnection();
  try {
    await connexion.beginTransaction();

    // Le client doit exister et appartenir à ce commerçant.
    if (valeurs.clientId !== null) {
      const [clients] = await connexion.query(
        'SELECT id FROM clients WHERE id = ? AND utilisateur_id = ?',
        [valeurs.clientId, utilisateurId]
      );
      if (!clients[0]) {
        await connexion.rollback();
        return res.status(400).json({ erreur: 'Client introuvable.' });
      }
    }

    // On lit les produits en les verrouillant (FOR UPDATE) : pendant la vente,
    // personne d'autre ne peut modifier leur stock.
    const ids = [...valeurs.quantites.keys()].sort((a, b) => a - b);
    const [produits] = await connexion.query(
      `SELECT id, nom, prix_vente, quantite_stock FROM produits
       WHERE utilisateur_id = ? AND id IN (?) ORDER BY id FOR UPDATE`,
      [utilisateurId, ids]
    );
    const parId = new Map(produits.map((p) => [p.id, p]));

    let totalCentimes = 0;
    const lignesAInserer = [];
    for (const id of ids) {
      const produit = parId.get(id);
      if (!produit) {
        await connexion.rollback();
        return res.status(400).json({ erreur: `Produit introuvable (numéro ${id}).` });
      }
      const quantite = valeurs.quantites.get(id);
      if (produit.quantite_stock < quantite) {
        await connexion.rollback();
        return res.status(409).json({
          erreur: `Stock insuffisant pour « ${produit.nom} » : il en reste ${produit.quantite_stock}, ${quantite} demandé(s).`
        });
      }
      // Le prix vient de la base, jamais du client : personne ne peut se vendre un produit à 1 FCFA.
      const prixCentimes = Math.round(produit.prix_vente * 100);
      totalCentimes += prixCentimes * quantite;
      lignesAInserer.push([id, quantite, prixCentimes / 100]);
    }
    if (totalCentimes > TOTAL_MAX_CENTIMES) {
      await connexion.rollback();
      return res.status(400).json({ erreur: 'Le total de la vente est trop grand.' });
    }

    const [vente] = await connexion.query(
      'INSERT INTO ventes (utilisateur_id, client_id, total, mode_paiement) VALUES (?, ?, ?, ?)',
      [utilisateurId, valeurs.clientId, totalCentimes / 100, valeurs.mode]
    );

    // Le stock baisse tout seul : le déclencheur de la base s'en charge à chaque ligne ajoutée.
    await connexion.query(
      'INSERT INTO lignes_vente (vente_id, produit_id, quantite, prix_unitaire) VALUES ?',
      [lignesAInserer.map((l) => [vente.insertId, ...l])]
    );

    await connexion.commit();
    const complete = await lireVente(pool, vente.insertId, utilisateurId);
    res.status(201).json({ message: 'Vente enregistrée.', vente: complete });
  } catch (erreurSql) {
    try { await connexion.rollback(); } catch (e) { /* connexion déjà fermée */ }
    erreurServeur(res, "enregistrement d'une vente", erreurSql);
  } finally {
    connexion.release();
  }
});

// GET /api/ventes : les 50 dernières ventes, de la plus récente à la plus ancienne
router.get('/', async (req, res) => {
  try {
    const [lignes] = await pool.query(
      `SELECT v.id, v.date_vente, v.total, v.mode_paiement, v.client_id, c.nom AS client_nom
       FROM ventes v LEFT JOIN clients c ON c.id = v.client_id
       WHERE v.utilisateur_id = ?
       ORDER BY v.date_vente DESC, v.id DESC LIMIT 50`,
      [req.utilisateur.id]
    );
    res.json({ ventes: lignes });
  } catch (erreur) {
    erreurServeur(res, 'liste des ventes', erreur);
  }
});

// GET /api/ventes/jour : résumé des ventes d'aujourd'hui
// (cette route doit rester AVANT "/:id", sinon "jour" serait pris pour un identifiant)
router.get('/jour', async (req, res) => {
  try {
    const [lignes] = await pool.query(
      `SELECT COUNT(*) AS nombre_ventes,
              COALESCE(SUM(total), 0) AS total,
              COALESCE(SUM(CASE WHEN mode_paiement = 'comptant' THEN total END), 0) AS total_comptant,
              COALESCE(SUM(CASE WHEN mode_paiement = 'credit' THEN total END), 0) AS total_credit
       FROM ventes
       WHERE utilisateur_id = ? AND DATE(date_vente) = CURDATE()`,
      [req.utilisateur.id]
    );
    const r = lignes[0];
    res.json({
      nombre_ventes: Number(r.nombre_ventes),
      total: Number(r.total),
      total_comptant: Number(r.total_comptant),
      total_credit: Number(r.total_credit)
    });
  } catch (erreur) {
    erreurServeur(res, 'résumé du jour', erreur);
  }
});

// GET /api/ventes/:id : une vente avec le détail de ses produits
router.get('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Vente introuvable.' });

  try {
    const vente = await lireVente(pool, id, req.utilisateur.id);
    if (!vente) return res.status(404).json({ erreur: 'Vente introuvable.' });
    res.json({ vente });
  } catch (erreur) {
    erreurServeur(res, 'lecture de la vente', erreur);
  }
});

module.exports = router;
