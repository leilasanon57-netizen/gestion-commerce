// Tous les échanges avec le serveur passent par ce fichier.
// Le token (la preuve de connexion) est gardé dans le navigateur et envoyé à chaque demande.
var Api = (function () {
  var token = null;
  try { token = localStorage.getItem('token'); } catch (e) { /* stockage indisponible : on continue sans */ }

  var api = {
    // app.js remplace cette fonction : elle est appelée quand le serveur refuse le token.
    surSessionPerdue: function () {},

    aToken: function () { return token !== null; },

    definirToken: function (valeur) {
      token = valeur;
      try {
        if (valeur) { localStorage.setItem('token', valeur); } else { localStorage.removeItem('token'); }
      } catch (e) { /* stockage indisponible */ }
    },

    // Envoie une demande. Renvoie toujours { ok, statut, donnees } et ne plante jamais.
    appeler: function (methode, url, corps) {
      var options = { method: methode, headers: {} };
      if (token) { options.headers.Authorization = 'Bearer ' + token; }
      if (corps !== undefined) {
        options.headers['Content-Type'] = 'application/json';
        options.body = JSON.stringify(corps);
      }
      return fetch(url, options).then(function (reponse) {
        return reponse.json().catch(function () { return {}; }).then(function (donnees) {
          // 401 = le token a expiré ou n'est plus valable. (Sauf à la connexion : là, c'est un mauvais mot de passe.)
          if (reponse.status === 401 && token && url.indexOf('/api/auth/connexion') === -1) {
            api.surSessionPerdue();
          }
          return { ok: reponse.ok, statut: reponse.status, donnees: donnees };
        });
      }).catch(function () {
        return { ok: false, statut: 0, donnees: { erreur: 'Impossible de joindre le serveur. Est-il bien lancé avec npm run dev ?' } };
      });
    },

    get: function (url) { return api.appeler('GET', url); },
    post: function (url, corps) { return api.appeler('POST', url, corps); },
    put: function (url, corps) { return api.appeler('PUT', url, corps); },
    supprimer: function (url) { return api.appeler('DELETE', url); }
  };

  return api;
})();
