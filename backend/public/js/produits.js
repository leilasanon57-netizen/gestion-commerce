// Écran des produits : liste, recherche, ajout, modification, suppression.
var Produits = (function () {
  var el = Outils.el;

  // Pour chercher sans tenir compte des majuscules ni des accents ("huile" trouve "Huile d'arachide").
  function simplifier(texte) {
    return String(texte).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // Fenêtre d'ajout (produit = null) ou de modification. "apres" est appelée une fois le produit enregistré.
  function formulaire(produit, apres) {
    var champNom = el('input', { id: 'p-nom', maxlength: 150, required: true, value: produit ? produit.nom : '' });
    var champPrix = el('input', { id: 'p-prix', type: 'number', min: 0, step: 'any', inputmode: 'decimal', required: true, value: produit ? produit.prix_vente : '' });
    var champStock = el('input', { id: 'p-stock', type: 'number', min: 0, step: 1, inputmode: 'numeric', required: true, value: produit ? produit.quantite_stock : '' });
    var champSeuil = el('input', { id: 'p-seuil', type: 'number', min: 0, step: 1, inputmode: 'numeric', value: produit ? produit.seuil_alerte : 0 });
    var erreur = el('p', { class: 'erreur-texte', role: 'alert' });
    var envoyer = el('button', { type: 'submit', class: 'bouton plein' }, produit ? 'Enregistrer' : 'Ajouter le produit');

    var form = el('form', { class: 'formulaire', onsubmit: function (e) {
      e.preventDefault();
      erreur.textContent = '';
      envoyer.disabled = true;
      var donnees = { nom: champNom.value, prix_vente: champPrix.value, quantite_stock: champStock.value, seuil_alerte: champSeuil.value };
      var requete = produit ? Api.put('/api/produits/' + produit.id, donnees) : Api.post('/api/produits', donnees);
      requete.then(function (r) {
        envoyer.disabled = false;
        if (!r.ok) { erreur.textContent = Outils.texteErreur(r); return; }
        Outils.fenetre.fermer();
        Outils.message(r.donnees.message);
        if (apres) { apres(r.donnees.produit); }
      });
    } },
      el('label', { for: 'p-nom' }, 'Nom du produit'), champNom,
      el('label', { for: 'p-prix' }, 'Prix de vente (FCFA)'), champPrix,
      el('label', { for: 'p-stock' }, 'Quantité en stock'), champStock,
      el('label', { for: 'p-seuil' }, "Seuil d'alerte (prévenir quand le stock est à ce niveau ou en dessous)"), champSeuil,
      envoyer, erreur
    );
    Outils.fenetre.ouvrir(produit ? 'Modifier le produit' : 'Nouveau produit', form);
    champNom.focus();
  }

  function afficher(page) {
    var etat = { produits: [], recherche: '', stockBas: false };
    var liste = el('div');
    var resume = el('p', { class: 'doux' });

    var recherche = el('input', { type: 'search', placeholder: 'Chercher un produit...', 'aria-label': 'Chercher un produit',
      oninput: function () { etat.recherche = recherche.value; dessiner(); } });
    var filtre = el('input', { type: 'checkbox', onchange: function () { etat.stockBas = filtre.checked; dessiner(); } });

    page.appendChild(el('div', { class: 'titre-page' },
      el('h1', {}, 'Produits'),
      el('button', { type: 'button', class: 'bouton plein', onclick: function () { formulaire(null, charger); } }, '＋ Ajouter un produit')
    ));
    page.appendChild(el('div', { class: 'carte' },
      el('div', { class: 'barre-outils' }, recherche, el('label', { class: 'coche' }, filtre, 'Stock bas seulement')),
      resume, liste
    ));

    function supprimer(p) {
      if (!window.confirm('Supprimer « ' + p.nom + ' » ?')) { return; }
      Api.supprimer('/api/produits/' + p.id).then(function (r) {
        if (!r.ok) { Outils.message(Outils.texteErreur(r), 'erreur'); return; }
        Outils.message(r.donnees.message);
        charger();
      });
    }

    function ligne(p) {
      return el('li', { class: 'ligne' },
        el('div', { class: 'infos' },
          el('div', { class: 'nom' }, p.nom),
          el('div', { class: 'detail' }, Outils.fcfa(p.prix_vente) + ' · stock : ' + p.quantite_stock + (p.seuil_alerte > 0 ? ' (seuil ' + p.seuil_alerte + ')' : ''))
        ),
        p.quantite_stock === 0 ? el('span', { class: 'etiquette alerte' }, 'Épuisé')
          : p.en_alerte ? el('span', { class: 'etiquette attention' }, 'Stock bas') : null,
        el('div', { class: 'actions' },
          el('button', { type: 'button', class: 'bouton petit', onclick: function () { formulaire(p, charger); } }, 'Modifier'),
          el('button', { type: 'button', class: 'bouton petit danger', onclick: function () { supprimer(p); } }, 'Supprimer')
        )
      );
    }

    function dessiner() {
      var terme = simplifier(etat.recherche.trim());
      var visibles = etat.produits.filter(function (p) {
        return (!etat.stockBas || p.en_alerte) && (terme === '' || simplifier(p.nom).indexOf(terme) !== -1);
      });
      Outils.vider(liste);
      if (etat.produits.length === 0) {
        liste.appendChild(el('p', { class: 'vide' }, "Aucun produit pour l'instant. Clique sur « Ajouter un produit »."));
        resume.textContent = '';
        return;
      }
      resume.textContent = visibles.length + ' produit(s) affiché(s) sur ' + etat.produits.length + '.';
      if (visibles.length === 0) { liste.appendChild(el('p', { class: 'vide' }, 'Aucun produit ne correspond.')); return; }
      liste.appendChild(el('ul', { class: 'liste' }, visibles.map(ligne)));
    }

    function charger() {
      return Api.get('/api/produits').then(function (r) {
        if (!r.ok) { Outils.vider(liste); liste.appendChild(el('p', { class: 'vide' }, Outils.texteErreur(r))); return; }
        etat.produits = r.donnees.produits;
        dessiner();
      });
    }

    liste.appendChild(el('p', { class: 'vide' }, 'Chargement...'));
    charger();
  }

  return { afficher: afficher, formulaire: formulaire };
})();
