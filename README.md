# Gestion Commerce

Application web de gestion pour petits commerçants : suivi du stock, des ventes, des clients et des dettes.

Projet réalisé en 3e année de génie informatique.

## Avancement

- [x] Base de données MySQL
- [x] Serveur Express connecté à la base
- [x] Inscription et connexion (mots de passe hachés, connexion par token)
- [ ] Gestion des produits
- [ ] Enregistrement des ventes
- [ ] Clients, dettes et remboursements
- [ ] Tableau de bord
- [ ] Interface web

## Technologies

- Node.js et Express (serveur)
- MySQL (base de données)
- bcryptjs (hachage des mots de passe) et jsonwebtoken (connexion par token)
- Interface : à venir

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
4. **Tester** : ouvrir http://localhost:3000/api/sante (le serveur et la base doivent répondre `ok`), puis http://localhost:3000/test-auth.html pour essayer l'inscription et la connexion.

## API

| Méthode | Adresse | Rôle | Connexion requise |
| --- | --- | --- | --- |
| GET | `/api/sante` | Vérifie le serveur et la base | Non |
| POST | `/api/auth/inscription` | Crée un compte (`nom`, `email`, `mot_de_passe`) | Non |
| POST | `/api/auth/connexion` | Se connecte (`email`, `mot_de_passe`) et renvoie un token | Non |
| GET | `/api/auth/moi` | Renvoie le profil de l'utilisateur connecté | Oui |

Pour les routes protégées, envoyer l'en-tête `Authorization: Bearer <token>`.

## Structure

```
gestion-commerce/
├── backend/
│   ├── middleware/
│   │   └── verifierToken.js
│   ├── public/
│   │   └── test-auth.html
│   ├── routes/
│   │   └── auth.js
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
