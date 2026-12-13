const express = require('express');
const pool = require('../db');
const verifierToken = require('../middleware/verifierToken');

const router = express.Router();

// Toutes les routes de ce fichier exigent d'être connecté.
router.use(verifierToken);

// "solde" = ce que le client doit encore (ventes à crédit - remboursements).
// Il est calculé par la vue "soldes_clients" de la base.
const REQUETE_CLIENT =
  'SELECT client_id AS id, nom, telephone, solde FROM soldes_clients WHERE utilisateur_id = ?';

// Vérifie les données reçues. Renvoie { erreur } ou { valeurs }.
function verifierClient(corps) {
  const nom = typeof corps.nom === 'string' ? corps.nom.trim() : '';
  if (!nom || nom.length > 150) {
    return { erreur: 'Le nom est obligatoire (150 caractères maximum).' };
  }

  // Le téléphone est facultatif : chiffres, espaces, + - . ( ) seulement.
  let telephone = null;
  if (corps.telephone !== undefined && corps.telephone !== null && corps.telephone !== '') {
    if (typeof corps.telephone !== 'string') {
      return { erreur: 'Le téléphone doit être du texte.' };
    }
    const texte = corps.telephone.trim();
    if (texte !== '') {
      if (texte.length > 30 || !/^[0-9 +().-]+$/.test(texte)) {
        return { erreur: 'Le téléphone ne peut contenir que des chiffres, espaces, + - . ( ) (30 caractères maximum).' };
      }
      telephone = texte;
    }
  }

  return { valeurs: { nom, telephone } };
}

function idValide(valeur) {
  return /^\d{1,10}$/.test(valeur) ? Number(valeur) : null;
}

function erreurServeur(res, contexte, erreur) {
  console.error(`Erreur ${contexte} :`, erreur.message);
  res.status(500).json({ erreur: 'Erreur du serveur.' });
}

// GET /api/clients : tous les clients du commerçant, avec leur solde
router.get('/', async (req, res) => {
  try {
    const [lignes] = await pool.query(`${REQUETE_CLIENT} ORDER BY nom`, [req.utilisateur.id]);
    const total = lignes.reduce((somme, c) => somme + Number(c.solde), 0);
    res.json({ clients: lignes, total_dettes: Math.round(total * 100) / 100 });
  } catch (erreur) {
    erreurServeur(res, 'liste des clients', erreur);
  }
});

// GET /api/clients/debiteurs : seulement les clients qui doivent encore de l'argent
// (cette route doit rester AVANT "/:id", sinon "debiteurs" serait pris pour un identifiant)
router.get('/debiteurs', async (req, res) => {
  try {
    const [lignes] = await pool.query(
      `${REQUETE_CLIENT} AND solde > 0 ORDER BY solde DESC, nom`,
      [req.utilisateur.id]
    );
    res.json({ clients: lignes });
  } catch (erreur) {
    erreurServeur(res, 'liste des débiteurs', erreur);
  }
});

// GET /api/clients/:id : un client
router.get('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Client introuvable.' });

  try {
    const [lignes] = await pool.query(`${REQUETE_CLIENT} AND client_id = ?`, [req.utilisateur.id, id]);
    if (!lignes[0]) return res.status(404).json({ erreur: 'Client introuvable.' });
    res.json({ client: lignes[0] });
  } catch (erreur) {
    erreurServeur(res, 'lecture du client', erreur);
  }
});

// POST /api/clients : ajouter un client
// Corps JSON : { "nom": "Awa Ouédraogo", "telephone": "70 12 34 56" }
router.post('/', async (req, res) => {
  const { erreur, valeurs } = verifierClient(req.body || {});
  if (erreur) return res.status(400).json({ erreur });

  try {
    const [resultat] = await pool.query(
      'INSERT INTO clients (utilisateur_id, nom, telephone) VALUES (?, ?, ?)',
      [req.utilisateur.id, valeurs.nom, valeurs.telephone]
    );
    const [lignes] = await pool.query(`${REQUETE_CLIENT} AND client_id = ?`, [req.utilisateur.id, resultat.insertId]);
    res.status(201).json({ message: 'Client ajouté.', client: lignes[0] });
  } catch (erreur) {
    erreurServeur(res, "ajout d'un client", erreur);
  }
});

// PUT /api/clients/:id : modifier un client (mêmes champs que pour l'ajout)
router.put('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Client introuvable.' });

  const { erreur, valeurs } = verifierClient(req.body || {});
  if (erreur) return res.status(400).json({ erreur });

  try {
    await pool.query(
      'UPDATE clients SET nom = ?, telephone = ? WHERE id = ? AND utilisateur_id = ?',
      [valeurs.nom, valeurs.telephone, id, req.utilisateur.id]
    );
    const [lignes] = await pool.query(`${REQUETE_CLIENT} AND client_id = ?`, [req.utilisateur.id, id]);
    if (!lignes[0]) return res.status(404).json({ erreur: 'Client introuvable.' });
    res.json({ message: 'Client modifié.', client: lignes[0] });
  } catch (erreur) {
    erreurServeur(res, "modification d'un client", erreur);
  }
});

// DELETE /api/clients/:id : supprimer un client
router.delete('/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Client introuvable.' });

  try {
    const [resultat] = await pool.query(
      'DELETE FROM clients WHERE id = ? AND utilisateur_id = ?',
      [id, req.utilisateur.id]
    );
    if (resultat.affectedRows === 0) {
      return res.status(404).json({ erreur: 'Client introuvable.' });
    }
    res.json({ message: 'Client supprimé.' });
  } catch (erreur) {
    // Un client qui a déjà des ventes est lié à elles : la base refuse de l'effacer.
    if (erreur.code === 'ER_ROW_IS_REFERENCED_2' || erreur.errno === 1451) {
      return res.status(409).json({
        erreur: "Ce client a des ventes enregistrées, il ne peut pas être supprimé."
      });
    }
    erreurServeur(res, "suppression d'un client", erreur);
  }
});

module.exports = router;
