// Écran d'accueil : le tableau de bord.
var Accueil = (function () {
  var el = Outils.el;
  var JOURS = ['dim', 'lun', 'mar', 'mer', 'jeu', 'ven', 'sam'];

  function tuile(etiquette, valeur, legende, classe, lien) {
    var contenu = [
      el('div', { class: 'legende' }, etiquette),
      el('div', { class: 'valeur' }, valeur),
      el('div', { class: 'legende' }, legende)
    ];
    if (lien) { return el('a', { class: 'tuile ' + (classe || ''), href: lien, style: 'text-decoration:none;color:inherit' }, contenu); }
    return el('div', { class: 'tuile ' + (classe || '') }, contenu);
  }

  function graphique(jours) {
    var maximum = Math.max.apply(null, jours.map(function (j) { return j.total; }).concat([1]));
    var colonnes = jours.map(function (j, i) {
      var date = new Date(j.jour + 'T00:00:00Z');
      var hauteur = Math.round((j.total / maximum) * 130);
      return el('div', { class: 'colonne' + (i === jours.length - 1 ? ' aujourdhui' : '') },
        el('div', { class: 'valeur-barre nombre' }, j.total > 0 ? Outils.nombre(j.total) : ''),
        el('div', { class: 'barre' + (j.total > 0 ? '' : ' zero'), style: 'height:' + hauteur + 'px' }),
        el('div', { class: 'jour' }, i === jours.length - 1 ? "auj." : JOURS[date.getUTCDay()] + ' ' + date.getUTCDate())
      );
    });
    return el('div', { class: 'graphique', role: 'img', 'aria-label': 'Ventes des 7 derniers jours' }, colonnes);
  }

  function ligneSimple(nom, detail, droite) {
    return el('li', { class: 'ligne' },
      el('div', { class: 'infos' }, el('div', { class: 'nom' }, nom), detail ? el('div', { class: 'detail' }, detail) : null),
      droite ? el('div', { class: 'montant nombre' }, droite) : null
    );
  }

  function liste(elements, vide) {
    if (elements.length === 0) { return el('p', { class: 'vide' }, vide); }
    return el('ul', { class: 'liste' }, elements);
  }

  function dessiner(page, d) {
    Outils.vider(page);
    var a = d.aujourdhui;
    var nomCommercant = App.utilisateur ? App.utilisateur.nom : '';

    page.appendChild(el('div', { class: 'titre-page' },
      el('div', {},
        el('h1', {}, 'Bonjour ' + nomCommercant),
        el('div', { class: 'doux' }, new Date(d.date + 'T00:00:00Z').toLocaleDateString('fr-FR', { timeZone: 'UTC', weekday: 'long', day: 'numeric', month: 'long' }))),
      el('a', { class: 'bouton plein', href: '#/vendre' }, '＋ Nouvelle vente')
    ));

    page.appendChild(el('div', { class: 'tuiles' },
      tuile("Ventes d'aujourd'hui", Outils.nombre(a.total) + ' FCFA',
        a.nombre_ventes === 0 ? 'Aucune vente pour le moment' : a.nombre_ventes + ' vente(s)'),
      tuile('Argent encaissé', Outils.nombre(a.comptant) + ' FCFA', 'Ventes au comptant'),
      tuile('Dettes des clients', Outils.nombre(d.dettes.total) + ' FCFA', d.dettes.nombre_debiteurs + ' client(s) concerné(s)', '', '#/clients'),
      tuile('Stock bas', d.stock.nombre_en_alerte, d.stock.nombre_produits + ' produit(s) au total', d.stock.nombre_en_alerte > 0 ? 'alerte' : '', '#/produits')
    ));

    page.appendChild(el('section', { class: 'carte' },
      el('h2', {}, 'Ventes des 7 derniers jours'),
      graphique(d.sept_jours)
    ));

    page.appendChild(el('div', { class: 'grille-2' },
      el('section', { class: 'carte' },
        el('h2', {}, 'Produits bientôt épuisés'),
        liste(d.stock.produits_en_alerte.map(function (p) {
          return ligneSimple(p.nom, 'Seuil d\'alerte : ' + p.seuil_alerte, 'reste ' + p.quantite_stock);
        }), 'Aucun produit en stock bas.')
      ),
      el('section', { class: 'carte' },
        el('h2', {}, 'Clients qui doivent le plus'),
        liste(d.dettes.plus_gros_debiteurs.map(function (c) {
          return ligneSimple(c.nom, c.telephone, Outils.fcfa(c.solde));
        }), "Aucun client ne doit d'argent.")
      )
    ));

    page.appendChild(el('section', { class: 'carte' },
      el('h2', {}, 'Produits les plus vendus (30 jours)'),
      liste(d.produits_populaires.map(function (p) {
        return ligneSimple(p.nom, p.quantite_vendue + ' vendu(s)', Outils.fcfa(p.chiffre_affaires));
      }), 'Aucune vente sur les 30 derniers jours.')
    ));
  }

  function afficher(page) {
    page.appendChild(el('p', { class: 'vide' }, 'Chargement...'));
    Api.get('/api/tableau-de-bord').then(function (r) {
      if (!r.ok) {
        Outils.vider(page);
        page.appendChild(el('p', { class: 'vide' }, Outils.texteErreur(r)));
        return;
      }
      dessiner(page, r.donnees);
    });
  }

  return { afficher: afficher };
})();
