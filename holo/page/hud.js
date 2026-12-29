/* Interface de Holo : journal, écriture, modèle, activité, voix (la bouche suit le volume), actions rapides.
   Parle à assistant.py par window.webkit.messageHandlers.hud ; assistant.py répond par HUD.recevoir(). */
{
  /* personnalités : ton des IA (côté Python) + expression du visage au repos */
  const PERSOS = [
    { id: 'calme', nom: 'Calme', ico: '◯', desc: 'Posé, phrases courtes.', sourire: 0.1, sourcils: 0 },
    { id: 'prof', nom: 'Prof', ico: '✎', desc: 'Explique pas à pas et te pose une question à la fin.', sourire: 0.15, sourcils: 0.35 },
    { id: 'copain', nom: 'Copain', ico: '☺', desc: 'Détendu, encourageant, petites blagues.', sourire: 0.75, sourcils: 0.2 },
    { id: 'coach', nom: 'Coach', ico: '▲', desc: 'Direct et motivant, propose un plan et un Pomodoro.', sourire: 0.3, sourcils: -0.45 },
    { id: 'taquin', nom: 'Taquin', ico: '✦', desc: 'Un peu moqueur, toujours gentil.', sourire: 0.5, sourcils: 0.7 },
  ];
  let persoBase = PERSOS[0];
  const $ = id => document.getElementById(id);
  const vers = d => { try { window.webkit.messageHandlers.hud.postMessage(JSON.stringify(d)); } catch (e) { console.log('→', d); } };
  const heure = () => new Date().toTimeString().slice(0, 8);
  const ETATS = { ecoute: ['À L’ÉCOUTE', '#49bfca'], reflechit: ['RÉFLÉCHIT', '#f5c56b'], parle: ['PARLE', '#ff8a4c'] };
  let micro = -1;   // niveau du micro pendant la dictée (-1 = micro coupé)
  let cerveau = 'hermes', qui = 'HERMES', voix = true, etat = 'ecoute', enCours = null, gesteFait = false, sysLignes = [];

  /* ---------- état visible ---------- */
  // émotion lue dans la réponse (mots simples), montrée quelques secondes par le visage
  function emotionDe(t) {
    const d = (t || '').slice(0, 220);
    if (/\b(désolée?|dommage|malheureusement|hélas)\b/i.test(d)) return 'tristesse';
    if (/\b(oh|waouh|wow|incroyable|étonnant|surprenant)\b/i.test(d)) return 'surprise';
    if (/\b(attention|danger|prudence|méfie)/i.test(d)) return 'peur';
    if (/\b(beurk|berk)\b/i.test(d)) return 'degout';
    if (/\b(bravo|génial|super|parfait|félicitations|excellent|bien joué)\b/i.test(d)) return 'joie';
    if (persoBase.id === 'taquin' && /[!?]/.test(d)) return 'malice';
    return null;
  }
  function changerEtat(e) {
    etat = e; VISAGE.etat = e; reveil();
    afficherEtat();
    VISAGE.sourcils = e === 'reflechit' ? -0.7 : persoBase.sourcils;
    if (e === 'reflechit' && !finRecue) VISAGE.montrer('reflexion', 0); else if (VISAGE.emotion === EMOTIONS.reflexion) VISAGE.montrer('neutre', 1);
  }
  function sys(t) {
    sysLignes.push('SYS ' + heure().slice(0, 5) + ' · ' + t); sysLignes = sysLignes.slice(-3);
    $('sys').innerHTML = ''; sysLignes.forEach(l => { const d = document.createElement('div'); d.textContent = l; $('sys').appendChild(d); });
  }
  const nomQui = () => qui;

  /* ---------- mode veille : après 2 minutes sans rien, le visage se défait en particules ---------- */
  const VEILLE_MS = 2 * 60 * 1000;
  let derniere = performance.now(), endormi = false;
  function reveil() {
    derniere = performance.now();
    if (!endormi) return;
    endormi = false; VISAGE.veille = 0; afficherEtat();
  }
  function afficherEtat() {
    const prepare = etat === 'reflechit' && finRecue && voixAttendue;   // le texte est là, la voix se fabrique
    const [nom, coul] = endormi ? ['EN VEILLE', '#4f8a90'] : prepare ? ['PRÉPARE LA VOIX…', ETATS.reflechit[1]] : ETATS[etat];
    VISAGE.cadence = !$('reglages').hidden ? 250 : prepare ? 95 : etat === 'ecoute' ? 45 : 0; document.body.classList.toggle('prepare', prepare); document.body.classList.toggle('attend', etat === 'ecoute');   // dessin plus léger quand il attend ou prépare la voix : le processeur sert à la voix
    document.documentElement.style.setProperty('--etat', coul);
    $('etiquette').textContent = nom; $('etat-bas').textContent = '[ ' + nom + ' ]';
    const pense = !endormi && etat === 'reflechit';
    $('pastille').classList.toggle('pense', pense); document.body.classList.toggle('holo-pense', pense);
    if (pense && !miniTourne) { miniTourne = true; requestAnimationFrame(miniPlanete); }
  }
  // la petite planète (logo de Holo) qui tourne dans la pastille pendant la réflexion
  let miniTourne = false, miniVue = 0;
  function miniPlanete(t) {
    const c = $('mini-planete'), g = c.getContext('2d'), N = 90, R = 24;
    if (!$('pastille').classList.contains('pense')) { miniTourne = false; return; }
    if (VISAGE.cadence && t - miniVue < VISAGE.cadence) { requestAnimationFrame(miniPlanete); return; } miniVue = t;
    const coul = getComputedStyle(document.documentElement).getPropertyValue('--etat').trim() || '#49bfca';
    g.clearRect(0, 0, 56, 56); g.fillStyle = coul;
    const rot = t * 0.0012, inc = 0.38;
    for (let i = 0; i < N; i++) {
      const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996 + rot;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y2 = y * Math.cos(inc) - z * Math.sin(inc), z2 = y * Math.sin(inc) + z * Math.cos(inc);
      const d = (z2 + 1) / 2; g.globalAlpha = 0.2 + 0.8 * d;
      g.beginPath(); g.arc(28 + x * R, 28 - y2 * R, 0.8 + d * 1.6, 0, 7); g.fill();
    }
    g.globalAlpha = 1; requestAnimationFrame(miniPlanete);
  }
  // mode compact : le logo planète en haut à gauche, toujours jaune ; il tourne plus vite quand Holo réfléchit
  let logoTourne = false, logoAngle = 0, logoAvant = 0;
  function logoCompact(t) {
    if (!document.body.classList.contains('compact')) { logoTourne = false; return; }
    const g = $('logo-c').getContext('2d'), N = 90, R = 27, dt = Math.min(50, t - (logoAvant || t)); logoAvant = t;
    logoAngle += dt * (etat === 'reflechit' && !endormi ? 0.0024 : 0.0005);
    g.clearRect(0, 0, 64, 64); g.fillStyle = '#f5c56b';
    for (let i = 0; i < N; i++) {
      const y = 1 - 2 * (i + 0.5) / N, r = Math.sqrt(1 - y * y), a = i * 2.39996 + logoAngle, inc = 0.38;
      const x = Math.cos(a) * r, z = Math.sin(a) * r, y2 = y * Math.cos(inc) - z * Math.sin(inc), z2 = y * Math.sin(inc) + z * Math.cos(inc);
      const d = (z2 + 1) / 2; g.globalAlpha = 0.2 + 0.8 * d;
      g.beginPath(); g.arc(32 + x * R, 32 - y2 * R, 0.9 + d * 1.8, 0, 7); g.fill();
    }
    g.globalAlpha = 1; requestAnimationFrame(logoCompact);
  }
  setInterval(() => {
    if (!endormi && etat === 'ecoute' && !joue() && performance.now() - derniere > VEILLE_MS) { endormi = true; VISAGE.veille = 1; afficherEtat(); }
  }, 2000);
  ['keydown', 'pointerdown', 'wheel'].forEach(ev => addEventListener(ev, reveil));

  /* ---------- regard : il regarde le bouton survolé, la zone où tu écris, le texte que tu sélectionnes ---------- */
  const centre = el => { const r = el.getBoundingClientRect(); return [r.left + r.width / 2, r.top + r.height / 2]; };
  addEventListener('pointerover', e => { const el = e.target.closest('button, textarea, .msg'); if (el) VISAGE.regarder(...centre(el), 1500); });
  $('demande').addEventListener('input', () => VISAGE.regarder(...centre($('demande')), 1200));
  document.addEventListener('selectionchange', () => {
    const s = getSelection(); if (!s.rangeCount || s.isCollapsed) return;
    const r = s.getRangeAt(0).getBoundingClientRect(); if (r.width) VISAGE.regarder(r.left + r.width / 2, r.top + r.height / 2, 2500);
  });
  addEventListener('mousemove', reveil);
  function majVoix() { $('b-voix').setAttribute('aria-checked', voix); $('b-son').setAttribute('aria-pressed', voix); $('b-son').classList.toggle('coupe', !voix); }

  /* ---------- bouton WEB : c'est Holo (python) qui décide, la page ne fait qu'afficher ---------- */
  let web = false, webPossible = false, webDemande = false;
  const infoWeb = () => !webPossible ? (cerveau === 'claude' ? 'Claude cherche déjà tout seul sur le web' : 'ce modèle reste sur ton PC, sans Internet')
    : web ? 'web activé : Hermes cherche sur Internet, sans voir ta fenêtre, ton agenda ni tes notes' : 'web coupé : Hermes revoit ta fenêtre, ton agenda et tes notes';
  function direWeb() { const t = infoWeb(); sys(!webPossible ? (cerveau === 'claude' ? 'Claude cherche déjà seul' : 'modèle sans Internet') : web ? 'web activé' : 'web coupé'); if (document.body.classList.contains('mode-bureau')) $('b-bulle').textContent = t[0].toUpperCase() + t.slice(1) + '.'; }
  function majWeb(d) {
    web = d.on; webPossible = d.possible; $('b-web').setAttribute('aria-checked', web);
    ['b-web', 'b-web2'].forEach(i => { const b = $(i); b.setAttribute('aria-pressed', web); b.classList.toggle('indispo', !webPossible); b.title = webPossible ? (web ? 'Couper la recherche web' : 'Laisser Hermes chercher sur le web') : infoWeb(); });
    if (webDemande) { webDemande = false; direWeb(); }
  }
  $('b-web').onclick = $('b-web2').onclick = () => { if (!webPossible) { direWeb(); return; } webDemande = true; vers({ type: 'web', on: !web }); };

  /* ---------- menu Modèle ---------- */
  const menu = $('menu-modele');
  const ouvrirMenu = v => { menu.hidden = !v; $('modele').setAttribute('aria-expanded', v); };
  $('modele').onclick = () => ouvrirMenu(menu.hidden);
  $('n-cerveau').onclick = () => ouvrirMenu(menu.hidden);
  function remplirModeles(m) {   // le menu vient de la config (~/.config/holo/config.json)
    ['hermes', 'claude'].forEach(c => {
      const boite = $('mm-' + c); boite.textContent = '';
      (m[c] || []).forEach(x => { const b = el('button', 'mm-choix'); b.dataset.c = c; b.dataset.id = x.id;
        b.appendChild(el('b', '', x.nom)); b.appendChild(el('span', '', x.desc)); b.onclick = () => vers({ type: 'modele', cerveau: c, id: x.id }); boite.appendChild(b); });
    });
    $('mm-col-claude').hidden = !(m.claude || []).length;
  }
  $('effort').querySelectorAll('button').forEach(b => b.onclick = () => vers({ type: 'effort', e: b.dataset.e }));
  function majModele(d) {
    const ancien = cerveau; cerveau = d.cerveau; qui = d.qui || qui;
    const c = cerveau === 'claude';
    $('m-cerveau').textContent = c ? 'CLAUDE' : 'GRATUIT'; $('m-cerveau').className = 'm-cerveau ' + cerveau;
    $('m-nom').textContent = d.nom; $('m-effort').hidden = !c; $('m-effort').textContent = 'effort ' + d.effort_nom;
    $('s-cerveau').textContent = (c ? 'Claude ' : '') + d.nom;
    $('s-cout').textContent = c ? 'ton forfait' : '0 €'; $('s-cout').className = c ? 'orange' : 'vert';
    $('n-cerveau').classList.toggle('claude', c);
    menu.querySelectorAll('.mm-choix').forEach(b => b.classList.toggle('actif', b.dataset.c === cerveau && b.dataset.id === d[b.dataset.c]));
    $('effort').querySelectorAll('button').forEach(b => b.classList.toggle('actif', b.dataset.e === d.effort));
    $('effort').parentNode.style.opacity = c ? 1 : .45;
    if (ancien !== cerveau || $('activite').querySelector('.vide') || !$('activite').children.length) attente();
  }

  /* ---------- activité ---------- */
  function attente() {
    $('activite').innerHTML = ''; $('bilan').textContent = '';
    const d = document.createElement('div'); d.className = 'vide';
    d.textContent = cerveau === 'claude' ? 'Ici tu vois ce que fait Claude : fichiers lus, recherches, temps et jetons utilisés.' : 'L’IA gratuite lit seulement les fichiers texte que tu joins. Le temps de réponse s’affichera ici.';
    $('activite').appendChild(d);
  }
  function activite(lettre, texte, chemin) {
    const vide = $('activite').querySelector('.vide'); if (vide) vide.remove();
    $('activite').querySelectorAll('.encours').forEach(x => x.classList.remove('encours'));
    const d = document.createElement('div'); d.className = 'act encours';
    const i = document.createElement('i'); i.textContent = lettre;
    const t = document.createElement('div'); t.textContent = texte;
    if (chemin) { const c = document.createElement('div'); c.className = 'chemin'; c.textContent = chemin; t.appendChild(c); }
    d.append(i, t); $('activite').appendChild(d); $('activite').scrollTop = $('activite').scrollHeight;
  }

  /* ---------- journal ---------- */
  // les adresses restent écrites en entier ; un clic les ouvre dans le navigateur (jamais dans Holo)
  function avecLiens(boite, texte) {
    boite.textContent = '';
    texte.split(/(https?:\/\/[^\s"'<>«»]+)/).forEach((bout, i) => {
      if (i % 2 === 0) { boite.append(bout); return; }
      const fin = bout.match(/[.,;:!?)\]*]+$/), url = fin ? bout.slice(0, -fin[0].length) : bout;
      const a = el('span', 'adresse', url); a.title = 'Ouvrir dans le navigateur'; a.onclick = () => vers({ type: 'lien', url }); boite.append(a, fin ? fin[0] : '');
    });
  }
  function ajouter(m) {
    const vide = $('journal').querySelector('.vide'); if (vide) vide.remove();
    const d = document.createElement('div'); d.className = 'msg' + (m.erreur ? ' erreur' : '');
    const tete = document.createElement('div'); tete.className = 'msg-tete';
    const q = document.createElement('span'); q.textContent = m.qui; q.style.color = m.qui === 'TOI' ? '#f5c56b' : (m.qui === 'CLAUDE' ? '#ff9a66' : 'var(--acc)');
    const h = document.createElement('span'); h.className = 'h'; h.textContent = m.heure;
    const t = document.createElement('div'); t.className = 'msg-texte'; avecLiens(t, m.texte);
    tete.append(q, h); d.append(tete, t); $('journal').appendChild(d);
    $('journal').scrollTop = $('journal').scrollHeight;
    return t;
  }
  function journalVide() { $('journal').innerHTML = '<div class="vide">Écris ta première question en bas à droite.</div>'; }

  /* ---------- fiche (réponses longues ou avec du code) ---------- */
  function fiche(texte) {
    if (!(texte.includes('```') || texte.length > 320)) return;
    const corps = $('fiche-corps'); corps.innerHTML = '';
    texte.split(/(```[\s\S]*?```)/).forEach(bout => {
      if (bout.startsWith('```')) {
        const pre = document.createElement('pre'); pre.textContent = bout.replace(/^```[^\n]*\n?/, '').replace(/```$/, ''); corps.appendChild(pre);
      } else bout.split(/\n{2,}/).forEach(par => { if (par.trim()) { const p = document.createElement('p'); p.textContent = par.trim(); corps.appendChild(p); } });
    });
    $('fiche-titre').textContent = 'FICHE · ' + nomQui();
    $('fiche-heure').textContent = heure(); $('fiche').hidden = false; $('fiche').dataset.texte = texte;
  }

  /* ---------- voix : le son est joué par python (lecteur_voix.py) ; ici on ne reçoit que le volume à venir, pour la bouche ---------- */
  let phrases = [], finRecue = true, voixAttendue = false;   // phrases = [{ debut, fin, pas, niveaux }] en ms de la page
  const joue = () => phrases.length > 0;
  function recevoirBouche(d) {
    const debut = performance.now() + d.dans * 1000; phrases.push({ debut, fin: debut + d.niveaux.length * d.pas * 1000, pas: d.pas * 1000, niveaux: d.niveaux });
  }
  function suivreVoix() {   // à chaque image : volume de la phrase en cours, et changement d'état au bon moment
    const m = performance.now(); let p = phrases[0];
    if (p && m >= p.fin) { phrases.shift(); p = phrases[0]; if (!p && voixAttendue) changerEtat('reflechit'); }   // la phrase suivante se fabrique encore
    if (!p || m < p.debut) return 0;
    if (etat !== 'parle') changerEtat('parle');
    return p.niveaux[Math.floor((m - p.debut) / p.pas)] || 0;
  }
  function taire() { phrases = []; voixAttendue = false; }
  // anneau du Pomodoro autour de l'hologramme : python donne l'état toutes les 2 s, la page décompte entre deux
  let pomo = null;
  function anneau(d) { pomo = d.actif ? Object.assign(d, { recu: performance.now() }) : null; dessinerAnneau(); }
  function dessinerAnneau() {
    const g = $('pomo-anneau'); g.style.display = pomo ? '' : 'none'; if (!pomo) return;
    const reste = Math.max(0, Math.round(pomo.reste - (pomo.pause ? 0 : (performance.now() - pomo.recu) / 1000))), pause = /pause/i.test(pomo.phase);
    g.classList.toggle('repos', pause); $('pomo-reste').style.strokeDasharray = `${1244 * Math.min(1, reste / pomo.duree)} 1244`;
    $('pomo-texte').textContent = (pause ? 'PAUSE ' : 'TRAVAIL ') + String(Math.floor(reste / 60)).padStart(2, '0') + ':' + String(reste % 60).padStart(2, '0') + (pomo.pause ? ' ❚❚' : '');
  }
  setInterval(() => pomo && dessinerAnneau(), 500);
  const barres = [];
  for (let i = 0; i < 48; i++) { const s = document.createElement('span'); $('onde').appendChild(s); barres.push(s); }
  let ondeVue = 0;
  (function volume() {
    requestAnimationFrame(volume);
    const m = performance.now(); if (VISAGE.cadence && micro < 0 && m - ondeVue < VISAGE.cadence) return; ondeVue = m;
    if (joue()) VISAGE.ouverture = suivreVoix();
    else if (etat === 'parle' && !voix) VISAGE.ouverture = 0.25 + 0.25 * Math.sin(performance.now() * 0.02);   // voix coupée : la bouche bouge pendant que le texte arrive
    else VISAGE.ouverture = 0;
    onde();
  })();
  function onde() {
    const t = performance.now() / 90;
    $('onde').classList.toggle('micro', micro >= 0);
    barres.forEach((s, i) => {
      const h = micro >= 0 ? 4 + Math.min(1, micro * 9) * 34 * Math.abs(Math.sin(t * 0.6 + i * 0.5) * Math.cos(i * 0.17 + t * 0.25)) + 3
              : etat === 'parle' ? 6 + VISAGE.bouche * 34 * Math.abs(Math.sin(t * 0.5 + i * 0.55) * Math.cos(i * 0.21 + t * 0.2)) + 4 * VISAGE.bouche
              : etat === 'reflechit' ? 4 + (Math.sin(t * 0.3 + i * 0.3) + 1) * 4 : 4;
      s.style.height = h.toFixed(1) + 'px';
    });
    const arc = $('arc');
    arc.style.transform = `rotate(${(t * 2) % 360}deg)`;
    arc.setAttribute('stroke-dasharray', (etat === 'reflechit' ? 200 + (t * 9) % 600 : 380) + ' 1260');
  }
  /* ---------- chronomètre de la réponse (en bas à droite sous le visage) ---------- */
  let chronoDebut = 0, chronoMinuteur = null;
  const fmt = ms => (ms / 1000).toFixed(1).replace('.', ',') + ' s';
  function chronoLancer() {
    chronoDebut = performance.now(); clearInterval(chronoMinuteur);
    $('chrono').hidden = false; $('chrono-nom').textContent = 'RÉFLEXION';
    chronoMinuteur = setInterval(() => { $('chrono-t').textContent = fmt(performance.now() - chronoDebut); }, 100);
  }
  function chronoArreter(nom) {
    if (!chronoMinuteur) return;
    clearInterval(chronoMinuteur); chronoMinuteur = null;
    $('chrono-nom').textContent = nom; $('chrono-t').textContent = fmt(performance.now() - chronoDebut);
  }
  let minuteurSourire = null;
  function sourire() { VISAGE.sourire = 1; clearTimeout(minuteurSourire); minuteurSourire = setTimeout(() => { VISAGE.sourire = persoBase.sourire; }, 5000); }

  /* ---------- messages venant de assistant.py ---------- */
  window.HUD = {
    vers, afficherEtat,
    recevoir(d) {
      if (['morceau', 'audio', 'act', 'fin', 'inserer'].includes(d.type)) reveil();
      switch (d.type) {
        case 'config': {
          voix = d.voix; majVoix();
          const m = (d.couleur || '').match(/^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})/i);
          if (m) {
            const rgb = m.slice(1).map(x => parseInt(x, 16)); VISAGE.couleur = rgb;
            document.documentElement.style.setProperty('--acc', '#' + m.slice(1).join(''));
            document.documentElement.style.setProperty('--acc-txt', (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255 > 0.45 ? '#04121a' : '#ffffff');
          }
          $('s-conv').textContent = d.conversation || 'nouvelle';
          if (d.perso) appliquerPerso(d.perso, false);
          listerFormes(d.visage); appliquerForme(d.forme, false);
          $('fiche').hidden = true; enCours = null;
          if (d.journal && d.journal.length) { $('journal').innerHTML = ''; d.journal.forEach(ajouter); } else journalVide();
          if (!sysLignes.length) sys('prêt');
          break;
        }
        case 'reglages': {
          $('titre').textContent = 'HOLO · ' + (d.nom && d.nom !== 'toi' ? d.nom.toUpperCase() : 'ASSISTANT');
          if (d.nom && d.nom !== 'toi') $('b-bulle').textContent = 'Bonjour ' + d.nom + '. Demande-moi ce que tu veux : je vois ton agenda, tes tâches, tes notes et la météo.';
          $('b-ville').textContent = d.ville || '';
          remplirModeles(d.modeles || {}); break;
        }
        case 'modele': majModele(d); break;
        case 'web': majWeb(d); break;
        case 'profil': $('s-voix').textContent = d.nom; if (!d.ok) sys('Voicebox fermé : pas de voix'); break;
        case 'etat': changerEtat(d.etat); break;
        case 'act': activite(d.lettre, d.texte, d.chemin); break;
        case 'bilan': $('activite').querySelectorAll('.encours').forEach(x => x.classList.remove('encours')); { const v = $('activite').querySelector('.vide'); if (v) v.remove(); } $('bilan').textContent = d.texte; break;
        case 'morceau':
          if (chronoMinuteur && $('chrono-nom').textContent === 'RÉFLEXION') $('chrono-nom').textContent = 'ÉCRIT…';
          if (!enCours) enCours = ajouter({ qui: nomQui(), heure: heure(), texte: '' });
          enCours.textContent = d.texte; $('journal').scrollTop = $('journal').scrollHeight; $('b-bulle').textContent = d.texte;
          if (!gesteFait && d.texte.length > 3) {
            gesteFait = true;
            if (/^\s*(oui|bien sûr|exactement|d'accord|tout à fait)\b/i.test(d.texte)) VISAGE.faire('oui');
            else if (/^\s*non\b/i.test(d.texte)) VISAGE.faire('non');
          }
          if (!voix && etat !== 'parle') changerEtat('parle');
          break;
        case 'fin':
          if (enCours) { avecLiens(enCours, d.texte); if (d.erreur) enCours.parentNode.classList.add('erreur'); }
          else ajouter({ qui: nomQui(), heure: heure(), texte: d.texte, erreur: d.erreur });
          avecLiens($('b-bulle'), d.texte); enCours = null; finRecue = true; chronoArreter(d.erreur ? 'ERREUR APRÈS' : 'RÉPONSE EN');
          setTimeout(() => allumerSujet(null), 6000);
          if (d.erreur) { VISAGE.montrer('tristesse', 2500); VISAGE.faire('penche'); sys('problème : voir le journal'); }
          else { fiche(d.texte); const em = emotionDe(d.texte); if (em) VISAGE.montrer(em, 3500); else sourire(); VISAGE.finReponse(); }
          voixAttendue = voix && !d.erreur;
          if (!joue()) changerEtat(voixAttendue ? 'reflechit' : 'ecoute');   // « réfléchit » = la voix est en préparation
          break;
        case 'bouche': recevoirBouche(d); break;
        case 'voixfin': taire(); if (finRecue) changerEtat('ecoute'); break;
        case 'taire': taire(); break;
        case 'conversation': $('s-conv').textContent = d.id; break;
        case 'nouvelle': journalVide(); attente(); $('fiche').hidden = true; $('s-conv').textContent = 'nouvelle'; sys('nouvelle conversation'); break;
        case 'remplacer': ['demande', 'b-q'].forEach(i => { const z = $(i); if (z.value.includes(d.de)) { z.value = z.value.replace(d.de, () => d.par); z.focus(); } }); break;
        case 'inserer': { const z = document.body.classList.contains('mode-bureau') ? $('b-q') : $('demande'); z.value = (z.value.trim() ? z.value.trimEnd() + '\n' : '') + d.texte + ' '; z.focus(); z.setSelectionRange(z.value.length, z.value.length); break; }
        case 'micro':
          if (!d.on) micro = -1; else micro = 0;
          $('micro').classList.toggle('ecoute', !!d.on); $('b-micro').classList.toggle('ecoute', !!d.on); $('c-micro').classList.toggle('ecoute', !!d.on);
          $('micro').lastChild.textContent = d.on ? 'ARRÊTER' : d.transcrit ? 'ÉCRITURE…' : 'DICTER';
          if (d.on) sys('je t’écoute : reclique pour arrêter');
          break;
        case 'compact': document.body.classList.toggle('compact', d.on); ouvrirMenu(false); if (d.on && !logoTourne) { logoTourne = true; logoAvant = 0; requestAnimationFrame(logoCompact); } break;
        case 'pomo': anneau(d); break;
        case 'cpu': $('s-cpu').textContent = d.v + ' %'; $('s-cpu-barre').style.width = d.v + '%'; break;
        case 'sys': sys(d.texte); break;
        case 'bureau': rendreBureau(d); break;
        case 'souvenirs': REGLAGES.donnees(d); break;
        case 'memoire':
          $('s-memoire').textContent = d.n + ' message' + (d.n > 1 ? 's' : '');
          VISAGE.memoire = Math.min(1, Math.log10(d.n + 1) / 2.7);   // 500 messages environ = cerveau au plus grand
          break;
        case 'repeter': taire(); finRecue = true; voixAttendue = true; changerEtat('reflechit'); sys('je répète'); break;
        case 'micro_niveau': micro = d.v; break;
      }
    }
  };

  /* ---------- actions ---------- */
  function envoyer() {
    const z = $('demande'), q = z.value.trim(); if (!q) return;
    allumerSujet(sujetDe(q));
    taire(); enCours = null; gesteFait = false; finRecue = false; VISAGE.sourire = persoBase.sourire;
    $('activite').innerHTML = ''; $('bilan').textContent = '';
    ajouter({ qui: 'TOI', heure: heure(), texte: q }); z.value = ''; chronoLancer();
    vers({ type: 'demande', texte: q });
  }
  $('formulaire').addEventListener('submit', e => { e.preventDefault(); envoyer(); });
  $('demande').addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); envoyer(); } });
  $('b-stop').onclick = () => { taire(); enCours = null; finRecue = true; vers({ type: 'stop' }); chronoArreter('ARRÊTÉ APRÈS'); changerEtat('ecoute'); sys('arrêté'); };
  $('b-voix').onclick = () => { voix = !voix; majVoix(); if (!voix) { taire(); if (etat === 'parle') changerEtat('ecoute'); } vers({ type: 'voix', on: voix }); sys('voix ' + (voix ? 'activée' : 'coupée')); };
  $('n-voix').onclick = () => vers({ type: 'profil' });
  // mode bureau : modèle, voix et son sans repasser par la conversation
  $('b-modele').onclick = e => { e.stopPropagation(); $('n-cerveau').click(); };
  $('b-profil').onclick = () => vers({ type: 'profil' });
  $('b-son').onclick = () => $('b-voix').click();
  $('n-nouvelle').onclick = () => { taire(); enCours = null; vers({ type: 'nouvelle' }); };
  $('n-compact').onclick = () => vers({ type: 'compact' });
  $('sortir-compact').onclick = () => vers({ type: 'compact' });
  let plein = false;
  $('n-ecran').onclick = () => { vers({ type: 'plein', sortir: plein }); plein = !plein; };
  $('deposer').onclick = () => vers({ type: 'fichier' });
  // fichier glissé dans la question : la page y écrit son adresse, on signale à Python ce qui vient d'être ajouté
  ['demande', 'b-q'].forEach(i => { const z = $(i); z.addEventListener('drop', () => {
    const a = z.value; setTimeout(() => { const b = z.value; let d = 0, f = 0; while (d < a.length && a[d] === b[d]) d++; while (f < a.length - d && a[a.length - 1 - f] === b[b.length - 1 - f]) f++; const t = b.slice(d, b.length - f).trim(); if (t) vers({ type: 'depose', texte: t }); }, 80);
  }); });
  ['dragover', 'drop'].forEach(n => addEventListener(n, e => { if (!e.target.closest || !e.target.closest('textarea,input')) e.preventDefault(); }));   // lâché à côté : la page ne doit pas s'ouvrir sur le fichier
  $('selection').onclick = () => vers({ type: 'selection' });
  $('capture').onclick = () => vers({ type: 'capture' });
  $('micro').onclick = () => vers({ type: 'micro' });
  $('fermer').onclick = () => vers({ type: 'fermer' });
  $('repeter').onclick = () => { if (!voix) { sys('active la voix pour répéter'); return; } vers({ type: 'repeter' }); };
  $('resumer').onclick = () => { $('demande').value = 'Résume ta dernière réponse en deux ou trois phrases simples.'; envoyer(); };
  $('fiche-fermer').onclick = () => { $('fiche').hidden = true; };
  $('fiche-copier').onclick = () => { navigator.clipboard && navigator.clipboard.writeText($('fiche').dataset.texte || '').then(() => sys('fiche copiée'), () => sys('copie impossible')); };
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    if (!menu.hidden) { ouvrirMenu(false); return; }
    if (!$('menu-perso').hidden) { menuPerso(false); return; }
    if (!$('menu-forme').hidden) { menuForme(false); return; }
    if (!$('reglages').hidden) { REGLAGES.fermer(); return; }
    if (etat !== 'ecoute') $('b-stop').click();
  });
  addEventListener('click', e => { if (!menu.hidden && !menu.contains(e.target) && !$('modele').contains(e.target) && !$('n-cerveau').contains(e.target)) ouvrirMenu(false); });
  /* ---------- personnalités ---------- */
  $('mp-liste').innerHTML = PERSOS.map(p => `<button class="mp-choix" data-id="${p.id}"><span class="ico" aria-hidden="true">${p.ico}</span><b>${p.nom.toUpperCase()}</b><span>${p.desc}</span></button>`).join('');
  function menuPerso(on) { $('menu-perso').hidden = !on; $('n-perso').setAttribute('aria-expanded', on); if (on) ($('mp-liste').querySelector('.actif') || $('mp-liste').firstChild).focus(); }
  function appliquerPerso(id, envoyerAussi) {
    persoBase = PERSOS.find(p => p.id === id) || PERSOS[0];
    $('s-perso').textContent = persoBase.nom;
    $('mp-liste').querySelectorAll('.mp-choix').forEach(b => b.classList.toggle('actif', b.dataset.id === persoBase.id));
    VISAGE.style = STYLES[persoBase.id] || STYLES.calme; VISAGE.prochain = 0;
    VISAGE.sourire = persoBase.sourire; if (etat !== 'reflechit') VISAGE.sourcils = persoBase.sourcils;
    if (envoyerAussi) { vers({ type: 'perso', id: persoBase.id }); VISAGE.finReponse(); sys('personnalité : ' + persoBase.nom); }
  }
  $('n-perso').onclick = () => menuPerso($('menu-perso').hidden);
  $('mp-liste').addEventListener('click', e => { const b = e.target.closest('.mp-choix'); if (b) { appliquerPerso(b.dataset.id, true); menuPerso(false); } });
  addEventListener('click', e => { if (!$('menu-perso').hidden && !$('menu-perso').contains(e.target) && !$('n-perso').contains(e.target)) menuPerso(false); });
  /* ---------- forme au centre : visage, tourbillon ou cercle (formes.js) ---------- */
  const FORMES = [
    { id: 'cercle', nom: 'Cercle', ico: '◉', desc: 'Un voile de lumière autour d’une planète, qui devient galaxie en veille.' },
    { id: 'tourbillon', nom: 'Tourbillon', ico: '✺', desc: 'Un anneau d’étincelles qui jaillissent quand il parle.' },
  ];
  const FORME_VISAGE = { id: 'visage', nom: 'Visage', ico: '☻', desc: 'La tête en fils de fer, avec son cerveau et ses expressions.' };   // seulement si « visage » est à true dans la config
  function listerFormes(visage) {
    if (visage && !FORMES.includes(FORME_VISAGE)) FORMES.push(FORME_VISAGE);
    $('mf-liste').innerHTML = FORMES.map(f => `<button class="mp-choix" data-id="${f.id}"><span class="ico" aria-hidden="true">${f.ico}</span><b>${f.nom.toUpperCase()}</b><span>${f.desc}</span></button>`).join('');
  }
  listerFormes(false);
  function menuForme(on) { $('menu-forme').hidden = !on; $('n-forme').setAttribute('aria-expanded', on); if (on) ($('mf-liste').querySelector('.actif') || $('mf-liste').firstChild).focus(); }
  function appliquerForme(id, choisie) {   // choisie = par toi (fondu + mémorisée) ; sinon c'est le réglage relu au démarrage
    const f = FORMES.find(x => x.id === id) || FORMES[0];
    if (choisie) VISAGE.choisirForme(f.id); else VISAGE.poserForme(f.id);
    $('coin').textContent = 'HOLOGRAMME · ' + (f.id === 'visage' ? 'VISAGE 3D · MEDIAPIPE' : f.nom.toUpperCase());
    document.body.classList.toggle('forme-libre', f.id !== 'visage');
    $('mf-liste').querySelectorAll('.mp-choix').forEach(b => b.classList.toggle('actif', b.dataset.id === f.id));
    if (choisie) { reveil(); vers({ type: 'forme', id: f.id }); sys('forme : ' + f.nom); setTimeout(liens, 400); }
  }
  $('n-forme').onclick = () => menuForme($('menu-forme').hidden);
  $('mf-liste').addEventListener('click', e => { const b = e.target.closest('.mp-choix'); if (b) { appliquerForme(b.dataset.id, true); menuForme(false); } });
  addEventListener('click', e => { if (!$('menu-forme').hidden && !$('menu-forme').contains(e.target) && !$('n-forme').contains(e.target)) menuForme(false); });
  $('visage').addEventListener('dblclick', () => appliquerForme(FORMES[(FORMES.findIndex(f => f.id === VISAGE.forme) + 1) % FORMES.length].id, true));   // marche aussi en mode bureau et compact, où la barre du bas est cachée
  setInterval(() => { const d = new Date(); $('horloge').textContent = d.toTimeString().slice(0, 5) + ' · ' + d.toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric' }); }, 1000);

  /* ---------- mode bureau ---------- */
  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const ligne = (b, t, tag) => { const d = el('div', 'b-l'); d.append(el('b', '', b), el('span', 't', t)); if (tag) d.append(el('span', 'tag', tag)); return d; };
  const remplir = (id, enfants) => { const z = $(id); z.innerHTML = ''; enfants.forEach(x => z.appendChild(x)); };
  const absent = t => [el('div', 'faible', t)];
  function rendreBureau(d) {
    remplir('b-agenda', d.agenda == null ? absent('khal introuvable') : d.agenda.length ? d.agenda.map(e => ligne(e.heure, (e.jour === "aujourd'hui" ? '' : e.jour + ' · ') + e.titre)) : absent('Rien aujourd’hui ni demain'));
    remplir('b-taches', d.taches == null ? absent('pas de tâches épinglées') : d.taches.map(t => ligne('▸', t.texte, t.tag)));
    remplir('b-notes', d.notes == null ? absent('dossier de notes introuvable') : d.notes.map(n => ligne(n.date, n.titre)));
    if (d.meteo) { const m = d.meteo, w = el('div', 'b-meteo'), t = el('div'); t.append(el('div', '', m.texte), el('div', 'faible', `max ${m.max}° · min ${m.min}° · pluie ${m.pluie ?? '—'} %`)); w.append(el('b', 'gros', m.temp + '°'), t); remplir('b-meteo', [w]); }
    else remplir('b-meteo', absent('pas de météo en cache'));
    if (d.pomo && d.pomo.actif) {
      const p = d.pomo, w = el('div', 'b-pomo'), frac = 1 - p.reste / p.duree;
      w.innerHTML = `<svg viewBox="0 0 80 80"><circle cx="40" cy="40" r="34" class="fond"/><circle cx="40" cy="40" r="34" class="arc" stroke-dasharray="${(frac * 213.6).toFixed(1)} 214" transform="rotate(-90 40 40)"/></svg>`;
      const t = el('div'); t.append(el('b', 'gros', String(Math.floor(p.reste / 60)).padStart(2, '0') + ':' + String(p.reste % 60).padStart(2, '0')), el('div', 'faible', (p.phase || 'concentration') + (p.pause ? ' · en pause' : ''))); w.append(t); remplir('b-pomo', [w]);
    } else remplir('b-pomo', d.pomo ? absent('Pas de Pomodoro en cours · demande « lance un pomodoro de 25 minutes »') : absent('Pomodoro introuvable'));
    if (d.pc) {
      const jl = (n, pct, v) => { const r = el('div', 'jl'), j = el('div', 'j'), b = el('div'); b.style.width = pct + '%'; j.append(b); r.append(el('span', '', n), j, el('b', '', v)); return r; };
      const c = $('s-cpu').textContent;
      remplir('b-pc', [jl('Processeur', parseInt(c) || 0, c), jl('Mémoire', d.pc.ram_pct, d.pc.ram + ' Go'), ...(d.pc.batterie != null ? [jl('Batterie', d.pc.batterie, d.pc.batterie + ' %')] : [])]);
    }
    const v = d.vision;
    { // choix de la fenêtre lue par Touchpoint
      let sel = document.getElementById('v-choix');
      if (!sel) { sel = el('select', 'v-choix'); sel.id = 'v-choix'; sel.setAttribute('aria-label', 'Fenêtre à lire');
        document.querySelector('.vision-c h2').after(sel);
        sel.addEventListener('change', () => vers({ type: 'vision_cible', adresse: sel.value })); }
      if (v && v.fenetres && document.activeElement !== sel) {
        sel.innerHTML = '';
        sel.appendChild(new Option('Automatique : la dernière utilisée', ''));
        v.fenetres.forEach(f => sel.appendChild(new Option(f.nom, f.adresse)));
        sel.value = v.cible || '';
      }
    }
    if (!v) remplir('b-vision', absent('Aucune fenêtre à lire'));
    else {
      const t = ligne('Fenêtre', v.appli + (v.titre ? ' · ' + v.titre : ''));
      if (!v.lisible) remplir('b-vision', [t, el('div', 'faible', v.erreur ? 'Touchpoint : ' + v.erreur : 'Cette appli ne décrit pas son contenu (normal pour un terminal).')]);
      else { const a = el('div', 'arbre'); v.elements.slice(0, 4).forEach(x => a.appendChild(el('div', '', '▸ ' + x))); remplir('b-vision', [t, a, el('div', 'faible', v.elements.length + ' éléments lus · donnés à Hermes et aux IA locales')]); }
    }
    liens();
  }
  // traits cartes → visage : chacun dans la couleur de sa carte, arrivant à son propre point sur le bord du visage,
  // avec des impulsions qui remontent vers Holo (plus vite quand il réfléchit) ; la carte dont parle la question s'allume
  function liens() {
    if (!document.body.classList.contains('mode-bureau')) return;
    const svg = $('liens'), s = $('bureau').getBoundingClientRect(), v = $('visage').getBoundingClientRect();
    const cx = v.left + v.width / 2 - s.left, cy = v.top + v.height * 0.47 - s.top;
    svg.setAttribute('viewBox', `0 0 ${s.width} ${s.height}`);
    const cartes = [...document.querySelectorAll('.carte')], parCote = { g: 0, d: 0 }, total = { g: 0, d: 0 };
    cartes.forEach(k => { total[k.getBoundingClientRect().left - s.left < s.width / 2 ? 'g' : 'd']++; });
    svg.innerHTML = cartes.map((k, n) => {
      const r = k.getBoundingClientRect(), cote = r.left - s.left < s.width / 2 ? 'g' : 'd', g = cote === 'g';
      const rang = parCote[cote]++, f = total[cote] > 1 ? rang / (total[cote] - 1) : 0.5;
      const ang = (-0.55 + f * 1.1), rx = v.width * 0.3, ry = v.height * 0.34;   // point sur le contour du visage (ellipse), réparti du front au menton
      const bx = cx + (g ? -1 : 1) * rx * Math.cos(ang), by = cy + ry * Math.sin(ang);
      const x = g ? r.right - s.left : r.left - s.left, y = r.top + r.height / 2 - s.top, mx = (x + bx) / 2;
      const coul = getComputedStyle(k.querySelector('h2')).color, d = `M${x} ${y} C${mx} ${y} ${mx} ${by} ${bx} ${by}`, dur = (2.6 + (n % 3) * 0.5).toFixed(1);
      return `<g class="lien-g" data-sujet="${k.dataset.sujet || ''}" style="--c:${coul}"><path d="${d}" class="lien"/>` +
        `<circle r="3" class="impulsion"><animateMotion dur="${dur}s" begin="${(n * 0.37).toFixed(2)}s" repeatCount="indefinite" path="${d}"/></circle>` +
        `<circle cx="${x}" cy="${y}" r="3.5" class="noeud"/><circle cx="${bx}" cy="${by}" r="3" class="noeud bout"/></g>`;
    }).join('');
    allumerSujet(sujetActif);
  }
  // question → carte concernée (notes, agenda, tâches, météo, pomodoro, pc, fenêtre)
  let sujetActif = null;
  const SUJETS = { notes: /\bnotes?\b/i, agenda: /agenda|rendez-vous|rdv|demain|aujourd'hui|semaine|planning/i, taches: /t[âa]ches?|à faire|todo/i,
    meteo: /m[ée]t[ée]o|pluie|temps qu'il|temp[ée]rature|froid|chaud/i, pomo: /pomodoro|minuteur/i, pc: /batterie|m[ée]moire vive|\bram\b|processeur|\bpc\b|ordi/i, vision: /fen[êe]tre|[ée]cran|thunar|navigateur|ouvert/i };
  function allumerSujet(k) {
    sujetActif = k;
    document.querySelectorAll('.lien-g').forEach(g => g.classList.toggle('actif', !!k && g.dataset.sujet === k));
    document.querySelectorAll('.carte').forEach(c => c.classList.toggle('actif', !!k && c.dataset.sujet === k));
  }
  function sujetDe(q) { return Object.keys(SUJETS).find(k => SUJETS[k].test(q)) || null; }
  new ResizeObserver(liens).observe($('bureau'));
  function modeBureau(on) {
    document.body.classList.toggle('mode-bureau', on);
    $('m-bureau').classList.toggle('actif', on); $('m-conv').classList.toggle('actif', !on);
    $('m-bureau').setAttribute('aria-selected', on); $('m-conv').setAttribute('aria-selected', !on);
    (on ? $('slot-bureau') : $('scene')).insertBefore($('visage'), on ? null : $('scene').querySelector('.balai'));
    vers({ type: 'bureau', on }); (on ? $('b-q') : $('demande')).focus();
    setTimeout(liens, 50);
  }
  $('m-bureau').onclick = () => modeBureau(true);
  $('m-conv').onclick = () => modeBureau(false);
  $('b-form').addEventListener('submit', e => { e.preventDefault(); const q = $('b-q').value.trim(); if (!q) return; $('demande').value = q; $('b-q').value = ''; $('b-bulle').textContent = '…'; envoyer(); });
  $('b-micro').onclick = () => vers({ type: 'micro' });
  $('c-micro').onclick = () => vers({ type: 'micro' });   // micro du mode compact

  changerEtat('ecoute'); majVoix(); journalVide();
  VISAGE.demarrer($('visage'));
  $('demande').focus();
  vers({ type: 'pret' });
}
