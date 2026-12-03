// relais-cesi : pages de la publication affichee (page rendue du lecteur ou d'une page Opale).
// Lecture seule, aucun argument. L'URL du lecteur n'est jamais renvoyee.
(async () => {
  const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim();
  const INTERDIT = /player\.xhtml|ltiConnectionId|oauth_|lti_message|launch_presentation/i;
  if (location.hostname !== 'scenari.cesi.fr') return { erreur: 'hors_scenari' };
  if (/notInitiated/i.test(location.pathname)) return { etat: 'non_initialisee', pages: [] };
  const propre = (u) => {
    try {
      const x = new URL(u, location.href);
      if (x.hostname !== 'scenari.cesi.fr') return null;
      x.search = '';
      x.hash = '';
      const s = x.toString();
      return INTERDIT.test(s) ? null : s;
    } catch (e) { return null; }
  };
  const docs = [document];
  let cadres = 0;
  let cadresLus = 0;
  for (const f of document.querySelectorAll('iframe')) {
    cadres++;
    try { if (f.contentDocument) { docs.push(f.contentDocument); cadresLus++; } } catch (e) { /* autre origine */ }
  }
  // dossier de la publication : celui de la page, ou celui du cadre quand on est sur le lecteur
  let dossier = null;
  const dossierDe = (u) => { const p = propre(u); return p ? p.slice(0, p.lastIndexOf('/') + 1) : null; };
  if (/\/scenari\/cas\//.test(location.pathname)) dossier = dossierDe(location.href);
  if (!dossier) {
    for (const f of document.querySelectorAll('iframe')) {
      const s = f.getAttribute('src') || '';
      if (/\/scenari\/cas\//.test(s)) { dossier = dossierDe(s); if (dossier) break; }
    }
  }
  if (!dossier) return { etat: 'publication_introuvable', pages: [], diag: { cadres, cadres_lus: cadresLus } };
  const pages = new Map();
  let liens = 0;
  for (const d of docs) {
    for (const a of d.querySelectorAll('a[href]')) {
      liens++;
      const base = d === document ? location.href : (d.location ? d.location.href : location.href);
      let u;
      try { u = new URL(a.getAttribute('href'), base); } catch (e) { continue; }
      const p = propre(u.toString());
      if (!p || !p.startsWith(dossier) || !/\.html$/i.test(p) || p.slice(dossier.length).startsWith('res/')) continue;
      const titre = norm(a.textContent || a.getAttribute('title')).slice(0, 200);
      if (!pages.has(p) || (!pages.get(p).titre && titre)) pages.set(p, { url: p, titre });
    }
  }
  if (!pages.has(dossier + 'index.html')) pages.set(dossier + 'index.html', { url: dossier + 'index.html', titre: '' });
  return {
    etat: 'ok',
    url: dossier,
    pages: [...pages.values()].sort((a, b) => (a.url < b.url ? -1 : 1)),
    diag: { liens, cadres, cadres_lus: cadresLus },
  };
})()
