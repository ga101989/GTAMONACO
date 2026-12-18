import { MathUtils } from "three";
import { updateEngine } from "./moteur.js";

export const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Dynamique longitudinale et latérale, avant résolution des collisions.
export function mouvement(v,dt,keys) {
  const throttle =
    Number(keys.has("z") || keys.has("w")) - Number(keys.has("s"));
  const turn = Number(keys.has("a") || keys.has("q")) - Number(keys.has("d"));
  const handbrake = keys.has(" ");
  const speed = Math.abs(v.speed);
  // Le frein à main fait décrocher l'arrière dès que la voiture roule et tourne.
  const sliding = (v.drift || 0) > .12;
  const drifting = handbrake && v.type !== 2 && v.speed > (sliding ? 5 : 8) && throttle >= 0 && (turn !== 0 || sliding);
  v.drift = MathUtils.lerp(v.drift || 0, Number(drifting), 1-Math.exp(-dt*(drifting ? 7 : 4)));
  const engine = updateEngine(v,keys,dt,drifting), profile = engine.profile;
  const {top,power,mass,traction,brake,grip,wheelbase,lock} = profile;
  const braking = (handbrake && !drifting) || throttle*v.speed < 0;
  let acceleration;
  if (braking) {
    // Freinage progressif jusqu'à l'arrêt, puis possibilité de reculer.
    v.speed = Math.sign(v.speed)*Math.max(0,speed-brake*dt);
  } else if (throttle) {
    const reverse = throttle < 0;
    const powerPerMass = power*.88/mass;
    const rolling = .18;
    const aerodynamic = Math.max(0,powerPerMass/top-rolling)*(speed/top)**2;
    const turboFactor = v.spec?.id === "turbo" ? .70+.30*Math.min(1,engine.boost/.5) : 1;
    const shiftFactor = engine.shift > 0 ? .08 : 1;
    acceleration = Math.max(0,Math.min(traction*turboFactor,powerPerMass/Math.max(3,speed))-rolling-aerodynamic);
    if (drifting) {
      // Une partie de la puissance compense le frottement des pneus en glisse.
      v.speed = Math.max(0,v.speed+dt*(Math.min(3,acceleration*.40*shiftFactor)-2.1));
    } else v.speed += throttle*dt*acceleration*shiftFactor*(reverse ? .53 : 1);
    v.speed = MathUtils.clamp(v.speed,-10,top);
  } else {
    const drag = drifting ? 2.8 : .65+1.7*(speed/top)**2;
    v.speed = Math.sign(v.speed)*Math.max(0,speed-drag*dt);
  }

  // Le clavier atteint rapidement la butée en manœuvre et reste progressif en roulant.
  const steeringRate = 8+6*(1-Math.min(1,speed/4));
  v.steer += (turn-v.steer)*(1-Math.exp(-dt*(turn ? steeringRate : 13)));
  const velocity = Math.abs(v.speed);
  // Braquage de type bicyclette et limite d'accélération latérale.
  // Assistance arcade progressive de 50 à 100 km/h, en plus de l’appui de la monoplace.
  const curvature = Math.tan(v.steer*lock)/wheelbase;
  const lateral = grip*(v.spec?.id === "amr23" ? 1+Math.min(1.7,(velocity/65)**2) : 1);
  const steeringAssist = 1+.30*MathUtils.clamp((velocity*3.6-50)/50,0,1);
  const maxYawRate = lateral*steeringAssist/Math.max(2,velocity);
  const normalYaw = MathUtils.clamp(curvature*v.speed*(handbrake ? 1.24 : 1),-maxYawRate,maxYawRate);
  // En glisse, la caisse tourne plus vite que sa trajectoire. Le contre-braquage
  // et le relâchement du frein permettent de récupérer progressivement l'adhérence.
  const yawRate = normalYaw + v.drift*MathUtils.clamp(normalYaw*.95,-.65,.65);
  v.wheelAngle = velocity > .1 ? MathUtils.lerp(Math.atan(normalYaw*wheelbase/v.speed),v.steer*lock,v.drift) : v.steer*lock;
  const yaw = v.yaw + yawRate*dt;
  const recovery = MathUtils.lerp(handbrake ? 4 : 15,2.4,v.drift);
  v.heading += delta(yaw-v.heading)*(1-Math.exp(-dt*recovery));
  if (velocity < 1) {
    v.drift = 0;
    v.heading = yaw;
  }
  v.skid = MathUtils.clamp((velocity-1.5)/13,0,1)*Math.max(
    handbrake ? .65 : 0,
    v.drift*MathUtils.clamp(Math.abs(delta(yaw-v.heading))/.35,0,1),
  );
  const dx = -Math.sin(v.heading)*v.speed*dt, dz = -Math.cos(v.heading)*v.speed*dt;
  return {dx,dz,yaw,speed};
}
