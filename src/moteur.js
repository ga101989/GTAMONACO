// Caractéristiques communes à la conduite, aux sons et au compteur.
// Vitesse en m/s, puissance en W, poids en kg. Les vitesses par rapport
// sont calculées au régime maximal à partir des démultiplications et pneus.
function gearSpeeds(limit, circumference, ratios, finalDrive) {
  return ratios.map((ratio,i) => limit*circumference / (60*ratio*(Array.isArray(finalDrive) ? finalDrive[i] : finalDrive)));
}
const profiles = {
  gt3: { cylinders:6, idle:950, limit:9000, ratios:gearSpeeds(9000,2.18,[3.75,2.38,1.72,1.34,1.11,.96,.84],4.27),
    bass:1, turbo:0, top:296/3.6, power:386000, mass:1450, traction:9.25, shiftTime:.085, brake:12.3, grip:12, wheelbase:2.46, lock:.57 },
  turbo: { cylinders:6, idle:900, limit:6800, ratios:gearSpeeds(6800,1.98,[2.25,1.304,.893,.656],4.22),
    bass:1.25, turbo:.75, top:250/3.6, power:191000, mass:1195, traction:6.15, shiftTime:.32, brake:9.2, grip:9, wheelbase:2.27, lock:.57 },
  golf: { cylinders:4, idle:850, limit:6800, ratios:gearSpeeds(6800,2.00,[2.933,1.833,1.300,.975,1.030,.825],[4.77,4.77,4.77,4.77,3.44,3.44]),
    bass:.85, turbo:.65, top:250/3.6, power:213000, mass:1375, traction:5.17, shiftTime:.12, brake:10, grip:10, wheelbase:2.63, lock:.58 },
  // Calibration indicative F1 : rapports effectifs et accélération estimés.
  amr23: { cylinders:6, idle:3500, limit:12000, ratios:[90,132,174,214,254,296,331,365].map(k=>k/3.6),
    bass:.65, turbo:.3, top:351/3.6, power:735000, mass:798, traction:11.3, shiftTime:.045, brake:17, grip:18.5, wheelbase:3.6, lock:.40 },
  scooter: { cylinders:1, idle:1600, limit:8500, ratios:[27], bass:.65, turbo:0,
    top:24,power:24000,mass:230,traction:4.5,shiftTime:0,brake:8,grip:7,wheelbase:1.4, lock:.62 },
};
export function engineProfile(car) {
  return profiles[car.spec?.id] || (car.type === 2 ? profiles.scooter : car.type === 1 ? profiles.gt3 : profiles.golf);
}
const clamp = (x, min, max) => Math.max(min, Math.min(max, x));
export function updateEngine(car, keys, dt, drifting = false, launching = false) {
  if (!car) return null;
  const profile = engineProfile(car);
  let state = car.engine;
  if (!state || state.profile !== profile) {
    state = car.engine = { profile, gear: 1, rpm: profile.idle, shift: 0, load: 0, boost: 0 };
  }
  const speed = Math.abs(car.speed), reverse = car.speed < -.15 || (speed < .15 && keys.has("s"));
  const throttle = Number(launching || ((!keys.has(" ") || drifting) && (reverse ? keys.has("s") : keys.has("z") || keys.has("w"))));
  const {ratios, idle, limit} = profile;
  const previous = state.gear;
  let gear = reverse ? -1 : Math.max(1,state.gear);
  if (!reverse) {
    while (gear < ratios.length && speed > ratios[gear-1] * (throttle ? .93 : .75)) gear++;
    while (gear > 1 && speed < ratios[gear-2] * (throttle ? .68 : .53)) gear--;
  }
  if (gear !== previous) state.shift = profile.shiftTime;
  state.gear = gear;
  state.shift = Math.max(0,state.shift-dt);
  const fraction = clamp(speed / (reverse ? 13 : ratios[gear-1]),0,1);
  let target = clamp(Math.max(idle+throttle*1250,limit*fraction),idle,limit);
  // Launch control : régime maintenu haut pendant la charge du départ.
  if (launching) target = Math.max(target, limit*.72);
  const smooth = (from,to,rate) => from + (to-from)*(1-Math.exp(-rate*dt));
  state.rpm = smooth(state.rpm,target,state.shift ? 22 : launching ? 14 : 9);
  state.load = smooth(state.load,state.shift ? .08 : throttle ? 1 : .16,14);
  const boostTarget = (launching ? 1 : throttle) * Math.min(1,(launching ? .7 : fraction)*2) * profile.turbo;
  state.boost = smooth(state.boost,boostTarget,profile === profiles.turbo ? 2.5 : 6);
  return state;
}
