// Fabrique ../../marees.js : npm install && npm run build
import { stations } from "@neaps/tide-database";
import { build } from "esbuild";
import fs from "fs";
// Niveau moyen (NM) de chaque port : Shom, Références Altimétriques Maritimes 2025, Licence Ouverte 2.0, https://dx.doi.org/10.17183/MAREE_COURANTS_RAM
const niveaux = JSON.parse(fs.readFileSync("niveaux-moyens.json", "utf8"));
// Pleine mer moyenne de vive-eau (PMVE, coefficient 95), même source : niveau de référence des hauteurs de pont. Vide en Méditerranée.
const vives = JSON.parse(fs.readFileSync("pleines-mers-vive-eau.json", "utf8"));
// Seulement les stations réutilisables dans une appli payante (CC BY 4.0)
// Ports de la côte seulement : pas de stations de rivière, ni d'observations trop courtes ou douteuses
const non=/^(Ambes|Bassens|Bordeaux|Cordemais|Donges|Fort Medoc|Lamena|Le Marquis|Le Pellerin|Montoir|Nantes|Paimboeuf|Pauillac|Richard|Rochefort|Bayonne|Mimizan|Solenzara|Aiguillon|Pont-du-Brault)/;
const choix = [...stations].filter(x=>["FR","MC"].includes(x.country_code)&&x.latitude>41&&x.license.commercial_use&&x.source.name==="TICON-4"&&!non.test(x.name)&&!(x.name==="Marseille"&&x.latitude<43.29));
// Noms avec accents
const noms = {"Arcachon Eyrac":"Arcachon","Audierne Port":"Audierne","Bourcefranc-le-Chapus":"Bourcefranc-le-Chapus","Dielette":"Diélette","Herbaudiere":"L'Herbaudière (Noirmoutier)","Ile D'Aix":"Île d'Aix","Ile Rousse":"L'Île-Rousse","La Cotiniere":"La Cotinière","La Rochelle-la-Pallice":"La Rochelle-Pallice","Les Sables D'Olonne":"Les Sables-d'Olonne","Monaco Fontvieille":"Monaco","Port Bloc":"Port-Bloc","Port Ferreol":"Port-Ferréol","Port Tudy":"Port-Tudy (Groix)","Port Vendres":"Port-Vendres","Saint Gildas":"Pointe Saint-Gildas","Saint Jean-de-Luz Socoa":"Saint-Jean-de-Luz (Socoa)","Saint Malo":"Saint-Malo","Saint Nazaire":"Saint-Nazaire","Saint Quay Portrieux":"Saint-Quay-Portrieux","Sete":"Sète","Ajaccio Aspretto":"Ajaccio","Port Camargue":"Port-Camargue","Fos-sur-Mer":"Fos-sur-Mer"};
const ondes = [...new Set(choix.flatMap(s=>s.harmonic_constituents.map(c=>c.name)))];
// [nom, latitude, longitude, niveau moyen au-dessus du zéro des cartes, amplitude (mm) et phase (°) de chaque onde, PMVE ou null]
const ports = choix.map(s=>{const m=Object.fromEntries(s.harmonic_constituents.map(c=>[c.name,c]));
 return [noms[s.name]||s.name,+s.latitude.toFixed(3),+s.longitude.toFixed(3),niveaux[noms[s.name]||s.name],ondes.flatMap(n=>{const c=m[n];return c&&c.amplitude>=0.002?[Math.round(c.amplitude*1000),Math.round(c.phase)%360]:[0,0]}),vives[noms[s.name]||s.name]??null]});
if (ports.some(p => !(p[3] > 0))) throw new Error("niveau moyen manquant");
fs.writeFileSync("ports.json", JSON.stringify({ ondes, ports }));
const notice = `/* Marées de ${ports.length} ports. Fichier fabriqué par outils/marees, ne pas modifier à la main.
   Constantes : TICON-4, Hart-Davis, Dettmering, Seitz (2025), SEANOE, https://doi.org/10.17882/109129, licence CC BY 4.0
   (arrondies, ports choisis et renommés), d'après les marégraphes REFMAR du Shom, via @neaps/tide-database.
   Niveaux moyens et pleines mers de vive-eau : Shom, Références Altimétriques Maritimes 2025, Licence Ouverte 2.0.
   Calcul : @neaps/tide-predictor, Kevin Miller et Brandon Keepers, licence MIT. */`;
await build({ entryPoints: ["source.js"], bundle: true, minify: true, format: "iife", globalName: "MAREES", target: "es2019", banner: { js: notice }, outfile: "../../marees.js" });
console.log(ports.length + " ports, " + fs.statSync("../../marees.js").size + " octets");
