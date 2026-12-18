import { MathUtils } from "three";

export const delta = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// Même dynamique dans les deux scènes, avant résolution des collisions.
export function mouvement(v,dt,keys) {
  const throttle =
    Number(keys.has("z") || keys.has("w")) - Number(keys.has("s"));
  const turn = Number(keys.has("a") || keys.has("q")) - Number(keys.has("d"));
  const brake = keys.has(" "),
    top = [30, 52, 24][v.type],
    bike = v.type === 2;
  const speed = Math.abs(v.speed);
  const acceleration = throttle * v.speed < 0 ? 23 : [10, 17, 9][v.type];
  v.speed += throttle * dt * acceleration;
  v.speed =
    Math.sign(v.speed) *
    Math.max(0, Math.abs(v.speed) - dt * (brake ? 20 : throttle ? 0.45 : 2.9));
  v.speed = MathUtils.clamp(v.speed, -10, top);
  v.steer += (turn - v.steer) * (1 - Math.exp(-dt * (turn ? 8 : 13)));
  const yaw = v.yaw +
    (v.steer *
      dt *
      Math.sign(v.speed) *
      Math.min(1, speed / 4) *
      (bike ? 2.45 : 2.02) *
      (brake ? 1.55 : 1)) /
    (1 + speed * 0.029);
  v.heading +=
    delta(yaw - v.heading) * (1 - Math.exp(-dt * (brake ? 3 : 14)));
  const dx = -Math.sin(v.heading) * v.speed * dt,
    dz = -Math.cos(v.heading) * v.speed * dt;
  return {dx,dz,yaw,speed};
}
