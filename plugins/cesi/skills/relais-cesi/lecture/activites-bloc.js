// relais-cesi : activites d'un cours de bloc. Lecture seule, aucun argument.
// Seuls les types lti, resource, folder, page et url sont releves. Les autres types
// (devoirs, forums, wikis, etc.) sont comptes, sans titre ni lien.
(async () => {
  const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim();
  if (location.hostname !== 'moodle.cesi.fr') return { erreur: 'hors_moodle' };
  const GARDES = ['lti', 'resource', 'folder', 'page', 'url'];
  const cours = parseInt(new URL(location.href).searchParams.get('id'), 10);
  const activites = [];
  const ignores = {};
  const vus = new Set();
  let blocs = 0;
  for (const li of document.querySelectorAll('li.activity')) {
    blocs++;
    const m = /modtype_([a-z0-9_]+)/.exec(String(li.className || ''));
    const type = m ? m[1] : 'inconnu';
    const mid = /^module-(\d+)$/.exec(String(li.id || ''));
    if (!mid || vus.has(mid[1])) continue;
    vus.add(mid[1]);
    if (!GARDES.includes(type)) {
      if (type !== 'label') ignores[type] = (ignores[type] || 0) + 1;
      continue;
    }
    const module = parseInt(mid[1], 10);
    let titre = '';
    const nom = li.querySelector('.instancename');
    if (nom) {
      const copie = nom.cloneNode(true);
      for (const x of copie.querySelectorAll('.accesshide')) x.remove();
      titre = norm(copie.textContent).slice(0, 160);
    }
    const sec = li.closest('li.section');
    const section = sec ? norm(sec.getAttribute('data-sectionname') || sec.getAttribute('aria-label')).slice(0, 120) : '';
    const act = { module, type, titre, section };
    if (type === 'lti') act.lancement = '/mod/lti/launch.php?id=' + module + '&triggerview=0';
    if (type === 'url') act.suivi = false;
    activites.push(act);
  }
  return { cours: Number.isInteger(cours) ? cours : null, activites, ignores, diag: { elements_activite: blocs } };
})()
