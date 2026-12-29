/* Formes au choix pour le centre de Holo. VISAGE reste le visage d'origine (visage.js) ; ici on ajoute :
   TOURBILLON = des étincelles qui tournent en anneau, s'éparpillent en galaxie en veille, jaillissent avec la voix ;
   CERCLE     = un cercle de lumière fait de fils superposés, qui se déplie comme un voile avec la voix ; au centre, la planète de Holo.
                En veille, la planète s'éparpille en galaxie à l'intérieur du cercle, puis se reforme au réveil.
   Tout est dessiné par le code (aucune image). Chargé après visage.js : il se branche sur VISAGE.dessiner. */
{
  let graine = 1789; const hasard = () => (graine = graine * 16807 % 2147483647) / 2147483647;
  const TAU = Math.PI * 2, AMBRE = [245, 185, 95];
  const melange = (a, b, k) => a.map((x, i) => Math.round(x + (b[i] - x) * k));
  const clair = (c, k) => melange(c, [255, 255, 255], k);
  const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${Math.max(0, Math.min(1, a)).toFixed(3)})`;
  const doux = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };

  // l'état, adouci : on ne saute jamais d'un état à l'autre, on glisse
  const S = { pense: 0, parle: 0, voix: 0, veille: 0, lx: 0, ly: 0, pulse: 0, tour: 0, avant: 0 };

  // halo : le dessin réduit plusieurs fois de moitié puis agrandi fait un flou doux, bien moins lourd que shadowBlur
  let rang = 0;   // le halo n'est recalculé qu'une image sur deux : invisible à l'œil, deux fois moins lourd
  const NIV = [2, 4, 8, 16].map(() => document.createElement('canvas'));
  function halo(g, cnv, W, H, force) {
    let src = cnv;
    if (rang++ % 2 === 0) NIV.forEach((c, n) => { const w = Math.ceil(W / 2 ** (n + 1)), h = Math.ceil(H / 2 ** (n + 1)); if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      const q = c.getContext('2d'); q.globalCompositeOperation = 'copy'; q.drawImage(src, 0, 0, w, h); src = c; });
    g.save(); g.globalCompositeOperation = 'lighter'; g.imageSmoothingEnabled = true;
    g.globalAlpha = 0.55 * force; g.drawImage(NIV[1], 0, 0, W, H); g.globalAlpha = 0.6 * force; g.drawImage(NIV[2], 0, 0, W, H); g.globalAlpha = 0.65 * force; g.drawImage(NIV[3], 0, 0, W, H); g.restore();
  }

  /* ---------- TOURBILLON ---------- */
  const N = 2500, ETINC = Array.from({ length: N }, (_, i) => {
    const d = Math.pow(hasard(), 0.8), libre = hasard() < 0.12, champ = hasard() < 0.3;     // champ = étoiles dispersées entre les bras
    return { a: hasard() * TAU, v: 0.8 + hasard() * 0.4, ecart: libre ? 0.55 + hasard() * 0.75 : Math.pow(hasard(), 1.8) * 0.7 - 0.05, ph: hasard() * TAU, u: hasard(), jet: hasard() < 0.3, lum: 0.35 + hasard() * 0.65,
      ga: champ ? hasard() * TAU : (i % 2) * Math.PI + d * 7.5 + (hasard() + hasard() - 1) * 0.55, gr: 0.02 + d * 1.3, champ, retard: hasard() * 0.45, groupe: i % 3 };
  });
  function tourbillon(g, cnv, W, H, c, t, st) {
    const base = Math.min(W, H), R = base * (0.29 - 0.07 * S.pense + 0.035 * S.voix + 0.012 * Math.sin(t * 0.0011) + 0.03 * S.pulse), cx = W / 2, cy = H * 0.47;
    const larg = 0.5 + 0.2 * S.voix - 0.12 * S.pense, T = t * 0.001, tour = S.tour;
    const cosX = Math.cos(0.2 + S.lx * 0.45), cosY = Math.cos(0.32 + S.ly * 0.4), pench = -0.35 + Math.sin(T * 0.22) * 0.25, cp = Math.cos(pench), sp = Math.sin(pench);
    const file = 0.045 + 0.05 * S.pense + 0.02 * S.voix;                                 // longueur des traits : plus ça va vite, plus ils sont longs
    const bacs = Array.from({ length: 15 }, () => []);                                    // 5 clartés × 3 groupes (les groupes s'ajoutent en lumière)
    for (const p of ETINC) {
      const a0 = p.a + tour * p.v, m1 = 2 * a0 - tour * 1.1 + 0.6, m2 = 3 * a0 + tour * 0.7;
      const a = a0 + 0.2 * Math.sin(m1) + 0.11 * Math.sin(m2);                           // les étincelles se serrent à certains endroits : les nœuds brillants
      const dens = 1 / Math.max(0.3, 1 + 0.4 * Math.cos(m1) + 0.33 * Math.cos(m2));
      const onde = 0.05 * Math.sin(3 * a + T * 1.3) + 0.04 * Math.sin(2 * a - T * 0.9), jet = S.voix * (0.2 * Math.sin(3 * a - T * 2.6) + 0.13 * Math.sin(5 * a + T * 3.4));
      const vol = p.jet ? (p.u + T * 0.55 * p.v) % 1 : 0, part = S.parle * vol;           // avec la voix, une étincelle sur trois s'échappe vers l'extérieur et s'éteint
      const r = R * (1 + onde + jet * (0.4 + p.ecart) + p.ecart * larg * (0.75 + 0.35 * Math.sin(2 * a + T * 0.6)) + part * (0.12 + 0.85 * S.voix));
      let x = Math.cos(a) * r * cosX, y = Math.sin(a) * r * cosY, k = file * (0.6 + p.v * 0.6);
      const D = doux((S.veille * 1.45 - p.retard));                                       // veille : chaque étincelle rejoint sa place dans une galaxie calme
      if (D > 0) { const ga = p.ga + tour * 0.35 / (0.35 + p.gr), gr = p.gr * base * 0.29; x += (Math.cos(ga) * gr - x) * D; y += (Math.sin(ga) * gr * 0.62 - y) * D; k *= 1 - D * 0.9; }
      const X = x * cp - y * sp, Y = x * sp + y * cp, el = 1 + (p.jet ? 0.09 * S.voix * (1 - D) : 0), ck = Math.cos(k) * el, sk = Math.sin(k) * (p.jet ? 1 - 0.55 * S.parle : 1);
      const eclat = p.lum * (0.75 + 0.25 * Math.sin(T * 3 + p.ph)) * ((1 - D) * Math.min(1.5, 0.3 + dens * 0.42) + D * (p.gr < 0.2 ? 1.25 : p.champ ? 0.4 : 0.95 - p.gr * 0.3)) * (1 - (1 - D) * Math.max(0, p.ecart - 0.6) * 0.5) * (1 - part * 0.6) * (p.jet ? 1 : 1 - Math.min(1, S.voix * 1.6) * doux((p.ecart - 0.25) * 3));
      const bord = doux((0.47 * base - Math.hypot(X, Y)) / (0.13 * base)); if (bord < 0.03) continue;
      bacs[Math.max(0, Math.min(4, Math.floor(eclat * bord * 4.2))) * 3 + p.groupe].push(cx + X, cy + Y, cx + X * ck + Y * sk, cy + Y * ck - X * sk);
    }
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round';
    bacs.forEach((L, n) => { if (!L.length) return; const q = Math.floor(n / 3);
      g.strokeStyle = rgba(clair(c, q * 0.13), 0.22 + q * 0.13); g.lineWidth = base / 560 * (0.9 + q * 0.24) * (1 + 0.5 * S.veille); g.beginPath();
      for (let i = 0; i < L.length; i += 4) { g.moveTo(L[i], L[i + 1]); g.lineTo(L[i + 2] + 0.01, L[i + 3]); }
      g.stroke(); });
    g.restore(); halo(g, cnv, W, H, 1);
  }

  /* ---------- CERCLE ---------- */
  const NP = 1300, PLANETE = Array.from({ length: NP }, (_, i) => {
    const y = 1 - 2 * (i + 0.5) / NP, r = Math.sqrt(1 - y * y), a = i * 2.39996, d = Math.pow(hasard(), 0.7), champ = hasard() < 0.28;
    return { x: Math.cos(a) * r, y, z: Math.sin(a) * r, ph: i * 0.7, champ, retard: hasard() * 0.4, lum: 0.5 + hasard() * 0.5,
      gr: 0.03 + d * 0.85, ga: champ ? hasard() * TAU : (hasard() < 0.5 ? 0 : Math.PI) + d * 6.2 + (hasard() + hasard() - 1) * 0.5 }; });
  const FILS = 44, PAQUETS = 6, PAS = 120, COS = [], SIN = []; for (let i = 0; i <= PAS; i++) { COS.push(Math.cos(i / PAS * TAU)); SIN.push(Math.sin(i / PAS * TAU)); }
  const POUSSIERE = Array.from({ length: 130 }, () => ({ a: hasard() * TAU, r: 1.02 + Math.pow(hasard(), 1.6) * 0.62, v: 0.03 + hasard() * 0.08, ph: hasard() * TAU, t: 0.5 + hasard() }));
  function cercle(g, cnv, W, H, c, t, st) {
    const base = Math.min(W, H), T = t * 0.001, cx = W / 2 + S.lx * base * 0.012, cy = H * 0.47 + S.ly * base * 0.01, vie = 1 - 0.7 * S.veille;
    const R = base * (0.3 + 0.006 * Math.sin(T * 0.9) + 0.012 * S.pulse), amp = 0.02 + 0.016 * S.pense + 0.06 * S.parle + 0.42 * S.voix + 0.05 * S.pulse, ouvert = amp * (1 - Math.min(1, S.veille * 2.2));   // en veille les fils se rejoignent : pointillé régulier
    // le cœur : la planète de Holo (son logo), en points qui tournent, avec une lumière chaude au milieu qui bat avec la voix
    { const rp = R * (0.5 + 0.05 * S.voix + 0.02 * S.pulse), rot = T * (0.3 + 0.9 * S.pense) + S.lx * 0.6, cr = Math.cos(rot), sr = Math.sin(rot), inc = 0.4 + S.ly * 0.3, ci = Math.cos(inc), si = Math.sin(inc), pt = base / 600;
      g.save(); g.globalCompositeOperation = 'lighter';
      const bat = 0.32 + 0.05 * Math.sin(T * 1.6) + 0.5 * S.voix + 0.15 * S.pense, d = g.createRadialGradient(cx, cy, 0, cx, cy, rp * (0.75 + 0.35 * S.voix - 0.4 * S.veille));
      d.addColorStop(0, rgba(clair(AMBRE, 0.45), bat * (1 + 0.5 * S.veille))); d.addColorStop(0.35, rgba(AMBRE, bat * 0.4)); d.addColorStop(1, rgba(AMBRE, 0)); g.fillStyle = d; g.beginPath(); g.arc(cx, cy, rp * 1.1, 0, TAU); g.fill();
      g.lineCap = 'round';   // points = traits très courts à bouts ronds : WebKit les dessine bien plus vite que des petits disques
      const B = Array.from({ length: 6 }, () => []), pench = -0.4, cp = Math.cos(pench), sp = Math.sin(pench);
      for (const p of PLANETE) {
        const x = p.x * cr + p.z * sr, z = -p.x * sr + p.z * cr, y = p.y * ci - z * si, zz = p.y * si + z * ci, k = rp * (1 + 0.09 * S.voix * Math.sin(T * 9 + p.ph));
        let X = x * k, Y = y * k, lum = (zz + 1) / 2;
        const D = doux(S.veille * 1.4 - p.retard);                                         // 0 = dans la boule, 1 = à sa place dans la galaxie
        if (D > 0) {
          const a = p.ga + S.tour * 0.3 / (0.3 + p.gr) + (1 - D) * 2.4, gx = Math.cos(a) * p.gr * R, gy = Math.sin(a) * p.gr * R * 0.6;   // les points du centre tournent plus vite ; ils arrivent en spirale
          X += (gx * cp - gy * sp - X) * D; Y += (gx * sp + gy * cp - Y) * D;
          const loin = Math.hypot(X, Y) / (R * 0.93); if (loin > 1) { X /= loin; Y /= loin; }                                             // jamais hors du cercle
          lum += ((p.gr < 0.16 ? 1.25 : p.champ ? 0.55 : 1.25 - p.gr * 0.45) * p.lum * (0.85 + 0.15 * Math.sin(T * 1.4 + p.ph)) - lum) * D;
        }
        B[Math.max(0, Math.min(5, Math.floor(lum * 5)))].push(cx + X, cy + Y);
      }
      B.forEach((L, n) => { const e = pt * (0.95 + n * 0.32) * (1 + 0.4 * S.veille); g.strokeStyle = rgba(clair(c, n * 0.11), 0.16 + n * 0.16); g.lineWidth = e; g.beginPath(); for (let i = 0; i < L.length; i += 2) { g.moveTo(L[i], L[i + 1]); g.lineTo(L[i] + 0.01, L[i + 1]); } g.stroke(); });
      g.restore(); }
    g.save(); g.globalCompositeOperation = 'lighter'; g.lineCap = 'round'; g.lineJoin = 'round';
    // instruments : trois cercles fins gradués qui tournent chacun à leur vitesse
    const px = base / 600, tourne = (r, tirets, vit, a, ep) => { g.setLineDash(tirets.map(x => x * px)); g.lineDashOffset = -T * vit * px; g.strokeStyle = rgba(c, a * vie * (1 - 0.75 * S.veille)); g.lineWidth = ep * px; g.beginPath(); g.arc(cx, cy, R * r, 0, TAU); g.stroke(); };
    tourne(0.68, [2, 5], 6, 0.5, 1.2); tourne(0.76, [22, 7, 3, 7], -9 - 40 * S.pense, 0.32, 1); tourne(0.84, [1, 8], 4, 0.55, 3.2); g.setLineDash([]); g.lineCap = 'butt';
    [[0.35, 0.3, AMBRE, 0.75], [1.0, 0.16, clair(c, 0.5), 0.7]].forEach(([d, l, coul, a], n) => { const o = d + (n ? -1 : 1) * T * (0.12 + 0.5 * S.pense); g.strokeStyle = rgba(coul, a * vie * (1 - S.veille)); g.lineWidth = 6 * px; g.beginPath(); g.arc(cx, cy, R * 0.76, o, o + l); g.stroke(); });
    g.lineCap = 'round';
    // le voile : 40 fils ; au repos ils se superposent et font un cercle net, avec la voix ils s'écartent
    const f1 = T * 0.7, f2 = T * 0.95, f3 = T * 1.5;
    if (S.veille > 0.4) g.setLineDash([0.5 * px, 9 * px]);                                 // veille : le cercle n'est plus qu'un pointillé
    g.lineJoin = 'bevel'; const net = 1 - Math.min(1, ouvert * 6);
    for (let q = 0; q < PAQUETS; q++) {                                                    // les fils sont tracés par paquets : 6 tracés au lieu de 44, bien plus léger
      g.beginPath();
      for (let j = q; j < FILS; j += PAQUETS) {
        const u = j / (FILS - 1), ecart = 0.25 + 0.75 * u;
        for (let i = 0; i <= PAS; i++) {
          const th = i / PAS * TAU, env = 0.75 + 0.35 * Math.sin(th - T * 0.5) + 0.25 * Math.sin(2 * th + T * 0.4);
          const r = R * (1 + ouvert * env * (0.8 * ecart * Math.sin(2 * th + f1 + u * 2.3) + 0.8 * ecart * Math.sin(3 * th - f2 + u * 3) + 0.3 * u * Math.sin(5 * th + f3) + 0.3 * u));
          const x = cx + COS[i] * r, y = cy + SIN[i] * r; if (i) g.lineTo(x, y); else g.moveTo(x, y);
        }
      }
      g.strokeStyle = rgba(clair(c, 0.2 - 0.03 * q), 0.34 * (0.75 + 0.25 * net) * (1 - 0.35 * S.veille)); g.lineWidth = (1 + 1.6 * net) * px; g.stroke();
    }
    g.setLineDash([]);
    if (S.pense > 0.05) for (let k = 0; k < 11; k++) {                                    // réflexion : une comète fait le tour
      const o = T * 3.1 - k * 0.11; g.strokeStyle = rgba(clair(c, 0.6), S.pense * (1 - k / 11) * 0.9); g.lineWidth = (5.5 - k * 0.4) * px; g.beginPath(); g.arc(cx, cy, R, o - 0.12, o); g.stroke(); }
    g.restore(); halo(g, cnv, W, H, 0.8);
    g.save(); g.globalCompositeOperation = 'lighter';
    // poussière de lumière autour, poussée vers l'extérieur par la voix
    const PB = [[], [], [], []]; g.lineCap = 'round';
    for (const p of POUSSIERE) { const a = p.a + T * p.v, r = R * (p.r + S.voix * 0.22 * p.t), al = (0.25 + 0.55 * Math.abs(Math.sin(T * 0.8 + p.ph))) * (1.7 - p.r) * 1.3; PB[Math.max(0, Math.min(3, Math.floor(al * 5)))].push(cx + Math.cos(a) * r, cy + Math.sin(a) * r); }
    PB.forEach((L, n) => { g.strokeStyle = rgba(clair(c, 0.4), (0.14 + n * 0.2) * vie); g.lineWidth = (2.2 + n * 0.5) * px; g.beginPath(); for (let i = 0; i < L.length; i += 2) { g.moveTo(L[i], L[i + 1]); g.lineTo(L[i] + 0.01, L[i + 1]); } g.stroke(); });
    g.restore();
  }

  /* ---------- branchement sur VISAGE ---------- */
  const DESSINS = { tourbillon, cercle }, dessinerVisage = VISAGE.dessiner;
  VISAGE.forme = 'cercle'; VISAGE.formeAvant = 'cercle'; VISAGE.passage = -1e9;
  VISAGE.poserForme = function (nom) { if (nom === 'visage' || DESSINS[nom]) this.forme = this.formeAvant = nom; };   // au démarrage : sans fondu
  VISAGE.choisirForme = function (nom) { if (nom === this.forme || (nom !== 'visage' && !DESSINS[nom])) return; this.formeAvant = this.forme; this.forme = nom; this.passage = performance.now(); };
  VISAGE.dessiner = function (t) {
    if (!this.cnv) return;
    // changement de forme : l'ancienne s'efface (0,25 s), la nouvelle apparaît (0,5 s)
    const d = (performance.now() - this.passage) / 1000, nom = d < 0.25 ? this.formeAvant : this.forme;
    if (this.cnv.dataset.forme !== nom) { this.cnv.dataset.forme = nom; }
    this.cnv.style.opacity = d < 0.25 ? 1 - d / 0.25 : Math.min(1, (d - 0.25) / 0.5);
    if (nom === 'visage') return dessinerVisage.call(this, t);
    const maintenant = performance.now(), dt = Math.min(0.06, (maintenant - S.avant) / 1000 || 0.016), fige = t === 0; S.avant = maintenant;
    const parle = this.etat === 'parle', pense = this.etat === 'reflechit' && !this.veille, st = this.style;
    this.disp += (this.veille - this.disp) * (this.veille ? 0.012 : 0.06); if (Math.abs(this.veille - this.disp) < 0.002) this.disp = this.veille;
    const voulu = parle ? this.ouverture : 0; this.bouche += (voulu - this.bouche) * (voulu > this.bouche ? 0.55 : 0.25);
    if (this.geste) { if (!this._gesteVu) { S.pulse = 1; this._gesteVu = true; } if (maintenant - this.debutGeste > 1300) this.geste = null; } else this._gesteVu = false;   // un geste du visage devient une pulsation
    const va = (cle, but, v) => { S[cle] = fige ? but : S[cle] + (but - S[cle]) * (1 - Math.exp(-dt * v)); };
    va('pense', pense ? 1 : 0, 3.2); va('parle', parle ? 1 : 0, 4); va('voix', this.bouche, this.bouche > S.voix ? 14 : 5); va('veille', this.disp, nom === 'cercle' && this.disp < S.veille ? 1.7 : 12);   // cercle : au réveil, la planète prend le temps de se reformer
    va('pulse', 0, 3);
    va('lx', this.cibleX, 2); va('ly', this.cibleY, 2);
    if (!fige) S.tour += dt * (0.42 + 1.9 * S.pense + 0.7 * S.parle + 1.1 * S.voix) * (1 - (nom === 'cercle' ? 0.1 : 0.75) * S.veille) * (0.7 + 0.3 * st.vit);
    const c = this.cnv, W = c.width, H = c.height, coul = melange(this.couleur, AMBRE, S.pense * 0.9);
    this.g.clearRect(0, 0, W, H); DESSINS[nom](this.g, c, W, H, coul, t || 1, st);
  };
}
