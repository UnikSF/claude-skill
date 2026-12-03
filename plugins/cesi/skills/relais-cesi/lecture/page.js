// relais-cesi : texte rendu de la page courante. Lecture seule.
// Parametre : la ligne qui precede ce code fixe globalThis.RELAIS_ARGS = {"segment":null} (metadonnees seules)
// ou {"segment":N} (N entier de 0 a 999 : metadonnees et segment N du texte, pour l'ecriture de texte.md).
(async () => {
  const norm = (t) => String(t == null ? '' : t).normalize('NFC').replace(/\s+/g, ' ').trim();
  const args = globalThis.RELAIS_ARGS || {};
  delete globalThis.RELAIS_ARGS;
  const segment = Number.isInteger(args.segment) && args.segment >= 0 && args.segment <= 999 ? args.segment : null;
  const TAILLE_SEGMENT = 15000;
  const HOTES = ['moodle.cesi.fr', 'scenari.cesi.fr'];
  const EXT = ['pdf', 'doc', 'docx', 'ppt', 'pptx', 'xls', 'xlsx'];
  const INTERDIT = /player\.xhtml|ltiConnectionId|oauth_|lti_message|launch_presentation/i;
  if (!HOTES.includes(location.hostname)) return { erreur: 'hors_liste' };
  const dormir = (ms) => new Promise((r) => setTimeout(r, ms));

  const SAUTER = ['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'IMG', 'IFRAME'];
  const BLOCS = ['P', 'DIV', 'SECTION', 'ARTICLE', 'UL', 'OL', 'TABLE', 'THEAD', 'TBODY', 'TR', 'PRE', 'BLOCKQUOTE', 'HEADER', 'FOOTER', 'FIGURE', 'DL', 'DT', 'DD', 'FORM'];
  const texteDe = (racine) => {
    let s = '';
    const saut = () => { if (s && !s.endsWith('\n')) s += '\n'; };
    const marche = (n) => {
      if (n.nodeType === 3) { s += String(n.textContent).replace(/\s+/g, ' '); return; }
      if (n.nodeType !== 1) return;
      const tag = String(n.tagName || '').toUpperCase();
      if (SAUTER.includes(tag)) return;
      if (n.getAttribute && (n.getAttribute('hidden') !== null && n.getAttribute('hidden') !== undefined || n.getAttribute('aria-hidden') === 'true')) return;
      const h = /^H([1-6])$/.exec(tag);
      if (h) { saut(); s += '#'.repeat(Number(h[1])) + ' '; }
      else if (tag === 'LI') { saut(); s += '- '; }
      else if (tag === 'BR') { s += '\n'; return; }
      else if (BLOCS.includes(tag)) saut();
      for (const c of n.childNodes) marche(c);
      if (tag === 'TD' || tag === 'TH') s += ' | ';
      else if (h || tag === 'LI' || BLOCS.includes(tag)) saut();
    };
    marche(racine);
    const lignes = s.normalize('NFC').split('\n').map((l) => l.replace(/\s+/g, ' ').trim());
    const sortie = [];
    for (const l of lignes) {
      if (l === '' && (sortie.length === 0 || sortie[sortie.length - 1] === '')) continue;
      sortie.push(l);
    }
    while (sortie.length && sortie[sortie.length - 1] === '') sortie.pop();
    return sortie;
  };

  // documents lisibles : la page, plus les cadres de meme origine (le lecteur y met parfois son contenu)
  const lire = () => {
    const docs = [document];
    for (const f of document.querySelectorAll('iframe')) {
      try { if (f.contentDocument && f.contentDocument.body) docs.push(f.contentDocument); } catch (e) { /* autre origine */ }
    }
    let meilleur = null;
    for (const d of docs) {
      if (!d.body) continue;
      // zone de contenu seulement : le menu de navigation du lecteur fausserait la longueur (seuil de page presque vide)
      const zone = d.querySelector('main') || d.body;
      const l = texteDe(zone);
      const n = l.join('\n').length;
      if (!meilleur || n > meilleur.n) meilleur = { d, l, n };
    }
    return meilleur || { d: document, l: [], n: 0 };
  };

  // le contenu est injecte par script : on attend que la longueur ne bouge plus (6 s au plus)
  let lecture = lire();
  let stable = false;
  let identiques = 0;
  const debut = Date.now();
  while (Date.now() - debut < 6000) {
    await dormir(300);
    const suivante = lire();
    if (suivante.n === lecture.n && suivante.n > 0) identiques++;
    else identiques = 0;
    lecture = suivante;
    if (identiques >= 2) { stable = true; break; }
  }

  const lignes = lecture.l;
  const texteComplet = lignes.join('\n');
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(norm(texteComplet)));
  const empreinte = 'sha256:' + [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

  // segments de lignes entieres, d'environ 15000 caracteres
  const segments = [];
  let courant = [];
  let taille = 0;
  for (const l of lignes) {
    if (taille >= TAILLE_SEGMENT && courant.length) { segments.push(courant); courant = []; taille = 0; }
    courant.push(l);
    taille += l.length + 1;
  }
  if (courant.length || segments.length === 0) segments.push(courant);

  const base = lecture.d === document ? location.href : (lecture.d.location ? lecture.d.location.href : location.href);
  const fichiers = new Map();
  for (const a of lecture.d.querySelectorAll('a[href]')) {
    let u;
    try { u = new URL(a.getAttribute('href'), base); } catch (e) { continue; }
    if (u.origin !== location.origin || !/\/res\//.test(u.pathname)) continue;
    const nom = decodeURIComponent(u.pathname.split('/').pop() || '');
    const ext = (nom.split('.').pop() || '').toLowerCase();
    if (!EXT.includes(ext)) continue;
    u.search = '';
    u.hash = '';
    const url = u.toString();
    if (!INTERDIT.test(url) && !fichiers.has(url)) fichiers.set(url, { url, nom, ext });
  }

  let url = null;
  try {
    const x = new URL(base);
    x.search = '';
    x.hash = '';
    url = INTERDIT.test(x.toString()) ? null : x.toString();
  } catch (e) { /* adresse illisible */ }
  // titre de la page (premier titre de niveau 1) ; le titre du document est celui de toute la publication
  const titre = norm((lignes.find((l) => /^# /.test(l)) || '').replace(/^# /, '') || lecture.d.title || document.title).slice(0, 200);

  const sortie = {
    url,
    titre,
    longueur: norm(texteComplet).length,
    empreinte,
    stable,
    segments: segments.length,
    fichiers: [...fichiers.values()],
  };
  if (segment !== null) {
    sortie.segment = segment;
    sortie.texte = segment < segments.length ? segments[segment].join('\n') : null;
  }
  return sortie;
})()
