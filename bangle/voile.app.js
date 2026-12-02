// ===== VOILE v3 : vitesse + tendance + distance + durée + heure + MARÉES =====
// Bangle.js 2
// --- Commandes ---
// Bouton            : alertes vitesse muet/actif  (pendant une alarme : l'arrête)
// Glisser haut/bas  : changer de page (Navigation <-> Marée)
// Glisser gauche/dr : page Navigation -> remise à zéro distance/durée/max
// Tap page Marée    : menu Réglages (lieu, téléchargement, alarme, saisie manuelle)
// Appui long bouton : quitter
//
// Téléchargement des marées : via le téléphone (Android + app "Bangle.js Gadgetbridge",
// option "Allow Internet Access" activée) et l'API Stormglass (gratuit, 10 requêtes/jour).
// À faire AU PORT avant de partir : les marées sont gardées dans la montre pour 3 jours.

// ================== RÉGLAGES À PERSONNALISER ==================
const API_KEY = "COLLE_ICI_TA_CLE_STORMGLASS";   // https://stormglass.io (compte gratuit)
const PORTS = [                                   // tes lieux favoris
  { n: "La Rochelle",   lat: 46.153, lng: -1.153 },
  { n: "Les Sables",    lat: 46.494, lng: -1.795 },
  { n: "Arcachon",      lat: 44.662, lng: -1.166 },
  { n: "Port Camargue", lat: 43.520, lng:  4.130 }
];
const SEUIL = 0.2, FENETRE = 4, PAUSE = 3000, V_MIN = 0.5, V_DIST = 0.3, LISSAGE = 0.4;
// ==============================================================

const BREST = { lat: 48.383, lng: -4.495 };   // port de référence des coefficients
const U_BREST = 3.05;                         // unité de hauteur à Brest (m)
const FICHIER = "voile.json";
const KN = 1 / 1.852;
const S = require("Storage");

let cfg = S.readJSON(FICHIER, 1) || {};
if (cfg.alarme === undefined) cfg.alarme = 30;   // minutes avant la basse mer
if (!cfg.marees) cfg.marees = [];                // [{t: ms UTC, ty: "PM"|"BM", h: m, c: coef}]
const sauve = () => S.writeJSON(FICHIER, cfg);

let hist = [], lisse = null, vmax = 0, muet = false, dernier = 0, tendance = 0, delta = 0;
let fix = null, distKm = 0, debut = null, tPrec = null;
let page = 0, enMenu = false, alarme = null;

const pause = ms => new Promise(r => setTimeout(r, ms));
const d2 = n => (n < 10 ? "0" : "") + n;
const hhmm = t => { const d = new Date(t); return d2(d.getHours()) + ":" + d2(d.getMinutes()); };
function fmtReste(ms) {
  const m = Math.max(0, Math.round(ms / 60000));
  return m < 60 ? m + " mn" : Math.floor(m / 60) + "h" + d2(m % 60);
}
function isoMs(s) {   // "2026-12-02T10:22:00+00:00" (UTC) -> ms
  const y = +s.substr(0, 4), mo = +s.substr(5, 2) - 1, d = +s.substr(8, 2), h = +s.substr(11, 2), mi = +s.substr(14, 2);
  return Date.UTC ? Date.UTC(y, mo, d, h, mi) : Date.parse(s.substr(0, 19) + "Z");
}
function prochaine(ty) {
  const now = Date.now();
  return cfg.marees.filter(m => m.ty == ty && m.t > now).sort((a, b) => a.t - b.t)[0];
}
// Hauteur d'eau actuelle par la RÈGLE DES DOUZIÈMES (entre la marée passée et la suivante)
// Retourne { h: mètres, sens: +1 monte / -1 baisse } ou null
const DOUZ = [0, 1, 3, 6, 9, 11, 12];   // douzièmes cumulés à chaque heure marée
function hauteurEau(t) {
  if (t === undefined) t = Date.now();
  const l = cfg.marees.filter(m => typeof m.h == "number").sort((a, b) => a.t - b.t);
  let a = null, b = null;
  for (let i = 0; i < l.length - 1; i++) if (l[i].t <= t && l[i + 1].t > t) { a = l[i]; b = l[i + 1]; break; }
  if (!a || a.ty == b.ty) return null;
  const x = 6 * (t - a.t) / (b.t - a.t);          // heure marée écoulée (0..6)
  const k = Math.min(5, Math.floor(x));
  const cum = DOUZ[k] + (DOUZ[k + 1] - DOUZ[k]) * (x - k);
  return { h: a.h + (b.h - a.h) * cum / 12, sens: b.h > a.h ? 1 : -1 };
}
function petiteFleche(x, y, sens) {
  if (sens > 0) g.fillPoly([x, y - 6, x - 6, y + 5, x + 6, y + 5]);
  else          g.fillPoly([x, y + 6, x - 6, y - 5, x + 6, y - 5]);
}

function coefDuJour() {
  const pm = prochaine("PM");
  return pm && pm.c ? pm.c : null;
}

// ------------------ Alertes vitesse ------------------
function alerte(sens, ampl) {
  if (muet || alarme || lisse < V_MIN) return;
  const now = Date.now();
  if (now - dernier < PAUSE) return;
  dernier = now;
  const fort = ampl > SEUIL * 3;
  if (sens > 0) {
    let p = Bangle.buzz(80, 1);
    for (let i = 0; i < (fort ? 2 : 1); i++) p = p.then(() => pause(100)).then(() => Bangle.buzz(80, 1));
  } else {
    let p = Bangle.buzz(500, 1);
    if (fort) p.then(() => pause(200)).then(() => Bangle.buzz(500, 1));
  }
}

// ------------------ Alarmes : basse mer + heure de rentrée ------------------
// cfg.rentree = minutes depuis minuit (ex. 18h30 = 1110), -1 = désactivée
if (cfg.rentree === undefined || cfg.rentree < 0) cfg.rentree = -15;
const minJour = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };
const fmtMin = v => v < 0 ? "off" : d2(Math.floor(v / 60)) + ":" + d2(v % 60);
let minPrec = minJour();

function verifAlarme() {
  if (alarme) return;
  // Heure de rentrée : se déclenche au passage de l'heure réglée
  const m = minJour();
  if (cfg.rentree >= 0 && minPrec < cfg.rentree && m >= cfg.rentree) {
    minPrec = m;
    return demarreAlarme({ titre: "RENTREE", t: Date.now(), texte: "Il est l'heure !" });
  }
  minPrec = m;
  // Basse mer
  const bm = prochaine("BM");
  if (!bm || cfg.alarme <= 0) return;
  const reste = bm.t - Date.now();
  if (reste > 0 && reste <= cfg.alarme * 60000 && cfg.alarmeFaite !== bm.t) {
    cfg.alarmeFaite = bm.t; sauve();
    demarreAlarme({ titre: "BASSE MER", t: bm.t });
  }
}
function demarreAlarme(bm) {
  if (enMenu) { E.showMenu(); enMenu = false; installeUI(); }
  Bangle.setLocked(false);
  Bangle.setLCDPower(1);
  let n = 0, inv = false;
  alarme = { bm: bm, iv: setInterval(() => {
    inv = !inv;
    try { Bangle.setBacklight(inv); } catch (e) {}
    dessineAlarme(inv);
    if (n % 4 == 0) Bangle.buzz(300, 1).then(() => pause(150)).then(() => Bangle.buzz(300, 1));
    if (++n > 120) stopAlarme();           // arrêt auto après 60 s
  }, 500) };
}
function stopAlarme() {
  if (!alarme) return;
  clearInterval(alarme.iv); alarme = null;
  try { Bangle.setBacklight(0); } catch (e) {}
  dessine();
}
function dessineAlarme(inv) {
  const W = g.getWidth(), bm = alarme.bm;
  g.reset().setBgColor(inv ? "#000" : "#fff").setColor(inv ? "#fff" : "#000").clear();
  g.setFontAlign(0, 0).setFont("Vector", 26).drawString(bm.titre, W / 2, 40);
  g.setFont("Vector", 30).drawString(hhmm(bm.t), W / 2, 82);
  g.setFont("Vector", 22).drawString(bm.texte || "dans " + fmtReste(bm.t - Date.now()), W / 2, 120);
  g.setFont("Vector", 14).drawString("Bouton / tap = OK", W / 2, 160);
}

// ------------------ Affichage ------------------
function fleche(x, y, sens) {
  g.setColor(sens > 0 ? "#0f0" : "#f00");
  if (sens > 0) g.fillPoly([x, y - 13, x - 14, y + 10, x + 14, y + 10]);
  else          g.fillPoly([x, y + 13, x - 14, y - 10, x + 14, y - 10]);
  g.setColor(g.theme.fg);
}
function duree() {
  if (!debut) return "0:00:00";
  const s = Math.floor((Date.now() - debut) / 1000);
  return Math.floor(s / 3600) + ":" + d2(Math.floor(s / 60) % 60) + ":" + d2(s % 60);
}
function barreHaut(W) {
  g.setFont("Vector", 16).setFontAlign(-1, -1).drawString(hhmm(Date.now()), 4, 3);
  g.setFontAlign(1, -1).drawString(page ? "Maree" : duree(), W - 4, 3);
  g.drawLine(0, 22, W, 22);
}

function pageNav(W) {
  if (!fix || !fix.fix || lisse === null) {
    g.setFontAlign(0, 0).setFont("Vector", 22).drawString("Attente GPS...", W / 2, 70);
    g.setFont("Vector", 18).drawString("Sats : " + (fix ? fix.satellites : 0), W / 2, 103);
  } else {
    g.setFontAlign(0, 0).setFont("Vector", 62).drawString(lisse.toFixed(1), W / 2, 60);
    g.setFont("Vector", 14).drawString("noeuds", W / 2, 98);
    if (tendance) fleche(24, 125, tendance);
    g.setFontAlign(1, 0).setFont("Vector", 15)
     .drawString((delta >= 0 ? "+" : "") + delta.toFixed(1), W - 6, 116);
  }
  // Ligne alternée toutes les 3 s : temps avant BM <-> hauteur d'eau
  const bm = prochaine("BM"), eau = hauteurEau();
  g.setFontAlign(1, 0).setFont("Vector", 15);
  if (eau && (!bm || Math.floor(Date.now() / 3000) % 2)) {
    const txt = "Eau " + eau.h.toFixed(1) + "m";
    g.drawString(txt, W - 6, 135);
    petiteFleche(W - 16 - g.stringWidth(txt), 135, eau.sens);
  } else g.drawString(bm ? "BM " + fmtReste(bm.t - Date.now()) : "max " + vmax.toFixed(1), W - 6, 135);
  if (muet) g.setFontAlign(-1, 0).setFont("6x8", 1).drawString("MUET", 4, 98);
  g.drawLine(0, 150, W, 150);
  g.setFontAlign(0, 0).setFont("Vector", 17)
   .drawString((distKm * KN).toFixed(2) + " NM   " + distKm.toFixed(2) + " km", W / 2, 164);
}

function pageMaree(W) {
  const pm = prochaine("PM"), bm = prochaine("BM"), c = coefDuJour(), eau = hauteurEau();
  const hm = m => typeof m.h == "number" ? "  " + m.h.toFixed(1) + "m" : "";
  g.setFontAlign(-1, 0).setFont("Vector", 14).drawString(cfg.lieu ? cfg.lieu.n : "Aucun lieu", 4, 32);
  g.setFont("Vector", 19);
  g.drawString("PM " + (pm ? hhmm(pm.t) + hm(pm) : "--:--"), 4, 54);
  g.drawString("BM " + (bm ? hhmm(bm.t) + hm(bm) : "--:--"), 4, 78);
  if (eau) {
    const txt = "Eau " + eau.h.toFixed(1) + "m " + (eau.sens > 0 ? "monte" : "baisse");
    g.drawString(txt, 4, 102);
  } else g.drawString("Eau --", 4, 102);
  g.setFont("Vector", 15);
  g.drawString("Coef " + (c ? (cfg.manuel ? "" : "~") + c : "--") + (bm ? "  BM " + fmtReste(bm.t - Date.now()) : ""), 4, 124);
  g.drawString("BM-" + (cfg.alarme > 0 ? cfg.alarme + "mn" : "off") + "  Rentree " + fmtMin(cfg.rentree), 4, 144);
  g.setFontAlign(0, 0).setFont("6x8", 1).drawString("max " + vmax.toFixed(1) + " nds - tap = reglages", W / 2, 166);
}

function dessine() {
  if (enMenu || alarme) return;
  const W = g.getWidth();
  g.reset().clear();
  barreHaut(W);
  if (page) pageMaree(W); else pageNav(W);
}

// ------------------ GPS ------------------
Bangle.on('GPS', f => {
  fix = f;
  const now = Date.now();
  if (f.fix && !isNaN(f.speed)) {
    if (!debut) debut = now;
    const v = f.speed * KN;
    if (tPrec && v > V_DIST) distKm += f.speed * Math.min((now - tPrec) / 3600000, 5 / 3600);
    tPrec = now;
    lisse = (lisse === null) ? v : lisse * (1 - LISSAGE) + v * LISSAGE;
    hist.push(lisse);
    if (hist.length > FENETRE + 1) hist.shift();
    if (lisse > vmax) vmax = lisse;
    if (hist.length > FENETRE) {
      delta = lisse - hist[0];
      tendance = delta > SEUIL ? 1 : (delta < -SEUIL ? -1 : 0);
      if (tendance) alerte(tendance, Math.abs(delta));
    }
  } else tPrec = null;
});

// ------------------ Téléchargement marées (Stormglass) ------------------
function telecharge() {
  if (!cfg.lieu) return E.showAlert("Choisis d'abord\nun lieu").then(menu);
  if (!Bangle.http) return E.showAlert("Pas d'internet :\nil faut Bangle.js\nGadgetbridge").then(menu);
  E.showMessage("Telechargement\n" + cfg.lieu.n + "...");
  // On part de -12 h pour avoir la marée précédente (nécessaire à la règle des douzièmes)
  const start = Math.floor(Date.now() / 1000) - 12 * 3600, end = start + 3 * 86400;
  // Lieu : hauteurs au-dessus des plus basses mers (MLLW, proche du zéro des cartes)
  // Brest : niveau moyen (MSL), nécessaire au calcul du coefficient
  const url = (p, datum) => "https://api.stormglass.io/v2/tide/extremes/point?lat=" + p.lat + "&lng=" + p.lng +
                   "&start=" + start + "&end=" + end + "&datum=" + datum;
  const opt = { headers: { Authorization: API_KEY }, timeout: 30000 };
  Bangle.http(url(cfg.lieu, "MLLW"), opt).then(r => {
    const loc = JSON.parse(r.resp).data;
    return Bangle.http(url(BREST, "MSL"), opt).then(r2 => {
      const bpm = JSON.parse(r2.resp).data.filter(e => e.type == "high")
        .map(e => ({ t: isoMs(e.time), c: Math.round(100 * e.height / U_BREST) }));
      cfg.marees = loc.map(e => {
        const m = { t: isoMs(e.time), ty: e.type == "high" ? "PM" : "BM", h: Math.round(e.height * 10) / 10 };
        if (m.ty == "PM") {          // coefficient = celui de la PM de Brest la plus proche
          let best = null;
          bpm.forEach(b => { if (!best || Math.abs(b.t - m.t) < Math.abs(best.t - m.t)) best = b; });
          if (best) m.c = best.c;
        }
        return m;
      });
      cfg.manuel = false; sauve();
      return E.showAlert(cfg.marees.length + " marees chargees\npour 3 jours", "OK");
    });
  }).catch(e => E.showAlert("Erreur :\n" + e, "Echec")).then(menu);
}

// ------------------ Menus ------------------
function installeUI() {
  Bangle.setUI({
    mode: "custom",
    btn: () => {
      if (alarme) return stopAlarme();
      muet = !muet; Bangle.buzz(muet ? 50 : 200); dessine();
    },
    touch: () => {
      if (alarme) return stopAlarme();
      if (page == 1) menu();
    },
    swipe: (lr, ud) => {
      if (alarme) return;
      if (ud) { page = 1 - page; dessine(); }
      else if (lr && page == 0) { distKm = 0; vmax = 0; debut = fix && fix.fix ? Date.now() : null; Bangle.buzz(300); dessine(); }
    }
  });
}
function fermeMenu() { E.showMenu(); enMenu = false; installeUI(); dessine(); }

function menu() {
  enMenu = true;
  E.showMenu({
    "": { title: "Reglages", back: fermeMenu },
    "Heure de rentree": {
      value: cfg.rentree, min: -15, max: 1425, step: 15, wrap: true,
      format: fmtMin,
      onchange: v => { cfg.rentree = v < 0 ? -15 : v; minPrec = minJour(); sauve(); }
    },
    "Lieu": menuLieu,
    "Telecharger": telecharge,
    "Alarme avant BM": {
      value: cfg.alarme, min: 0, max: 240, step: 5,
      format: v => v ? v + " mn" : "off",
      onchange: v => { cfg.alarme = v; cfg.alarmeFaite = 0; sauve(); }
    },
    "Saisie manuelle": menuSaisie,
    "Tester l'alarme": () => { enMenu = false; installeUI(); demarreAlarme({ titre: "BASSE MER", t: Date.now() + cfg.alarme * 60000 }); }
  });
}

function menuLieu() {
  const m = { "": { title: "Lieu", back: menu } };
  PORTS.forEach(p => m[p.n] = () => { cfg.lieu = p; sauve(); menu(); });
  m["Position GPS"] = () => {
    if (!fix || !fix.fix) return E.showAlert("Pas de fix GPS").then(menuLieu);
    cfg.lieu = { n: "GPS " + fix.lat.toFixed(2) + "," + fix.lon.toFixed(2), lat: fix.lat, lng: fix.lon };
    sauve(); menu();
  };
  E.showMenu(m);
}

function menuSaisie() {
  const n = new Date();
  const s = { pmH: n.getHours(), pmM: 0, bmH: (n.getHours() + 6) % 24, bmM: 0, c: 70,
              pmh: cfg.pmh || 5.0, bmh: cfg.bmh || 1.0 };
  const haut = k => ({ value: s[k], min: 0, max: 15, step: 0.1, format: v => v.toFixed(1) + " m", onchange: v => s[k] = v });
  const num = (k, max, step) => ({ value: s[k], min: 0, max: max, step: step, wrap: true, format: v => d2(v), onchange: v => s[k] = v });
  E.showMenu({
    "": { title: "Saisie maree", back: menu },
    "PM heure": num("pmH", 23, 1),
    "PM minutes": num("pmM", 55, 5),
    "BM heure": num("bmH", 23, 1),
    "BM minutes": num("bmM", 55, 5),
    "PM hauteur": haut("pmh"),
    "BM hauteur": haut("bmh"),
    "Coefficient": { value: s.c, min: 20, max: 120, step: 1, onchange: v => s.c = v },
    "Valider": () => {
      const base = new Date(); base.setSeconds(0, 0);
      const at = (h, mi) => { const d = new Date(base.getTime()); d.setHours(h, mi); if (d.getTime() < Date.now() - 3600000) d.setTime(d.getTime() + 86400000); return d.getTime(); };
      const P = 745 * 60000;   // une marée tous les ~12h25
      const tpm = at(s.pmH, s.pmM), tbm = at(s.bmH, s.bmM);
      cfg.marees = [];
      for (let i = -1; i < 4; i++) {   // i = -1 : marée précédente, pour la règle des douzièmes
        cfg.marees.push({ t: tpm + i * P, ty: "PM", h: s.pmh, c: s.c });
        cfg.marees.push({ t: tbm + i * P, ty: "BM", h: s.bmh });
      }
      cfg.pmh = s.pmh; cfg.bmh = s.bmh;
      cfg.manuel = true; cfg.lieu = cfg.lieu || { n: "Saisie manuelle" }; sauve();
      E.showAlert("Marees enregistrees").then(menu);
    }
  });
}

// ------------------ Démarrage ------------------
E.on('kill', () => Bangle.setGPSPower(0, "voile"));
installeUI();
Bangle.setLCDTimeout(0);
Bangle.setGPSPower(1, "voile");
setInterval(() => { verifAlarme(); dessine(); }, 1000);
dessine();
