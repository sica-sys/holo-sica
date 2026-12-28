/* Cerveau holographique pour Holo : forme anatomique fabriquée par le code (hémisphères plissés, cervelet, tronc),
   dessinée en points lumineux avec halo ; graphe de neurones à l'intérieur (style Logseq) dont les liens s'allument
   au passage des influx ; bande de lumière « respiration » qui monte et descend lentement. Aucun modèle téléchargé. */
const CERVEAU = (() => {
  // bruit 3D simple (valeurs aléatoires lissées), graine fixe
  const P = new Uint8Array(512); { let s = 97; const p = [...Array(256).keys()]; for (let i = 255; i > 0; i--) { s = s * 16807 % 2147483647; const j = s % (i + 1); [p[i], p[j]] = [p[j], p[i]]; } for (let i = 0; i < 512; i++) P[i] = p[i & 255]; }
  const fade = t => t * t * (3 - 2 * t), lerp = (a, b, t) => a + (b - a) * t;
  const h3 = (x, y, z) => P[(P[(P[x & 255] + y) & 255] + z) & 255] / 255;
  function bruit(x, y, z) {
    const X = Math.floor(x), Y = Math.floor(y), Z = Math.floor(z), u = fade(x - X), v = fade(y - Y), w = fade(z - Z);
    return lerp(lerp(lerp(h3(X, Y, Z), h3(X + 1, Y, Z), u), lerp(h3(X, Y + 1, Z), h3(X + 1, Y + 1, Z), u), v),
                lerp(lerp(h3(X, Y, Z + 1), h3(X + 1, Y, Z + 1), u), lerp(h3(X, Y + 1, Z + 1), h3(X + 1, Y + 1, Z + 1), u), v), w) * 2 - 1;
  }
  let graine = 31; const hasard = () => (graine = graine * 16807 % 2147483647) / 2147483647;
  const sphere = () => { const a = hasard() * 6.2832, y = hasard() * 2 - 1, r = Math.sqrt(1 - y * y); return [Math.cos(a) * r, y, Math.sin(a) * r]; };

  // --- la forme : x gauche-droite, y haut, z avant (+) ; unité ≈ demi-largeur du cerveau ---
  const pts = [];   // [x, y, z, type] type 0 = pli (sillon), 1 = remplissage, 2 = cervelet, 3 = tronc
  function hemisphere(c, u) {
    let [x, y, z] = u;
    let X = c * 0.37 + x * 0.42, Y = 0.12 + y * 0.5, Z = z * 0.86;
    if (Y < 0.05) Y = 0.05 + (Y - 0.05) * 0.55;                         // dessous aplati
    X *= 0.88 + 0.12 * (Z + 0.86) / 1.72 * 1.2 - 0.06;                   // avant un peu plus étroit
    const temporal = Math.max(0, -y) * Math.exp(-(((z - 0.15) / 0.38) ** 2)) * Math.max(0, x * c); // lobe temporal qui descend sur le côté
    Y -= temporal * 0.22; X += c * temporal * 0.04;
    if (Math.abs(X) < 0.035) X = c * 0.035;                              // la fente entre les deux hémisphères
    return [X, Y, Z];
  }
  for (let n = 0; n < 26000 && pts.length < 2600; n++) {
    const c = hasard() < 0.5 ? -1 : 1, u = sphere(), q = hemisphere(c, u);
    const b = bruit(q[0] * 7.5 + 11, q[1] * 7.5, q[2] * 7.5);
    if (Math.abs(b) < 0.06) pts.push([q[0] * (1 + b * 0.25), q[1], q[2], 0]);       // les plis : lignes sinueuses sur la surface
    else if (hasard() < 0.025) pts.push([...q, 1]);
  }
  for (let n = 0; n < 9000; n++) {                                         // cervelet : à l'arrière en bas, fines lamelles horizontales
    const u = sphere(), X = u[0] * 0.5, Y = -0.3 + u[1] * 0.2, Z = -0.6 + u[2] * 0.27;
    if (Math.abs(Math.sin(Y * 70 + bruit(X * 4, Y * 4, Z * 4) * 2)) < 0.22 && u[2] < 0.6) pts.push([X, Y, Z, 2]);
    if (pts.length > 3300) break;
  }
  for (let n = 0; n < 160; n++) { const a = hasard() * 6.2832, y = -0.25 - hasard() * 0.6, r = 0.12 - (y + 0.25) * 0.05; pts.push([Math.cos(a) * r, y, -0.28 + Math.sin(a) * r * 0.9 - (y + 0.25) * 0.15, 3]); }

  // --- graphe de neurones (style Logseq) à l'intérieur : construit pour chaque forme ---
  function graphe(interieur) {   // interieur(c) → un point [x,y,z] dans l'hémisphère c (-1 gauche, 1 droite)
    const noeuds = []; while (noeuds.length < 38) noeuds.push(interieur(noeuds.length % 2 ? 1 : -1));
    const liens = [], vu = new Set();
    noeuds.forEach((p, i) => noeuds.map((q, j) => [j, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2]).sort((a, b) => a[1] - b[1]).slice(1, 3)
      .forEach(([j]) => { const k = Math.min(i, j) + '-' + Math.max(i, j); if (!vu.has(k)) { vu.add(k); liens.push([i, j]); } }));
    for (let k = 0; k < 6; k++) { const i = Math.floor(hasard() * 19) * 2, j = Math.floor(hasard() * 19) * 2 + 1; liens.push([i, j]); }   // ponts entre les deux moitiés
    const departs = noeuds.map(() => []); liens.forEach((l, k) => { departs[l[0]].push(k); departs[l[1]].push(k); });
    return { noeuds, liens, departs, eclat: new Float32Array(noeuds.length), lienLum: new Float32Array(liens.length), influx: [] };
  }
  const FORMES = { code: Object.assign({ pts, aretes: null }, graphe(c => { const u = sphere(), k = 0.25 + hasard() * 0.5; return hemisphere(c, [u[0] * k, u[1] * k, u[2] * k]); })) };
  if (typeof MODELE_CERVEAU !== 'undefined') {   // le vrai modèle (NIH 3D / 3DRT Studios, CC BY 4.0) : l'avant est vers -z dans le fichier, on retourne
    const V = MODELE_CERVEAU.v, S = MODELE_CERVEAU.s, mp = [];
    for (let i = 0; i < S.length; i += 6) mp.push([S[i], S[i + 1], -S[i + 2], 0]);   // un point de surface sur deux
    for (let i = 0; i < V.length; i += 3) mp.push([V[i], V[i + 1], -V[i + 2], 4]);
    const surf = mp.filter(q => q[1] > -0.25);
    FORMES.modele = Object.assign({ pts: mp, aretes: MODELE_CERVEAU.e, sommets: V }, graphe(c => {
      let q; do { q = surf[Math.floor(hasard() * surf.length)]; } while (Math.sign(q[0]) !== c);
      const k = 0.3 + hasard() * 0.45; return [q[0] * k, 0.15 + (q[1] - 0.15) * k, q[2] * k]; }));
  }

  // petites images de point lumineux (dessinées une fois : bien plus rapide que des dégradés à chaque image)
  const sprite = (coul, taille) => { const c = document.createElement('canvas'); c.width = c.height = taille; const g = c.getContext('2d'), m = taille / 2;
    const gr = g.createRadialGradient(m, m, 0, m, m, m); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, coul); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, taille, taille); return c; };
  let sprites = null, couleurSprites = '';
  const buf = document.createElement('canvas'), bg = buf.getContext('2d', { willReadFrequently: true }), petit1 = document.createElement('canvas'), petit2 = document.createElement('canvas');
  // willReadFrequently : le tampon reste côté processeur ; avec des milliers de petits points, WebKitGTK va 3 fois plus vite ainsi (mesuré)
  let tPrec = 0, image = 0;

  /* dessiner(g, opts) : g = contexte du canevas ; opts.proj(x,y,z) → [écranX, écranY, profondeur 0..1, échelle px]
     opts.t (ms), opts.pense (bool), opts.couleur [r,v,b], opts.force (0..1 visibilité), opts.respire (bool), opts.graphe (bool), opts.halo (bool) */
  function dessiner(g, o) {
    const W = g.canvas.width, H = g.canvas.height, t = o.t, dt = Math.min(0.05, Math.max(0, (t - tPrec) / 1000)); tPrec = t;
    if (o.force < 0.01) return;
    const refaire = !o.unSurDeux || (image++ % 2 === 0) || buf.width !== Math.ceil(W * (o.qualite || 0.5));   // option : le cerveau n'est recalculé qu'une image sur deux (30 par seconde), on réaffiche la dernière entre-temps
    if (refaire) {
    const [r, v, b] = o.couleur, chaud = o.pense ? 1 : 0;
    const cle = r + ',' + v + ',' + b;
    if (cle !== couleurSprites) { couleurSprites = cle;
      sprites = { froid: sprite(`rgba(${Math.min(255, r + 90)},${Math.min(255, v + 70)},${Math.min(255, b + 60)},0.6)`, 32), chaud: sprite('rgba(255,214,150,0.65)', 32), blanc: sprite('rgba(230,250,255,0.7)', 32) }; }
    const Q = o.qualite || 0.5, BW = Math.ceil(W * Q), BH = Math.ceil(H * Q);   // le cerveau est dessiné en demi-résolution (4 fois moins de pixels), le halo cache la différence
    if (buf.width !== BW || buf.height !== BH) { buf.width = BW; buf.height = BH; petit1.width = Math.ceil(BW / 3); petit1.height = Math.ceil(BH / 3); petit2.width = Math.ceil(BW / 8); petit2.height = Math.ceil(BH / 8); }
    bg.setTransform(1, 0, 0, 1, 0, 0); bg.clearRect(0, 0, BW, BH); bg.setTransform(Q, 0, 0, Q, 0, 0); bg.globalCompositeOperation = 'lighter';
    // respiration : une bande de lumière douce qui monte (4,5 s) puis redescend (4,5 s)
    const phase = (Math.sin(t / 9000 * 6.2832 - 1.5708) + 1) / 2, bande = -0.95 + phase * 1.75, souffle = 0.85 + 0.15 * phase;
    const sp = o.pense ? sprites.chaud : sprites.froid, F = (o.mode === 'modele' && FORMES.modele) || FORMES.code, pts = F.pts;
    const { noeuds, liens, departs, eclat, lienLum, influx } = F;
    if (F.aretes) {   // le maillage du modèle en fils très fins (comme la vidéo), plus clairs dans la bande de respiration
      const V = F.sommets, SP = []; for (let i = 0; i < V.length; i += 3) SP.push(o.couperBas && V[i + 1] < o.couperBas ? null : o.proj(V[i], V[i + 1], -V[i + 2]));
      const cl = o.pense ? '255,222,170' : `${Math.min(255, r + 90)},${Math.min(255, v + 70)},${Math.min(255, b + 60)}`, E = F.aretes;
      const chemins = [new Path2D(), new Path2D(), new Path2D()];
      for (let k = 0; k < E.length; k += 2) { const A = SP[E[k]], B = SP[E[k + 1]]; if (!A || !B) continue; const c = chemins[Math.max(0, Math.min(2, Math.floor((A[2] + B[2]) * 1.5)))]; c.moveTo(A[0], A[1]); c.lineTo(B[0], B[1]); }
      bg.lineWidth = 0.6 / Q * 0.7; chemins.forEach((c, n) => { bg.strokeStyle = `rgba(${cl},${(o.force * (0.05 + n * 0.06) * souffle).toFixed(3)})`; bg.stroke(c); });
    }
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i]; if (o.couperBas && q[1] < o.couperBas) continue; const s = o.proj(q[0], q[1], q[2]); if (!s) continue;
      const lum = o.respire ? Math.exp(-(((q[1] - bande) / 0.16) ** 2)) : 0;
      const al = o.force * (q[3] === 1 ? 0.3 : q[3] === 4 ? 0.4 : 0.5) * (0.3 + 0.7 * s[2]) * souffle + lum * 0.55 * o.force;
      if (al < 0.02) continue;
      const tl = s[3] * (q[3] === 1 ? 0.007 : 0.009) * (0.7 + 0.5 * s[2]) * (1 + lum * 0.6);
      bg.globalAlpha = Math.min(1, al); bg.drawImage(lum > 0.4 ? sprites.blanc : sp, s[0] - tl, s[1] - tl, tl * 2, tl * 2);
    }
    if (o.graphe) {
      // influx : naissent, voyagent sur un lien, l'allument ; à l'arrivée le neurone s'éclaire et peut relancer un influx
      if (Math.random() < (o.pense ? 9 : 0.8) * dt && influx.length < 40) { const k = Math.floor(Math.random() * liens.length); influx.push({ k, u: 0, sens: Math.random() < 0.5, v: 0.5 + Math.random() * 0.5 }); }
      for (let n = influx.length - 1; n >= 0; n--) { const z = influx[n]; z.u += dt * z.v * (o.pense ? 1.4 : 0.55); lienLum[z.k] = Math.max(lienLum[z.k], 1);
        if (z.u >= 1) { const l = liens[z.k], arr = z.sens ? l[1] : l[0]; eclat[arr] = 1; influx.splice(n, 1);
          if (Math.random() < (o.pense ? 0.6 : 0.2) && influx.length < 40) { const d = departs[arr], k2 = d[Math.floor(Math.random() * d.length)]; if (k2 !== z.k) influx.push({ k: k2, u: 0, sens: liens[k2][0] === arr, v: 0.5 + Math.random() * 0.5 }); } } }
      for (let k = 0; k < liens.length; k++) lienLum[k] *= Math.pow(0.15, dt);
      for (let k = 0; k < noeuds.length; k++) eclat[k] *= Math.pow(0.08, dt);
      const NP = noeuds.map(q => o.proj(q[0], q[1], q[2]));
      const cl = o.pense ? '255,222,160' : `${Math.min(255, r + 80)},${Math.min(255, v + 60)},${Math.min(255, b + 50)}`;
      bg.globalAlpha = 1; bg.lineCap = 'round';
      liens.forEach((l, k) => { const A = NP[l[0]], B = NP[l[1]]; if (!A || !B) return; const lum = lienLum[k];
        bg.strokeStyle = `rgba(${cl},${(o.force * (0.16 + 0.6 * lum) * (0.5 + 0.5 * (A[2] + B[2]) / 2)).toFixed(3)})`; bg.lineWidth = Math.max(0.8, A[3] * (0.004 + 0.006 * lum));
        bg.beginPath(); bg.moveTo(A[0], A[1]); bg.lineTo(B[0], B[1]); bg.stroke(); });
      NP.forEach((s, k) => { if (!s) return; const e = eclat[k], rr = s[3] * (0.012 + 0.012 * e);   // neurone = petit rond plein + anneau, comme un nœud du graphe Logseq
        bg.fillStyle = `rgba(${cl},${(o.force * (0.55 + 0.45 * e)).toFixed(3)})`; bg.beginPath(); bg.arc(s[0], s[1], rr, 0, 7); bg.fill();
        bg.strokeStyle = `rgba(${cl},${(o.force * 0.35).toFixed(3)})`; bg.lineWidth = 1; bg.beginPath(); bg.arc(s[0], s[1], rr * 2, 0, 7); bg.stroke();
        if (e > 0.3) { const tl = s[3] * 0.09 * e; bg.globalAlpha = e * o.force; bg.drawImage(sprites.blanc, s[0] - tl, s[1] - tl, tl * 2, tl * 2); bg.globalAlpha = 1; } });
      influx.forEach(z => { const l = liens[z.k], A = NP[l[0]], B = NP[l[1]]; if (!A || !B) return; const u = z.sens ? z.u : 1 - z.u;
        for (let s = 4; s >= 0; s--) { const uu = z.sens ? u - s * 0.05 : u + s * 0.05; if (uu < 0 || uu > 1) continue;
          const x = A[0] + (B[0] - A[0]) * uu, y = A[1] + (B[1] - A[1]) * uu, tl = A[3] * (0.05 - s * 0.008);
          bg.globalAlpha = o.force * (1 - s / 5); bg.drawImage(s ? sp : sprites.blanc, x - tl, y - tl, tl * 2, tl * 2); } });
      bg.globalAlpha = 1;
    }
    }
    // halo (bloom) : l'image réduite puis agrandie donne un flou doux, ajouté par-dessus
    g.save(); g.globalCompositeOperation = 'lighter';
    if (o.halo) {
      if (refaire) {
      const p1 = petit1.getContext('2d'), p2 = petit2.getContext('2d');
      p1.clearRect(0, 0, petit1.width, petit1.height); p1.drawImage(buf, 0, 0, petit1.width, petit1.height);
      p2.clearRect(0, 0, petit2.width, petit2.height); p2.drawImage(petit1, 0, 0, petit2.width, petit2.height);
      }
      g.imageSmoothingEnabled = true; g.globalAlpha = 0.7; g.drawImage(petit1, 0, 0, W, H); g.globalAlpha = 0.6; g.drawImage(petit2, 0, 0, W, H);
    }
    g.globalAlpha = 1; g.drawImage(buf, 0, 0, W, H);
    g.restore();
  }
  return { dessiner, nbPoints: pts.length };
})();
