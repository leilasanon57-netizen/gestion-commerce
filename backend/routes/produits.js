const express = require('express');
const pool = require('../db');
const verifierToken = require('../middleware/verifierToken');

const router = express.Router();

// Toutes les routes de ce fichier exigent d'être connecté.
router.use(verifierToken);

const PRIX_MAX = 9999999999.99;  // limite de DECIMAL(12,2)
const ENTIER_MAX = 2147483647;   // limite de INT

// Colonnes renvoyées pour un produit. "en_alerte" vaut 1 quand le stock
// est inférieur ou égal au seuil d'alerte.
const COLONNES =
  'id, nom, prix_vente, quantite_stock, seuil_alerte, (quantite_stock <= seuil_alerte) AS en_alerte';

function formater(ligne) {
  return { ...ligne, en_alerte: Boolean(ligne.en_alerte) };
}

// Accepte un nombre ou un texte qui représente un nombre ("1500").
// Tout le reste (vide, true, liste, objet...) donne NaN, donc est refusé.
function nombre(valeur) {
  if (typeof valeur === 'number') return valeur;
  if (typeof valeur === 'string' && valeur.trim() !== '') return Number(valeur);
  return NaN;
}

// Vérifie les données reçues. Renvoie { erreur } ou { valeurs }.
function verifierProduit(corps) {
  const nom = typeof corps.nom === 'string' ? corps.nom.trim() : '';
  if (!nom || nom.length > 150) {
    return { erreur: 'Le nom est obligatoire (150 caractères maximum).' };
  }

  const prix = nombre(corps.prix_vente);
  if (!Number.isFinite(prix) || prix < 0 || prix > PRIX_MAX) {
    return { erreur: 'Le prix doit être un nombre positif ou nul.' };
  }

  const stock = nombre(corps.quantite_stock);
  if (!Number.isInteger(stock) || stock < 0 || stock > ENTIER_MAX) {
    return { erreur: 'La quantité en stock doit être un nombre entier positif ou nul.' };
  }

  // Le seuil d'alerte est facultatif : 0 par défaut.
  const absent = corps.seuil_alerte === undefined || corps.seuil_alerte === '';
  const seuil = absent ? 0 : nombre(corps.seuil_alerte);
  if (!Number.isInteger(seuil) || seuil < 0 || seuil > ENTIER_MAX) {
    return { erreur: "Le seuil d'alerte doit être un nombre entier positif ou nul." };
  }

  return {
    valeurs: { nom, prix: Math.round(prix * 100) / 100, stock, seuil }
  };
}

function idValide(valeur) {
  return /^\d{1,10}$/.test(valeur) ? Number(valeur) : null;
}

function erreurServeur(res, contexte, erreur) {
  console.error(`Erreur ${contexte} :`, erreur.message);
  res.status(500).json({ erreur: 'Erreur du serveur.' });
}

// GET /api/produits : tous les produits du commerçant connecté
router.get('/', async (req, res) => {
  try {
    const [lignes] = await pool.query(
      `SELECT ${COLONNES} FROM produits WHERE utilisateur_id = ? ORDER BY nom`,
      [req.utilisateur.id]
    );
    res.json({ produits: lignes.map(formater) });
  } catch (erreur) {
    erreurServeur(res, 'liste des produits', erreur);
  }
});

// GET /api/produits/alertes : produits dont le stock est au seuil d'alerte ou en dessous
// (cette route doit rester AVANT "/:id", sinon "alertes" serait pris pour un identifiant)
router.get('/alertes', async (req, res) => {
  try {
    const [lignes] = await pool.query(
      `SELECT ${COLONNES} FROM produits
       WHERE utilisateur_id = ? AND quantite_stock <= seuil_alerte
       ORDER BY quantite_stock, nom`,
      [req.utilisateur.id]
    );
    res.json({ produits: lignes.map(formater) });
  } catch (erreur) {
    erreurServeur(res, 'alertes de stock', erreur);
  }
});

// GET /api/produits/:id : un produit
router.get('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Produit introuvable.' });

  try {
    const [lignes] = await pool.query(
      `SELECT ${COLONNES} FROM produits WHERE id = ? AND utilisateur_id = ?`,
      [id, req.utilisateur.id]
    );
    if (!lignes[0]) return res.status(404).json({ erreur: 'Produit introuvable.' });
    res.json({ produit: formater(lignes[0]) });
  } catch (erreur) {
    erreurServeur(res, 'lecture du produit', erreur);
  }
});

// POST /api/produits : ajouter un produit
// Corps JSON : { "nom": "...", "prix_vente": 1500, "quantite_stock": 30, "seuil_alerte": 8 }
router.post('/', async (req, res) => {
  const { erreur, valeurs } = verifierProduit(req.body || {});
  if (erreur) return res.status(400).json({ erreur });

  try {
    const [resultat] = await pool.query(
      'INSERT INTO produits (utilisateur_id, nom, prix_vente, quantite_stock, seuil_alerte) VALUES (?, ?, ?, ?, ?)',
      [req.utilisateur.id, valeurs.nom, valeurs.prix, valeurs.stock, valeurs.seuil]
    );
    const [lignes] = await pool.query(
      `SELECT ${COLONNES} FROM produits WHERE id = ? AND utilisateur_id = ?`,
      [resultat.insertId, req.utilisateur.id]
    );
    res.status(201).json({ message: 'Produit ajouté.', produit: formater(lignes[0]) });
  } catch (erreur) {
    erreurServeur(res, "ajout d'un produit", erreur);
  }
});

// PUT /api/produits/:id : modifier un produit (mêmes champs que pour l'ajout)
router.put('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Produit introuvable.' });

  const { erreur, valeurs } = verifierProduit(req.body || {});
  if (erreur) return res.status(400).json({ erreur });

  try {
    await pool.query(
      `UPDATE produits SET nom = ?, prix_vente = ?, quantite_stock = ?, seuil_alerte = ?
       WHERE id = ? AND utilisateur_id = ?`,
      [valeurs.nom, valeurs.prix, valeurs.stock, valeurs.seuil, id, req.utilisateur.id]
    );
    const [lignes] = await pool.query(
      `SELECT ${COLONNES} FROM produits WHERE id = ? AND utilisateur_id = ?`,
      [id, req.utilisateur.id]
    );
    if (!lignes[0]) return res.status(404).json({ erreur: 'Produit introuvable.' });
    res.json({ message: 'Produit modifié.', produit: formater(lignes[0]) });
  } catch (erreur) {
    erreurServeur(res, "modification d'un produit", erreur);
  }
});

// DELETE /api/produits/:id : supprimer un produit
router.delete('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Produit introuvable.' });

  try {
    const [resultat] = await pool.query(
      'DELETE FROM produits WHERE id = ? AND utilisateur_id = ?',
      [id, req.utilisateur.id]
    );
    if (resultat.affectedRows === 0) {
      return res.status(404).json({ erreur: 'Produit introuvable.' });
    }
    res.json({ message: 'Produit supprimé.' });
  } catch (erreur) {
    // Un produit déjà vendu est lié à des ventes : la base refuse de l'effacer.
    if (erreur.code === 'ER_ROW_IS_REFERENCED_2' || erreur.errno === 1451) {
      return res.status(409).json({
        erreur: "Ce produit apparaît dans des ventes, il ne peut pas être supprimé. Mets plutôt son stock à 0."
      });
    }
    erreurServeur(res, "suppression d'un produit", erreur);
  }
});

module.exports = router;
