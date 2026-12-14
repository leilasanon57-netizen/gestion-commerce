// Écran des clients : liste, soldes, ajout, modification, suppression, remboursements.
var Clients = (function () {
  var el = Outils.el;

  function simplifier(texte) {
    return String(texte).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  }

  // Fenêtre d'ajout (client = null) ou de modification. "apres" reçoit le client enregistré.
  function formulaire(client, apres) {
    var champNom = el('input', { id: 'cl-nom', maxlength: 150, required: true, value: client ? client.nom : '' });
    var champTel = el('input', { id: 'cl-tel', maxlength: 30, type: 'tel', inputmode: 'tel', value: client && client.telephone ? client.telephone : '' });
    var erreur = el('p', { class: 'erreur-texte', role: 'alert' });
    var envoyer = el('button', { type: 'submit', class: 'bouton plein' }, client ? 'Enregistrer' : 'Ajouter le client');

    var form = el('form', { class: 'formulaire', onsubmit: function (e) {
      e.preventDefault();
      erreur.textContent = '';
      envoyer.disabled = true;
      var donnees = { nom: champNom.value, telephone: champTel.value };
      var requete = client ? Api.put('/api/clients/' + client.id, donnees) : Api.post('/api/clients', donnees);
      requete.then(function (r) {
        envoyer.disabled = false;
        if (!r.ok) { erreur.textContent = Outils.texteErreur(r); return; }
        Outils.fenetre.fermer();
        Outils.message(r.donnees.message);
        if (apres) { apres(r.donnees.client); }
      });
    } },
      el('label', { for: 'cl-nom' }, 'Nom du client'), champNom,
      el('label', { for: 'cl-tel' }, 'Téléphone (facultatif)'), champTel,
      envoyer, erreur
    );
    Outils.fenetre.ouvrir(client ? 'Modifier le client' : 'Nouveau client', form);
    champNom.focus();
  }

  // Fenêtre de détail : dette, remboursement, historique.
  function detail(id, apres) {
    Api.get('/api/remboursements/client/' + id).then(function (r) {
      if (!r.ok) { Outils.message(Outils.texteErreur(r), 'erreur'); return; }
      var c = r.donnees.client;
      var contenu = el('div');

      contenu.appendChild(el('p', { class: 'doux' }, c.telephone ? 'Téléphone : ' + c.telephone : 'Pas de numéro de téléphone'));
      contenu.appendChild(el('div', { class: 'total-vente' },
        el('span', {}, c.solde > 0 ? 'Doit encore' : 'Ne doit rien'),
        el('span', { class: 'nombre' }, Outils.fcfa(c.solde))
      ));

      if (c.solde > 0) {
        var montant = el('input', { id: 'rb-montant', type: 'number', min: 1, step: 'any', inputmode: 'decimal', required: true, 'aria-label': 'Montant remboursé en FCFA' });
        var erreur = el('p', { class: 'erreur-texte', role: 'alert' });
        var envoyer = el('button', { type: 'submit', class: 'bouton plein' }, 'Enregistrer le remboursement');
        contenu.appendChild(el('form', { class: 'formulaire bloc', onsubmit: function (e) {
          e.preventDefault();
          erreur.textContent = '';
          envoyer.disabled = true;
          Api.post('/api/remboursements', { client_id: c.id, montant: montant.value }).then(function (rep) {
            envoyer.disabled = false;
            if (!rep.ok) { erreur.textContent = Outils.texteErreur(rep); return; }
            Outils.message(rep.donnees.message + ' Il reste ' + Outils.fcfa(rep.donnees.nouveau_solde) + ' à payer.');
            if (apres) { apres(); }
            detail(c.id, apres);
          });
        } },
          el('h3', {}, 'Le client rembourse'),
          el('label', { for: 'rb-montant' }, 'Montant remboursé (FCFA)'), montant,
          el('button', { type: 'button', class: 'bouton petit', style: 'margin-top:8px;width:auto', onclick: function () { montant.value = c.solde; } }, 'Tout payer (' + Outils.fcfa(c.solde) + ')'),
          envoyer, erreur
        ));
      }

      contenu.appendChild(el('div', { class: 'bloc' },
        el('h3', {}, 'Ventes à crédit'),
        r.donnees.ventes_a_credit.length === 0 ? el('p', { class: 'doux' }, 'Aucune vente à crédit.')
          : el('ul', { class: 'liste' }, r.donnees.ventes_a_credit.map(function (v) {
            return el('li', { class: 'ligne' },
              el('div', { class: 'infos' }, el('div', { class: 'nom' }, 'Vente n°' + v.id), el('div', { class: 'detail' }, Outils.dateFr(v.date_vente))),
              el('div', { class: 'montant nombre' }, Outils.fcfa(v.total)));
          }))
      ));
      contenu.appendChild(el('div', { class: 'bloc' },
        el('h3', {}, 'Remboursements'),
        r.donnees.remboursements.length === 0 ? el('p', { class: 'doux' }, 'Aucun remboursement.')
          : el('ul', { class: 'liste' }, r.donnees.remboursements.map(function (x) {
            return el('li', { class: 'ligne' },
              el('div', { class: 'infos' }, el('div', { class: 'detail' }, Outils.dateFr(x.date_remboursement))),
              el('div', { class: 'montant nombre' }, Outils.fcfa(x.montant)));
          }))
      ));

      contenu.appendChild(el('div', { class: 'bloc actions', style: 'display:flex;gap:8px;flex-wrap:wrap' },
        el('button', { type: 'button', class: 'bouton', onclick: function () {
          formulaire(c, function () { if (apres) { apres(); } detail(c.id, apres); });
        } }, 'Modifier le client'),
        el('button', { type: 'button', class: 'bouton danger', onclick: function () {
          if (!window.confirm('Supprimer « ' + c.nom + ' » ?')) { return; }
          Api.supprimer('/api/clients/' + c.id).then(function (rep) {
            if (!rep.ok) { Outils.message(Outils.texteErreur(rep), 'erreur'); return; }
            Outils.fenetre.fermer();
            Outils.message(rep.donnees.message);
            if (apres) { apres(); }
          });
        } }, 'Supprimer le client')
      ));

      Outils.fenetre.ouvrir(c.nom, contenu);
    });
  }

  function afficher(page) {
    var etat = { clients: [], total: 0, recherche: '', seulementDebiteurs: false };
    var liste = el('div');
    var resume = el('p', { class: 'doux' });

    var recherche = el('input', { type: 'search', placeholder: 'Chercher un client...', 'aria-label': 'Chercher un client',
      oninput: function () { etat.recherche = recherche.value; dessiner(); } });
    var filtre = el('input', { type: 'checkbox', onchange: function () { etat.seulementDebiteurs = filtre.checked; dessiner(); } });

    page.appendChild(el('div', { class: 'titre-page' },
      el('h1', {}, 'Clients'),
      el('button', { type: 'button', class: 'bouton plein', onclick: function () { formulaire(null, charger); } }, '＋ Ajouter un client')
    ));
    page.appendChild(el('div', { class: 'carte' },
      el('div', { class: 'barre-outils' }, recherche, el('label', { class: 'coche' }, filtre, 'Seulement ceux qui doivent')),
      resume, liste
    ));

    function ligne(c) {
      return el('li', { class: 'ligne cliquable', tabindex: 0, role: 'button', 'aria-label': 'Voir le détail de ' + c.nom,
        onclick: function () { detail(c.id, charger); },
        onkeydown: function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); detail(c.id, charger); } } },
        el('div', { class: 'infos' }, el('div', { class: 'nom' }, c.nom), el('div', { class: 'detail' }, c.telephone || 'Pas de téléphone')),
        c.solde > 0 ? el('span', { class: 'etiquette attention nombre' }, 'Doit ' + Outils.fcfa(c.solde)) : el('span', { class: 'etiquette succes' }, 'À jour')
      );
    }

    function dessiner() {
      var terme = simplifier(etat.recherche.trim());
      var visibles = etat.clients.filter(function (c) {
        return (!etat.seulementDebiteurs || c.solde > 0) && (terme === '' || simplifier(c.nom).indexOf(terme) !== -1);
      });
      Outils.vider(liste);
      if (etat.clients.length === 0) {
        resume.textContent = '';
        liste.appendChild(el('p', { class: 'vide' }, "Aucun client pour l'instant. Clique sur « Ajouter un client »."));
        return;
      }
      resume.textContent = 'Total des dettes : ' + Outils.fcfa(etat.total) + ' · ' + visibles.length + ' client(s) affiché(s)';
      if (visibles.length === 0) { liste.appendChild(el('p', { class: 'vide' }, 'Aucun client ne correspond.')); return; }
      liste.appendChild(el('ul', { class: 'liste' }, visibles.map(ligne)));
    }

    function charger() {
      return Api.get('/api/clients').then(function (r) {
        if (!r.ok) { Outils.vider(liste); liste.appendChild(el('p', { class: 'vide' }, Outils.texteErreur(r))); return; }
        etat.clients = r.donnees.clients;
        etat.total = r.donnees.total_dettes;
        dessiner();
      });
    }

    liste.appendChild(el('p', { class: 'vide' }, 'Chargement...'));
    charger();
  }

  return { afficher: afficher, formulaire: formulaire, detail: detail };
})();
