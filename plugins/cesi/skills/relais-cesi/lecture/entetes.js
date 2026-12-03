// relais-cesi : en-tetes (HEAD) des fichiers de res/ lies par la page courante.
// Lecture seule, aucun argument : les adresses viennent des liens de la page, jamais de l'agent.
(async () => {
  const EXT = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'];
  const HOTES = ['moodle.cesi.fr', 'scenari.cesi.fr'];
  const INTERDIT = /player\.xhtml|ltiConnectionId|oauth_|lti_message|launch_presentation/i;
  if (!HOTES.includes(location.hostname)) return { erreur: 'hors_liste' };
  const docs = [document];
  for (const f of document.querySelectorAll('iframe')) {
    try { if (f.contentDocument) docs.push(f.contentDocument); } catch (e) { /* autre origine */ }
  }
  const cibles = new Map();
  for (const d of docs) {
    for (const a of d.querySelectorAll('a[href]')) {
      let u;
      try { u = new URL(a.getAttribute('href'), d === document ? location.href : (d.location ? d.location.href : location.href)); } catch (e) { continue; }
      if (u.origin !== location.origin || !/\/res\//.test(u.pathname)) continue;
      const nom = decodeURIComponent(u.pathname.split('/').pop() || '');
      const ext = (nom.split('.').pop() || '').toLowerCase();
      if (!EXT.includes(ext)) continue;
      u.search = '';
      u.hash = '';
      const url = u.toString();
      if (!INTERDIT.test(url) && !cibles.has(url)) cibles.set(url, { url, nom, ext });
    }
  }
  const liste = [...cibles.values()].slice(0, 20);
  const fin = Date.now() + 8000;
  const fichiers = [];
  let session_expiree = false;
  for (const c of liste) {
    const f = { url: c.url, nom: c.nom, ext: c.ext, etag: null, taille: null, modifie: null };
    if (Date.now() > fin) { f.erreur = 'delai'; fichiers.push(f); continue; }
    try {
      const r = await fetch(c.url, { method: 'HEAD', credentials: 'same-origin', redirect: 'follow' });
      if (/connect\.xhtml/i.test(r.url) || new URL(r.url).origin !== location.origin) { session_expiree = true; f.erreur = 'redirige'; }
      else if (!r.ok) f.erreur = 'http_' + r.status;
      else {
        f.etag = r.headers.get('etag') || null;
        const n = parseInt(r.headers.get('content-length'), 10);
        f.taille = Number.isInteger(n) ? n : null;
        const lm = r.headers.get('last-modified');
        const t = lm ? new Date(lm) : null;
        f.modifie = t && !isNaN(t.getTime()) ? t.toISOString() : null;
      }
    } catch (e) { f.erreur = 'reseau'; }
    fichiers.push(f);
  }
  return { fichiers, session_expiree, diag: { trouves: cibles.size, lus: fichiers.length } };
})()
