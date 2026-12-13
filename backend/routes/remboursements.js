const express = require('express');
const pool = require('../db');
const verifierToken = require('../middleware/verifierToken');

const router = express.Router();

// Toutes les routes de ce fichier exigent d'être connecté.
router.use(verifierToken);

const ENTIER_MAX = 2147483647;          // limite de INT
const MONTANT_MAX_CENTIMES = 999999999999; // limite de DECIMAL(12,2), en centimes

function idValide(valeur) {
  return /^\d{1,10}$/.test(valeur) ? Number(valeur) : null;
}

// Accepte un nombre ou un texte qui représente un nombre ("5000").
function nombre(valeur) {
  if (typeof valeur === 'number') return valeur;
  if (typeof valeur === 'string' && valeur.trim() !== '') return Number(valeur);
  return NaN;
}

function erreurServeur(res, contexte, erreur) {
  console.error(`Erreur ${contexte} :`, erreur.message);
  res.status(500).json({ erreur: 'Erreur du serveur.' });
}

const formatFCFA = (centimes) => new Intl.NumberFormat('fr-FR').format(centimes / 100) + ' FCFA';

// POST /api/remboursements : enregistrer un remboursement
// Corps JSON : { "client_id": 3, "montant": 5000 }
router.post('/', async (req, res) => {
  const corps = req.body || {};

  const clientId = nombre(corps.client_id);
  if (!Number.isInteger(clientId) || clientId < 1 || clientId > ENTIER_MAX) {
    return res.status(400).json({ erreur: 'Client invalide.' });
  }

  const montant = nombre(corps.montant);
  const centimes = Math.round(montant * 100);
  if (!Number.isFinite(montant) || centimes < 1 || centimes > MONTANT_MAX_CENTIMES) {
    return res.status(400).json({ erreur: 'Le montant doit être un nombre supérieur à 0.' });
  }

  const utilisateurId = req.utilisateur.id;
  const connexion = await pool.getConnection();
  try {
    await connexion.beginTransaction();

    // On verrouille le client (FOR UPDATE) : deux remboursements envoyés en même temps
    // ne peuvent pas, ensemble, dépasser la dette.
    const [clients] = await connexion.query(
      'SELECT id FROM clients WHERE id = ? AND utilisateur_id = ? FOR UPDATE',
      [clientId, utilisateurId]
    );
    if (!clients[0]) {
      await connexion.rollback();
      return res.status(404).json({ erreur: 'Client introuvable.' });
    }

    const [soldes] = await connexion.query(
      'SELECT solde FROM soldes_clients WHERE client_id = ?',
      [clientId]
    );
    const soldeCentimes = Math.round(Number(soldes[0].solde) * 100);
    if (centimes > soldeCentimes) {
      await connexion.rollback();
      const dette = soldeCentimes > 0 ? `Ce client ne doit que ${formatFCFA(soldeCentimes)}.` : "Ce client ne doit rien.";
      return res.status(409).json({ erreur: `Le montant dépasse la dette. ${dette}` });
    }

    const [resultat] = await connexion.query(
      'INSERT INTO remboursements (client_id, montant) VALUES (?, ?)',
      [clientId, centimes / 100]
    );
    await connexion.commit();

    const [lignes] = await pool.query(
      `SELECT r.id, r.client_id, c.nom AS client_nom, r.montant, r.date_remboursement
       FROM remboursements r JOIN clients c ON c.id = r.client_id WHERE r.id = ?`,
      [resultat.insertId]
    );
    const [nouveau] = await pool.query('SELECT solde FROM soldes_clients WHERE client_id = ?', [clientId]);
    res.status(201).json({
      message: 'Remboursement enregistré.',
      remboursement: lignes[0],
      nouveau_solde: Number(nouveau[0].solde)
    });
  } catch (erreurSql) {
    try { await connexion.rollback(); } catch (e) { /* connexion déjà fermée */ }
    erreurServeur(res, "enregistrement d'un remboursement", erreurSql);
  } finally {
    connexion.release();
  }
});

// GET /api/remboursements : les 50 derniers remboursements
router.get('/', async (req, res) => {
  try {
    const [lignes] = await pool.query(
      `SELECT r.id, r.client_id, c.nom AS client_nom, r.montant, r.date_remboursement
       FROM remboursements r JOIN clients c ON c.id = r.client_id
       WHERE c.utilisateur_id = ?
       ORDER BY r.date_remboursement DESC, r.id DESC LIMIT 50`,
      [req.utilisateur.id]
    );
    res.json({ remboursements: lignes });
  } catch (erreur) {
    erreurServeur(res, 'liste des remboursements', erreur);
  }
});

// GET /api/remboursements/client/:id : le détail de la dette d'un client
// (ses ventes à crédit, ses remboursements, et ce qu'il doit encore)
router.get('/client/:id', async (req, res) => {
  const id = idValide(req.params.id);
  if (id === null) return res.status(404).json({ erreur: 'Client introuvable.' });

  try {
    const [clients] = await pool.query(
      'SELECT client_id AS id, nom, telephone, solde FROM soldes_clients WHERE client_id = ? AND utilisateur_id = ?',
      [id, req.utilisateur.id]
    );
    if (!clients[0]) return res.status(404).json({ erreur: 'Client introuvable.' });

    const [ventes] = await pool.query(
      `SELECT id, date_vente, total FROM ventes
       WHERE client_id = ? AND utilisateur_id = ? AND mode_paiement = 'credit'
       ORDER BY date_vente DESC, id DESC`,
      [id, req.utilisateur.id]
    );
    const [remboursements] = await pool.query(
      `SELECT id, montant, date_remboursement FROM remboursements
       WHERE client_id = ? ORDER BY date_remboursement DESC, id DESC`,
      [id]
    );
    res.json({ client: clients[0], ventes_a_credit: ventes, remboursements });
  } catch (erreur) {
    erreurServeur(res, 'détail de la dette', erreur);
  }
});

module.exports = router;
