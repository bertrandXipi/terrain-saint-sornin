// Géométrie 2D (x = est, y = nord, mètres), règles de la zone UC, soleil.

export const SURFACE = 1211;
export const UC = { routeMax: 10, limite: 3, enLimite: 0.25, emprise: 0.5, pleineTerre: 0.4, egout: 7, faitage: 10, penteMin: 20, penteMax: 35, terrasse: 33.4 };

// ---------- Géométrie ----------
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1]];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1]];
export const mul = (a, k) => [a[0] * k, a[1] * k];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1];
export const len = a => Math.hypot(a[0], a[1]);
export const norm = a => mul(a, 1 / len(a));

export function aire(r) { let s = 0; for (let i = 0; i < r.length; i++) { const a = r[i], b = r[(i + 1) % r.length]; s += a[0] * b[1] - b[0] * a[1]; } return Math.abs(s) / 2; }
export function centre(r) { const n = r.length; return [r.reduce((s, p) => s + p[0], 0) / n, r.reduce((s, p) => s + p[1], 0) / n]; }
export function dedans(p, r) {
  let c = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const a = r[i], b = r[j];
    if ((a[1] > p[1]) !== (b[1] > p[1]) && p[0] < (b[0] - a[0]) * (p[1] - a[1]) / (b[1] - a[1]) + a[0]) c = !c;
  }
  return c;
}
export function projSeg(p, a, b) { const ab = sub(b, a), t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / dot(ab, ab))); return add(a, mul(ab, t)); }
export function distSeg(p, a, b) { return len(sub(p, projSeg(p, a, b))); }
function coupe(a, b, c, d) {
  const o = (p, q, r) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) !== o(a, b, d) && o(c, d, a) !== o(c, d, b);
}
// Distance mini polygone ↔ polyligne, avec les deux points les plus proches
export function distPolyLigne(poly, ligne) {
  let best = { d: Infinity, p: null, q: null };
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    for (let j = 0; j < ligne.length - 1; j++) {
      const c = ligne[j], d = ligne[j + 1];
      if (coupe(a, b, c, d)) return { d: 0, p: a, q: a };
      for (const [p, s0, s1] of [[a, c, d], [c, a, b], [d, a, b]]) {
        const q = projSeg(p, s0, s1), dd = len(sub(p, q));
        if (dd < best.d) best = s0 === c ? { d: dd, p, q } : { d: dd, p: q, q: p };
      }
    }
  }
  return best;
}
// Rectangle (centre local cx, cy ; taille w × d) → anneau monde, pour une maison posée en (X, Y) tournée de rot (rad, sens trigo)
export function rectMonde(r, X, Y, rot) {
  const c = Math.cos(rot), s = Math.sin(rot);
  return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => {
    // local : x à droite, y vers l'avant ; « avant » = −y monde quand rot = 0 (jardin au sud)
    const lx = r.cx + u * r.w / 2, ly = -(r.cy + v * r.d / 2);
    return [X + lx * c - ly * s, Y + lx * s + ly * c];
  });
}

// ---------- Terrain ----------
// À partir des parcelles ZH 193 et ZH 194 : contour réuni, alignement (route), limites latérales et fond.
export function terrainDepuis(z193, z194) {
  // Sommets communs aux deux parcelles = B, C ; ZH 194 seule = A, D (bord route) ; ZH 193 seule = E, F (fond).
  const pareil = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]) < 0.3;
  const uniq = r => r.filter((p, i) => !r.slice(0, i).some(q => pareil(p, q)));
  const a = uniq(z193), b = uniq(z194);
  const communs = a.filter(p => b.some(q => pareil(p, q)));
  const ouest = (r) => [...r].sort((p, q) => p[0] - q[0]);
  const [B, C] = ouest(communs);
  const [A, D] = ouest(b.filter(p => !communs.some(q => pareil(p, q))));
  const [E, F] = ouest(a.filter(p => !communs.some(q => pareil(p, q))));
  const contour = [A, D, C, F, E, B];
  const ex = norm(sub(D, A)); // axe de la façade sur rue (vers l'est)
  return {
    contour, A, B, C, D, E, F,
    route: [A, D], ouest: [A, B, E], est: [D, C, F], sud: [E, F],
    angle: Math.atan2(ex[1], ex[0]), ex, ey: [-ex[1], ex[0]], centre: centre([A, D, F, E]),
    largeur: len(sub(D, A)), profondeur: len(sub(add(A, mul(sub(D, A), .5)), add(E, mul(sub(F, E), .5)))),
  };
}

// ---------- Contrôle des règles ----------
export function controler(T, maison, pose) {
  const { X, Y, rot } = pose;
  const polys = maison.rects.map(r => rectMonde(r, X, Y, rot));
  const tous = polys.flat();
  const st = maison.stats;
  const res = [];
  const dans = tous.every(p => dedans(p, T.contour));
  res.push({ id: "dans", ok: dans });
  const dRoute = Math.min(...polys.map(p => distPolyLigne(p, T.route).d));
  const proche = polys.map(p => distPolyLigne(p, T.route)).sort((a, b) => a.d - b.d)[0];
  res.push({ id: "route", ok: dans && dRoute <= UC.routeMax, d: dRoute, seg: proche });
  for (const cote of ["ouest", "est", "sud"]) {
    const m = polys.map(p => distPolyLigne(p, T[cote])).sort((a, b) => a.d - b.d)[0];
    res.push({ id: "lim", cote, ok: dans && (m.d <= UC.enLimite || m.d >= UC.limite), d: m.d, seg: m });
  }
  const emp = st.emprise;
  res.push({ id: "emp", ok: emp <= UC.emprise * SURFACE, m: emp, p: 100 * emp / SURFACE });
  const terr = maison.terrasse ? maison.terrasse.w * maison.terrasse.d : 0;
  const allee = Math.max(0, dRoute) * 3.2 + 30; // allée 3,2 m + 2 places de stationnement
  const pt = (SURFACE - emp - terr - allee) / SURFACE;
  res.push({ id: "pt", ok: pt >= UC.pleineTerre, p: 100 * pt });
  res.push({ id: "h", ok: st.egout <= UC.egout && st.faitage <= UC.faitage, e: st.egout, f: st.faitage });
  res.push({ id: "toit", ok: st.pente >= UC.penteMin && st.pente <= UC.penteMax && st.toitTerr <= UC.terrasse, pente: st.pente, terr: st.toitTerr });
  return { res, polys, nbOk: res.filter(r => r.ok).length, nb: res.length };
}

// Aimant : colle la maison à une limite quand elle en est à moins de 0,7 m
export function aimanter(T, maison, pose) {
  for (const cote of ["ouest", "est", "sud", "route"]) {
    const polys = maison.rects.map(r => rectMonde(r, pose.X, pose.Y, pose.rot));
    const m = polys.map(p => distPolyLigne(p, T[cote])).sort((a, b) => a.d - b.d)[0];
    if (cote !== "route" && m.d > 0.02 && m.d < 0.7 && m.p) {
      const v = sub(m.q, m.p); pose.X += v[0] * 0.98; pose.Y += v[1] * 0.98;
    }
  }
  return pose;
}

// Recherche du meilleur emplacement : toutes règles vertes, jardin au sud, maison près de la route
export function meilleurePose(T, maison) {
  let best = null;
  const rots = [T.angle, T.angle + Math.PI / 2, T.angle - Math.PI / 2];
  for (const rot of rots) for (let v = 2; v <= 30; v += 0.5) for (let u = -10; u <= 10; u += 0.25) {
    const P = add(add(T.A, mul(sub(T.D, T.A), .5)), add(mul(T.ex, u), mul(T.ey, -v)));
    let pose = { X: P[0], Y: P[1], rot };
    const c = controler(T, maison, pose);
    if (c.nbOk < c.nb) continue;
    const dr = c.res[1].d; // façade idéalement à 5 m de la route : place pour l'allée, jardin maximal au sud
    const score = Math.abs(dr - 5) + (rot === T.angle ? 0 : 4) + Math.abs(u) * 0.02;
    if (!best || score < best.score) best = { score, pose };
  }
  return best && best.pose;
}

// ---------- Soleil (formules de SunCalc, V. Agafonkin, BSD) ----------
const rad = Math.PI / 180, J1970 = 2440588, J2000 = 2451545, e = rad * 23.4397;
const toDays = d => d.valueOf() / 864e5 - 0.5 + J1970 - J2000;
const decl = (l, b) => Math.asin(Math.sin(b) * Math.cos(e) + Math.cos(b) * Math.sin(e) * Math.sin(l));
const ra = (l, b) => Math.atan2(Math.sin(l) * Math.cos(e) - Math.tan(b) * Math.sin(e), Math.cos(l));
function soleilCoords(d) {
  const M = rad * (357.5291 + 0.98560028 * d);
  const C = rad * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M));
  const L = M + C + rad * 102.9372 + Math.PI;
  return { dec: decl(L, 0), ra: ra(L, 0) };
}
// Renvoie azimut (depuis le nord, sens horaire) et hauteur en radians
export function soleil(date, lat, lon) {
  const lw = rad * -lon, phi = rad * lat, d = toDays(date), c = soleilCoords(d);
  const H = rad * (280.16 + 360.9856235 * d) - lw - c.ra;
  const az = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(phi) - Math.tan(c.dec) * Math.cos(phi));
  const h = Math.asin(Math.sin(phi) * Math.sin(c.dec) + Math.cos(phi) * Math.cos(c.dec) * Math.cos(H));
  return { azimut: az + Math.PI, hauteur: h };
}
// Heure légale française (UTC+1, UTC+2 du dernier dimanche de mars au dernier dimanche d'octobre)
export function dateLocale(annee, jour, heure) {
  const dernierDim = m => { const d = new Date(Date.UTC(annee, m + 1, 0)); return d.getUTCDate() - d.getUTCDay(); };
  const d0 = new Date(Date.UTC(annee, 0, 1)); d0.setUTCDate(jour);
  const m = d0.getUTCMonth(), j = d0.getUTCDate();
  const ete = (m > 2 && m < 9) || (m === 2 && j >= dernierDim(2)) || (m === 9 && j < dernierDim(9));
  return new Date(d0.getTime() + (heure - (ete ? 2 : 1)) * 3600e3);
}
export function leverCoucher(annee, jour, lat, lon) {
  let lever = null, coucher = null, hmax = -1, prev = null;
  for (let t = 0; t <= 24; t += 1 / 60) {
    const s = soleil(dateLocale(annee, jour, t), lat, lon);
    hmax = Math.max(hmax, s.hauteur);
    if (prev !== null) { if (prev < -0.0145 && s.hauteur >= -0.0145) lever = t; if (prev >= -0.0145 && s.hauteur < -0.0145) coucher = t; }
    prev = s.hauteur;
  }
  return { lever, coucher, hmax };
}
