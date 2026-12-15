-- =====================================================
-- Version pour la base hébergée (mise en ligne)
-- Sans CREATE DATABASE ni USE : la base existe déjà chez l'hébergeur.
-- Sans données de test : la base démarre vide.
-- =====================================================

DROP VIEW IF EXISTS soldes_clients;
DROP TABLE IF EXISTS remboursements;
DROP TABLE IF EXISTS lignes_vente;
DROP TABLE IF EXISTS ventes;
DROP TABLE IF EXISTS clients;
DROP TABLE IF EXISTS produits;
DROP TABLE IF EXISTS utilisateurs;

-- -----------------------------------------------------
-- 1. Utilisateurs (les commerçants)
-- -----------------------------------------------------
CREATE TABLE utilisateurs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  nom VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  mot_de_passe_hash VARCHAR(255) NOT NULL,
  date_creation DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 2. Produits
-- -----------------------------------------------------
CREATE TABLE produits (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NOT NULL,
  nom VARCHAR(150) NOT NULL,
  prix_vente DECIMAL(12,2) NOT NULL,
  quantite_stock INT NOT NULL DEFAULT 0,
  seuil_alerte INT NOT NULL DEFAULT 0,
  CONSTRAINT chk_produit_prix CHECK (prix_vente >= 0),
  CONSTRAINT chk_produit_stock CHECK (quantite_stock >= 0),
  CONSTRAINT chk_produit_seuil CHECK (seuil_alerte >= 0),
  CONSTRAINT fk_produit_utilisateur FOREIGN KEY (utilisateur_id)
    REFERENCES utilisateurs(id) ON DELETE CASCADE,
  INDEX idx_produit_utilisateur (utilisateur_id)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 3. Clients
-- -----------------------------------------------------
CREATE TABLE clients (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NOT NULL,
  nom VARCHAR(150) NOT NULL,
  telephone VARCHAR(30),
  CONSTRAINT fk_client_utilisateur FOREIGN KEY (utilisateur_id)
    REFERENCES utilisateurs(id) ON DELETE CASCADE,
  INDEX idx_client_utilisateur (utilisateur_id)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 4. Ventes (comptant ou à crédit)
--    Une vente à crédit doit être liée à un client.
-- -----------------------------------------------------
CREATE TABLE ventes (
  id INT AUTO_INCREMENT PRIMARY KEY,
  utilisateur_id INT NOT NULL,
  client_id INT NULL,
  date_vente DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  total DECIMAL(12,2) NOT NULL DEFAULT 0,
  mode_paiement ENUM('comptant', 'credit') NOT NULL DEFAULT 'comptant',
  CONSTRAINT chk_vente_total CHECK (total >= 0),
  CONSTRAINT chk_vente_credit_client CHECK (mode_paiement = 'comptant' OR client_id IS NOT NULL),
  CONSTRAINT fk_vente_utilisateur FOREIGN KEY (utilisateur_id)
    REFERENCES utilisateurs(id) ON DELETE CASCADE,
  CONSTRAINT fk_vente_client FOREIGN KEY (client_id)
    REFERENCES clients(id),
  INDEX idx_vente_utilisateur_date (utilisateur_id, date_vente)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 5. Lignes de vente (les produits d'une vente)
-- -----------------------------------------------------
CREATE TABLE lignes_vente (
  id INT AUTO_INCREMENT PRIMARY KEY,
  vente_id INT NOT NULL,
  produit_id INT NOT NULL,
  quantite INT NOT NULL,
  prix_unitaire DECIMAL(12,2) NOT NULL,
  CONSTRAINT chk_ligne_quantite CHECK (quantite > 0),
  CONSTRAINT chk_ligne_prix CHECK (prix_unitaire >= 0),
  CONSTRAINT fk_ligne_vente FOREIGN KEY (vente_id)
    REFERENCES ventes(id) ON DELETE CASCADE,
  CONSTRAINT fk_ligne_produit FOREIGN KEY (produit_id)
    REFERENCES produits(id),
  INDEX idx_ligne_vente (vente_id),
  INDEX idx_ligne_produit (produit_id)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- 6. Remboursements des dettes
-- -----------------------------------------------------
CREATE TABLE remboursements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  client_id INT NOT NULL,
  montant DECIMAL(12,2) NOT NULL,
  date_remboursement DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_remboursement_montant CHECK (montant > 0),
  CONSTRAINT fk_remboursement_client FOREIGN KEY (client_id)
    REFERENCES clients(id) ON DELETE CASCADE,
  INDEX idx_remboursement_client (client_id)
) ENGINE=InnoDB;

-- -----------------------------------------------------
-- Vue : solde de chaque client
-- solde = total des ventes à crédit - total des remboursements
-- -----------------------------------------------------
CREATE VIEW soldes_clients AS
SELECT
  c.id AS client_id,
  c.utilisateur_id,
  c.nom,
  c.telephone,
  COALESCE((SELECT SUM(v.total) FROM ventes v
            WHERE v.client_id = c.id AND v.mode_paiement = 'credit'), 0)
  - COALESCE((SELECT SUM(r.montant) FROM remboursements r
              WHERE r.client_id = c.id), 0) AS solde
FROM clients c;

-- -----------------------------------------------------
-- Déclencheur : le stock baisse à chaque ligne de vente ajoutée.
-- Si le stock devient négatif, la ligne est refusée (contrainte CHECK).
-- Si tu gères le stock dans le code de l'application,
-- supprime ce déclencheur pour éviter une double baisse.
-- -----------------------------------------------------
DELIMITER $$

CREATE TRIGGER trg_stock_apres_ligne_vente
AFTER INSERT ON lignes_vente
FOR EACH ROW
BEGIN
  UPDATE produits
  SET quantite_stock = quantite_stock - NEW.quantite
  WHERE id = NEW.produit_id;
END$$

DELIMITER ;
