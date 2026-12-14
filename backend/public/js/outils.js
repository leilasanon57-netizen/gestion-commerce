// Petits outils utilisés par tous les écrans : créer des éléments, formater, afficher des messages.
var Outils = (function () {
  var formatNombre = new Intl.NumberFormat('fr-FR');

  // Crée un élément HTML.
  // Exemple : el('div', { class: 'carte', onclick: maFonction }, 'texte', unAutreElement)
  // Le texte est toujours ajouté comme du texte (jamais comme du HTML) : c'est ce qui protège
  // l'application si un nom de produit contient des caractères spéciaux comme < ou >.
  function el(balise, proprietes) {
    var noeud = document.createElement(balise);
    var props = proprietes || {};
    Object.keys(props).forEach(function (cle) {
      var valeur = props[cle];
      if (valeur === undefined || valeur === null || valeur === false) return;
      if (cle === 'class') { noeud.className = valeur; }
      else if (cle === 'for') { noeud.htmlFor = valeur; }
      else if (cle.indexOf('on') === 0 && typeof valeur === 'function') { noeud.addEventListener(cle.slice(2), valeur); }
      else if (cle in noeud) { noeud[cle] = valeur; }
      else { noeud.setAttribute(cle, valeur); }
    });
    ajouter(noeud, Array.prototype.slice.call(arguments, 2));
    return noeud;
  }

  function ajouter(parent, enfants) {
    enfants.forEach(function (enfant) {
      if (enfant === undefined || enfant === null || enfant === false) return;
      if (Array.isArray(enfant)) { ajouter(parent, enfant); }
      else if (enfant instanceof Node) { parent.appendChild(enfant); }
      else { parent.appendChild(document.createTextNode(String(enfant))); }
    });
  }

  function vider(noeud) {
    while (noeud.firstChild) { noeud.removeChild(noeud.firstChild); }
  }

  function nombre(n) { return formatNombre.format(n); }
  function fcfa(n) { return formatNombre.format(n) + ' FCFA'; }

  function dateFr(texte) {
    return new Date(texte).toLocaleString('fr-FR', {
      day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit'
    });
  }

  // Petit message en bas de l'écran qui disparaît tout seul. type : 'succes' ou 'erreur'.
  function message(texte, type) {
    var zone = document.getElementById('messages');
    var m = el('div', { class: 'message ' + (type || 'succes'), role: 'status' }, texte);
    zone.appendChild(m);
    setTimeout(function () { if (m.parentNode) { m.parentNode.removeChild(m); } }, type === 'erreur' ? 6000 : 3500);
  }

  // Fenêtre de dialogue partagée par tous les écrans (formulaires, détails).
  var fenetre = {
    ouvrir: function (titre, contenu) {
      var f = document.getElementById('fenetre');
      document.getElementById('fenetre-titre').textContent = titre;
      var corps = document.getElementById('fenetre-corps');
      vider(corps);
      corps.appendChild(contenu);
      if (!f.open) { f.showModal(); }
    },
    fermer: function () {
      var f = document.getElementById('fenetre');
      if (f.open) { f.close(); }
    }
  };

  // Transforme la réponse d'un envoi de formulaire en message d'erreur lisible.
  function texteErreur(reponse) {
    return (reponse && reponse.donnees && reponse.donnees.erreur) || 'Une erreur est survenue.';
  }

  return { el: el, vider: vider, nombre: nombre, fcfa: fcfa, dateFr: dateFr, message: message, fenetre: fenetre, texteErreur: texteErreur };
})();
