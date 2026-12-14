# Gestion Commerce

Application web de gestion pour petits commerçants : suivi du stock, des ventes, des clients et des dettes.

Projet réalisé en 3e année de génie informatique.

## Avancement

- [x] Base de données MySQL
- [x] Serveur Express connecté à la base
- [x] Inscription et connexion (mots de passe hachés, connexion par token)
- [x] Gestion des produits (ajout, liste, modification, suppression, alertes de stock bas)
- [x] Enregistrement des ventes (comptant ou crédit, stock mis à jour, résumé du jour)
- [x] Clients et soldes (ajout, liste, modification, suppression, total des dettes)
- [x] Dettes et remboursements (remboursement partiel ou total, historique d'un client)
- [x] Tableau de bord (ventes du jour, 7 derniers jours, stock bas, dettes, produits les plus vendus)
- [x] Interface web (connexion, accueil, vente, produits, clients et dettes, adaptée au téléphone)

## Technologies

- Node.js et Express (serveur)
- MySQL (base de données)
- bcryptjs (hachage des mots de passe) et jsonwebtoken (connexion par token)
- Interface : HTML, CSS et JavaScript simples (sans bibliothèque), pensée d'abord pour le téléphone

## Installation

Prérequis : Node.js 18 ou plus, MySQL 8.0.16 ou plus.

1. **Créer la base de données** : importer le fichier `database/schema.sql` dans MySQL (MySQL Workbench, phpMyAdmin, ou en ligne de commande : `mysql -u root -p < database/schema.sql`).
2. **Configurer le serveur** :
   ```
   cd backend
   copy .env.example .env
   ```
   Ouvrir `.env`, renseigner l'utilisateur et le mot de passe MySQL, puis remplacer `JWT_SECRET` par une valeur secrète générée avec :
   ```
   node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
   ```
3. **Installer et lancer** :
   ```
   npm install
   npm run dev
   ```
4. **Utiliser l'application** : ouvrir http://localhost:3000/ , créer un compte, puis ajouter des produits et des clients.
5. **Vérifier le serveur** (facultatif) : http://localhost:3000/api/sante doit répondre `ok`. Les pages de test restantes (anciens essais du serveur) sont : http://localhost:3000/test-auth.html pour essayer l'inscription et la connexion, http://localhost:3000/test-produits.html pour gérer les produits, http://localhost:3000/test-clients.html pour gérer les clients, http://localhost:3000/test-ventes.html pour enregistrer des ventes, http://localhost:3000/test-dettes.html pour suivre les dettes et les remboursements, et http://localhost:3000/test-tableau.html pour le tableau de bord.

## API

| Méthode | Adresse | Rôle | Connexion requise |
| --- | --- | --- | --- |
| GET | `/api/sante` | Vérifie le serveur et la base | Non |
| POST | `/api/auth/inscription` | Crée un compte (`nom`, `email`, `mot_de_passe`) | Non |
| POST | `/api/auth/connexion` | Se connecte (`email`, `mot_de_passe`) et renvoie un token | Non |
| GET | `/api/auth/moi` | Renvoie le profil de l'utilisateur connecté | Oui |
| GET | `/api/produits` | Liste les produits du commerçant connecté | Oui |
| GET | `/api/produits/alertes` | Liste les produits dont le stock est au seuil d'alerte ou en dessous | Oui |
| GET | `/api/produits/:id` | Détail d'un produit | Oui |
| POST | `/api/produits` | Ajoute un produit (`nom`, `prix_vente`, `quantite_stock`, `seuil_alerte` facultatif) | Oui |
| PUT | `/api/produits/:id` | Modifie un produit (mêmes champs) | Oui |
| DELETE | `/api/produits/:id` | Supprime un produit (refusé s'il apparaît déjà dans des ventes) | Oui |
| GET | `/api/clients` | Liste les clients avec leur solde, et le total des dettes | Oui |
| GET | `/api/clients/debiteurs` | Liste les clients qui doivent encore de l'argent | Oui |
| GET | `/api/clients/:id` | Détail d'un client | Oui |
| POST | `/api/clients` | Ajoute un client (`nom`, `telephone` facultatif) | Oui |
| PUT | `/api/clients/:id` | Modifie un client (mêmes champs) | Oui |
| DELETE | `/api/clients/:id` | Supprime un client (refusé s'il a déjà des ventes) | Oui |
| POST | `/api/ventes` | Enregistre une vente (`mode_paiement`, `client_id`, `lignes`) ; le stock baisse | Oui |
| GET | `/api/ventes` | Liste les 50 dernières ventes | Oui |
| GET | `/api/ventes/jour` | Résumé des ventes du jour (total, comptant, crédit) | Oui |
| GET | `/api/ventes/:id` | Détail d'une vente avec ses produits | Oui |
| POST | `/api/remboursements` | Enregistre un remboursement (`client_id`, `montant`) ; refusé s'il dépasse la dette | Oui |
| GET | `/api/remboursements` | Liste les 50 derniers remboursements | Oui |
| GET | `/api/remboursements/client/:id` | Détail de la dette d'un client : ventes à crédit, remboursements, solde | Oui |
| GET | `/api/tableau-de-bord` | Tous les chiffres de l'écran d'accueil en une seule demande | Oui |

Pour les routes protégées, envoyer l'en-tête `Authorization: Bearer <token>`. Chaque commerçant ne voit et ne modifie que ses propres produits et clients. Le solde d'un client est calculé par la base : ventes à crédit moins remboursements. Une vente est enregistrée en une seule opération : si un produit manque en stock, rien n'est enregistré. Le prix vient toujours de la base, jamais de la demande.

## Structure

```
gestion-commerce/
├── backend/
│   ├── middleware/
│   │   └── verifierToken.js
│   ├── public/
│   │   ├── index.html          (l'application)
│   │   ├── css/style.css       (l'apparence)
│   │   ├── js/                 (outils, api, app, accueil, vendre, produits, clients)
│   │   ├── test-auth.html
│   │   ├── test-clients.html
│   │   ├── test-dettes.html
│   │   ├── test-tableau.html
│   │   ├── test-ventes.html
│   │   └── test-produits.html
│   ├── routes/
│   │   ├── auth.js
│   │   ├── clients.js
│   │   ├── produits.js
│   │   ├── remboursements.js
│   │   ├── tableau.js
│   │   └── ventes.js
│   ├── server.js
│   ├── db.js
│   ├── package.json
│   └── .env.example
├── database/
│   └── schema.sql
├── .gitignore
└── README.md
```

## Auteur

[Ton nom]
