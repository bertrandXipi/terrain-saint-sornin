import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { T as TXT } from "./i18n.js";
import { MODELES, construireMaison } from "./maisons.js";
import { distSeg, SURFACE, terrainDepuis, controler, aimanter, meilleurePose, rectMonde, dedans, aire, soleil, dateLocale, leverCoucher, sub, add, mul, len } from "./regles.js";
import { CONFIG } from "./config.js";
import { V } from "./vente.js";
import { carteProgressive } from "./territoire.js";

const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
const ANNEE = new Date().getFullYear();

// ---------------- État ----------------
const E = {
  lang: "fr", panneau: null, cle: null, taille: 1, pose: null,
  jour: 172, heure: 16, gamme: "std", apport: 40000, taux: 3.3, duree: 25, ptz: false,
  calques: { parcelles: true, recul: true, cotes: true }, vue: "3d", besoinPro: "terrain",
};
const t = (k, ...a) => { const v = (TXT[E.lang] || TXT.fr)[k] ?? TXT.fr[k]; return typeof v === "function" ? v(...a) : v; };
const nf = (n, d = 0) => new Intl.NumberFormat({ fr: "fr-FR", en: "en-GB", nl: "nl-NL" }[E.lang], { maximumFractionDigits: d, minimumFractionDigits: d }).format(n);
const eur = n => new Intl.NumberFormat({ fr: "fr-FR", en: "en-GB", nl: "nl-NL" }[E.lang], { style: "currency", currency: "EUR", maximumFractionDigits: 0 }).format(n);

// ---------------- Données ----------------
const [SCENE, REL, REL3] = await Promise.all(["data/scene.json", "data/relief.json", "data/relief-3000.json"].map(u => fetch(u).then(r => r.json())));
const { lat: LAT, lon: LON } = SCENE.origine;
const ferme = r => (r.length > 2 && r[0][0] === r[r.length - 1][0] && r[0][1] === r[r.length - 1][1]) ? r.slice(0, -1) : r;
SCENE.parcelles.forEach(p => { p.anneau = ferme(p.anneau); p.num = p.num.replace(/^0+/, ""); });
const P = n => SCENE.parcelles.find(p => p.num === n);
const TER = terrainDepuis(P("ZH 193").anneau, P("ZH 194").anneau);
const Z212 = P("ZH 212");

function bilin(R, x, y) {
  const n = R.n, D = R.demi;
  let fx = (x + D) / (2 * D) * (n - 1), fy = (y + D) / (2 * D) * (n - 1);
  fx = Math.max(0, Math.min(n - 1.0001, fx)); fy = Math.max(0, Math.min(n - 1.0001, fy));
  const i = fx | 0, j = fy | 0, u = fx - i, v = fy - j, z = R.z;
  return z[j][i] * (1 - u) * (1 - v) + z[j][i + 1] * u * (1 - v) + z[j + 1][i] * (1 - u) * v + z[j + 1][i + 1] * u * v;
}
const Z0 = bilin(REL, 0, 0);
function H(x, y) {
  const m = Math.max(Math.abs(x), Math.abs(y));
  if (m <= 188) return bilin(REL, x, y) - Z0;
  const c = bilin(REL3, x, y) - Z0;
  if (m >= 200) return c;
  const k = (m - 188) / 12; return (bilin(REL, x, y) - Z0) * (1 - k) + c * k;
}
const V3 = (x, y, dz = 0) => new THREE.Vector3(x, H(x, y) + dz, -y);

// ---------------- Rendu ----------------
const canvas = $("#vue3d");
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance", logarithmicDepthBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
const scene = new THREE.Scene();
const CIEL = new THREE.Color(0xdde6ea);
scene.background = CIEL; scene.fog = new THREE.Fog(CIEL, 900, 5200);
const camera = new THREE.PerspectiveCamera(42, 1, 0.5, 16000);
const controls = new OrbitControls(camera, canvas);
controls.enableDamping = true; controls.dampingFactor = 0.08; controls.maxPolarAngle = 1.48; controls.minDistance = 8; controls.maxDistance = 1400;
controls.screenSpacePanning = false;

const hemi = new THREE.HemisphereLight(0xeaf2ff, 0x8a7d5c, 1.25); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dc, 2.6);
sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -70, right: 70, top: 70, bottom: -70, near: 50, far: 550 });
sun.shadow.bias = -0.0005; sun.shadow.normalBias = 0.08;
scene.add(sun, sun.target);

const loader = new THREE.TextureLoader();
const tex = u => { const x = loader.load(u); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = renderer.capabilities.getMaxAnisotropy(); return x; };

function sol(taille, seg, img, baisse = 0, interieur = 0) {
  const g = new THREE.PlaneGeometry(taille, taille, seg, seg); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = -p.getZ(i);
    let h = H(x, y);
    if (interieur && Math.abs(x) < interieur && Math.abs(y) < interieur) h -= baisse;
    p.setY(i, h);
  }
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: img ? tex(img) : null, roughness: 1, metalness: 0 }));
  return m;
}
const solLoin = sol(12000, 160, "img/ortho-12000.jpg", 10, 1495); solLoin.position.y = -0.8; scene.add(solLoin);
const solLarge = sol(3000, 150, "img/ortho-3000.jpg", 4, 199); solLarge.position.y = -0.18; scene.add(solLarge);
const solProche = sol(400, 200, "img/ortho-400.jpg");
solProche.receiveShadow = true;
scene.add(solProche);

// ---------------- Calque statique (parcelles) ----------------
const S1 = 2048, cv1 = document.createElement("canvas"); cv1.width = cv1.height = S1;
const px1 = ([x, y]) => [(x + 200) / 400 * S1, (200 - y) / 400 * S1];
const tex1 = new THREE.CanvasTexture(cv1); tex1.colorSpace = THREE.SRGBColorSpace; tex1.anisotropy = 8;
const calque1 = new THREE.Mesh(solProche.geometry, new THREE.MeshBasicMaterial({ map: tex1, transparent: true, depthWrite: false }));
calque1.position.y = 0.04; calque1.renderOrder = 2; scene.add(calque1);
function chemin(g, r, px) { g.beginPath(); r.forEach((p, i) => { const [a, b] = px(p); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.closePath(); }
function hachures(g, couleur, pas = 6) {
  g.save(); g.clip(); g.strokeStyle = couleur; g.lineWidth = 2;
  for (let k = -S1; k < S1 * 2; k += pas) { g.beginPath(); g.moveTo(k, 0); g.lineTo(k - S1, S1); g.stroke(); }
  g.restore();
}
function dessinerCalque1() {
  const g = cv1.getContext("2d"); g.clearRect(0, 0, S1, S1);
  if (E.calques.parcelles) {
    g.strokeStyle = "rgba(255,255,255,.55)"; g.lineWidth = 1.6;
    for (const p of SCENE.parcelles) { if (p.num === "ZH 193" || p.num === "ZH 194") continue; chemin(g, p.anneau, px1); g.stroke(); }
  }
  // ZH 212 hors vente
  chemin(g, Z212.anneau, px1); g.fillStyle = "rgba(31,30,29,.45)"; g.fill(); hachures(g, "rgba(255,255,255,.55)", 5);
  chemin(g, Z212.anneau, px1); g.strokeStyle = "rgba(255,255,255,.9)"; g.lineWidth = 2; g.setLineDash([6, 5]); g.stroke(); g.setLineDash([]);
  // Le terrain
  chemin(g, TER.contour, px1); g.fillStyle = "rgba(201,100,66,.16)"; g.fill();
  g.lineJoin = "round"; g.strokeStyle = "rgba(255,255,255,.95)"; g.lineWidth = 9; g.stroke();
  g.strokeStyle = "#c96442"; g.lineWidth = 5; g.stroke();
  tex1.needsUpdate = true;
}

// ---------------- Calque dynamique (recul, emprise de la maison) ----------------
const C2 = TER.centre, L2 = 110, S2 = 1100, cv2 = document.createElement("canvas"); cv2.width = cv2.height = S2;
const px2 = ([x, y]) => [(x - C2[0] + L2 / 2) / L2 * S2, (C2[1] + L2 / 2 - y) / L2 * S2];
const tex2 = new THREE.CanvasTexture(cv2); tex2.colorSpace = THREE.SRGBColorSpace; tex2.anisotropy = 8;
const g2 = new THREE.PlaneGeometry(L2, L2, 55, 55); g2.rotateX(-Math.PI / 2); g2.translate(C2[0], 0, -C2[1]);
{ const p = g2.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, H(p.getX(i), -p.getZ(i)) + 0.09); }
const calque2 = new THREE.Mesh(g2, new THREE.MeshBasicMaterial({ map: tex2, transparent: true, depthWrite: false }));
calque2.renderOrder = 3; scene.add(calque2);
function decale(ligne, d) { // polyligne décalée vers l'intérieur du terrain
  return ligne.map(p => { const c = sub(TER.centre, p), q = projDir(p, ligne); return add(p, mul(q, d)); });
}
function projDir(p, ligne) { // normale intérieure approximative
  const a = ligne[0], b = ligne[ligne.length - 1], v = sub(b, a), n = [-v[1], v[0]], l = len(n), k = [n[0] / l, n[1] / l];
  const c = sub(TER.centre, a); return (k[0] * c[0] + k[1] * c[1]) > 0 ? k : [-k[0], -k[1]];
}
function bande(g, ligne, d0, d1, couleur, hach) {
  const a = decale(ligne, d0), b = decale(ligne, d1).reverse();
  g.save(); chemin(g, TER.contour, px2); g.clip();
  chemin(g, [...a, ...b], px2); g.fillStyle = couleur; g.fill(); if (hach) hachures(g, hach, 7);
  g.restore();
}
function dessinerCalque2(ctrl) {
  const g = cv2.getContext("2d"); g.clearRect(0, 0, S2, S2);
  if (E.calques.recul && E.cle) {
    bande(g, TER.route, 0, 10, "rgba(47,125,58,.16)");
    for (const c of ["ouest", "est", "sud"]) bande(g, TER[c], 0.25, 3, "rgba(179,55,43,.10)", "rgba(179,55,43,.28)");
  }
  if (ctrl) {
    const okDans = ctrl.res[0].ok;
    for (const r of [MAISON.obj.terrasse, MAISON.obj.potager].filter(Boolean)) {
      chemin(g, rectMonde(r, E.pose.X, E.pose.Y, E.pose.rot), px2); g.fillStyle = "rgba(255,255,255,.18)"; g.fill();
    }
    for (const poly of ctrl.polys) {
      chemin(g, poly, px2); g.fillStyle = okDans ? "rgba(255,255,255,.25)" : "rgba(179,55,43,.35)"; g.fill();
      g.strokeStyle = ctrl.nbOk === ctrl.nb ? "#2f7d3a" : "#b3372b"; g.lineWidth = 4; g.stroke();
    }
  }
  tex2.needsUpdate = true;
}

// ---------------- Contour 3D lumineux & halo aérien du terrain ----------------
const TER_CENTRE_V3 = V3(...TER.centre, 0);
const contour3D = (() => {
  const grp = new THREE.Group();
  grp.name = "contour3d";
  const ring = TER.contour;
  // Orientation signée du polygone (pour garantir des normales strictement vers l'intérieur, sans jamais couvrir ZH 212)
  let sAire = 0;
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    sAire += a[0] * b[1] - b[0] * a[1];
  }
  const sens = sAire >= 0 ? 1 : -1;
  // Subdiviser le contour tous les ~1,5 m pour épouser fidèlement le relief H(x, y)
  const pts = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const d = len(sub(b, a));
    const n = Math.max(1, Math.ceil(d / 1.5));
    for (let k = 0; k < n; k++) {
      const f = k / n;
      pts.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]);
    }
  }
  const N = pts.length;
  const inVec = pts.map((_, i) => {
    const p0 = pts[(i - 1 + N) % N], p1 = pts[i], p2 = pts[(i + 1) % N];
    const e1 = sub(p1, p0), l1 = len(e1) || 1;
    const e2 = sub(p2, p1), l2 = len(e2) || 1;
    const n1 = [-sens * e1[1] / l1, sens * e1[0] / l1];
    const n2 = [-sens * e2[1] / l2, sens * e2[0] / l2];
    let bx = n1[0] + n2[0], by = n1[1] + n2[1];
    const bl = Math.hypot(bx, by) || 1;
    bx /= bl; by /= bl;
    const denom = Math.max(0.5, bx * n1[0] + by * n1[1]);
    const m = Math.min(2.0, 1 / denom);
    return [bx * m, by * m];
  });

  function rubanGeo(dExt, dInt, dz) {
    const pos = [], idx = [];
    for (let i = 0; i < N; i++) {
      const p = pts[i], v = inVec[i];
      const ox = p[0] + v[0] * dExt, oy = p[1] + v[1] * dExt;
      const ix = p[0] + v[0] * dInt, iy = p[1] + v[1] * dInt;
      pos.push(ox, H(ox, oy) + dz, -oy);
      pos.push(ix, H(ix, iy) + dz, -iy);
    }
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const a0 = i * 2, a1 = i * 2 + 1, b0 = j * 2, b1 = j * 2 + 1;
      idx.push(a0, b0, b1, a0, b1, a1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }

  // Remplissage chaud translucide sur ZH 194 ([A,D,C,B]) + ZH 193 ([B,C,F,E]) en suivant le relief
  function quadRelief(p00, p10, p11, p01, nx, ny, dz) {
    const pos = [], idx = [];
    for (let j = 0; j <= ny; j++) {
      const v = j / ny;
      for (let i = 0; i <= nx; i++) {
        const u = i / nx;
        const x = (1 - u) * (1 - v) * p00[0] + u * (1 - v) * p10[0] + u * v * p11[0] + (1 - u) * v * p01[0];
        const y = (1 - u) * (1 - v) * p00[1] + u * (1 - v) * p10[1] + u * v * p11[1] + (1 - u) * v * p01[1];
        pos.push(x, H(x, y) + dz, -y);
      }
    }
    const stride = nx + 1;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const a = j * stride + i, b = a + 1, c = a + stride, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    return g;
  }
  const matFill = new THREE.MeshBasicMaterial({ color: 0xe85d32, transparent: true, opacity: 0.30, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const fill194 = new THREE.Mesh(quadRelief(TER.A, TER.D, TER.C, TER.B, 8, 2, 0.14), matFill);
  const fill193 = new THREE.Mesh(quadRelief(TER.B, TER.C, TER.F, TER.E, 8, 24, 0.14), matFill);
  fill194.renderOrder = fill193.renderOrder = 4;
  grp.add(fill194, fill193);

  // Contour net au sol (strictement à l'intérieur de TER.contour, plaqué sur le relief sans parallaxe de près)
  const matProcheBlanc = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const matProcheTerra = new THREE.MeshBasicMaterial({ color: 0xe85d32, transparent: true, opacity: 0.95, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rubanProcheBlanc = new THREE.Mesh(rubanGeo(0, 0.42, 0.06), matProcheBlanc);
  const rubanProcheTerra = new THREE.Mesh(rubanGeo(0.08, 0.34, 0.075), matProcheTerra);
  rubanProcheBlanc.renderOrder = 5; rubanProcheTerra.renderOrder = 5;
  grp.add(rubanProcheBlanc, rubanProcheTerra);

  // Ruban périmétrique renforcé pour la vue aérienne lointaine (strictement intérieur, fondu en douceur en approchant)
  const matLoinBlanc = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const matLoinTerra = new THREE.MeshBasicMaterial({ color: 0xf26436, transparent: true, opacity: 0.96, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const rubanLoinBlanc = new THREE.Mesh(rubanGeo(0, 1.05, 0.22), matLoinBlanc);
  const rubanLoinTerra = new THREE.Mesh(rubanGeo(0.95, 2.95, 0.25), matLoinTerra);
  rubanLoinBlanc.renderOrder = 5; rubanLoinTerra.renderOrder = 5;
  grp.add(rubanLoinBlanc, rubanLoinTerra);

  // Halo vertical translucide (rideau lumineux doux dégradé vers transparent en haut, ~12 m de haut de loin)
  const cvH = document.createElement("canvas"); cvH.width = 4; cvH.height = 128;
  const gH = cvH.getContext("2d");
  const grad = gH.createLinearGradient(0, 128, 0, 0); // bas (v=0) -> haut (v=1)
  grad.addColorStop(0.0, "rgba(255, 248, 242, 0.98)");
  grad.addColorStop(0.12, "rgba(232, 93, 50, 0.88)");
  grad.addColorStop(0.42, "rgba(232, 93, 50, 0.46)");
  grad.addColorStop(0.75, "rgba(232, 93, 50, 0.14)");
  grad.addColorStop(1.0, "rgba(232, 93, 50, 0.0)");
  gH.fillStyle = grad; gH.fillRect(0, 0, 4, 128);
  const texHalo = new THREE.CanvasTexture(cvH);
  texHalo.colorSpace = THREE.SRGBColorSpace;
  texHalo.wrapS = THREE.ClampToEdgeWrapping; texHalo.wrapT = THREE.ClampToEdgeWrapping;

  const hPos = new Float32Array((N + 1) * 2 * 3);
  const hUv = new Float32Array((N + 1) * 2 * 2);
  const hBaseY = new Float32Array(N + 1);
  const hIdx = [];
  for (let i = 0; i <= N; i++) {
    const p = pts[i % N], y0 = H(p[0], p[1]) + 0.18;
    hBaseY[i] = y0;
    const vi = i * 6;
    hPos[vi] = p[0]; hPos[vi + 1] = y0; hPos[vi + 2] = -p[1];
    hPos[vi + 3] = p[0]; hPos[vi + 4] = y0 + 12; hPos[vi + 5] = -p[1];
    const ui = i * 4;
    hUv[ui] = i / N; hUv[ui + 1] = 0;
    hUv[ui + 2] = i / N; hUv[ui + 3] = 1;
    if (i < N) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      hIdx.push(a, c, d, a, d, b);
    }
  }
  const gHalo = new THREE.BufferGeometry();
  const hPosAttr = new THREE.BufferAttribute(hPos, 3);
  gHalo.setAttribute("position", hPosAttr);
  gHalo.setAttribute("uv", new THREE.BufferAttribute(hUv, 2));
  gHalo.setIndex(hIdx);
  const matHalo = new THREE.MeshBasicMaterial({ map: texHalo, transparent: true, opacity: 0.94, depthWrite: false, side: THREE.DoubleSide, fog: false });
  const haloMesh = new THREE.Mesh(gHalo, matHalo);
  haloMesh.renderOrder = 6;
  grp.add(haloMesh);

  // Ne jamais interférer avec le raycasting de placement/drag de maison
  grp.traverse(o => { if (o.isMesh) o.raycast = () => {}; });
  scene.add(grp);

  let kPrec = -1;
  return {
    maj(dist) {
      const u = Math.max(0, Math.min(1, (dist - 180) / (900 - 180)));
      const k = u * u * (3 - 2 * u);
      if (Math.abs(k - kPrec) < 0.002) return k;
      kPrec = k;
      const visLoin = k > 0.01;
      fill194.visible = fill193.visible = visLoin;
      matFill.opacity = 0.30 * k;
      rubanLoinBlanc.visible = rubanLoinTerra.visible = visLoin;
      matLoinBlanc.opacity = 0.96 * k;
      matLoinTerra.opacity = 0.96 * k;
      matProcheBlanc.opacity = 0.35 + 0.6 * k;
      matProcheTerra.opacity = 0.45 + 0.55 * k;
      haloMesh.visible = visLoin;
      if (visLoin) {
        matHalo.opacity = 0.94 * k;
        const hHalo = 2.5 + 9.5 * k;
        for (let i = 0; i <= N; i++) hPos[i * 6 + 4] = hBaseY[i] + hHalo;
        hPosAttr.needsUpdate = true;
      }
      return k;
    },
  };
})();

// ---------------- Bâtiments voisins ----------------
const matMurV = new THREE.MeshStandardMaterial({ color: 0xe8e0d0, roughness: .95 });
const matToitV = new THREE.MeshStandardMaterial({ color: 0xb8664a, roughness: .9 });
// Toit deux pans fermé à normales strictement sortantes (FrontSide uniquement, zéro coplanarité avec le haut des murs)
function toitVoisin(w, d, pente, debord = 0.35, fascia = 0.20) {
  const a = (w + 2 * debord) / 2, b = (d + 2 * debord) / 2;
  const hf = Math.min(3.2, b * pente / 100);
  const y0 = 0, y1 = fascia, y2 = fascia + hf;
  const v = [
    // Pan avant (+Y, +Z)
    -a, y1, b, a, y1, b, a, y2, 0, -a, y1, b, a, y2, 0, -a, y2, 0,
    // Pan arrière (+Y, -Z)
    a, y1, -b, -a, y1, -b, -a, y2, 0, a, y1, -b, -a, y2, 0, a, y2, 0,
    // Pignon gauche (-X) et droit (+X)
    -a, y1, -b, -a, y1, b, -a, y2, 0,
    a, y1, b, a, y1, -b, a, y2, 0,
    // Bandeau d'égout (4 côtés verticaux)
    -a, y0, b, a, y0, b, a, y1, b, -a, y0, b, a, y1, b, -a, y1, b,
    a, y0, -b, -a, y0, -b, -a, y1, -b, a, y0, -b, -a, y1, -b, a, y1, -b,
    -a, y0, -b, -a, y0, b, -a, y1, b, -a, y0, -b, -a, y1, b, -a, y1, -b,
    a, y0, b, a, y0, -b, a, y1, -b, a, y0, b, a, y1, -b, a, y1, b,
    // Sous-face (-Y, invisible vue du dessus grâce au backface culling FrontSide)
    -a, y0, -b, a, y0, -b, a, y0, b, -a, y0, -b, a, y0, b, -a, y0, b,
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  return g;
}
function obb(r) {
  let best = null;
  for (let i = 0; i < r.length; i++) {
    const a = r[i], b = r[(i + 1) % r.length], ang = Math.atan2(b[1] - a[1], b[0] - a[0]), c = Math.cos(-ang), s = Math.sin(-ang);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of r) { const x = p[0] * c - p[1] * s, y = p[0] * s + p[1] * c; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    const A = (x1 - x0) * (y1 - y0);
    if (!best || A < best.A) { const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2; best = { A, ang, w: x1 - x0, d: y1 - y0, c: [cx * Math.cos(ang) - cy * Math.sin(ang), cx * Math.sin(ang) + cy * Math.cos(ang)] }; }
  }
  return best;
}
SCENE.batiments.forEach((b, idx) => {
  const r = ferme(b.anneau); if (r.length < 3) return;
  const A = aire(r); if (A < 9) return;
  if (Math.max(...r.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) > 199) return;
  const base = Math.min(...r.map(p => H(p[0], p[1]))) - 0.3;
  const o = obb(r); let long = o.w, court = o.d, ang = o.ang;
  if (court > long) { [long, court] = [court, long]; ang += Math.PI / 2; }
  const pente = A < 25 ? 25 : 33, hf = Math.min(3.2, (court / 2) * pente / 100);
  // Léger décalage déterministe par bâtiment pour éviter toute coplanarité entre toits mitoyens
  const jit = ((idx * 37) % 11) * 0.014;
  const hm = Math.max(2.4, (b.h || 5) - hf - 0.6) + jit;
  const sh = new THREE.Shape(r.map(p => new THREE.Vector2(p[0], p[1])));
  const gm = new THREE.ExtrudeGeometry(sh, { depth: hm + 0.3, bevelEnabled: false }); gm.rotateX(-Math.PI / 2);
  const murs = new THREE.Mesh(gm, matMurV); murs.position.y = base; murs.castShadow = murs.receiveShadow = true; scene.add(murs);
  const yTop = base + hm + 0.3;
  if (o.A / A < 1.45) {
    const toit = new THREE.Mesh(toitVoisin(long, court, pente, 0.35, 0.22), matToitV);
    toit.position.set(o.c[0], yTop - 0.03, -o.c[1]); toit.rotation.y = ang;
    toit.castShadow = true; scene.add(toit);
  } else {
    // Toit plat épais (0,30 m) posé franchement au-dessus du haut des murs (zéro face coplanaire visible)
    const gc = new THREE.ExtrudeGeometry(sh, { depth: 0.30, bevelEnabled: false }); gc.rotateX(-Math.PI / 2);
    const cap = new THREE.Mesh(gc, matToitV); cap.position.y = yTop + 0.01;
    cap.castShadow = true; scene.add(cap);
  }
});

// ---------------- Arbres ----------------
{
  let graine = 7; const rnd = () => (graine = (graine * 16807) % 2147483647) / 2147483647;
  const pts = [];
  for (const v of SCENE.vegetation) {
    const r = ferme(v.anneau); if (r.length < 3) continue;
    const xs = r.map(p => p[0]), ys = r.map(p => p[1]);
    const x0 = Math.max(-199, Math.min(...xs)), x1 = Math.min(199, Math.max(...xs)), y0 = Math.max(-199, Math.min(...ys)), y1 = Math.min(199, Math.max(...ys));
    if (x0 >= x1 || y0 >= y1) continue;
    const dens = v.nature === "Haie" ? 1 / 22 : v.nature === "Vigne" ? 0 : v.nature === "Lande ligneuse" ? 1 / 90 : 1 / 38;
    let n = Math.min(900, Math.round((x1 - x0) * (y1 - y0) * dens * aire(r) / ((x1 - x0) * (y1 - y0) || 1)));
    for (let i = 0; i < n * 6 && n > 0 && pts.length < 3200; i++) {
      const p = [x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0)];
      if (!dedans(p, r) || dedans(p, TER.contour) || dedans(p, Z212.anneau)) continue;
      if (TER.contour.some((a, k) => distSeg(p, a, TER.contour[(k + 1) % TER.contour.length]) < 4)) continue;
      if (SCENE.routes.some(rt => rt.ligne.some((a, k) => k && distSeg(p, rt.ligne[k - 1], a) < 4))) continue;
      if (SCENE.batiments.some(b => Math.abs(b.anneau[0][0] - p[0]) < 30 && dedans(p, b.anneau))) continue;
      pts.push(p); n--;
    }
  }
  const tronc = new THREE.InstancedMesh(new THREE.CylinderGeometry(.18, .26, 1, 6), new THREE.MeshStandardMaterial({ color: 0x5a4632 }), pts.length);
  const feuil = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x5f7a3c, roughness: 1, flatShading: true }), pts.length);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), c = new THREE.Color();
  pts.forEach((p, i) => {
    const h = 4.5 + rnd() * 6, r = 1.3 + rnd() * 1.8, y = H(p[0], p[1]);
    m.compose(new THREE.Vector3(p[0], y + h * 0.3, -p[1]), q, s.set(1, h * .6, 1)); tronc.setMatrixAt(i, m);
    m.compose(new THREE.Vector3(p[0], y + h * .55 + r * .5, -p[1]), q.setFromEuler(new THREE.Euler(0, rnd() * 6, 0)), s.set(r, r * (0.9 + rnd() * .4), r)); feuil.setMatrixAt(i, m);
    feuil.setColorAt(i, c.setHSL(0.24 + rnd() * .06, .32 + rnd() * .12, .26 + rnd() * .1)); q.identity();
  });
  tronc.castShadow = feuil.castShadow = true; feuil.receiveShadow = true;
  scene.add(tronc, feuil);
}

// ---------------- Étiquettes ----------------
const LBL = [];
function etiquette(cls, pos, texte) { const d = document.createElement("div"); d.className = "lbl " + cls; d.textContent = texte; $("#etiquettes").append(d); const o = { d, pos, k: texte }; LBL.push(o); return o; }
const milieu = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const lblTerrain = etiquette("accent", V3(...TER.centre, 9), "");
const c212 = Z212.anneau.reduce((s, p) => [s[0] + p[0] / Z212.anneau.length, s[1] + p[1] / Z212.anneau.length], [0, 0]);
const lbl212 = etiquette("gris", V3(c212[0] - 6, c212[1], 2.5), "");
const pRoute = add(milieu(TER.A, TER.D), mul(TER.ey, 2.6));
const lblRoute = etiquette("route", V3(pRoute[0] - 22, pRoute[1] + 3, 0.6), "");
const COTES = ["route", "ouest", "est", "sud"].map(() => {
  const geo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
  const ligne = new THREE.Line(geo, new THREE.LineDashedMaterial({ color: 0xffffff, dashSize: .5, gapSize: .3, depthTest: false, transparent: true }));
  ligne.renderOrder = 10; ligne.visible = false; scene.add(ligne);
  const l = etiquette("cote cache", new THREE.Vector3(), ""); return { ligne, l };
});
function textesEtiquettes() { lblTerrain.d.textContent = t("lbl_terrain"); lbl212.d.textContent = t("lbl_212"); lblRoute.d.textContent = t("cote_route"); }
const _v = new THREE.Vector3();
function placerEtiquettes() {
  const w = canvas.clientWidth, h = canvas.clientHeight;
  for (const o of LBL) {
    if (o.d.classList.contains("cache")) continue;
    _v.copy(o.pos).project(camera);
    const vis = _v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1;
    o.d.style.visibility = vis ? "visible" : "hidden";
    if (vis) o.d.style.transform = `translate(${(_v.x + 1) / 2 * w}px,${(1 - _v.y) / 2 * h}px) translate(-50%,-100%)`;
  }
  const dist = camera.position.distanceTo(controls.target);
  const loin = dist > 420;
  lbl212.d.style.display = loin ? "none" : ""; lblRoute.d.style.display = loin ? "none" : "";
  COTES.forEach(c => c.l.d.style.display = loin ? "none" : "");
}

// ---------------- Maison ----------------
const MAISON = { obj: null };
let CTRL = null;
function poserMaison(cle, pose, taille = E.taille) {
  if (MAISON.obj) scene.remove(MAISON.obj.groupe);
  E.cle = cle; E.taille = taille;
  MAISON.obj = construireMaison(cle, taille);
  scene.add(MAISON.obj.groupe);
  E.pose = pose || meilleurePose(TER, MAISON.obj) || { X: TER.centre[0], Y: TER.centre[1] + 15, rot: TER.angle };
  majMaison(); majTout();
}
function retirerMaison() {
  if (MAISON.obj) scene.remove(MAISON.obj.groupe);
  MAISON.obj = null; E.cle = null; E.pose = null; CTRL = null;
  COTES.forEach(c => { c.ligne.visible = false; c.l.d.classList.add("cache"); });
  dessinerCalque2(null); majTout();
}
function majMaison() {
  if (!MAISON.obj) return;
  const { X, Y, rot } = E.pose, g = MAISON.obj.groupe;
  const coins = MAISON.obj.rects.flatMap(r => rectMonde(r, X, Y, rot));
  const base = Math.max(...coins.map(p => H(p[0], p[1])));
  g.position.set(X, base + 0.15, -Y); g.rotation.y = rot;
  CTRL = controler(TER, MAISON.obj, E.pose);
  dessinerCalque2(CTRL);
  // Cotes
  const segs = [CTRL.res[1], ...CTRL.res.slice(2, 5)];
  segs.forEach((r, i) => {
    const c = COTES[i], ok = E.calques.cotes && r.seg && r.seg.p && r.d > 0.05;
    c.ligne.visible = !!ok; c.l.d.classList.toggle("cache", !ok);
    if (!ok) return;
    const a = r.seg.p, b = r.seg.q, pa = V3(a[0], a[1], .35), pb = V3(b[0], b[1], .35);
    c.ligne.geometry.setFromPoints([pa, pb]); c.ligne.computeLineDistances();
    c.l.pos.copy(pa).lerp(pb, .5).setY(Math.max(pa.y, pb.y) + .5);
    c.l.d.textContent = nf(r.d, 1) + " m";
    c.l.d.classList.toggle("ok", r.ok); c.l.d.classList.toggle("ko", !r.ok);
  });
  sun.target.position.set(X, 0, -Y);
}

// ---------------- Soleil ----------------
function majSoleil() {
  const s = soleil(dateLocale(ANNEE, E.jour, E.heure), LAT, LON);
  const h = Math.max(s.hauteur, 0.02), az = s.azimut, R = 300;
  const cx = E.pose ? E.pose.X : TER.centre[0], cy = E.pose ? E.pose.Y : TER.centre[1];
  sun.position.set(cx + R * Math.cos(h) * Math.sin(az), R * Math.sin(h), -(cy + R * Math.cos(h) * Math.cos(az)));
  sun.target.position.set(cx, 0, -cy);
  const jourK = Math.max(0, Math.min(1, s.hauteur / 0.35));
  sun.intensity = s.hauteur <= 0 ? 0 : 0.6 + 2.4 * jourK;
  sun.color.setHSL(0.09, 0.9, 0.62 + 0.3 * jourK);
  hemi.intensity = 0.45 + 0.85 * Math.max(0, Math.min(1, (s.hauteur + 0.1) / 0.4));
  const ciel = new THREE.Color().setHSL(0.56, 0.3, 0.32 + 0.55 * Math.max(0, Math.min(1, (s.hauteur + 0.08) / 0.3)));
  if (s.hauteur < 0.12 && s.hauteur > -0.1) ciel.lerp(new THREE.Color(0xf0b892), 0.35 * (1 - Math.abs(s.hauteur - 0.01) / 0.11));
  scene.background.copy(ciel); scene.fog.color.copy(ciel);
  return s;
}

// ---------------- Caméra ----------------
let vol = null;
function voler(pos, cible, ms = 1600) {
  vol = { t0: performance.now(), ms, p0: camera.position.clone(), c0: controls.target.clone(), p1: pos, c1: cible };
}
const ease = x => x < .5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
function vue(nom, ms = 1400) {
  E.vue = nom; $$(".vues [data-vue]").forEach(b => b.classList.toggle("actif", b.dataset.vue === nom));
  const c = E.pose ? [E.pose.X, E.pose.Y - 10] : TER.centre, cible = V3(c[0], c[1], 1);
  controls.minDistance = 8; controls.maxPolarAngle = 1.48;
  // Vue depuis le sud-ouest : le jardin au premier plan, la maison éclairée, la route derrière
  if (nom === "3d") voler(V3(c[0] - 46, c[1] - 58, 40), cible, ms);
  else if (nom === "dessus") voler(V3(TER.centre[0] + .01, TER.centre[1] - 0.5, 115), V3(...TER.centre, 0), ms);
  else {
    // Debout au fond du jardin, regard vers la maison et la route
    const p = add(milieu(TER.E, TER.F), add(mul(TER.ey, 14), mul(TER.ex, 3)));
    const c2 = E.pose ? [E.pose.X, E.pose.Y] : milieu(TER.A, TER.D);
    controls.minDistance = 0.5; controls.maxPolarAngle = 1.7;
    voler(V3(p[0], p[1], 1.7), V3(c2[0], c2[1], 2.6), ms);
  }
}

// ---------------- Glisser la maison ----------------
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
let glisse = null;
function pointeur(e) { const r = canvas.getBoundingClientRect(); ndc.set((e.clientX - r.left) / r.width * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1); ray.setFromCamera(ndc, camera); }
function solSous() { const h = ray.intersectObject(solProche, false)[0]; return h ? [h.point.x, -h.point.z] : null; }
canvas.addEventListener("pointerdown", e => {
  if (!MAISON.obj) return;
  pointeur(e);
  if (ray.intersectObject(MAISON.obj.groupe, true).length) {
    const s = solSous(); if (!s) return;
    glisse = { dx: E.pose.X - s[0], dy: E.pose.Y - s[1], id: e.pointerId };
    controls.enabled = false; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing";
  }
});
canvas.addEventListener("pointermove", e => {
  pointeur(e);
  if (glisse) {
    const s = solSous(); if (!s) return;
    E.pose.X = s[0] + glisse.dx; E.pose.Y = s[1] + glisse.dy;
    aimanter(TER, MAISON.obj, E.pose); majMaison(); majVolatil();
  } else if (MAISON.obj && e.pointerType === "mouse") {
    canvas.style.cursor = ray.intersectObject(MAISON.obj.groupe, true).length ? "grab" : "";
  }
});
const finGlisse = () => { if (!glisse) return; glisse = null; controls.enabled = true; canvas.style.cursor = ""; majTout(); };
canvas.addEventListener("pointerup", finGlisse); canvas.addEventListener("pointercancel", finGlisse);
addEventListener("keydown", e => {
  if (!MAISON.obj || e.target.closest("input,textarea")) return;
  if (e.key === "r" || e.key === "R") { E.pose.rot += (e.shiftKey ? 1 : -1) * Math.PI / 12; majMaison(); majTout(); }
});

// ---------------- Calculs ----------------
const PRIX_M2 = { eco: 1450, std: 1800, haut: 2350 };
function budget() {
  const l = [
    { k: "b_terrain", v: CONFIG.prix, c: "#c96442" },
    { k: "b_notaire", v: Math.round(CONFIG.prix * 0.08 / 100) * 100, c: "#e0a387" },
    { k: "b_viab", v: 4500, c: "#8a9a7b" },
    { k: "b_assain", v: 9000, c: "#6f8a6a" },
    { k: "b_etudes", v: 3000, c: "#b9b2a4" },
  ];
  let m2 = 0, hab = 0;
  if (MAISON.obj) { hab = MAISON.obj.stats.hab; m2 = Math.round(PRIX_M2[E.gamme] * MODELES[E.cle].prix / 10) * 10; l.push({ k: "b_maison", v: hab * m2, c: "#3d3a35", s: t("b_maison_s", hab, nf(m2)) }); }
  const total = l.reduce((s, x) => s + x.v, 0), emprunt = Math.max(0, total - E.apport), r = E.taux / 100 / 12, n = E.duree * 12;
  const mensSansPtz = emprunt ? (r ? emprunt * r / (1 - Math.pow(1 + r, -n)) : emprunt / n) : 0;
  const ptzPlafond = Math.min(Math.round(total * 0.20), 60000);
  const ptzMontant = E.ptz ? Math.min(emprunt, ptzPlafond) : 0;
  const reste = Math.max(0, emprunt - ptzMontant);
  const mensClassique = reste ? (r ? reste * r / (1 - Math.pow(1 + r, -n)) : reste / n) : 0;
  const mens = (ptzMontant ? ptzMontant / n : 0) + mensClassique;
  const economiePtz = E.ptz ? Math.max(0, mensSansPtz - mens) : 0;
  return { l, total, mens, mensSansPtz, emprunt, ptzMontant, ptzPlafond, economiePtz };
}
const urlDossierPdf = () => E.lang === "fr" ? "docs/dossier-terrain-saint-sornin.pdf" : "docs/dossier-terrain-saint-sornin-en.pdf";
// ---------------- Page de vente ----------------
const PIC = {
  ok: '<path d="M4 12l5 5L20 6"/>', pin: '<path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z"/><circle cx="12" cy="9.5" r="2.5"/>',
  regle: '<rect x="3" y="7" width="18" height="10" rx="1.5"/><path d="M7 7v4M11 7v3M15 7v4M19 7v3"/>', route: '<path d="M8 3 5 21M16 3l3 18M12 4v3M12 11v3M12 18v2"/>',
  euro: '<path d="M17 6.5A7 7 0 1 0 17 17.5"/><path d="M4 10h9M4 14h9"/>', doc: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
};
const EX = construireMaison("plainpied", 1).stats.hab;
function ficheHTML() {
  const v = V[E.lang] || V.fr;
  const m2 = Math.round(PRIX_M2.std * MODELES.plainpied.prix / 10) * 10;
  const l = [[t("b_terrain"), CONFIG.prix, "#c96442"], [t("b_notaire"), Math.round(CONFIG.prix * .08 / 100) * 100, "#e0a387"], [t("b_viab"), 4500, "#8a9a7b"], [t("b_assain"), 9000, "#6f8a6a"], [t("b_etudes"), 3000, "#b9b2a4"], [t("b_maison"), EX * m2, "#f4efe6"]];
  const tot = l.reduce((a, x) => a + x[1], 0), r = 0.033 / 12, n = 300, mens = (tot - 40000) * r / (1 - Math.pow(1 + r, -n));
  const lienPro = lienProWa(E.besoinPro);
  const waAcheteur = lienAcheteurWa();
  const pdfUrl = urlDossierPdf();
  // Les visuels IA portent déjà la mention « Illustration non contractuelle générée par IA » incrustée
  const img = (f, c, cls = "") => `<figure class="photo ${cls}"><img src="img/${f}.jpg" alt="${c ? c + " — " : ""}${f.startsWith("studio") ? "" : v.ia}" loading="lazy">${c ? `<figcaption>${c}</figcaption>` : ""}</figure>`;
  return `
  <section class="fh">
    <div><p class="surtitre">${v.h_sur}</p><h1 id="ficheTitre">${v.h_titre}</h1><p class="sous">${v.h_sous}</p>
      <div class="actions"><button class="bouton-principal grand" data-act="fiche-3d">${v.h_cta}</button><button class="bouton-second grand" data-act="visite">${v.h_cta2}</button></div></div>
    ${img("04-sol-depuis-route-chapelle", "")}
  </section>
  <div class="faits">${v.h_faits.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join("")}</div>

  <section class="fs territoire"><h2>${v.tr_titre}</h2><p class="chapo">${v.tr_intro}</p>
    <div class="scrolly"><div class="scrolly-carte"><div id="carteTerritoire"></div></div>
      <div class="scrolly-recit">${v.tr.map(([sur, ti, tx, ch], i) => `<article class="etape-t" data-etape="${i}"><div class="bloc"><p class="surtitre">${sur}</p><h3>${ti}</h3><p>${tx}</p>
        <div class="chiffres">${ch.map(([a, b]) => `<div><b>${a}</b><span>${b}</span></div>`).join("")}</div>
        ${i === v.tr.length - 1 ? `<button class="bouton-principal" data-act="fiche-3d">${v.tr_cta}</button>` : ""}</div></article>`).join("")}</div></div></section>

  <section class="fs"><h2>${v.r_titre}</h2><p class="chapo">${v.r_intro}</p>
    <div class="cartes3">${v.raisons.map(([i, a, b]) => `<div class="raison"><span class="pic"><svg viewBox="0 0 24 24">${PIC[i]}</svg></span><h3>${a}</h3><p>${b}</p></div>`).join("")}</div></section>

  <section class="fs"><h2>${v.g_titre}</h2><p class="chapo">${v.g_intro}</p>
    <div class="galerie">${v.galerie.map(([f, c], i) => img(f, c, i === 0 ? "large" : "")).join("")}</div>
    <div class="centre-cta"><button class="bouton-principal grand" data-act="fiche-3d">${v.g_cta}</button></div></section>

  <section class="fs"><div class="fb">
    <div><h2>${v.b_titre}</h2><p>${v.b_intro(EX)}</p><button class="bouton-principal" data-act="fiche-budget">${v.b_cta}</button></div>
    <div><span class="lab">${v.b_total}</span><div class="gros">${eur(Math.round(tot / 1000) * 1000)}</div>
      <div class="barre-budget">${l.map(x => `<i style="flex:${x[1]};background:${x[2]}"></i>`).join("")}</div>
      <div class="legende">${l.map(x => `<span><i style="background:${x[2]}"></i>${x[0]}</span>`).join("")}</div>
      <div class="mens"><span class="lab">${v.b_mens}</span> <b>${eur(Math.round(mens / 10) * 10)}</b> <span class="lab">${v.b_mois}, ${v.b_hyp(eur(40000))}</span></div>
      <p class="fb-ptz">${v.b_ptz}</p>
      <p class="note">${v.b_note}</p></div></div></section>

  <section class="fs"><h2>${v.p_titre}</h2><div class="profils">${v.profils.map(([a, b]) => `<div class="profil"><b>${a}</b><p>${b}</p></div>`).join("")}</div></section>

  <section class="fs vivre"><div><h2 style="margin:0 0 10px;font:600 clamp(28px,3.4vw,40px)/1.1 var(--titre);letter-spacing:-.02em">${v.v_titre}</h2><p class="chapo" style="font-size:17px;color:var(--encre-2)">${v.v_intro}</p><p style="color:var(--encre-2)">${v.v_plus}</p></div>
    <ul class="distances">${v.lieux.map(([a, b]) => `<li><b>${a}</b><span>${b}</span></li>`).join("")}</ul></section>

  <section class="fs"><div class="urgence"><div><h2>${v.u_titre}</h2><p>${v.u_texte}</p></div>
    <ul>${v.u_puces.map(x => `<li><span class="pastille ok">${ICO.ok}</span>${x}</li>`).join("")}</ul></div></section>

  <section class="fs"><h2>${v.a_titre}</h2><div class="etapes">${v.etapes.map(([a, b]) => `<div class="etape"><b>${a}</b><p>${b}</p></div>`).join("")}</div></section>

  <section class="fs"><h2>${v.faq_titre}</h2><div class="faq">${v.faq.map(([q, a]) => `<details><summary>${q}</summary><p>${a}</p></details>`).join("")}</div></section>

  <section class="final"><h2>${v.f_titre}</h2><p>${v.f_texte}</p><div class="actions">
    <button class="bouton-principal grand" data-act="visite">${t("reserver")}</button>
    ${waAcheteur ? `<a class="bouton-wa-acheteur grand" data-act="acheteur-wa" href="${waAcheteur}" target="_blank" rel="noopener">${ICO.wa}<span>${v.f_wa}</span></a>` : ""}
    <button class="bouton-second grand" data-act="offre">${t("faire_offre")}</button>
    <a class="bouton-second grand" href="${pdfUrl}" download target="_blank" rel="noopener">${ICO.dl}<span>${v.f_dossier_pdf}</span></a></div>
    <p class="final-alt"><button type="button" class="lien-discret" data-act="dossier">${v.f_dossier_mail}</button></p></section>
  <section class="xipirons-pro" aria-label="${t("x_sig")}">
    <div class="xipirons-pro-g">
      <p class="x-sur"><span class="x-dot" aria-hidden="true"></span>${v.x_sur}</p>
      <h2>${v.x_titre}</h2>
      <p class="x-txt">${v.x_texte}</p>
      <ul class="x-puces">${(v.x_puces || []).map(p => `<li><span class="x-check" aria-hidden="true">${ICO.ok}</span><span>${p}</span></li>`).join("")}</ul>
    </div>
    <div class="xipirons-pro-d">
      <a class="bouton-wa grand" data-act="pro-wa" href="${lienPro.url}"${lienPro.type === "wa" ? ' target="_blank" rel="noopener"' : ""}>${ICO.wa}<span>${v.x_cta}</span></a>
      <a class="bouton-x-sec grand" href="${CONFIG.xipirons?.site || "https://immo.xipirons.fr"}" target="_blank" rel="noopener">${v.x_cta2} · immo.xipirons.fr ↗</a>
      <a class="lien-ccmi-pro" href="docs/fiche-fonciere-pro-ccmi.pdf" download target="_blank" rel="noopener">${ICO.dl}<span>${t("d_pro_ccmi")} (PDF)</span></a>
      <p class="x-note">${t("x_note_wa")}</p>
    </div>
  </section>
  <footer class="pied"><span>${v.pied}</span><a href="mentions-legales.html">${v.mentions}</a></footer>`;
}
function fiche(ouvrir = true) {
  const v = V[E.lang] || V.fr;
  $("#ficheBarre").textContent = v.barre; $("#ficheVoir3d").textContent = v.voir3d;
  if (ouvrir) {
    if (CARTE) { CARTE.detruire(); CARTE = null; }
    $("#ficheCorps").innerHTML = ficheHTML(); $("#fiche").classList.add("ouverte"); $("#fiche").scrollTop = 0;
    carteProgressive({ conteneur: $("#carteTerritoire"), etapes: $$(".etape-t"), racine: $("#fiche"), noms: v.noms, parcelle: enLonLat(TER.contour), zh212: enLonLat(Z212.anneau) })
      .then(c => CARTE = c).catch(e => console.warn("carte progressive", e));
  }
}
let CARTE = null;
const enLonLat = r => { const MX = 111320 * Math.cos(LAT * Math.PI / 180), MY = 110574, a = r.map(([x, y]) => [LON + x / MX, LAT + y / MY]); return { type: "Polygon", coordinates: [[...a, a[0]]] }; };
const ficheOuverte = () => $("#fiche").classList.contains("ouverte");
function fermerFiche() { $("#fiche").classList.remove("ouverte"); }

function orientation() {
  if (!E.pose) return "";
  // avant de la maison = −y local tourné : direction (sin rot, −cos rot)
  const dx = Math.sin(E.pose.rot), dy = -Math.cos(E.pose.rot);
  const az = (Math.atan2(dx, dy) * 180 / Math.PI + 360) % 360;
  return t("dir")[Math.round(az / 45) % 8];
}

// ---------------- Panneaux ----------------
const ICO = {
  ok: '<svg viewBox="0 0 24 24"><path d="M5 12l5 5 9-10"/></svg>', ko: '<svg viewBox="0 0 24 24"><path d="M7 7l10 10M17 7 7 17"/></svg>',
  att: '<svg viewBox="0 0 24 24"><path d="M12 7v6M12 17h.01"/></svg>', main: '<svg viewBox="0 0 24 24"><path d="M8 13V5a1.5 1.5 0 0 1 3 0v6m0-1a1.5 1.5 0 0 1 3 0v1m0 0a1.5 1.5 0 0 1 3 0v1m0 0a1.5 1.5 0 0 1 3 0v4a6 6 0 0 1-6 6h-2a6 6 0 0 1-5-2.7L4 15a1.6 1.6 0 0 1 2.5-2L8 14"/></svg>',
  play: '<svg viewBox="0 0 24 24"><path d="M7 5v14l11-7z"/></svg>', pause: '<svg viewBox="0 0 24 24"><path d="M8 5v14M16 5v14"/></svg>',
  doc: '<svg viewBox="0 0 24 24"><path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5"/></svg>',
  dl: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 19h14"/></svg>',
  copy: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>',
  wa: '<svg class="ico-wa" viewBox="0 0 24 24" aria-hidden="true"><path d="M12.04 2C6.58 2 2.13 6.45 2.13 11.91c0 1.75.46 3.45 1.32 4.95L2.05 22l5.25-1.38c1.45.79 3.08 1.21 4.74 1.21 5.46 0 9.91-4.45 9.91-9.91 0-2.65-1.03-5.14-2.9-7.01A9.82 9.82 0 0 0 12.04 2m5.81 13.97c-.24.69-1.43 1.32-1.99 1.4-.52.08-1.19.11-1.92-.12-.44-.14-1.01-.33-1.74-.65-3.06-1.32-5.06-4.4-5.21-4.6-.15-.2-1.24-1.65-1.24-3.15s.79-2.24 1.07-2.55c.28-.3.61-.38.82-.38.2 0 .41 0 .59.01.19.01.44-.07.69.53.25.61.87 2.12.95 2.27.08.15.13.33.03.53-.1.2-.15.33-.3.5-.15.18-.32.4-.46.53-.15.15-.31.31-.13.62.18.3.79 1.31 1.7 2.12 1.17 1.04 2.15 1.36 2.46 1.52.3.15.48.13.66-.08.18-.2.76-.89.96-1.19.2-.3.41-.25.69-.15.28.1 1.78.84 2.09.99.3.15.51.23.58.35.08.13.08.74-.17 1.43z"/></svg>',
};
const pentePct = (() => { const n = milieu(TER.A, TER.D), s = milieu(TER.E, TER.F); return { d: H(...n) - H(...s), p: 100 * (H(...n) - H(...s)) / len(sub(n, s)) }; })();
let VIGNETTES = {};

const PANNEAUX = {
  terrain: () => `
    <p class="intro">${t("t_intro")}</p>
    <div class="grille-faits">
      <div class="fait"><b>1 211 m²</b><span>${t("t_surface")}</span></div>
      <div class="fait"><b>${nf(TER.largeur, 1)} × ${nf(TER.profondeur, 1)} m</b><span>${t("t_dims")}</span></div>
      <div class="fait"><b>${nf(CONFIG.prix / SURFACE, 1)} €</b><span>${t("t_prix")}</span></div>
      <div class="fait"><b>${nf(Math.abs(pentePct.d), 1)} m</b><span>${t("t_pente")} (${nf(Math.abs(pentePct.p), 1)} %)</span></div>
    </div>
    <h3>${t("t_titre")}</h3>
    <ul class="liste">
      ${["adresse", "cadastre", "acces", "zone", "voisins", "212", "sol", "reseaux"].map(k => `<li><div class="lib"><b>${t("t_" + k)}</b><small>${t("t_" + k + "_v")}</small></div></li>`).join("")}
    </ul>
    <h3>${t("t_calques")}</h3>
    <ul class="liste">
      ${[["parcelles", "c_parcelles"], ["recul", "c_recul"], ["cotes", "c_cotes"]].map(([k, l]) => `<li><label class="lib" style="display:flex;justify-content:space-between;align-items:center;cursor:pointer"><b>${t(l)}</b><input type="checkbox" data-calque="${k}" ${E.calques[k] ? "checked" : ""}></label></li>`).join("")}
    </ul>`,
  maison: () => `
    <p class="intro">${t("m_intro")}</p>
    <div class="modeles" style="margin-top:14px">
      ${Object.entries(MODELES).map(([k, m]) => `<button class="modele ${E.cle === k ? "actif" : ""}" data-modele="${k}">
        ${VIGNETTES[k] ? `<img src="${VIGNETTES[k]}" alt="">` : `<canvas></canvas>`}
        <b>${m.nom[E.lang]}</b><small>${m.sous[E.lang]}</small></button>`).join("")}
    </div>
    <div class="astuce">${ICO.main}<span>${t("m_astuce")}</span></div>
    <div id="mStats"></div>`,
  regles: () => `<div id="gCorps"></div>`,
  soleil: () => `
    <p class="intro">${t("s_intro")}</p>
    <div class="segments" style="margin-top:14px">${[355, 80, 172, 264].map((j, i) => `<button data-jour="${j}">${t("s_jours")[i]}</button>`).join("")}</div>
    <div class="champ"><label>${t("s_date")} <output id="oJour"></output></label><input type="range" min="1" max="365" value="${E.jour}" data-r="jour"></div>
    <div class="champ"><label>${t("s_heure")} <output id="oHeure"></output></label><input type="range" min="5" max="22.5" step="0.25" value="${E.heure}" data-r="heure"></div>
    <button class="bouton-lecture" data-act="jouer">${ICO.play}<span>${t("s_jouer")}</span></button>
    <div class="grille-faits" id="sFaits"></div>
    <p class="note">${t("s_note")}</p>`,
  budget: () => `
    <p class="intro">${t("b_intro")}</p>
    <div class="total" style="margin-top:14px"><small>${t("b_total")}</small><b id="bTotal"></b>
      <div class="mens"><span>${t("b_mens")}</span><b id="bMens"></b></div>
      <div class="mens-ptz" id="bMensPtz" hidden></div></div>
    <div class="ptz-box ${E.ptz ? "actif" : ""}" id="bPtzBox">
      <label class="ptz-toggle">
        <input type="checkbox" id="chkPtz" data-ptz="1" ${E.ptz ? "checked" : ""}>
        <span class="ptz-lib"><b>${t("b_ptz_titre")}</b><small>${t("b_ptz_sous")}</small></span>
      </label>
      <p class="ptz-note" id="bPtzNote" ${E.ptz ? "" : "hidden"}>${t("b_ptz_note")}</p>
    </div>
    <div class="barre-budget" id="bBarre"></div><div class="legende" id="bLeg"></div>
    <ul class="liste" id="bListe" style="margin-top:12px"></ul>
    <div class="champ"><label>${t("b_gamme")}</label><div class="segments">${["eco", "std", "haut"].map(g => `<button data-gamme="${g}" class="${E.gamme === g ? "actif" : ""}">${t("g_" + g)}</button>`).join("")}</div></div>
    <div class="champ"><label>${t("b_apport")} <output id="oApport"></output></label><input type="range" min="0" max="150000" step="5000" value="${E.apport}" data-r="apport"></div>
    <div class="champ"><label>${t("b_taux")} <output id="oTaux"></output></label><input type="range" min="2" max="5" step="0.05" value="${E.taux}" data-r="taux"></div>
    <div class="champ"><label>${t("b_duree")}</label><div class="segments">${[15, 20, 25].map(d => `<button data-duree="${d}" class="${E.duree === d ? "actif" : ""}">${d} ${t("ans")}</button>`).join("")}</div></div>
    <p class="note">${t("b_note")}</p>`,
  dossier: () => {
    const pdfUrl = urlDossierPdf();
    const docs = [
      ["cadastre", "dispo", "docs/cadastre-zh193-zh194.jpg"], ["plui", "dispo", "docs/analyse-plui.html"],
      ["pro_ccmi", "dispo", "docs/fiche-fonciere-pro-ccmi.pdf"],
      ["cu", "avenir"], ["g1", "avenir"],
      ["erp", "avenir"], ["bornage", "avenir"], ["titreprop", "notaire"],
    ];
    return `<p class="intro">${t("d_intro")}</p>
    <div class="dossier-pdf">
      <div class="dossier-pdf-info"><b>${t("d_pdf_titre")}</b><small>${t("d_pdf_sous")}</small></div>
      <a class="bouton-principal dossier-dl" href="${pdfUrl}" download target="_blank" rel="noopener">${ICO.dl}<span>${t("d_dl_pdf")}</span></a>
    </div>
    <ul class="liste" style="margin-top:12px">${docs.map(([k, s, u]) => `<li>
      <span class="pastille ${s === "dispo" ? "ok" : "att"}">${s === "dispo" ? ICO.ok : ICO.att}</span>
      <div class="lib"><b>${t("d_" + k)}</b><small>${t("d_" + k + "_s")}</small></div>
      ${u ? `<a class="etiquette ok" href="${u}" target="_blank" rel="noopener"${u.endsWith(".pdf") ? " download" : ""}>${u.endsWith(".pdf") ? "PDF" : t("d_voir")}</a>` : `<span class="etiquette ${s === "notaire" ? "neutre" : "att"}">${t({ dispo: "d_dispo", cours: "d_cours", avenir: "d_avenir", notaire: "d_notaire" }[s])}</span>`}
    </li>`).join("")}</ul>
    <h3>${t("d_garantie")}</h3><div class="carte"><p style="margin:0;color:var(--encre)">${t("d_garantie_v")}</p></div>
    <div class="carte-xipirons">
      <div class="carte-xipirons-tete"><span class="x-dot" aria-hidden="true"></span><span>${t("x_sig")}</span><span class="x-sep" aria-hidden="true">·</span><b>${t("x_sig_pro")}</b></div>
      <p class="carte-xipirons-titre">${t("x_modal_titre")}</p>
      <button type="button" class="bouton-xipirons-carte" data-act="pro"><span>${(V[E.lang] || V.fr).x_cta2}</span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg></button>
      <a class="lien-ccmi-carte" href="docs/fiche-fonciere-pro-ccmi.pdf" download target="_blank" rel="noopener">${ICO.dl}<span>${t("d_pro_ccmi")} (PDF)</span></a>
    </div>`;
  },
};

function ouvrir(nom) {
  if (E.panneau === nom && $("#panneau").classList.contains("ouvert")) return fermer();
  E.panneau = nom;
  $$(".rail [data-ouvre]").forEach(b => b.classList.toggle("actif", b.dataset.ouvre === nom));
  $("#panneauTitre").textContent = t({ terrain: "t_titre", maison: "m_titre", regles: "g_titre", soleil: "s_titre", budget: "b_titre", dossier: "d_titre" }[nom]);
  $("#panneauCorps").innerHTML = PANNEAUX[nom]();
  $("#panneau").classList.add("ouvert"); document.body.classList.add("panneau-ouvert");
  if (nom === "maison") vignettes();
  majVolatil();
}
function fermer() { E.panneau = null; $("#panneau").classList.remove("ouvert"); document.body.classList.remove("panneau-ouvert"); $$(".rail [data-ouvre]").forEach(b => b.classList.remove("actif")); }

// Parties qui changent souvent : sans reconstruire les champs en cours d'édition
function majVolatil() {
  const b = budget();
  // Puce de conformité
  const pc = $("#puceConf");
  pc.classList.toggle("vide", !CTRL);
  if (CTRL) { const ok = CTRL.nbOk === CTRL.nb; pc.classList.toggle("ok", ok); pc.classList.toggle("ko", !ok); pc.querySelector("span").textContent = ok ? t("conf_ok", `${CTRL.nbOk}/${CTRL.nb}`) : t("conf_ko", CTRL.nb - CTRL.nbOk); }
  // Île
  if (MAISON.obj) { $("#ileTitre").textContent = t("ile_t", MODELES[E.cle].nom[E.lang], MAISON.obj.stats.hab); $("#ileSous").textContent = t("ile_s", eur(Math.round(b.total / 1000) * 1000)); }
  else { $("#ileTitre").textContent = t("ile_vide_t"); $("#ileSous").textContent = t("ile_vide_s"); }
  $("#barreMaison").hidden = !MAISON.obj;
  $$("[data-taille]").forEach(x => x.classList.toggle("actif", +x.dataset.taille === E.taille));

  const p = E.panneau;
  if (p === "maison") {
    $$(".modele").forEach(x => x.classList.toggle("actif", x.dataset.modele === E.cle));
    const z = $("#mStats");
    if (z) z.innerHTML = MAISON.obj ? `<h3>${MODELES[E.cle].nom[E.lang]}</h3><ul class="liste">
      <li><div class="lib"><b>${t("m_surface")}</b></div><span class="val">${MAISON.obj.stats.hab} m²</span></li>
      <li><div class="lib"><b>${t("m_emprise")}</b></div><span class="val">${MAISON.obj.stats.emprise} m²</span></li>
      <li><div class="lib"><b>${t("m_niveaux")}</b></div><span class="val">${MAISON.obj.stats.niveaux === 1 ? t("plainpied") : t("etage")}</span></li>
      <li><div class="lib"><b>${t("m_orient")}</b></div><span class="val">${orientation()}</span></li></ul>` : "";
  }
  if (p === "regles") {
    const z = $("#gCorps"); if (!z) return;
    if (!CTRL) { z.innerHTML = `<p class="intro">${t("g_intro")}</p><div class="carte" style="margin-top:14px"><p style="margin:0">${t("g_vide")}</p><button class="bouton-principal" style="margin-top:12px;width:100%" data-ouvre="maison">${t("m_titre")}</button></div>`; return; }
    const ok = CTRL.nbOk === CTRL.nb, frac = CTRL.nbOk / CTRL.nb, C = 2 * Math.PI * 22;
    const L = r => {
      switch (r.id) {
        case "dans": return [t("g_dans"), r.ok ? t("g_dans_ok") : t("g_dans_ko")];
        case "route": return [t("g_route"), t("g_route_s", nf(r.d, 1))];
        case "lim": return [t("g_lim", t("cote_" + r.cote[0])), t("g_lim_s", nf(r.d, 1))];
        case "emp": return [t("g_emp"), t("g_emp_s", nf(r.m), nf(r.p, 1))];
        case "pt": return [t("g_pt"), t("g_pt_s", nf(r.p, 0))];
        case "h": return [t("g_h"), t("g_h_s", nf(r.e, 1), nf(r.f, 1))];
        case "toit": return [t("g_toit"), t("g_toit_s", r.pente, r.terr ? t("g_toit_terr", r.terr) : "")];
      }
    };
    z.innerHTML = `<p class="intro">${t("g_intro")}</p>
      <div class="score" style="margin-top:14px"><svg class="anneau" viewBox="0 0 54 54"><circle cx="27" cy="27" r="22" stroke="var(--fond-groupe)" stroke-width="6"/><circle cx="27" cy="27" r="22" stroke="${ok ? "var(--vert)" : "var(--rouge)"}" stroke-width="6" stroke-dasharray="${C * frac} ${C}" transform="rotate(-90 27 27)"/><text x="27" y="31.5" text-anchor="middle" font-size="13" font-weight="700" fill="currentColor" stroke="none">${CTRL.nbOk}/${CTRL.nb}</text></svg>
        <div><b>${ok ? t("conf_ok", "").replace(/ · $/, "") : t("conf_ko", CTRL.nb - CTRL.nbOk)}</b><small>${ok ? t("g_score_ok") : t("g_score_ko")}</small></div></div>
      <ul class="liste" style="margin-top:12px">${CTRL.res.map(r => { const [a, s] = L(r); return `<li><span class="pastille ${r.ok ? "ok" : "ko"}">${r.ok ? ICO.ok : ICO.ko}</span><div class="lib"><b>${a}</b><small>${s}</small></div></li>`; }).join("")}</ul>
      <h3>${t("g_cal")}</h3><div class="carte"><p style="margin:0">${t("g_cal_v")}</p></div>
      <p class="note">${t("g_note")}</p>`;
  }
  if (p === "soleil") {
    const d = dateLocale(ANNEE, E.jour, 12), lc = leverCoucher(ANNEE, E.jour, LAT, LON), hh = x => x == null ? "—" : `${Math.floor(x)}:${String(Math.round((x % 1) * 60)).padStart(2, "0")}`;
    const o1 = $("#oJour"); if (!o1) return;
    o1.textContent = `${d.getUTCDate()} ${t("mois")[d.getUTCMonth()]}`; $("#oHeure").textContent = hh(E.heure);
    $$("[data-jour]").forEach(x => x.classList.toggle("actif", +x.dataset.jour === E.jour));
    $("#sFaits").innerHTML = `<div class="fait"><b>${hh(lc.lever)}</b><span>${t("s_lever")}</span></div><div class="fait"><b>${hh(lc.coucher)}</b><span>${t("s_coucher")}</span></div>
      <div class="fait"><b>${hh(lc.coucher - lc.lever)}</b><span>${t("s_duree")}</span></div><div class="fait"><b>${nf(lc.hmax * 180 / Math.PI, 0)}°</b><span>${t("s_haut")}</span></div>`;
    const bj = $("[data-act=jouer]"); if (bj) bj.innerHTML = (lecture ? ICO.pause : ICO.play) + `<span>${lecture ? t("s_pause") : t("s_jouer")}</span>`;
  }
  if (p === "budget") {
    const z = $("#bTotal"); if (!z) return;
    z.textContent = eur(b.total); $("#bMens").textContent = `${eur(b.mens)} / ${E.lang === "fr" ? "mois" : E.lang === "nl" ? "mnd" : "month"}`;
    const mp = $("#bMensPtz"), pb = $("#bPtzBox"), pn = $("#bPtzNote"), pc = $("#chkPtz");
    if (mp) {
      if (E.ptz && b.ptzMontant > 0) { mp.textContent = t("b_ptz_ligne", eur(b.ptzMontant), eur(b.economiePtz)); mp.hidden = false; }
      else { mp.textContent = ""; mp.hidden = true; }
    }
    if (pb) pb.classList.toggle("actif", E.ptz);
    if (pn) pn.hidden = !E.ptz;
    if (pc) pc.checked = E.ptz;
    $("#bBarre").innerHTML = b.l.map(x => `<i style="flex:${x.v};background:${x.c}"></i>`).join("");
    $("#bLeg").innerHTML = b.l.map(x => `<span><i style="background:${x.c}"></i>${t(x.k)}</span>`).join("");
    $("#bListe").innerHTML = b.l.map(x => `<li><div class="lib"><b>${t(x.k)}</b>${x.s ? `<small>${x.s}</small>` : ""}</div><span class="val">${eur(x.v)}</span></li>`).join("") + (MAISON.obj ? "" : `<li><div class="lib"><small>${t("b_aucune")}</small></div></li>`);
    $("#oApport").textContent = eur(E.apport); $("#oTaux").textContent = nf(E.taux, 2) + " %";
    $$("[data-gamme]").forEach(x => x.classList.toggle("actif", x.dataset.gamme === E.gamme));
    $$("[data-duree]").forEach(x => x.classList.toggle("actif", +x.dataset.duree === E.duree));
  }
}
function majTout() { majVolatil(); }

// Vignettes des modèles (rendu hors écran, une seule fois)
function vignettes() {
  if (Object.keys(VIGNETTES).length) return;
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true }); r.setSize(320, 240); r.setPixelRatio(1);
  r.toneMapping = THREE.ACESFilmicToneMapping; r.shadowMap.enabled = true;
  for (const k of Object.keys(MODELES)) {
    const sc = new THREE.Scene(), cam = new THREE.PerspectiveCamera(30, 4 / 3, .5, 200);
    const m = construireMaison(k, 1); sc.add(m.groupe);
    sc.add(new THREE.HemisphereLight(0xffffff, 0x9a8f78, 1.6));
    const d = new THREE.DirectionalLight(0xfff0dd, 2.4); d.position.set(-20, 30, 25); d.castShadow = true; Object.assign(d.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20 }); sc.add(d);
    const sol = new THREE.Mesh(new THREE.CircleGeometry(30, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xc9cfb4 })); sol.receiveShadow = true; sol.position.y = .05; sc.add(sol);
    const bb = new THREE.Box3().setFromObject(m.groupe), c = bb.getCenter(new THREE.Vector3()), s = bb.getSize(new THREE.Vector3()).length();
    cam.position.set(c.x - s * .75, s * .62, c.z + s * 1.05); cam.lookAt(c.x, 1.5, c.z);
    r.render(sc, cam); VIGNETTES[k] = r.domElement.toDataURL("image/png");
  }
  r.dispose(); r.forceContextLoss();
  if (E.panneau === "maison") $$(".modele").forEach(b => { const c = b.querySelector("canvas"); if (c) { const i = new Image(); i.src = VIGNETTES[b.dataset.modele]; i.alt = ""; c.replaceWith(i); } });
}

// ---------------- Lecture de la journée ----------------
let lecture = false;

// ---------------- Lien partageable ----------------
function hashProjet() {
  const q = new URLSearchParams({ l: E.lang, j: E.jour, h: E.heure });
  if (E.cle) { q.set("m", E.cle); q.set("x", E.pose.X.toFixed(1)); q.set("y", E.pose.Y.toFixed(1)); q.set("r", (E.pose.rot * 180 / Math.PI).toFixed(0)); q.set("s", E.taille); }
  return "#" + q.toString();
}
function lireHash() {
  const q = new URLSearchParams(location.hash.slice(1));
  if (q.get("l") && TXT[q.get("l")]) E.lang = q.get("l");
  else E.lang = "fr";
  if (q.get("j")) E.jour = +q.get("j"); if (q.get("h")) E.heure = +q.get("h");
  if (q.get("m") && MODELES[q.get("m")]) return { cle: q.get("m"), pose: { X: +q.get("x"), Y: +q.get("y"), rot: +q.get("r") * Math.PI / 180 }, taille: +q.get("s") || 1 };
  return null;
}

// ---------------- Langue ----------------
function langue(l) {
  E.lang = l; document.documentElement.lang = l;
  $$("[data-t]").forEach(x => x.textContent = t(x.dataset.t));
  $$("[data-lang]").forEach(b => b.classList.toggle("actif", b.dataset.lang === l));
  textesEtiquettes();
  if (E.panneau) { const p = E.panneau; E.panneau = null; ouvrir(p); }
  fiche(ficheOuverte());
  if ($("#fenetrePro")?.open) rendrePro();
  if (MAISON.obj) majMaison();
  majTout();
}

// ---------------- Contact ----------------
function lienProjet() { return location.href.split("#")[0] + hashProjet(); }
function infoAcheteur() {
  return { wa: String(CONFIG.whatsapp || "").replace(/[^\d]/g, ""), email: CONFIG.email || "" };
}
function resumeProjetTexte() {
  if (!MAISON.obj) return "";
  const b = budget();
  const ptzTxt = E.ptz && b.ptzMontant > 0 ? ` (${t("b_ptz_ligne", eur(b.ptzMontant), eur(b.economiePtz))})` : "";
  return t("f_projet", MODELES[E.cle].nom[E.lang], MAISON.obj.stats.hab, eur(Math.round(b.total / 1000) * 1000)) + ptzTxt + "\n" + t("f_lien") + lienProjet();
}
function messageAcheteurDefaut() {
  return t("f_resume", resumeProjetTexte()).trim();
}
function lienAcheteurWa(msg) {
  const { wa } = infoAcheteur();
  if (!wa) return "";
  return `https://wa.me/${wa}?text=${encodeURIComponent(msg || messageAcheteurDefaut())}`;
}
function contenuFormContact() {
  const form = $("#formContact");
  const type = $("#fenetre").dataset.type || "visite";
  const f = form ? new FormData(form) : new FormData();
  const nom = String(f.get("nom") || "").trim();
  const email = String(f.get("email") || "").trim();
  const tel = String(f.get("tel") || "").trim();
  const quand = String(f.get("quand") || "").trim();
  const montant = String(f.get("montant") || "").trim();
  const msg = String(f.get("message") || "").trim();
  const champs = [
    nom ? `${t("f_nom")} : ${nom}` : "",
    email ? `${t("f_email")} : ${email}` : "",
    tel ? `${t("f_tel")} : ${tel}` : "",
    quand ? `${t("f_quand")} : ${quand}` : "",
    montant ? `${t("f_montant")} : ${montant}` : "",
  ].filter(Boolean);
  const corps = [msg, champs.length ? champs.join("\n") : ""].filter(Boolean).join("\n\n");
  const sujet = (type === "offre" ? t("f_offre") : type === "dossier" ? (V[E.lang] || V.fr).f_dossier : t("f_visite")) + " — terrain Saint-Sornin";
  return { type, sujet, corps, nom, email };
}
function majContactWa() {
  const a = $("#contactWaLien");
  if (!a) return;
  const { corps } = contenuFormContact();
  const url = lienAcheteurWa(corps);
  if (url) a.href = url;
}
async function copierTexte(texte) {
  try {
    await navigator.clipboard.writeText(texte);
    return true;
  } catch {
    try {
      const ta = document.createElement("textarea");
      ta.value = texte; ta.style.cssText = "position:fixed;opacity:0";
      document.body.appendChild(ta); ta.select();
      const ok = document.execCommand("copy");
      ta.remove();
      return ok;
    } catch { return false; }
  }
}
function contact(type) {
  const projet = resumeProjetTexte();
  const { wa } = infoAcheteur();
  $("#fenetreTitre").textContent = type === "offre" ? t("f_offre") : type === "dossier" ? (V[E.lang] || V.fr).f_dossier : t("f_visite");
  $("#fenetreCorps").innerHTML = `
    ${wa ? `<div class="contact-wa-bloc">
      <a class="bouton-wa-acheteur grand" id="contactWaLien" href="${lienAcheteurWa()}" target="_blank" rel="noopener">${ICO.wa}<span>${t("f_wa")}</span></a>
      <p class="contact-wa-sous">${t("f_wa_sous")}</p>
    </div>` : ""}
    ${type === "dossier" ? `<a class="contact-pdf-lien" href="${urlDossierPdf()}" download target="_blank" rel="noopener">${ICO.dl}<span>${t("f_dl_dossier")}</span></a>` : ""}
    ${wa ? `<div class="contact-sep"><span>${t("f_ou_mail")}</span></div>` : ""}
    <div class="deux"><div><label>${t("f_nom")}</label><input name="nom" required autocomplete="name"></div><div><label>${t("f_tel")}</label><input name="tel" type="tel" autocomplete="tel"></div></div>
    <label>${t("f_email")}</label><input name="email" type="email" required autocomplete="email">
    ${type === "offre" ? `<label>${t("f_montant")}</label><input name="montant" inputmode="numeric" placeholder="35 000">` : type === "visite" ? `<label>${t("f_quand")}</label><input name="quand" placeholder="${t("f_quand_ph")}">` : ""}
    <label>${t("f_message")}</label><textarea name="message">${t("f_resume", projet)}</textarea>
    <div class="actions">
      <button type="submit" class="bouton-principal" value="envoyer">${t("f_envoyer_mail")}</button>
      <button type="button" class="bouton-second" data-act="copier-msg">${ICO.copy}<span>${t("f_copier")}</span></button>
    </div>`;
  $("#fenetre").dataset.type = type;
  majContactWa();
  $("#fenetre").showModal();
}
$("#formContact").addEventListener("input", majContactWa);
$("#formContact").addEventListener("submit", async e => {
  if (e.submitter && e.submitter.value === "annuler") return;
  const { sujet, corps, nom, email } = contenuFormContact();
  if (!nom || !email) { e.preventDefault(); e.target.reportValidity(); return; }
  if (CONFIG.email) location.href = `mailto:${CONFIG.email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(corps)}`;
  else { await copierTexte(sujet + "\n\n" + corps); toast(t("f_sans")); }
});
$("#fenetre").addEventListener("click", e => {
  if (e.target === $("#fenetre") || e.target.closest(".fermer")) $("#fenetre").close("annuler");
});

// ---------------- Xipirons Pro ----------------
function infoPro() {
  const x = CONFIG.xipirons || {};
  const wa = String(x.whatsapp || "").replace(/[^\d]/g, "");
  const email = x.email || "bertrand@xipirons.fr";
  const nom = x.nom || "Xipirons";
  return { wa, email, nom };
}
function messagePro(besoin = E.besoinPro) {
  return t("x_wa_msg", besoin) || "";
}
function lienProWa(besoin = E.besoinPro) {
  const { wa, email, nom } = infoPro();
  const msg = messagePro(besoin);
  if (wa) return { type: "wa", url: `https://wa.me/${wa}?text=${encodeURIComponent(msg)}`, msg };
  const sujet = `${nom} — ${t("x_modal_sur") || "Studio 3D"}`;
  return { type: "mailto", url: `mailto:${email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(msg)}`, msg };
}
function lienProMail(besoin = E.besoinPro) {
  const { email, nom } = infoPro();
  const msg = messagePro(besoin);
  const sujet = `${nom} — ${t("x_modal_sur") || "Studio 3D"}`;
  return `mailto:${email}?subject=${encodeURIComponent(sujet)}&body=${encodeURIComponent(msg)}`;
}
function majLiensPro() {
  const lien = lienProWa(E.besoinPro);
  const mail = lienProMail(E.besoinPro);
  $$('[data-act="pro-wa"]').forEach(a => {
    if (a.tagName === "A") {
      a.href = lien.url;
      if (lien.type === "wa") { a.target = "_blank"; a.rel = "noopener"; }
      else { a.removeAttribute("target"); a.removeAttribute("rel"); }
    }
  });
  const m = $("#proMailLien");
  if (m) m.href = mail;
  $$("#fenetrePro [data-besoin]").forEach(b => {
    const actif = b.dataset.besoin === E.besoinPro;
    b.classList.toggle("actif", actif);
    b.setAttribute("aria-pressed", String(actif));
  });
}
function rendrePro() {
  const sur = $("#fenetreProSur"), corps = $("#fenetreProCorps");
  if (!sur || !corps) return;
  const { email } = infoPro();
  const lien = lienProWa(E.besoinPro);
  const mail = lienProMail(E.besoinPro);
  const points = t("x_points") || [];
  const besoins = t("x_besoins") || [];
  sur.textContent = t("x_modal_sur") || "";
  corps.innerHTML = `
    <h2 id="fenetreProTitre">${t("x_modal_titre")}</h2>
    <p class="pro-sous">${t("x_modal_sous")}</p>
    <ul class="pro-points">${points.map(p => `<li><span class="pastille ok">${ICO.ok}</span><span>${p}</span></li>`).join("")}</ul>
    <div class="pro-besoin">
      <span class="pro-besoin-lab">${t("x_besoin_lab")}</span>
      <div class="pro-puces" role="group" aria-label="${t("x_besoin_lab")}">
        ${besoins.map(([id, lab]) => `<button type="button" class="pro-puce ${E.besoinPro === id ? "actif" : ""}" data-besoin="${id}" aria-pressed="${E.besoinPro === id}">${lab}</button>`).join("")}
      </div>
    </div>
    <div class="pro-actions">
      <a class="bouton-wa grand" id="proWaLien" data-act="pro-wa" href="${lien.url}"${lien.type === "wa" ? ' target="_blank" rel="noopener"' : ""}>${ICO.wa}<span>${t("x_cta_wa")}</span></a>
      <a class="pro-mail" href="${CONFIG.xipirons?.site || "https://immo.xipirons.fr"}" target="_blank" rel="noopener"><b>immo.xipirons.fr</b> <small>· offres &amp; tarifs ↗</small></a>
      <a class="pro-mail" id="proMailLien" href="${mail}">${t("x_cta_mail")} <small>· ${email}</small></a>
    </div>
    <p class="pro-note">${t("x_note_wa")}</p>`;
}
function ouvrirPro() {
  rendrePro();
  const d = $("#fenetrePro");
  if (d && !d.open) d.showModal();
}
$("#fenetrePro").addEventListener("click", e => {
  if (e.target === $("#fenetrePro") || e.target.closest(".fermer")) $("#fenetrePro").close("annuler");
});
function toast(m) { const x = $("#toast"); x.textContent = m; x.classList.add("vu"); clearTimeout(x._t); x._t = setTimeout(() => x.classList.remove("vu"), 3200); }

// ---------------- Actions ----------------
document.addEventListener("click", async e => {
  const el = e.target.closest("[data-ouvre],[data-act],[data-modele],[data-vue],[data-lang],[data-jour],[data-gamme],[data-duree],[data-besoin]"); if (!el) return;
  const d = el.dataset;
  if (d.ouvre) return ouvrir(d.ouvre);
  if (d.modele) { poserMaison(d.modele, E.cle ? null : null, E.taille); if (innerWidth > 760) vue("3d"); return; }
  if (d.vue) return vue(d.vue);
  if (d.lang) return langue(d.lang);
  if (d.jour) { E.jour = +d.jour; majSoleil(); majTout(); $("[data-r=jour]").value = E.jour; return; }
  if (d.gamme) { E.gamme = d.gamme; return majTout(); }
  if (d.duree) { E.duree = +d.duree; return majTout(); }
  if (d.besoin) { E.besoinPro = d.besoin; majLiensPro(); return; }
  switch (d.act) {
    case "fermer": return fermer();
    case "entrer": return entrer();
    case "fiche": $("#accueil").classList.add("parti"); document.body.classList.remove("en-accueil"); return fiche();
    case "fiche-fermer": case "fiche-3d": fermerFiche(); if (!entre) entrer(); else if (!MAISON.obj) ouvrir("maison"); return;
    case "fiche-budget": fermerFiche(); if (!entre) entrer(); if (!MAISON.obj) poserMaison("plainpied"); setTimeout(() => ouvrir("budget"), entre ? 50 : 2000); return;
    case "dossier": return contact("dossier");
    case "accueil": e.preventDefault(); fermer(); vol = null; entre = false; $("#accueil").classList.remove("parti"); document.body.classList.add("en-accueil"); return;
    case "tourner-g": E.pose.rot += Math.PI / 12; majMaison(); return majTout();
    case "tourner-d": E.pose.rot -= Math.PI / 12; majMaison(); return majTout();
    case "taille": { const p = { ...E.pose }; poserMaison(E.cle, p, +d.taille); return; }
    case "auto": { const p = meilleurePose(TER, MAISON.obj); if (p) { E.pose = p; majMaison(); majTout(); vue(E.vue === "pieton" ? "3d" : E.vue); } return; }
    case "retirer": return retirerMaison();
    case "visite": return contact("visite");
    case "offre": return contact("offre");
    case "copier-msg": {
      const { sujet, corps } = contenuFormContact();
      await copierTexte(sujet + "\n\n" + corps);
      const sp = el.querySelector("span");
      if (sp) {
        if (!el.dataset.orig) el.dataset.orig = sp.textContent;
        sp.textContent = { fr: "Message copié ✓", en: "Copied ✓", nl: "Gekopieerd ✓" }[E.lang] || "Copié ✓";
        el.classList.add("copie-ok");
        clearTimeout(el._t);
        el._t = setTimeout(() => { sp.textContent = el.dataset.orig; el.classList.remove("copie-ok"); }, 2600);
      }
      toast(t("f_copie_ok"));
      return;
    }
    case "pro": return ouvrirPro();
    case "pro-wa": {
      const lien = lienProWa(E.besoinPro);
      if (lien.type === "mailto") {
        try { await navigator.clipboard.writeText(lien.msg); } catch { }
        toast({ fr: "Message prêt par e-mail et copié.", en: "Message ready by email and copied.", nl: "Bericht klaar per e-mail en gekopieerd." }[E.lang] || "Message prêt.");
      }
      if (el.tagName !== "A") {
        if (lien.type === "wa") window.open(lien.url, "_blank", "noopener");
        else location.href = lien.url;
      }
      return;
    }
    case "jouer": lecture = !lecture; if (lecture && E.heure > 21.5) E.heure = 6; return majVolatil();
    case "partager": {
      const url = lienProjet();
      if (navigator.share && matchMedia("(pointer:coarse)").matches) { try { await navigator.share({ title: document.title, url }); } catch { } }
      else { try { await navigator.clipboard.writeText(url); } catch { } toast(t("copie")); }
      return;
    }
  }
});
document.addEventListener("input", e => {
  const r = e.target.dataset.r;
  if (r) { E[r] = +e.target.value; if (r === "jour" || r === "heure") majSoleil(); majTout(); }
  if (e.target.dataset.ptz) { E.ptz = e.target.checked; majTout(); }
  if (e.target.dataset.calque) { E.calques[e.target.dataset.calque] = e.target.checked; dessinerCalque1(); if (MAISON.obj) majMaison(); else dessinerCalque2(null); }
});
// Glisser le panneau vers le bas sur mobile
{ let y0 = null; const p = $("#panneau");
  $("#poignee").addEventListener("pointerdown", e => { y0 = e.clientY; });
  p.addEventListener("touchstart", e => { if (e.target.closest(".panneau-tete,.poignee")) y0 = e.touches[0].clientY; }, { passive: true });
  p.addEventListener("touchend", e => { if (y0 != null && e.changedTouches[0].clientY - y0 > 60) fermer(); y0 = null; });
}

// ---------------- Démarrage ----------------
let entre = false;
function entrer() {
  $("#accueil").classList.add("parti");
  document.body.classList.remove("en-accueil");
  if (entre) return;
  entre = true;
  vue("3d", 3200);
  setTimeout(() => ouvrir(MAISON.obj ? "regles" : "maison"), innerWidth > 760 ? 1800 : 3300);
}
// La 3D occupe la place laissée libre par le panneau : on suit la taille réelle du canevas
function redim() { const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight; renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
new ResizeObserver(redim).observe(canvas); redim();
addEventListener("keydown", e => { if (e.key === "Escape") { if ($("#fenetrePro")?.open || $("#fenetre")?.open) return; if (ficheOuverte()) fermerFiche(); else if (E.panneau) fermer(); } });

const partage = lireHash();
dessinerCalque1(); dessinerCalque2(null);
langue(E.lang);
camera.position.copy(V3(TER.centre[0] - 900, TER.centre[1] + 1300, 1100)); controls.target.copy(V3(...TER.centre, 0));
if (partage) poserMaison(partage.cle, partage.pose, partage.taille);
majSoleil();

let tPrec = performance.now(), auto = 0;
function boucle(now) {
  const dt = Math.min(0.1, (now - tPrec) / 1000); tPrec = now;
  if (vol) {
    const k = Math.min(1, (now - vol.t0) / vol.ms), e = ease(k);
    camera.position.lerpVectors(vol.p0, vol.p1, e); controls.target.lerpVectors(vol.c0, vol.c1, e);
    if (k >= 1) vol = null;
  } else if (!entre) {
    auto += dt * 0.04; const R = 1500, c = V3(...TER.centre, 0);
    camera.position.set(c.x + R * Math.sin(auto - 0.6), 1050, c.z + R * Math.cos(auto - 0.6)); controls.target.copy(c);
  }
  if (lecture) { E.heure += dt * 1.2; if (E.heure > 22.5) { E.heure = 22.5; lecture = false; } majSoleil(); majVolatil(); const r = $("[data-r=heure]"); if (r) r.value = E.heure; }
  controls.update();
  const distTer = camera.position.distanceTo(TER_CENTRE_V3);
  const kHalo = contour3D.maj(distTer);
  lblTerrain.pos.y = TER_CENTRE_V3.y + 9 + 34 * kHalo;
  const dir = camera.getWorldDirection(_v); $("#boussole svg").style.transform = `rotate(${Math.atan2(dir.x, -dir.z) * -180 / Math.PI}deg)`;
  renderer.render(scene, camera);
  placerEtiquettes();
  requestAnimationFrame(boucle);
}
requestAnimationFrame(boucle);
setTimeout(() => $("#chargement").classList.add("fini"), 300);
if (partage) entrer();
window.__app = { E, TER, CTRL: () => CTRL, budget, poserMaison, vue, ouvrir, entrer };
