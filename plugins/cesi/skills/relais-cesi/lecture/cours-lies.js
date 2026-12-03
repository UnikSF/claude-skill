// relais-cesi : cours Moodle lies depuis la page d'un cours (6183). Lecture seule, aucun argument.
(async () => {
  const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim();
  if (location.hostname !== 'moodle.cesi.fr') return { erreur: 'hors_moodle' };
  const racine = new URL(location.href).searchParams.get('id');
  const vus = new Map();
  let externes = 0;
  let liens = 0;
  // seulement le contenu du cours : le menu de navigation liste d'autres cours de l'utilisateur
  const zone = document.querySelector('.course-content');
  if (!zone) return { erreur: 'contenu_introuvable' };
  for (const a of zone.querySelectorAll('a[href]')) {
    liens++;
    let u;
    try { u = new URL(a.getAttribute('href'), location.href); } catch (e) { continue; }
    if (u.hostname !== 'moodle.cesi.fr') {
      if (u.protocol === 'http:' || u.protocol === 'https:') externes++;
      continue;
    }
    if (u.pathname !== '/course/view.php') continue;
    const id = parseInt(u.searchParams.get('id'), 10);
    if (!Number.isInteger(id) || String(id) === racine) continue;
    const titre = norm(a.textContent).slice(0, 160);
    if (!vus.has(id) || (!vus.get(id).titre && titre)) vus.set(id, { id, titre });
  }
  // le texte du lien est souvent generique (« Acceder au bloc de formation ») : titre reel lu par GET de meme origine
  const debut = Date.now();
  for (const c of vus.values()) {
    if (Date.now() - debut > 7000) break;
    try {
      const chemin = '/course/view.php?id=' + c.id;
      const r = await fetch(chemin, { credentials: 'include' });
      const m = /<title>([^<]*)<\/title>/i.exec(await r.text());
      const t = m ? norm(m[1].replace(/&amp;/g, '&').replace(/&#039;/g, "'").replace(/^Cours\s*:\s*/i, '').replace(/\s*\|\s*Moodle CESI\s*$/i, '')) : '';
      if (t) c.titre = t.slice(0, 160);
    } catch (e) { /* titre du lien garde */ }
  }
  const classer = (titre) => {
    if (/scolarit|r[eè]glement|livret|administratifs/i.test(titre)) return 'scolarite';
    if (/session\s+locale|locale/i.test(titre)) return 'session_locale';
    if (/bloc|FISA INFO/i.test(titre)) return 'bloc';
    return 'autre';
  };
  const cours = [...vus.values()]
    .sort((x, y) => x.id - y.id)
    .map((c) => ({ id: c.id, titre: c.titre, classe: classer(c.titre), retenu: false }));
  return { cours_racine: racine ? parseInt(racine, 10) : null, cours, diag: { liens, externes_non_suivis: externes } };
})()
