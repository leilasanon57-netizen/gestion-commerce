const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db');
const verifierToken = require('../middleware/verifierToken');

const router = express.Router();

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOURS_BCRYPT = 10; // plus c'est grand, plus le hachage est lent (donc plus sûr)

// Faux hash utilisé quand l'email n'existe pas : la réponse prend alors
// le même temps que pour un vrai compte, ce qui évite de deviner les emails inscrits.
const FAUX_HASH = bcrypt.hashSync('mot-de-passe-factice', TOURS_BCRYPT);

function creerToken(utilisateur) {
  return jwt.sign(
    { id: utilisateur.id, nom: utilisateur.nom },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

// POST /api/auth/inscription
// Corps JSON : { "nom": "...", "email": "...", "mot_de_passe": "..." }
router.post('/inscription', async (req, res) => {
  const corps = req.body || {};
  const nom = String(corps.nom || '').trim();
  const email = String(corps.email || '').trim().toLowerCase();
  const motDePasse = String(corps.mot_de_passe || '');

  if (!nom || nom.length > 100) {
    return res.status(400).json({ erreur: 'Le nom est obligatoire (100 caractères maximum).' });
  }
  if (!EMAIL_REGEX.test(email) || email.length > 150) {
    return res.status(400).json({ erreur: "L'email n'est pas valide." });
  }
  if (motDePasse.length < 8 || motDePasse.length > 72) {
    return res.status(400).json({ erreur: 'Le mot de passe doit contenir entre 8 et 72 caractères.' });
  }

  try {
    // Le mot de passe n'est JAMAIS enregistré tel quel : seulement son hash.
    const hash = await bcrypt.hash(motDePasse, TOURS_BCRYPT);
    const [resultat] = await pool.query(
      'INSERT INTO utilisateurs (nom, email, mot_de_passe_hash) VALUES (?, ?, ?)',
      [nom, email, hash]
    );
    const utilisateur = { id: resultat.insertId, nom, email };
    res.status(201).json({
      message: 'Compte créé.',
      token: creerToken(utilisateur),
      utilisateur
    });
  } catch (erreur) {
    if (erreur.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ erreur: 'Un compte existe déjà avec cet email.' });
    }
    console.error('Erreur inscription :', erreur.message);
    res.status(500).json({ erreur: 'Erreur du serveur.' });
  }
});

// POST /api/auth/connexion
// Corps JSON : { "email": "...", "mot_de_passe": "..." }
router.post('/connexion', async (req, res) => {
  const corps = req.body || {};
  const email = String(corps.email || '').trim().toLowerCase();
  const motDePasse = String(corps.mot_de_passe || '');

  if (!email || !motDePasse) {
    return res.status(400).json({ erreur: "L'email et le mot de passe sont obligatoires." });
  }

  try {
    const [lignes] = await pool.query(
      'SELECT id, nom, email, mot_de_passe_hash FROM utilisateurs WHERE email = ?',
      [email]
    );
    const trouve = lignes[0];
    const correct = await bcrypt.compare(motDePasse, trouve ? trouve.mot_de_passe_hash : FAUX_HASH);

    // Même message dans les deux cas : on ne dit pas si c'est l'email ou le mot de passe.
    if (!trouve || !correct) {
      return res.status(401).json({ erreur: 'Email ou mot de passe incorrect.' });
    }

    const utilisateur = { id: trouve.id, nom: trouve.nom, email: trouve.email };
    res.json({ message: 'Connexion réussie.', token: creerToken(utilisateur), utilisateur });
  } catch (erreur) {
    console.error('Erreur connexion :', erreur.message);
    res.status(500).json({ erreur: 'Erreur du serveur.' });
  }
});

// GET /api/auth/moi   (route protégée : il faut être connecté)
router.get('/moi', verifierToken, async (req, res) => {
  try {
    const [lignes] = await pool.query(
      'SELECT id, nom, email, date_creation FROM utilisateurs WHERE id = ?',
      [req.utilisateur.id]
    );
    if (!lignes[0]) {
      return res.status(401).json({ erreur: 'Ce compte n\'existe plus.' });
    }
    res.json({ utilisateur: lignes[0] });
  } catch (erreur) {
    console.error('Erreur /moi :', erreur.message);
    res.status(500).json({ erreur: 'Erreur du serveur.' });
  }
});

module.exports = router;
