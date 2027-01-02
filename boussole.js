/* Boussole du téléphone, sans affichage : Compas, et toute autre page qui a besoin de savoir vers où pointe le téléphone.
   Boussole.demarre(fn) : à appeler dans un appui (l'iPhone demande alors l'autorisation). fn est rappelée à chaque changement.
   Boussole.arrete(fn)  : quand la page n'en a plus besoin ; le capteur s'éteint avec le dernier utilisateur.
   Boussole.cap()       : 0 à 360, direction du haut de l'écran depuis le nord MAGNÉTIQUE, ou null. Le GPS, lui, compte depuis le nord vrai.
   Boussole.etat()      : "arret", "attente", "ok", "absente", "refusee", ou "appui" (rappeler demarre dans un appui).
   Boussole.douteuse()  : true si le téléphone dit lui-même être imprécis (iPhone seulement ; Android ne le dit pas). */
const Boussole = (() => {
  const R = Math.PI / 180, qui = new Set();
  let etat = "arret", cible = null, lisse = null, tL = 0, flou = false, iv = null, to = null, dit = "";
  const angleEcran = () => (screen.orientation && typeof screen.orientation.angle === "number" ? screen.orientation.angle : +window.orientation || 0);
  // Android : direction du haut de l'écran projetée à plat. Téléphone presque debout, ce haut vise le ciel : on prend alors la direction du dos.
  function capAngles(al, be, ga, ec) {
    const a = al * R, b = be * R, g = ga * R, e = ec * R, sa = Math.sin(a), ca = Math.cos(a), sb = Math.sin(b), cb = Math.cos(b), sg = Math.sin(g), cg = Math.cos(g);
    const x = [ca * cg - sa * sb * sg, cg * sa + ca * sb * sg, -cb * sg], y = [-cb * sa, ca * cb, sb], dos = [-(cg * sa * sb + ca * sg), -(sa * sg - ca * cg * sb)];
    const h = x.map((v, i) => v * Math.sin(e) + y[i] * Math.cos(e));   // haut de l'écran : [est, nord, ciel]
    const k = Math.min(1, Math.max(0, (Math.abs(h[2]) - .82) / .15)), s = h[2] < 0 ? -1 : 1;   // de 55° à 76° d'inclinaison
    const n = Math.hypot(h[0], h[1]) || 1, m = Math.hypot(dos[0], dos[1]) || 1;
    return Math.atan2(h[0] / n * (1 - k) + s * dos[0] / m * k, h[1] / n * (1 - k) + s * dos[1] / m * k) / R;
  }
  function recu(ev) {
    let c;
    if (typeof ev.webkitCompassHeading === "number") {
      flou = !(ev.webkitCompassAccuracy >= 0 && ev.webkitCompassAccuracy <= 25);
      if (ev.webkitCompassAccuracy < 0) return;   // mesure non valable
      c = ev.webkitCompassHeading + angleEcran();
    } else if ((ev.absolute || ev.type === "deviceorientationabsolute") && ev.alpha !== null && ev.beta !== null && ev.gamma !== null)
      c = capAngles(ev.alpha, ev.beta, ev.gamma, angleEcran());
    else return;
    if (isNaN(c)) return;
    cible = [Math.cos(c * R), Math.sin(c * R)]; etat = "ok";
  }
  // Un téléphone immobile n'envoie plus rien : le lissage avance donc à l'horloge, pas à chaque mesure
  function avance() {
    const n = Date.now();
    if (cible) { const k = lisse ? 1 - Math.exp(-(n - tL) / 250) : 1; lisse = lisse ? lisse.map((v, i) => v + (cible[i] - v) * k) : cible; }
    tL = n;
    const s = etat + flou + (lisse ? cap().toFixed(1) : "");
    if (s !== dit) { dit = s; qui.forEach(f => f()); }
  }
  const cap = () => lisse ? (Math.atan2(lisse[1], lisse[0]) / R + 360) % 360 : null;
  function coupe() {
    removeEventListener("deviceorientationabsolute", recu); removeEventListener("deviceorientation", recu);
    clearInterval(iv); clearTimeout(to); iv = to = null; cible = lisse = null; flou = false; dit = "";
  }
  async function demarre(fn) {
    qui.add(fn);
    if (etat === "ok" || etat === "attente") return;
    etat = "attente";
    let suite = "attente";
    const D = window.DeviceOrientationEvent;
    if (D && typeof D.requestPermission === "function") {
      let r; try { r = await D.requestPermission(); } catch (e) { r = "appui"; }
      if (!qui.size) { etat = "arret"; return; }
      if (r !== "granted") suite = r === "denied" ? "refusee" : "appui";   // on écoute quand même : des mesures reçues l'emportent
    }
    coupe(); etat = suite;
    addEventListener("deviceorientationabsolute", recu); addEventListener("deviceorientation", recu);
    iv = setInterval(avance, 100);
    to = setTimeout(() => { if (etat === "attente") etat = "absente"; }, 3000);   // une mesure plus tardive la rétablit
  }
  function arrete(fn) { qui.delete(fn); if (!qui.size && iv) { coupe(); etat = "arret"; } }
  return { demarre, arrete, cap, etat: () => etat, douteuse: () => flou, capAngles };
})();
