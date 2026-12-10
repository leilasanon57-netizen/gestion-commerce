require('dotenv').config();
const express = require('express');
const cors = require('cors');
const pool = require('./db');

const app = express();

app.use(cors());
app.use(express.json());

// Route de test : vérifie que le serveur tourne et qu'il parle à la base.
app.get('/api/sante', async (req, res) => {
  try {
    const [lignes] = await pool.query('SELECT COUNT(*) AS nb_produits FROM produits');
    res.json({ serveur: 'ok', base: 'ok', nb_produits: lignes[0].nb_produits });
  } catch (erreur) {
    console.error('Erreur base de données :', erreur.message);
    // Le détail de l'erreur aide pendant le développement ; à retirer en production.
    res.status(500).json({ serveur: 'ok', base: 'erreur', detail: erreur.message });
  }
});

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
  console.log(`Serveur démarré sur http://localhost:${PORT}`);
});
