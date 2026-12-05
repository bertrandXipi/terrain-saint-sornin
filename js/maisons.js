// Modèles de maisons : volumes d'étude simples, à l'échelle, construits en three.js.
// Repère local de la maison : x = droite, y = avant (côté jardin, sud par défaut), en mètres.
import * as THREE from "three";

export const MODELES = {
  charentaise: {
    nom: { fr: "Longère charentaise", en: "Charentaise longhouse", nl: "Charentaise langgevel" },
    sous: { fr: "plain-pied · pierre et tuiles", en: "single storey · stone and tiles", nl: "gelijkvloers · steen en pannen" },
    niveaux: 1, prix: 1.0, mur: 0xe9dcc4, volet: 0x7d97a4,
    volumes: [
      { x: 0, y: 0, w: 12.6, d: 9.4, egout: 3.0, pente: 30, axe: "x", hab: 0.88 },
      { x: -8.4, y: 1.2, w: 4.2, d: 6.4, egout: 2.6, pente: 30, axe: "y", hab: 0, garage: true },
    ],
    terrasse: { x: 1.5, y: 6.7, w: 8, d: 4 },
  },
  contemporaine: {
    nom: { fr: "Contemporaine à étage", en: "Modern two-storey", nl: "Modern met verdieping" },
    sous: { fr: "étage · grandes baies", en: "upper floor · large glazing", nl: "verdieping · grote ramen" },
    niveaux: 2, prix: 1.1, mur: 0xf3f1ec, volet: 0x3b3a38,
    volumes: [
      { x: 0, y: 0, w: 10, d: 7.6, egout: 5.8, pente: 22, axe: "x", hab: 1.7 },
      { x: 7.6, y: 0.8, w: 5.2, d: 6, egout: 3.1, terrasse: true, hab: 0.85 },
    ],
    terrasse: { x: -0.5, y: 5.8, w: 9, d: 4 },
  },
  plainpied: {
    nom: { fr: "Plain-pied familial", en: "Family bungalow", nl: "Gezinswoning gelijkvloers" },
    sous: { fr: "plain-pied en L · 4 chambres", en: "L-shaped · 4 bedrooms", nl: "L-vormig · 4 slaapkamers" },
    niveaux: 1, prix: 0.97, mur: 0xeee6d6, volet: 0x9a8f7f,
    volumes: [
      { x: 0, y: 0, w: 14, d: 8.4, egout: 2.9, pente: 30, axe: "x", hab: 0.88 },
      { x: -4.3, y: 7.2, w: 5.4, d: 6, egout: 2.9, pente: 30, axe: "y", hab: 0.88 },
    ],
    terrasse: { x: 3.2, y: 6.3, w: 7.5, d: 4.2 },
  },
  potager: {
    nom: { fr: "Maison et potager", en: "House and kitchen garden", nl: "Huis en moestuin" },
    sous: { fr: "étage compact · grand jardin", en: "compact two-storey · big garden", nl: "compact · grote tuin" },
    niveaux: 2, prix: 1.0, mur: 0xe7dfcf, volet: 0x6f8a6a,
    volumes: [
      { x: 0, y: 0, w: 9.4, d: 8, egout: 5.6, pente: 30, axe: "x", hab: 1.7 },
    ],
    terrasse: { x: 0, y: 6, w: 7, d: 4 },
    potager: { x: 0, y: 16, w: 13, d: 9 },
  },
};

// ---------- Textures procédurales ----------
function texCanvas(w, h, dessin) {
  const c = document.createElement("canvas"); c.width = w; c.height = h;
  dessin(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
let _tex;
function textures() {
  if (_tex) return _tex;
  _tex = {
    tuile: texCanvas(256, 256, (g, w, h) => {
      g.fillStyle = "#b45a3c"; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
        const v = 0.85 + Math.random() * 0.3;
        g.fillStyle = `rgb(${180 * v | 0},${92 * v | 0},${60 * v | 0})`;
        const x = c * 32 + (r % 2) * 16;
        g.beginPath(); g.ellipse(x + 16, r * 32 + 16, 14, 17, 0, 0, Math.PI * 2); g.fill();
        g.fillStyle = "rgba(60,20,10,.25)"; g.fillRect(x, r * 32 + 28, 32, 4);
      }
    }),
    enduit: texCanvas(256, 256, (g, w, h) => {
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 2500; i++) { g.fillStyle = `rgba(0,0,0,${Math.random() * 0.05})`; g.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
    }),
    pierre: texCanvas(256, 256, (g, w, h) => {
      g.fillStyle = "#fff"; g.fillRect(0, 0, w, h);
      for (let r = 0; r < 10; r++) { let x = -Math.random() * 30; while (x < w) { const l = 22 + Math.random() * 34; const v = 225 + Math.random() * 30 | 0;
        g.fillStyle = `rgb(${v},${v - 6},${v - 16})`; g.fillRect(x + 1.5, r * 25.6 + 1.5, l - 3, 22.6); x += l; } }
    }),
    terre: texCanvas(128, 128, (g, w, h) => {
      g.fillStyle = "#6b4a33"; g.fillRect(0, 0, w, h);
      for (let i = 0; i < 400; i++) { g.fillStyle = Math.random() < .5 ? "#7d5a3f" : "#4e7a3a"; g.fillRect(Math.random() * w, Math.random() * h, 3, 3); }
    }),
  };
  return _tex;
}

// UV planaires en mètres
function uvMetres(geo, echelle = 1) {
  const p = geo.attributes.position, n = geo.attributes.normal, uv = [];
  for (let i = 0; i < p.count; i++) {
    const nx = Math.abs(n.getX(i)), ny = Math.abs(n.getY(i));
    if (ny > 0.6) uv.push(p.getX(i) / echelle, p.getZ(i) / echelle);
    else if (nx > 0.6) uv.push(p.getZ(i) / echelle, p.getY(i) / echelle);
    else uv.push(p.getX(i) / echelle, p.getY(i) / echelle);
  }
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
}

// Toit à deux pans : rectangle w (x) × d (z), faîtage le long de l'axe
export function toitDeuxPans(w, d, axe, pente, debord = 0.45) {
  const W = (axe === "x" ? w : d) + 2 * debord, D = (axe === "x" ? d : w) + 2 * debord; // W = long du faîtage
  const hf = (D / 2) * pente / 100;
  const a = W / 2, b = D / 2;
  const v = [
    -a, 0, -b, a, 0, -b, a, hf, 0, -a, 0, -b, a, hf, 0, -a, hf, 0, // pan arrière
    -a, 0, b, -a, hf, 0, a, hf, 0, -a, 0, b, a, hf, 0, a, 0, b,     // pan avant
    -a, 0, -b, -a, hf, 0, -a, 0, b, a, 0, -b, a, 0, b, a, hf, 0,   // pignons (sous le débord)
    -a, 0, -b, -a, 0, b, a, 0, b, -a, 0, -b, a, 0, b, a, 0, -b,     // sous-face
  ];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals();
  // UV : le long du faîtage × le long de la pente
  const uv = [], p = g.attributes.position;
  for (let i = 0; i < p.count; i++) uv.push(p.getX(i) / 2.2, (Math.hypot(p.getZ(i), p.getY(i))) / 2.2);
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  if (axe !== "x") g.rotateY(Math.PI / 2);
  return { geo: g, hf };
}
function pignons(w, d, axe, pente) {
  // Triangles de mur sous le toit
  const L = axe === "x" ? d : w, hf = (L / 2) * pente / 100, a = (axe === "x" ? w : d) / 2, b = L / 2;
  const v = [-a, 0, -b, -a, 0, b, -a, hf, 0, a, 0, b, a, 0, -b, a, hf, 0];
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3));
  g.computeVertexNormals(); uvMetres(g, 3);
  if (axe !== "x") g.rotateY(Math.PI / 2);
  return g;
}

// ---------- Construction d'un modèle ----------
export function construireMaison(cle, taille = 1) {
  const m = MODELES[cle], tx = textures();
  const grp = new THREE.Group(); grp.name = "maison";
  const matMur = new THREE.MeshStandardMaterial({ color: m.mur, map: cle === "charentaise" ? tx.pierre : tx.enduit, roughness: .92 });
  const matToit = new THREE.MeshStandardMaterial({ map: tx.tuile, roughness: .85, side: THREE.DoubleSide });
  const matVitre = new THREE.MeshStandardMaterial({ color: 0x2b3640, roughness: .15, metalness: .4 });
  const matVolet = new THREE.MeshStandardMaterial({ color: m.volet, roughness: .7 });
  const matAcrot = new THREE.MeshStandardMaterial({ color: 0x9e9a92, roughness: .9 });
  const matMurDS = matMur.clone(); matMurDS.side = THREE.DoubleSide;
  const matSocle = new THREE.MeshStandardMaterial({ color: 0xb9b2a4, roughness: 1 });
  const matTerr = new THREE.MeshStandardMaterial({ color: 0xcdbb9c, roughness: 1 });
  const s = taille;
  const rects = []; let egoutMax = 0, faitMax = 0, pente = 0, toitTot = 0, toitTerr = 0, hab = 0, emprise = 0;

  for (const v of m.volumes) {
    const w = v.w * s, d = v.d * s, x = v.x * s, z = v.y * s; // z three = +y local (avant)
    const vol = new THREE.Group(); vol.position.set(x, 0, z); grp.add(vol);
    const socle = new THREE.Mesh(new THREE.BoxGeometry(w + .2, 1.2, d + .2), matSocle); socle.position.y = -0.45; vol.add(socle);
    const murs = new THREE.Mesh(new THREE.BoxGeometry(w, v.egout, d), matMur); uvMetres(murs.geometry, 3);
    murs.position.y = v.egout / 2; vol.add(murs);
    emprise += w * d; hab += w * d * (v.hab || 0); toitTot += w * d;
    if (v.terrasse) {
      toitTerr += w * d;
      const ac = new THREE.Mesh(new THREE.BoxGeometry(w + .15, .35, d + .15), matAcrot); ac.position.y = v.egout + .17; vol.add(ac);
      egoutMax = Math.max(egoutMax, v.egout + .35); faitMax = Math.max(faitMax, v.egout + .35);
    } else {
      const t = toitDeuxPans(w, d, v.axe, v.pente); const toit = new THREE.Mesh(t.geo, matToit);
      toit.position.y = v.egout; vol.add(toit);
      const pg = new THREE.Mesh(pignons(w, d, v.axe, v.pente), matMurDS); pg.position.y = v.egout; vol.add(pg);
      egoutMax = Math.max(egoutMax, v.egout); faitMax = Math.max(faitMax, v.egout + t.hf); pente = v.pente;
    }
    // Ouvertures sur les façades avant (+z) et arrière (−z)
    const niv = v.egout > 4 ? 2 : 1;
    for (const face of [1, -1]) {
      const n = Math.max(1, Math.floor(w / 3.2));
      for (let i = 0; i < n; i++) {
        const px = -w / 2 + (i + .5) * (w / n);
        for (let k = 0; k < niv; k++) {
          const grande = cle === "contemporaine" && face === 1 && k === 0;
          const hw = v.garage && face === 1 ? 2.4 : grande ? 2.3 : 1.05, hh = v.garage && face === 1 ? 2.1 : grande ? 2.2 : 1.35;
          const py = k === 0 ? (grande || v.garage ? hh / 2 + .05 : 1.55) : 4.1;
          if (v.garage && face === 1 && i > 0) continue;
          const f = new THREE.Mesh(new THREE.BoxGeometry(hw, hh, .08), v.garage && face === 1 ? matVolet : matVitre);
          f.position.set(px, py, face * (d / 2 + .02)); vol.add(f);
          if (cle !== "contemporaine" && !v.garage) for (const sd of [-1, 1]) {
            const vo = new THREE.Mesh(new THREE.BoxGeometry(hw / 2, hh, .06), matVolet);
            vo.position.set(px + sd * (hw * .75 + .04), py, face * (d / 2 + .05)); vol.add(vo);
          }
        }
      }
    }
    rects.push({ cx: x, cy: z, w, d });
  }
  // Terrasse
  let terr = null;
  if (m.terrasse) {
    const t = m.terrasse; terr = { cx: t.x * s, cy: t.y * s, w: t.w * s, d: t.d * s };
    const dalle = new THREE.Mesh(new THREE.BoxGeometry(terr.w, .5, terr.d), matTerr);
    dalle.position.set(terr.cx, -0.1, terr.cy); grp.add(dalle);
  }
  // Potager + serre
  let potager = null;
  if (m.potager) {
    const p = m.potager; potager = { cx: p.x, cy: p.y * s, w: p.w, d: p.d };
    const matBois = new THREE.MeshStandardMaterial({ color: 0x8a6a48, roughness: 1 });
    const matTerre = new THREE.MeshStandardMaterial({ map: tx.terre, roughness: 1 });
    for (let i = 0; i < 4; i++) {
      const bac = new THREE.Group(); bac.position.set(p.x - 4.5 + i * 2.2, 0, potager.cy + 1);
      const b = new THREE.Mesh(new THREE.BoxGeometry(1.3, .5, 5.5), matBois); b.position.y = .1; bac.add(b);
      const t = new THREE.Mesh(new THREE.BoxGeometry(1.15, .1, 5.35), matTerre); t.position.y = .36; bac.add(t);
      grp.add(bac);
    }
    const serre = new THREE.Mesh(new THREE.BoxGeometry(3, 2.2, 4), new THREE.MeshStandardMaterial({ color: 0xdfeee8, transparent: true, opacity: .55, roughness: .1 }));
    serre.position.set(p.x + 4.8, 1.0, potager.cy + 1); grp.add(serre);
  }
  grp.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  return {
    groupe: grp, rects, terrasse: terr, potager,
    stats: {
      emprise: Math.round(emprise), hab: Math.round(hab / 5) * 5, egout: +egoutMax.toFixed(1), faitage: +faitMax.toFixed(1),
      pente, toitTerr: toitTot ? Math.round(100 * toitTerr / toitTot) : 0, niveaux: m.niveaux,
    },
  };
}
