// Point de départ de l'interface : connexion, navigation entre les écrans, déconnexion.
var App = (function () {
  var el = Outils.el;
  var ecrans = {
    accueil: { titre: 'Accueil', afficher: Accueil.afficher },
    vendre: { titre: 'Vendre', afficher: Vendre.afficher },
    produits: { titre: 'Produits', afficher: Produits.afficher },
    clients: { titre: 'Clients', afficher: Clients.afficher }
  };

  var app = { utilisateur: null };

  function montrerConnexion() {
    document.getElementById('application').hidden = true;
    document.getElementById('ecran-connexion').hidden = false;
    document.title = 'Gestion Commerce';
  }

  function montrerApplication(utilisateur) {
    app.utilisateur = utilisateur;
    document.getElementById('nom-utilisateur').textContent = utilisateur.nom;
    document.getElementById('ecran-connexion').hidden = true;
    document.getElementById('application').hidden = false;
    afficherEcran();
  }

  function deconnecter() {
    Api.definirToken(null);
    app.utilisateur = null;
    Outils.fenetre.fermer();
    history.replaceState(null, '', location.pathname);
    montrerConnexion();
  }

  // ---------- Navigation ----------
  function afficherEcran() {
    var nom = location.hash.replace('#/', '');
    if (!ecrans[nom]) { nom = 'accueil'; }
    Array.prototype.forEach.call(document.querySelectorAll('#menu a'), function (lien) {
      var actif = lien.getAttribute('data-page') === nom;
      lien.classList.toggle('actif', actif);
      if (actif) { lien.setAttribute('aria-current', 'page'); } else { lien.removeAttribute('aria-current'); }
    });
    document.title = ecrans[nom].titre + ' · Gestion Commerce';
    // Chaque écran reçoit un conteneur neuf : une réponse tardive d'un écran quitté n'affiche rien.
    var page = el('div');
    var contenu = document.getElementById('contenu');
    Outils.vider(contenu);
    contenu.appendChild(page);
    window.scrollTo(0, 0);
    ecrans[nom].afficher(page);
  }

  // ---------- Connexion et inscription ----------
  function choisirOnglet(connexion) {
    document.getElementById('onglet-connexion').classList.toggle('actif', connexion);
    document.getElementById('onglet-inscription').classList.toggle('actif', !connexion);
    document.getElementById('form-connexion').hidden = !connexion;
    document.getElementById('form-inscription').hidden = connexion;
    document.getElementById('erreur-connexion').textContent = '';
  }

  function envoyerAuth(form, url, corps) {
    var erreur = document.getElementById('erreur-connexion');
    var bouton = form.querySelector('button[type="submit"]');
    erreur.textContent = '';
    bouton.disabled = true;
    Api.post(url, corps).then(function (r) {
      bouton.disabled = false;
      if (!r.ok) { erreur.textContent = Outils.texteErreur(r); return; }
      Api.definirToken(r.donnees.token);
      form.reset();
      location.hash = '#/accueil';
      montrerApplication(r.donnees.utilisateur);
    });
  }

  document.getElementById('onglet-connexion').addEventListener('click', function () { choisirOnglet(true); });
  document.getElementById('onglet-inscription').addEventListener('click', function () { choisirOnglet(false); });

  document.getElementById('form-connexion').addEventListener('submit', function (e) {
    e.preventDefault();
    envoyerAuth(e.target, '/api/auth/connexion', {
      email: document.getElementById('c-email').value,
      mot_de_passe: document.getElementById('c-mdp').value
    });
  });
  document.getElementById('form-inscription').addEventListener('submit', function (e) {
    e.preventDefault();
    envoyerAuth(e.target, '/api/auth/inscription', {
      nom: document.getElementById('i-nom').value,
      email: document.getElementById('i-email').value,
      mot_de_passe: document.getElementById('i-mdp').value
    });
  });

  document.getElementById('btn-deconnexion').addEventListener('click', deconnecter);
  window.addEventListener('hashchange', function () { if (app.utilisateur) { afficherEcran(); } });

  // Fenêtre partagée : bouton fermer, et clic sur le fond.
  document.getElementById('fenetre-fermer').addEventListener('click', Outils.fenetre.fermer);
  document.getElementById('fenetre').addEventListener('click', function (e) {
    if (e.target === e.currentTarget) { Outils.fenetre.fermer(); }
  });

  // Le serveur a refusé le token (expiré) : retour à l'écran de connexion.
  Api.surSessionPerdue = function () {
    if (app.utilisateur) {
      deconnecter();
      Outils.message('Ta session a expiré. Reconnecte-toi.', 'erreur');
    }
  };

  // ---------- Démarrage ----------
  if (Api.aToken()) {
    Api.get('/api/auth/moi').then(function (r) {
      if (r.ok) { montrerApplication(r.donnees.utilisateur); }
      else { Api.definirToken(null); montrerConnexion(); }
    });
  } else {
    montrerConnexion();
  }

  return app;
})();
