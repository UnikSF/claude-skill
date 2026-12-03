// relais-cesi : etat de la session de la page courante. Lecture seule, aucun argument.
(async () => {
  const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim();
  const HOTES = ['moodle.cesi.fr', 'scenari.cesi.fr'];
  const hote = location.hostname;
  const chemin = location.pathname;
  const titre = norm(document.title).slice(0, 120);
  let etat = 'ok';
  let motif = '';
  if (/connect\.xhtml/i.test(chemin) || /^Connexion - D/i.test(titre)) {
    etat = 'expiree';
    motif = 'scenari_connexion';
  } else if (!HOTES.includes(hote)) {
    etat = /(^|\.)ent\.cesi\.fr$|(^|\.)cas\./i.test(hote) ? 'expiree' : 'hors_liste';
    motif = etat === 'expiree' ? 'cas_ent' : 'domaine_non_autorise';
  } else if (hote === 'moodle.cesi.fr' && /^\/login\//.test(chemin)) {
    etat = 'expiree';
    motif = 'moodle_connexion';
  } else if (/notInitiated/i.test(chemin)) {
    etat = 'non_initialisee';
    motif = 'rien_a_lire';
  }
  return { etat, motif, hote, chemin, titre };
})()
