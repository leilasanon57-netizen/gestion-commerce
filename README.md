# Gestion Commerce

Application web de gestion pour petits commerçants : suivi du stock, des ventes, des clients et des dettes.

Projet réalisé en 3e année de génie informatique.

## Avancement

- [x] Base de données MySQL
- [x] Serveur Express connecté à la base
- [ ] Inscription et connexion
- [ ] Gestion des produits
- [ ] Enregistrement des ventes
- [ ] Clients, dettes et remboursements
- [ ] Tableau de bord
- [ ] Interface web

## Technologies

- Node.js et Express (serveur)
- MySQL (base de données)
- Interface : à venir

## Installation

Prérequis : Node.js 18 ou plus, MySQL 8.0.16 ou plus.

1. **Créer la base de données** : importer le fichier `database/schema.sql` dans MySQL (MySQL Workbench, ou en ligne de commande : `mysql -u root -p < database/schema.sql`).
2. **Configurer le serveur** :
   ```
   cd backend
   copy .env.example .env
   ```
   Ouvrir `.env` et renseigner l'utilisateur et le mot de passe MySQL.
3. **Installer et lancer** :
   ```
   npm install
   npm run dev
   ```
4. **Tester** : ouvrir http://localhost:3000/api/sante. La réponse doit indiquer que le serveur et la base fonctionnent.

## Structure

```
gestion-commerce/
├── backend/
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
