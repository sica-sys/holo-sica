/* Réglages de Holo : la mémoire en graphe cliquable, l'historique, l'effacement.
   On demande les données à Python (« souvenirs »), il répond avec REGLAGES.donnees({ questions, notes, conversations }) ;
   effacer = lui envoyer « oublier » avec les identifiants choisis, puis il renvoie ce qui reste. */
const REGLAGES = (() => {
  const $ = i => document.getElementById(i), el = (n, c, t) => { const e = document.createElement(n); if (c) e.className = c; if (t != null) e.textContent = t; return e; };
  const nb = (n, mot) => n + ' ' + mot + (n > 1 ? 's' : ''), quand = q => q.conv === 'courante' ? `Conversation en cours, à ${q.heure}` : `Conversation du ${q.date}, à ${q.heure}`;
  let D = { questions: [], notes: [], conversations: [] }; const agir = d => HUD.vers(d), MAX_POINTS = 250;   // au-delà, le graphe montre les plus récentes (ou celles qu'on cherche)
  const page = nom => {
    onglet = nom;
    document.querySelectorAll('.regl .mode').forEach(b => { const a = b.dataset.page === nom; b.classList.toggle('actif', a); b.setAttribute('aria-selected', a); });
    ['memoire', 'historique', 'effacer'].forEach(p => { $('p-' + p).hidden = p !== nom; });
    if (nom === 'memoire') { taille(); reveiller(.3); } else (nom === 'historique' ? historique : effacer)();
  };

  /* ---------- le graphe ---------- */
  const toile = $('graphe'), x = toile.getContext('2d'), COUL = { sujet: '#49bfca', question: '#cfeff2', note: '#f5c56b' };
  let N = [], L = [], montrees = [], W = 0, H = 0, vue = { x: 0, y: 0, z: 1 }, chaud = 0, boucle = 0, survol = null, choisi = null, filtre = '', pris = null;
  const voisins = n => new Set(L.filter(l => l.a === n || l.b === n).map(l => l.a === n ? l.b : l.a));
  function construire() {
    const vieux = new Map(N.map(n => [n.id, n])), S = new Map(); N = []; L = [];
    const noeud = (id, genre, nom, obj) => { const v = vieux.get(id), a = N.length * 2.4, r = 40 + N.length * 5; const n = { id, genre, nom, obj, liens: 0, x: v ? v.x : Math.cos(a) * r, y: v ? v.y : Math.sin(a) * r, vx: 0, vy: 0 }; N.push(n); return n; };
    const relier = (o, n) => (o.sujets.length ? o.sujets : ['Divers']).forEach(s => { if (!S.has(s)) S.set(s, noeud('s:' + s, 'sujet', s)); const t = S.get(s); L.push({ a: t, b: n }); t.liens++; n.liens++; });
    const f = filtre.toLowerCase(), Q = D.questions; montrees = (Q.length > MAX_POINTS && f ? Q.filter(q => (q.q + ' ' + q.r).toLowerCase().includes(f)) : Q).slice(0, MAX_POINTS);
    montrees.forEach(q => relier(q, noeud('q:' + q.id, 'question', q.q, q)));
    D.notes.forEach(t => relier(t, noeud('n:' + t.id, 'note', t.titre, t)));
    N.forEach(n => { n.r = n.genre === 'sujet' ? 9 + Math.sqrt(n.liens) * 4.2 : n.genre === 'note' ? 7 : 5; });
    choisi = choisi && N.find(n => n.id === choisi.id) || null; survol = null;
  }
  function pousser() {   // chaque point repousse les autres, chaque lien tire : le graphe se range tout seul, puis s'arrête
    for (let i = 0; i < N.length; i++) {
      const a = N[i];
      for (let j = i + 1; j < N.length; j++) {
        const b = N[j]; let dx = a.x - b.x, dy = a.y - b.y, d2 = dx * dx + dy * dy + .1; if (d2 > 90000) continue;
        const f = (a.genre === 'sujet' && b.genre === 'sujet' ? 5200 : 900) * chaud / d2, d = Math.sqrt(d2); dx *= f / d; dy *= f / d;
        const min = a.r + b.r + 12; if (d < min) { const c = (min - d) / d * .25; dx += (a.x - b.x) * c; dy += (a.y - b.y) * c; }
        const t = a.genre === 'sujet' ? a : b, o = t === a ? b : a;   // garde la place du nom, écrit sous chaque sujet
        if (t.genre === 'sujet') { const ex = o.x - t.x, ey = o.y - t.y - t.r - 12, lx = 14 + t.nom.length * 4.6 + o.r, ly = 15 + o.r; if (Math.abs(ex) < lx && Math.abs(ey) < ly) { const c = (ey >= 0 ? ly - ey : -(ly + ey)) * .3, sx = (ex >= 0 ? lx - ex : -(lx + ex)) * .12; if (o === a) { dx += sx; dy += c; } else { dx -= sx; dy -= c; } } }
        a.vx += dx; a.vy += dy; b.vx -= dx; b.vy -= dy;
      }
      a.vx -= a.x * .0045 * chaud; a.vy -= a.y * .0135 * chaud;
    }
    for (const l of L) { const dx = l.b.x - l.a.x, dy = l.b.y - l.a.y, d = Math.hypot(dx, dy) || 1, f = (d - 62 - l.a.r) / d * .07 * chaud; l.a.vx += dx * f * .4; l.a.vy += dy * f * .4; l.b.vx -= dx * f; l.b.vy -= dy * f; }
    for (const n of N) { if (n === pris) { n.vx = n.vy = 0; continue; } n.vx *= .8; n.vy *= .8; n.x += n.vx; n.y += n.vy; }
    chaud *= .985;
  }
  function dessiner() {
    const k = toile.width / W; x.setTransform(k, 0, 0, k, 0, 0); x.clearRect(0, 0, W, H); x.translate(W / 2 + vue.x, H / 2 + vue.y); x.scale(vue.z, vue.z);
    const foyer = survol || choisi, pres = foyer && voisins(foyer), f = filtre.toLowerCase();
    const vif = n => f ? texteDe(n).includes(f) : !foyer || n === foyer || pres.has(n);
    for (const l of L) { const v = f ? vif(l.a) && vif(l.b) : foyer && (l.a === foyer || l.b === foyer); x.globalAlpha = v ? .9 : foyer || f ? .1 : .32; x.strokeStyle = v ? COUL[l.b.genre === 'note' ? 'note' : 'sujet'] : '#3f9aa3'; x.lineWidth = (v ? 1.6 : 1) / vue.z; x.beginPath(); x.moveTo(l.a.x, l.a.y); x.lineTo(l.b.x, l.b.y); x.stroke(); }
    for (const n of N) {
      const v = vif(n); x.globalAlpha = v ? 1 : .16; x.fillStyle = COUL[n.genre];
      if (v && (n === foyer || n.genre === 'sujet')) { const g = x.createRadialGradient(n.x, n.y, n.r * .6, n.x, n.y, n.r * 2.3); g.addColorStop(0, COUL[n.genre] + '66'); g.addColorStop(1, COUL[n.genre] + '00'); x.fillStyle = g; x.beginPath(); x.arc(n.x, n.y, n.r * 2.3, 0, 7); x.fill(); x.fillStyle = COUL[n.genre]; }
      x.beginPath(); x.arc(n.x, n.y, n.r, 0, 7); x.fill();
      if (n === choisi) { x.strokeStyle = '#fff'; x.lineWidth = 2 / vue.z; x.beginPath(); x.arc(n.x, n.y, n.r + 5, 0, 7); x.stroke(); }
    }
    x.textAlign = 'center'; x.lineJoin = 'round';
    for (const n of N) {   // les sujets ont toujours leur nom ; le reste seulement près du point visé, ou en zoomant
      const v = vif(n), nom = n.genre === 'sujet' || n === foyer || (v && (foyer && foyer.genre !== 'sujet' || f)) || vue.z > 1.7; if (!nom || (!v && n.genre !== 'sujet')) continue;
      const t = n.genre === 'sujet' ? 15 : 13; x.globalAlpha = v ? 1 : .25; x.font = `${n.genre === 'sujet' ? 600 : 500} ${t / Math.max(.8, Math.min(vue.z, 1.5))}px Inter,sans-serif`;
      const s = n.nom.length > 34 ? n.nom.slice(0, 33) + '…' : n.nom, y = n.y + n.r + 16; x.strokeStyle = '#051920'; x.lineWidth = 4; x.strokeText(s, n.x, y); x.fillStyle = n.genre === 'note' ? '#f5c56b' : '#e6f7f8'; x.fillText(s, n.x, y);
    }
    x.globalAlpha = 1;
  }
  const texteDe = n => (n.nom + ' ' + (n.obj ? (n.obj.r || n.obj.texte || '') : '')).toLowerCase();
  function tourner() { boucle = 0; if ($('reglages').hidden || $('p-memoire').hidden) return; if (chaud > .02) { pousser(); } dessiner(); if (chaud > .02) boucle = requestAnimationFrame(tourner); }
  function reveiller(c) { chaud = Math.max(chaud, c || 0); if (!boucle) boucle = requestAnimationFrame(tourner); }
  function taille() { W = toile.clientWidth; H = toile.clientHeight; const k = devicePixelRatio || 1; toile.width = W * k; toile.height = H * k; reveiller(0); }
  function toutVoir() { if (!N.length) return; const X = N.map(n => n.x), Y = N.map(n => n.y), a = Math.min(...X) - 60, b = Math.max(...X) + 60, c = Math.min(...Y) - 40, d = Math.max(...Y) + 40; vue.z = Math.min(1.5, W / (b - a), (H - 70) / (d - c)); vue.x = -(a + b) / 2 * vue.z; vue.y = -(c + d) / 2 * vue.z + 26; reveiller(0); }
  const ou = e => { const b = toile.getBoundingClientRect(), k = W / b.width; return { px: (e.clientX - b.left) * k, py: (e.clientY - b.top) * k }; };
  const sous = p => { const mx = (p.px - W / 2 - vue.x) / vue.z, my = (p.py - H / 2 - vue.y) / vue.z; let m = null, dm = 1e9; for (const n of N) { const d = Math.hypot(n.x - mx, n.y - my) - n.r; if (d < 9 / vue.z && d < dm) { m = n; dm = d; } } return m; };
  let depart = null;
  toile.onpointerdown = e => { const p = ou(e); pris = sous(p); depart = { ...p, vx: vue.x, vy: vue.y, bouge: false }; try { toile.setPointerCapture(e.pointerId); } catch (_) {} };
  toile.onpointermove = e => {
    const p = ou(e);
    if (!depart) { const n = sous(p); if (n !== survol) { survol = n; toile.classList.toggle('main', !!n); reveiller(0); } return; }
    if (Math.hypot(p.px - depart.px, p.py - depart.py) > 4) depart.bouge = true; if (!depart.bouge) return; toile.classList.add('tire');
    if (pris) { pris.x = (p.px - W / 2 - vue.x) / vue.z; pris.y = (p.py - H / 2 - vue.y) / vue.z; reveiller(.25); } else { vue.x = depart.vx + p.px - depart.px; vue.y = depart.vy + p.py - depart.py; reveiller(0); }
  };
  toile.onpointerup = toile.onpointercancel = () => { if (depart && !depart.bouge) choisir(pris); depart = pris = null; toile.classList.remove('tire'); };
  toile.onpointerleave = () => { if (!depart && survol) { survol = null; reveiller(0); } };
  const zoomer = (f, px = W / 2, py = H / 2) => { const z = Math.max(.35, Math.min(3, vue.z * f)), k = z / vue.z; vue.x = (px - W / 2) * (1 - k) + vue.x * k; vue.y = (py - H / 2) * (1 - k) + vue.y * k; vue.z = z; reveiller(0); };
  toile.onwheel = e => { e.preventDefault(); const p = ou(e); zoomer(e.deltaY < 0 ? 1.13 : 1 / 1.13, p.px, p.py); };
  $('z-plus').onclick = () => zoomer(1.3); $('z-moins').onclick = () => zoomer(1 / 1.3); $('z-tout').onclick = toutVoir;
  $('g-cherche').oninput = e => { filtre = e.target.value.trim(); if (D.questions.length > MAX_POINTS) { construire(); reveiller(.6); } else reveiller(0); };

  /* ---------- la fiche à droite ---------- */
  function choisir(n) { choisi = n; fiche(); reveiller(0); }
  function boutonOublier(texte, faire) {   // deux clics : le premier demande confirmation
    const b = el('button', 'danger', texte); let sur = false; b.onclick = () => { if (sur) { faire(); return; } sur = true; b.textContent = 'SÛR ? CLIQUE ENCORE'; setTimeout(() => { sur = false; b.textContent = texte; }, 4000); }; return b;
  }
  function liensVers(liste) { const d = el('div', 'g-liens'); liste.forEach(n => { const b = el('button', '', n.nom); b.style.setProperty('--c', COUL[n.genre]); b.onclick = () => choisir(n); d.append(b); }); return d; }
  function jauges() {   // place prise par la mémoire de Holo et par les notes de Hermes
    const d = el('div', 'g-place'), P = D.place, dire = p => p > 0 && p < 1 ? 'moins de 1 %' : Math.round(p) + ' %';
    const une = (nom, p, detail) => { const j = el('div', 'g-jauge' + (p >= 80 ? ' plein' : '')), t = el('div'), b = el('i'), r = el('i'); t.append(el('b', '', nom), el('b', '', dire(p))); r.style.width = Math.max(p > 0 ? 1.5 : 0, Math.min(100, p)) + '%'; b.append(r); j.append(t, b, el('small', '', detail)); d.append(j); };
    une('Mémoire de Holo', P.holo, `${nb(D.conversations.length, 'conversation')} sur ${P.max} possibles`);
    const max = Math.max(...P.detail.map(x => x.p)); une('Notes de Hermes', P.hermes, P.detail.map(x => `${x.nom} ${x.p} %`).join(', ') + (max >= 80 ? '. Bientôt plein : efface une note' : ''));
    return d;
  }
  function fiche() {
    const f = $('g-fiche'); f.replaceChildren(); f.scrollTop = 0; const n = choisi;
    if (!n) {
      f.append(el('h3', '', 'Ce que Holo a retenu'), el('p', '', `${nb(D.questions.length, 'question')} et ${nb(D.notes.length, 'note')}, rangées par sujet.` + (D.questions.length > MAX_POINTS ? ` Le graphe montre les ${MAX_POINTS} plus récentes : cherche un mot pour trouver les autres.` : '')), el('p', '', 'Clique sur un point pour lire ce qu’il contient. Tire dessus pour le déplacer, tourne la molette pour zoomer.'), el('div', 'quoi', 'Les plus gros sujets'));
      if (D.place) f.insertBefore(jauges(), f.lastChild);
      f.append(liensVers(N.filter(n => n.genre === 'sujet').sort((a, b) => b.liens - a.liens).slice(0, 6))); return;
    }
    const v = [...voisins(n)];
    if (n.genre === 'sujet') { f.append(el('h3', '', n.nom), el('div', 'quoi', `${v.length} élément${v.length > 1 ? 's' : ''} sur ce sujet`), liensVers(v)); return; }
    const act = el('div', 'g-act'), o = n.obj;
    if (n.genre === 'question') {
      f.append(el('h3', '', o.q), el('div', 'quoi', quand(o)), el('p', 'rep', o.r), el('div', 'quoi', 'Sujets'), liensVers(v));
      const r = el('button', '', 'REPRENDRE'); r.onclick = () => { fermer(); if (o.conv !== 'courante') agir({ type: 'reprendre', id: o.conv }); }; act.append(r);
      act.append(boutonOublier('OUBLIER', () => oublier({ questions: [o.id] })));
    } else {
      f.append(el('h3', '', o.titre), el('div', 'quoi', 'Note écrite par Hermes, relue avant chaque réponse'), el('p', 'rep', o.texte), el('div', 'quoi', 'Sujets'), liensVers(v));
      act.append(boutonOublier('OUBLIER', () => oublier({ notes: [o.id] })));
    }
    f.append(act);
  }
  function oublier(ids) { choisi = null; coches.clear(); agir({ type: 'oublier', ...ids }); }

  /* ---------- historique et effacement ---------- */
  function historique() {
    const p = $('p-historique'), l = D.conversations.filter(c => c.id !== 'courante'); p.replaceChildren();
    if (!l.length) { p.append(el('p', 'intro', 'Pas encore d’ancienne conversation. Le + en haut range ici celle en cours.')); return; }
    p.append(el('p', 'intro', 'Clique sur une conversation pour la reprendre où tu l’avais laissée.'));
    l.forEach(c => { const b = el('button', 'h-choix'); b.append(el('b', '', c.titre), el('span', '', `${nb(c.n, 'message')}, ${c.date}`)); b.onclick = () => { fermer(); agir({ type: 'reprendre', id: c.id }); }; p.append(b); });
  }

  /* effacer à la carte : on coche ce qu'on veut oublier (une question, une note, une conversation entière), rien ne part sans confirmation */
  const coches = new Set(), ouverts = new Set(); let sur = false;   // coches = « q:… » et « n:… »
  function case_(texte, detail, cles, cl) {
    const l = el('label', 'coche ' + (cl || '')), c = el('input'), n = cles.filter(k => coches.has(k)).length; c.type = 'checkbox'; c.checked = n > 0 && n === cles.length; c.indeterminate = n > 0 && n < cles.length; c.disabled = !cles.length;
    c.onchange = () => { cles.forEach(k => c.checked ? coches.add(k) : coches.delete(k)); sur = false; effacer(); }; l.append(c, el('span', '', texte)); if (detail) l.append(el('small', '', detail)); return l;
  }
  function effacer() {
    const p = $('p-effacer'), haut = p.querySelector('.e-liste') ? p.querySelector('.e-liste').scrollTop : 0, l = el('div', 'e-liste'), pied = el('div', 'e-pied'); p.replaceChildren(l, pied);
    const cq = D.questions.map(q => 'q:' + q.id), cn = D.notes.map(n => 'n:' + n.id), tout = [...cq, ...cn];
    [...coches].forEach(k => { if (!tout.includes(k)) coches.delete(k); });
    if (!tout.length) { l.append(el('p', 'intro', 'La mémoire est vide.')); pied.remove(); return; }
    l.append(el('p', 'intro', 'Coche seulement ce que tu veux oublier. Le reste ne bouge pas.'));
    if (D.notes.length) { l.append(case_('Notes de Hermes', nb(D.notes.length, 'note') + (D.place ? `, ${D.place.hermes} % de la place` : ''), cn, 'groupe')); D.notes.forEach(n => l.append(case_(n.texte, '', ['n:' + n.id], 'dedans note'))); }
    D.conversations.forEach(c => {
      const qs = D.questions.filter(q => q.conv === c.id), g = el('div', 'e-conv'), f = el('button', 'nu fleche'), o = ouverts.has(c.id); f.setAttribute('aria-expanded', o); f.setAttribute('aria-label', 'Voir les questions');
      f.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 6l6 6-6 6"/></svg>'; f.onclick = () => { o ? ouverts.delete(c.id) : ouverts.add(c.id); effacer(); };
      g.append(case_(c.titre, `${c.id === 'courante' ? 'en cours' : c.date}, ${nb(qs.length, 'question')}`, qs.map(q => 'q:' + q.id), 'groupe'), f); l.append(g);
      if (o) qs.forEach(q => l.append(case_(q.q, q.heure, ['q:' + q.id], 'dedans')));
    });
    const n = coches.size, phrase = el('span', '', sur ? 'Tu es sûr ? On ne peut pas revenir en arrière.' : n ? nb(n, 'élément') + (n > 1 ? ' cochés' : ' coché') : 'Rien de coché'); pied.classList.toggle('sur', sur);
    const a = el('button', '', sur ? 'ANNULER' : n === tout.length ? 'TOUT DÉCOCHER' : 'TOUT COCHER'), b = el('button', 'danger' + (sur ? ' plein' : ''), sur ? 'OUI, EFFACER' : 'EFFACER' + (n ? ` (${n})` : '')); b.disabled = !n;
    a.onclick = () => { if (sur) sur = false; else if (n === tout.length) coches.clear(); else tout.forEach(k => coches.add(k)); effacer(); };
    b.onclick = () => { if (!sur) { sur = true; effacer(); return; } sur = false; const g = x => [...coches].filter(k => k.startsWith(x)).map(k => k.slice(2)); oublier({ questions: g('q:'), notes: g('n:') }); };
    pied.append(phrase, a, b); l.scrollTop = haut;
  }

  let onglet = 'memoire', attendu = false;
  function ouvrir() { attendu = true; agir({ type: 'souvenirs' }); }   // la fenêtre s'ouvre quand Python a répondu
  function donnees(d) {
    D = d; const etait = !$('reglages').hidden; if (!attendu && !etait) return; attendu = false;
    $('reglages').hidden = false; cadencer(); if (!etait) { choisi = null; sur = false; coches.clear(); filtre = $('g-cherche').value = ''; onglet = 'memoire'; }
    construire(); fiche(); page(onglet); if (etait) { if (onglet === 'memoire') reveiller(.5); return; }
    chaud = 1.4; for (let i = 0; i < 320; i++) pousser(); toutVoir();
  }
  const cadencer = () => HUD.afficherEtat();   // l'hologramme, caché derrière, se dessine moins souvent
  function fermer() { $('reglages').hidden = true; $('n-reglages').blur(); cadencer(); }
  document.querySelectorAll('.regl .mode').forEach(b => { b.onclick = () => page(b.dataset.page); });
  $('n-reglages').onclick = () => ouvrir(); $('r-fermer').onclick = fermer;
  $('reglages').onclick = e => { if (e.target === $('reglages')) fermer(); };
  addEventListener('resize', () => { if (!$('reglages').hidden) taille(); });
  return { donnees, ouvrir, fermer, choisir: id => choisir(N.find(n => n.id === id)) };
})();
