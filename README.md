# Gestion Commerce

Application web de gestion pour **petits commerçants** : suivre le stock, enregistrer les ventes (au comptant ou à crédit), suivre les dettes des clients et voir l'essentiel de la journée sur un tableau de bord. Pensée d'abord pour le **téléphone**.

Projet personnel réalisé en 3e année de génie informatique, à Ouagadougou.

## Le problème

Beaucoup de petits commerces tiennent leur stock et leurs dettes clients dans un cahier. On y perd du temps, on se trompe dans les additions, on découvre trop tard qu'un produit est épuisé, et personne ne sait exactement combien les clients doivent.

## La solution

Une application simple, qui s'ouvre dans le navigateur du téléphone, sans installation :

- le **stock** baisse tout seul à chaque vente, avec une alerte quand un produit va manquer ;
- une vente **à crédit** est liée à un client, dont le **solde** est toujours à jour ;
- les **remboursements** sont enregistrés, partiels ou totaux ;
- le **tableau de bord** résume la journée, la semaine, les dettes et les produits les plus vendus.

## Captures d'écran

| Accueil | Nouvelle vente | Dette d'un client |
| --- | --- | --- |
| ![Tableau de bord](docs/captures/02-accueil.png) | ![Écran de vente](docs/captures/03-vendre.png) | ![Détail d'une dette](docs/captures/06-dette-client.png) |

| Produits | Clients | Connexion |
| --- | --- | --- |
| ![Liste des produits](docs/captures/04-produits.png) | ![Liste des clients](docs/captures/05-clients.png) | ![Écran de connexion](docs/captures/01-connexion.png) |

Sur ordinateur, l'interface s'adapte à la largeur de l'écran :

![Tableau de bord sur ordinateur](docs/captures/07-accueil-ordinateur.png)

## Fonctionnalités

- **Comptes** : inscription et connexion, chaque commerçant ne voit que ses propres données.
- **Produits** : ajout, modification, suppression, recherche, seuil d'alerte de stock.
- **Ventes** : panier multi-produits, comptant ou crédit, stock vérifié avant d'enregistrer, historique et détail de chaque vente.
- **Clients et dettes** : solde de chaque client, remboursement partiel ou total, historique des ventes à crédit et des remboursements.
- **Tableau de bord** : ventes du jour (comptant et crédit), graphique des 7 derniers jours, produits bientôt épuisés, plus gros débiteurs, produits les plus vendus.
- **Interface** : utilisable au pouce sur téléphone, mode sombre automatique, aucun défilement horizontal de 320 px à 1 280 px.

## Choix techniques

Quelques décisions qui rendent l'application fiable :

- **Une vente est une transaction.** Elle est enregistrée en entier ou pas du tout : si un produit manque en stock, rien n'est écrit et le stock reste intact.
- **Les produits sont verrouillés pendant la vente** (`SELECT ... FOR UPDATE`) : deux ventes simultanées du dernier article ne peuvent pas rendre le stock négatif. Le même principe protège les remboursements : une dette ne peut pas devenir négative.
- **Le prix vient toujours de la base**, jamais du navigateur. Personne ne peut modifier une demande pour acheter à un prix inventé.
- **La dette d'un client n'est stockée nulle part** : une vue SQL la calcule (ventes à crédit moins remboursements), elle est donc toujours cohérente avec l'historique.
- **Les montants sont calculés en centimes** côté serveur pour éviter les erreurs d'arrondi des nombres décimaux.
- **Sécurité** : mots de passe chiffrés avec bcrypt, connexion par token JWT, secret gardé hors du dépôt (`.env`), filtre `utilisateur_id` sur chaque requête, requêtes SQL paramétrées, et affichage du texte sans jamais l'interpréter comme du HTML.
- **Contraintes dans la base** (`CHECK`, clés étrangères) en plus des vérifications du serveur : un stock négatif ou une vente à crédit sans client sont refusés même si le code se trompe.

## Technologies

- **Serveur** : Node.js, Express
- **Base de données** : MySQL (tables, vue, déclencheur, contraintes)
- **Sécurité** : bcryptjs, jsonwebtoken
- **Interface** : HTML, CSS et JavaScript, sans bibliothèque

## Installation

Prérequis : Node.js 18 ou plus, MySQL 8.0.16 ou plus.

1. **Créer la base de données** : importer `database/schema.sql` dans MySQL (MySQL Workbench, phpMyAdmin, ou `mysql -u root -p < database/schema.sql`). Le fichier contient des données de test ; pour une base vide, supprimer la partie « DONNÉES DE TEST » à la fin.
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
4. **Ouvrir l'application** : http://localhost:3000/ puis créer un compte.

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

## Pistes d'amélioration

- Annulation d'une vente ou d'un remboursement (par une opération inverse, comme en comptabilité).
- Historique complet des ventes avec filtres par date.
- Reçu imprimable ou envoyé par WhatsApp.
- Mode hors ligne avec synchronisation, pour les zones à connexion instable.
- Paiement mobile (Orange Money, Moov Money).
- Application mobile (Flutter ou React Native) branchée sur la même API.

## Auteur

[SANON Leila], étudiant en 3e année de génie informatique.
