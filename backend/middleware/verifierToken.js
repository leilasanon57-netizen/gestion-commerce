const jwt = require('jsonwebtoken');

// Protège une route : refuse la demande si l'utilisateur n'est pas connecté.
// Le navigateur doit envoyer l'en-tête :  Authorization: Bearer <token>
module.exports = function verifierToken(req, res, next) {
  const entete = req.headers.authorization || '';
  const [type, token] = entete.split(' ');

  if (type !== 'Bearer' || !token) {
    return res.status(401).json({ erreur: 'Connexion requise.' });
  }

  try {
    const donnees = jwt.verify(token, process.env.JWT_SECRET);
    // Les routes suivantes savent maintenant qui fait la demande.
    req.utilisateur = { id: donnees.id, nom: donnees.nom };
    next();
  } catch (erreur) {
    return res.status(401).json({ erreur: 'Session expirée ou invalide. Reconnecte-toi.' });
  }
};
