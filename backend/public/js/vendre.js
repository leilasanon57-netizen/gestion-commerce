// Écran de vente : on touche des produits pour les mettre dans le panier, puis on enregistre.
var Vendre = (function () {
  var el = Outils.el;

  function simplifier(texte) {
    return String(texte).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // Détail d'une vente passée, dans la fenêtre partagée.
  function detailVente(id) {
    Api.get('/api/ventes/' + id).then(function (r) {
      if (!r.ok) { Outils.message(Outils.texteErreur(r), 'erreur'); return; }
      var v = r.donnees.vente;
      Outils.fenetre.ouvrir('Vente n°' + v.id, el('div', {},
        el('p', { class: 'doux' }, Outils.dateFr(v.date_vente) + ' · ' + (v.mode_paiement === 'credit' ? 'À crédit' : 'Comptant') + (v.client_nom ? ' · ' + v.client_nom : '')),
        el('ul', { class: 'liste' }, v.lignes.map(function (l) {
          return el('li', { class: 'ligne' },
            el('div', { class: 'infos' }, el('div', { class: 'nom' }, l.produit_nom), el('div', { class: 'detail' }, l.quantite + ' × ' + Outils.fcfa(l.prix_unitaire))),
            el('div', { class: 'montant nombre' }, Outils.fcfa(l.sous_total)));
        })),
        el('div', { class: 'total-vente' }, el('span', {}, 'Total'), el('span', { class: 'nombre' }, Outils.fcfa(v.total)))
      ));
    });
  }

  function afficher(page) {
    var etat = { produits: [], clients: [], ventes: [], panier: [], mode: 'comptant', recherche: '' };

    var recherche = el('input', { type: 'search', placeholder: 'Chercher un produit...', 'aria-label': 'Chercher un produit',
      oninput: function () { etat.recherche = recherche.value; dessinerGrille(); } });
    var grille = el('div', { class: 'grille-produits' });
    var lignesPanier = el('div');
    var total = el('span', { class: 'nombre' }, '0 FCFA');
    var choixClient = el('select', { id: 'v-client', 'aria-label': 'Client' });
    var boutonVendre = el('button', { type: 'button', class: 'bouton plein', style: 'width:100%;margin-top:12px', onclick: valider }, 'Enregistrer la vente');
    var historique = el('div');
    var panierCarte = null;
    var panierVisible = false;   // vrai quand le panier est déjà à l'écran : la barre est alors inutile
    var nombreArticles = 0;
    // Sur téléphone, le panier est sous la liste des produits : cette barre permet d'y aller d'un geste.
    var barrePanier = el('button', { type: 'button', class: 'barre-panier', hidden: true, onclick: function () {
      if (panierCarte) { panierCarte.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    } });

    // ---------- Panier ----------
    function produitPar(id) {
      return etat.produits.filter(function (p) { return p.id === id; })[0];
    }
    function ligneDuPanier(id) {
      return etat.panier.filter(function (l) { return l.id === id; })[0];
    }

    function ajouterAuPanier(produit) {
      var ligne = ligneDuPanier(produit.id);
      var deja = ligne ? ligne.quantite : 0;
      if (deja + 1 > produit.quantite_stock) {
        Outils.message('Stock insuffisant : il ne reste que ' + produit.quantite_stock + ' « ' + produit.nom + ' ».', 'erreur');
        return;
      }
      if (ligne) { ligne.quantite += 1; } else { etat.panier.push({ id: produit.id, quantite: 1 }); }
      dessinerPanier();
    }

    function changerQuantite(id, difference) {
      var ligne = ligneDuPanier(id);
      var produit = produitPar(id);
      if (!ligne || !produit) { return; }
      var nouvelle = ligne.quantite + difference;
      if (nouvelle > produit.quantite_stock) {
        Outils.message('Stock insuffisant : il ne reste que ' + produit.quantite_stock + ' « ' + produit.nom + ' ».', 'erreur');
        return;
      }
      if (nouvelle < 1) { retirer(id); return; }
      ligne.quantite = nouvelle;
      dessinerPanier();
    }

    function retirer(id) {
      etat.panier = etat.panier.filter(function (l) { return l.id !== id; });
      dessinerPanier();
    }

    function dessinerPanier() {
      Outils.vider(lignesPanier);
      var somme = 0;
      if (etat.panier.length === 0) {
        lignesPanier.appendChild(el('p', { class: 'vide' }, 'Touche un produit pour le mettre dans le panier.'));
      } else {
        lignesPanier.appendChild(el('ul', { class: 'liste' }, etat.panier.map(function (l) {
          var p = produitPar(l.id);
          somme += p.prix_vente * l.quantite;
          return el('li', { class: 'ligne' },
            el('div', { class: 'infos' },
              el('div', { class: 'nom' }, p.nom),
              el('div', { class: 'detail' }, Outils.fcfa(p.prix_vente) + ' × ' + l.quantite + ' = ' + Outils.fcfa(p.prix_vente * l.quantite))),
            el('div', { class: 'quantite' },
              el('button', { type: 'button', class: 'bouton', 'aria-label': 'Une de moins', onclick: function () { changerQuantite(l.id, -1); } }, '−'),
              el('span', { class: 'valeur nombre' }, l.quantite),
              el('button', { type: 'button', class: 'bouton', 'aria-label': 'Une de plus', onclick: function () { changerQuantite(l.id, 1); } }, '+')),
            el('button', { type: 'button', class: 'bouton discret danger', 'aria-label': 'Retirer ' + p.nom, onclick: function () { retirer(l.id); } }, '✕'));
        })));
      }
      total.textContent = Outils.fcfa(somme);

      nombreArticles = etat.panier.reduce(function (n, l) { return n + l.quantite; }, 0);
      barrePanier.textContent = 'Voir le panier · ' + nombreArticles + ' article' + (nombreArticles > 1 ? 's' : '') + ' · ' + Outils.fcfa(somme);
      majBarrePanier();
    }

    function majBarrePanier() {
      barrePanier.hidden = nombreArticles === 0 || panierVisible;
    }

    // ---------- Produits ----------
    function dessinerGrille() {
      var terme = simplifier(etat.recherche.trim());
      var visibles = etat.produits.filter(function (p) { return terme === '' || simplifier(p.nom).indexOf(terme) !== -1; });
      Outils.vider(grille);
      if (etat.produits.length === 0) {
        grille.appendChild(el('p', { class: 'vide' }, "Aucun produit. Ajoute d'abord des produits dans l'onglet Produits."));
        return;
      }
      if (visibles.length === 0) { grille.appendChild(el('p', { class: 'vide' }, 'Aucun produit ne correspond.')); return; }
      visibles.forEach(function (p) {
        grille.appendChild(el('button', { type: 'button', class: 'produit-bouton', disabled: p.quantite_stock === 0, onclick: function () { ajouterAuPanier(p); } },
          el('span', { class: 'nom' }, p.nom),
          el('span', { class: 'prix nombre' }, Outils.fcfa(p.prix_vente)),
          el('span', { class: 'stock' }, p.quantite_stock === 0 ? 'Épuisé' : 'Stock : ' + p.quantite_stock)));
      });
    }

    // ---------- Clients ----------
    function dessinerClients(selection) {
      var avant = selection !== undefined ? String(selection) : choixClient.value;
      Outils.vider(choixClient);
      choixClient.appendChild(el('option', { value: '' }, '(aucun client)'));
      etat.clients.forEach(function (c) {
        choixClient.appendChild(el('option', { value: c.id }, c.nom + (c.solde > 0 ? ' — doit ' + Outils.fcfa(c.solde) : '')));
      });
      choixClient.value = avant;
      if (choixClient.value !== avant) { choixClient.value = ''; }
    }

    function nouveauClient() {
      Clients.formulaire(null, function (client) {
        etat.clients.push(client);
        etat.clients.sort(function (a, b) { return a.nom.localeCompare(b.nom, 'fr'); });
        dessinerClients(client.id);
      });
    }

    // ---------- Historique ----------
    function dessinerHistorique() {
      Outils.vider(historique);
      if (etat.ventes.length === 0) {
        historique.appendChild(el('p', { class: 'vide' }, 'Aucune vente enregistrée.'));
        return;
      }
      historique.appendChild(el('ul', { class: 'liste' }, etat.ventes.slice(0, 10).map(function (v) {
        return el('li', { class: 'ligne cliquable', tabindex: 0, role: 'button', 'aria-label': 'Voir la vente ' + v.id,
          onclick: function () { detailVente(v.id); },
          onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detailVente(v.id); } } },
          el('div', { class: 'infos' },
            el('div', { class: 'nom' }, 'Vente n°' + v.id),
            el('div', { class: 'detail' }, Outils.dateFr(v.date_vente) + (v.client_nom ? ' · ' + v.client_nom : ''))),
          v.mode_paiement === 'credit' ? el('span', { class: 'etiquette attention' }, 'Crédit') : null,
          el('div', { class: 'montant nombre' }, Outils.fcfa(v.total)));
      })));
    }

    // ---------- Enregistrement ----------
    function valider() {
      if (etat.panier.length === 0) { Outils.message('Le panier est vide.', 'erreur'); return; }
      if (etat.mode === 'credit' && choixClient.value === '') {
        Outils.message('Choisis un client pour une vente à crédit.', 'erreur');
        choixClient.focus();
        return;
      }
      var corps = {
        mode_paiement: etat.mode,
        lignes: etat.panier.map(function (l) { return { produit_id: l.id, quantite: l.quantite }; })
      };
      if (choixClient.value !== '') { corps.client_id = Number(choixClient.value); }

      boutonVendre.disabled = true;
      Api.post('/api/ventes', corps).then(function (r) {
        boutonVendre.disabled = false;
        if (!r.ok) {
          Outils.message(Outils.texteErreur(r), 'erreur');
          if (r.statut === 409) { charger(); }  // le stock a changé : on recharge les produits
          return;
        }
        Outils.message('Vente n°' + r.donnees.vente.id + ' enregistrée : ' + Outils.fcfa(r.donnees.vente.total));
        etat.panier = [];
        choixClient.value = '';
        charger();
      });
    }

    // ---------- Chargement ----------
    function charger() {
      return Promise.all([Api.get('/api/produits'), Api.get('/api/clients'), Api.get('/api/ventes')]).then(function (reponses) {
        var erreur = reponses.filter(function (r) { return !r.ok; })[0];
        if (erreur) { Outils.message(Outils.texteErreur(erreur), 'erreur'); return; }
        etat.produits = reponses[0].donnees.produits;
        etat.clients = reponses[1].donnees.clients;
        etat.ventes = reponses[2].donnees.ventes;
        // un produit a pu disparaître ou changer de stock : on garde seulement les lignes encore valables
        etat.panier = etat.panier.filter(function (l) { return produitPar(l.id); });
        dessinerGrille();
        dessinerPanier();
        dessinerClients();
        dessinerHistorique();
      });
    }

    // ---------- Mise en page ----------
    function choixMode(valeur, texte, coche) {
      return el('label', {},
        el('input', { type: 'radio', name: 'mode', value: valeur, checked: coche, onchange: function () { etat.mode = valeur; } }),
        el('span', {}, texte));
    }

    page.appendChild(el('div', { class: 'titre-page' }, el('h1', {}, 'Nouvelle vente')));
    page.appendChild(el('div', { class: 'vente' },
      el('section', { class: 'carte' }, el('h2', {}, 'Produits'), el('div', { class: 'barre-outils' }, recherche), grille),
      panierCarte = el('section', { class: 'carte panier-carte' },
        el('h2', {}, 'Panier'),
        lignesPanier,
        el('div', { class: 'total-vente' }, el('span', {}, 'Total'), total),
        el('div', { class: 'choix', role: 'radiogroup', 'aria-label': 'Mode de paiement' }, choixMode('comptant', 'Comptant', true), choixMode('credit', 'À crédit', false)),
        el('label', { for: 'v-client' }, 'Client (obligatoire pour un crédit)'),
        choixClient,
        el('button', { type: 'button', class: 'bouton petit', style: 'margin-top:8px', onclick: nouveauClient }, '＋ Nouveau client'),
        boutonVendre
      )
    ));
    page.appendChild(el('section', { class: 'carte' }, el('h2', {}, 'Dernières ventes'), historique));
    page.appendChild(barrePanier);

    // La barre se cache toute seule quand le panier apparaît à l'écran.
    if (window.IntersectionObserver) {
      new IntersectionObserver(function (entrees) {
        panierVisible = entrees[0].isIntersecting;
        majBarrePanier();
      }, { threshold: 0.15 }).observe(panierCarte);
    }

    grille.appendChild(el('p', { class: 'vide' }, 'Chargement...'));
    dessinerPanier();
    charger();
  }

  return { afficher: afficher };
})();
