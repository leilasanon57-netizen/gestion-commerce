require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');
const pool = require('./db');
const authRoutes = require('./routes/auth');
const produitsRoutes = require('./routes/produits');
const clientsRoutes = require('./routes/clients');
const ventesRoutes = require('./routes/ventes');
const remboursementsRoutes = require('./routes/remboursements');
const tableauRoutes = require('./routes/tableau');

// Sans clé secrète, les tokens de connexion ne seraient pas sûrs : on refuse de démarrer.
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('JWT_SECRET est absent ou trop court dans le fichier .env.');
  console.error('Génère-en un avec : node -e "console.log(require(\'crypto\').randomBytes(32).toString(\'hex\'))"');
  process.exit(1);
}

const app = express();

app.use(cors());
app.use(express.json());

// Interface (dossier "public") : index.html est affichée à l'adresse http://localhost:3000/
// Les pages test-*.html du même dossier servaient aux essais et peuvent être supprimées.
app.use(express.static(path.join(__dirname, 'public')));

// Route de test : vérifie que le serveur tourne et qu'il parle à la base.
app.get('/api/sante', async (req, res) => {
  try {
    const [lignes] = await pool.query('SELECT COUNT(*) AS nb_produits FROM produits');
    res.json({ serveur: 'ok', base: 'ok', nb_produits: lignes[0].nb_produits });
  } catch (erreur) {
    console.error('Erreur base de données :', erreur.message);
    // Le détail de l'erreur n'est montré qu'en local : en ligne, il pourrait aider un attaquant.
    const enLigne = process.env.NODE_ENV === 'production';
    res.status(500).json(enLigne
      ? { serveur: 'ok', base: 'erreur' }
      : { serveur: 'ok', base: 'erreur', detail: erreur.message });
  }
});

// Inscription, connexion, profil
app.use('/api/auth', authRoutes);

// Produits et stock (connexion requise)
app.use('/api/produits', produitsRoutes);
app.use('/api/clients', clientsRoutes);
app.use('/api/ventes', ventesRoutes);
app.use('/api/remboursements', remboursementsRoutes);
app.use('/api/tableau-de-bord', tableauRoutes);

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`);
});
