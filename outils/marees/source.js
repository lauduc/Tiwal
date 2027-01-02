// Marées calculées dans le téléphone, sans réseau, à partir des constantes de chaque port.
import predicteur from "@neaps/tide-predictor";
import D from "./ports.json";

const RAYON = 30;   // km : au-delà, le port le plus proche ne dit plus grand-chose de la marée locale
const km = (a, b, c, d) => { const r = Math.PI / 180, x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 12742 * Math.asin(Math.sqrt(x)); };
const ondes = p => D.ondes.map((name, i) => ({ name, amplitude: p[4][2 * i] / 1000, phase: p[4][2 * i + 1] })).filter(c => c.amplitude);
const calcule = (c, t0, t1, pas) => predicteur(c, { offset: 0 })
  .getTimelinePrediction({ start: new Date(t0), end: new Date(t1), timeFidelity: pas / 1000 })
  .map(p => [p.time.getTime(), Math.round(p.level * 1000) / 1000]);

// Port le plus proche, ou null s'il n'y en a pas à moins de 30 km. z0 = niveau moyen au-dessus du zéro des cartes, pm = pleine mer moyenne de vive-eau (null en Méditerranée).
export function port(lat, lon) {
  const l = D.ports.map(p => ({ nom: p[0], km: km(lat, lon, p[1], p[2]), z0: p[3], pm: p[5] })).sort((a, b) => a.km - b.km);
  return l[0].km <= RAYON ? l[0] : null;
}
// Hauteurs autour du niveau moyen : [[heure en ms, mètres], …]
export const courbe = (nom, t0, t1, pas) => calcule(ondes(D.ports.find(p => p[0] === nom)), t0, t1, pas);
// Le coefficient se calcule à Brest, avec les seules ondes semi-diurnes
const SEMI = ["M2", "N2", "S2", "K2", "2N2", "T2", "L2", "R2", "EP2", "MU2", "NU2", "LAMBDA2", "MKS2", "MA2", "MB2", "3L2", "3N2", "2SM2"];
export const brest = (t0, t1, pas) => calcule(ondes(D.ports.find(p => p[0] === "Brest")).filter(c => SEMI.includes(c.name)), t0, t1, pas);
