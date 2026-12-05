// Carte progressive « du pays à la parcelle » : la carte reste collée pendant que le récit défile.
// Fonds IGN Géoplateforme (Plan IGN v2 puis photo aérienne), contours officiels (Admin Express / france-geojson).
const TERRAIN = [0.44268, 45.69109];
export const LIEUX = {
  paris: [2.3522, 48.8566], londres: [-0.1276, 51.5072], bordeaux: [-0.5792, 44.8378], angouleme: [0.1560, 45.6484],
  cognac: [-0.3283, 45.6958], limoges: [1.1789, 45.8603], merignac: [-0.7156, 44.8283], larochefoucauld: [0.3850, 45.7433],
  montbron: [0.5008, 45.6683], royan: [-1.0286, 45.6248], brantome: [0.6497, 45.3622],
};
export function km(a, b = TERRAIN) {
  const R = 6371, r = Math.PI / 180, la1 = a[1] * r, la2 = b[1] * r, dl = (b[0] - a[0]) * r;
  const x = Math.sin((la2 - la1) / 2) ** 2 + Math.cos(la1) * Math.cos(la2) * Math.sin(dl / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

// Étapes : vue caméra, contour à éclairer, lieux et liaisons à montrer
export const ETAPES = [
  { cam: { center: [1.6, 47.2], zoom: 4.7, pitch: 0, bearing: 0 }, zone: "region", lieux: ["paris", "londres", "bordeaux"], liens: ["paris", "londres"] },
  { cam: { center: [0.0, 45.45], zoom: 6.6, pitch: 0, bearing: 0 }, zone: "region", lieux: ["bordeaux", "royan", "merignac", "limoges"], liens: ["royan", "bordeaux", "limoges"] },
  { cam: { center: [0.15, 45.68], zoom: 8.4, pitch: 20, bearing: 0 }, zone: "departement", lieux: ["angouleme", "cognac"], liens: ["angouleme", "cognac"] },
  { cam: { center: [0.45, 45.66], zoom: 10.4, pitch: 35, bearing: -10 }, zone: "epci", lieux: ["larochefoucauld", "montbron", "brantome"], liens: ["larochefoucauld", "montbron", "brantome"] },
  { cam: { center: [0.443, 45.693], zoom: 13.6, pitch: 45, bearing: -15 }, zone: "commune", lieux: [], liens: [] },
  { cam: { center: [0.44268, 45.6909], zoom: 17.6, pitch: 58, bearing: -20 }, zone: "parcelle", lieux: [], liens: [] },
];

let maplibre = null;
function charger() {
  if (window.maplibregl) return Promise.resolve(window.maplibregl);
  return new Promise((ok, ko) => {
    const l = document.createElement("link"); l.rel = "stylesheet"; l.href = "vendor/maplibre-gl.css"; document.head.append(l);
    const s = document.createElement("script"); s.src = "vendor/maplibre-gl.js"; s.onload = () => ok(window.maplibregl); s.onerror = ko; document.head.append(s);
  });
}
const wmts = (couche, fmt) => `https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0&LAYER=${couche}&STYLE=normal&TILEMATRIXSET=PM&FORMAT=image/${fmt}&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}`;

// conteneur : élément de la carte ; etapes : éléments du récit ; racine : conteneur qui défile ; noms : libellés des lieux
export async function carteProgressive({ conteneur, etapes, racine, noms, parcelle, zh212 }) {
  maplibre = await charger();
  const T = await fetch("data/territoire.json").then(r => r.json());
  const carte = new maplibre.Map({
    container: conteneur, attributionControl: false, interactive: false, fadeDuration: 0,
    style: {
      version: 8,
      sources: {
        plan: { type: "raster", tiles: [wmts("GEOGRAPHICALGRIDSYSTEMS.PLANIGNV2", "png")], tileSize: 256, maxzoom: 18, attribution: "IGN" },
        ortho: { type: "raster", tiles: [wmts("ORTHOIMAGERY.ORTHOPHOTOS", "jpeg")], tileSize: 256, maxzoom: 19, attribution: "IGN" },
      },
      layers: [
        { id: "fond", type: "background", paint: { "background-color": "#efeee8" } },
        { id: "plan", type: "raster", source: "plan", paint: { "raster-saturation": -0.55, "raster-opacity": ["interpolate", ["linear"], ["zoom"], 11.5, 1, 13, 0] } },
        { id: "ortho", type: "raster", source: "ortho", paint: { "raster-opacity": ["interpolate", ["linear"], ["zoom"], 11.5, 0, 13, 1] } },
      ],
    },
    ...ETAPES[0].cam,
  });
  carte.addControl(new maplibre.AttributionControl({ compact: true, customAttribution: "© IGN Géoplateforme · Admin Express" }));
  await new Promise(r => carte.on("load", r));

  const zones = { region: T.region, departement: T.departement, epci: T.epci, commune: T.commune, parcelle: parcelle, zh212 };
  for (const [k, g] of Object.entries(zones)) {
    carte.addSource(k, { type: "geojson", data: { type: "Feature", geometry: g, properties: {} } });
    const fond = k === "zh212" ? "#1f1e1d" : "#c96442";
    carte.addLayer({ id: k + "-f", type: "fill", source: k, paint: { "fill-color": fond, "fill-opacity": 0, "fill-opacity-transition": { duration: 700 } } });
    carte.addLayer({ id: k + "-l", type: "line", source: k, paint: { "line-color": k === "zh212" ? "#ffffff" : "#c96442", "line-width": k === "parcelle" ? 4 : 2.5, "line-opacity": 0, "line-opacity-transition": { duration: 700 } } });
  }
  // Liaisons terrain → lieux (tirets) et leur distance
  carte.addSource("liens", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
  carte.addLayer({ id: "liens", type: "line", source: "liens", paint: { "line-color": "#1f1e1d", "line-width": 1.6, "line-dasharray": [2, 2], "line-opacity": .7 } });

  // Marqueurs HTML : le terrain (pulsation) et les lieux
  const point = document.createElement("div"); point.className = "carte-terrain"; point.innerHTML = "<i></i><span></span>";
  new maplibre.Marker({ element: point }).setLngLat(TERRAIN).addTo(carte);
  const marques = {};
  for (const [k, ll] of Object.entries(LIEUX)) {
    const el = document.createElement("div"); el.className = "carte-lieu"; el.innerHTML = `<i></i><b></b><small></small>`;
    marques[k] = { el, m: new maplibre.Marker({ element: el, anchor: "left", offset: [-6, 0] }).setLngLat(ll).addTo(carte) };
  }
  function textes() {
    point.querySelector("span").textContent = noms.terrain;
    for (const [k, o] of Object.entries(marques)) { o.el.querySelector("b").textContent = noms[k] || k; o.el.querySelector("small").textContent = `${Math.round(km(LIEUX[k]))} km`; }
  }
  textes();

  let actuelle = -1;
  function activer(i) {
    if (i === actuelle) return; actuelle = i;
    const e = ETAPES[i];
    for (const k of Object.keys(zones)) {
      const on = k === e.zone || (k === "zh212" && e.zone === "parcelle");
      carte.setPaintProperty(k + "-f", "fill-opacity", on ? (k === "parcelle" ? .28 : k === "zh212" ? .55 : .1) : 0);
      carte.setPaintProperty(k + "-l", "line-opacity", on ? 1 : (k === "region" && i < 2) ? 1 : 0);
    }
    for (const [k, o] of Object.entries(marques)) o.el.classList.toggle("vu", e.lieux.includes(k));
    point.classList.toggle("proche", i >= 4);
    carte.getSource("liens").setData({ type: "FeatureCollection", features: e.liens.map(k => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: [TERRAIN, LIEUX[k]] } })) });
    carte.flyTo({ ...e.cam, duration: 2200, essential: true, curve: 1.3 });
    etapes.forEach((el, j) => el.classList.toggle("active", j === i));
  }
  // L'étape active = celle dont le centre est le plus proche du milieu de l'écran
  let raf = 0;
  const suivre = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(() => {
    const mid = innerHeight / 2; let best = 0, d = Infinity;
    etapes.forEach((el, j) => { const r = (el.querySelector(".bloc") || el).getBoundingClientRect(), x = Math.abs(r.top + r.height / 2 - mid); if (x < d) { d = x; best = j; } });
    activer(best);
  }); };
  racine.addEventListener("scroll", suivre, { passive: true });
  const obs = { disconnect: () => racine.removeEventListener("scroll", suivre) };
  activer(0); suivre();
  new ResizeObserver(() => carte.resize()).observe(conteneur);
  return { carte, detruire: () => { obs.disconnect(); carte.remove(); }, textes };
}
