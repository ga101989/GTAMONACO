import { Group, MathUtils } from "three";

const { sin, cos, acos, atan2, hypot, PI } = Math;
const { lerp, clamp } = MathUtils;

// Un tour par foulée. Chaque ligne décrit la cheville à 1/12 de cycle.
// Avance en mètres, dégagement de la semelle, angle du pied en radians.
// Le cycle commence au milieu de l'appui, pied sous le bassin.
const walk = [
  [0,0,0], [-.19,0,0], [-.37,0,-.145], [-.43,0,-.45],
  [-.32,.052,-.67], [-.16,.071,-.49], [.018,.067,-.26],
  [.19,.051,-.04], [.336,.035,.15], [.402,.006,.22],
  [.363,0,.16], [.19,0,.01],
];
const run = [
  [0,0,0], [-.344,0,-.26], [-.525,.076,-.87], [-.565,.216,-1.15],
  [-.448,.302,-1.18], [-.24,.317,-1.02], [.025,.283,-.69],
  [.272,.247,-.39], [.447,.195,-.11], [.504,.14,.041],
  [.454,.073,.12], [.32,0,.058],
];

// Catmull-Rom périodique pour conserver la vitesse au raccord des poses.
function sample(poses, t, channel) {
  const n = poses.length, x = t * n, k = Math.floor(x), u = x-k;
  const a = poses[(k+n-1)%n][channel], b = poses[k%n][channel];
  const c = poses[(k+1)%n][channel], d = poses[(k+2)%n][channel];
  return b + .5*u*(c-a + u*(2*a-5*b+4*c-d + u*(3*(b-c)+d-a)));
}

export function gait(id, legs, knees, arms, elbows) {
  let phase = 0, amount = 0, sprint = 0, airborne = 0;
  let upper, head, feet, hipHeight, toeOut;

  function bind(body, skull, shoes) {
    feet = shoes;
    head = skull;
    hipHeight = legs[0].position.y;
    toeOut = legs.map(leg => leg.rotation.y);
    upper = new Group();
    upper.position.y = hipHeight;
    (body || arms[0]).parent.add(upper);
    for (const part of [body, head, ...arms]) {
      if (!part) continue;
      part.position.y -= hipHeight;
      upper.add(part);
    }
  }

  function rest() {
    amount = sprint = airborne = phase = 0;
    upper.rotation.set(0,0,0);
    upper.position.set(0,hipHeight,0);
    if (head) head.rotation.set(0,0,0);
    for (let i=0; i<2; i++) {
      legs[i].position.y = hipHeight;
      legs[i].rotation.y = toeOut[i];
      if (feet[i]) feet[i].rotation.x = 0;
    }
  }

  function step(dt, distance, grounded) {
    const speed = dt > 0 ? distance/dt : 0;
    const moving = clamp(speed/3.75,0,1);
    amount = MathUtils.damp(amount, moving, 16, dt);
    sprint = MathUtils.damp(sprint, clamp((speed-3.75)/4.85,0,1), 10, dt);
    airborne = MathUtils.damp(airborne, grounded ? 0 : 1, 21, dt);
    // Limiter la cadence pendant la compétence de parkour.
    const stride = lerp(2.28,4.13,clamp((speed-3.75)/4.85,0,1));
    if (grounded) phase = (phase + Math.min(distance/stride,dt*2.35))%1;
    const angle = phase*PI*2, weight = amount*(1-airborne);
    const bounce = .5-.5*cos(2*angle);
    const drop = weight*lerp(.012+.085*bounce,.094-.093*bounce,sprint);
    const twist = sin(angle+.26)*weight;
    // L'avant du personnage est −Z, le haut du corps bascule donc vers −X en rotation.
    const lean = -(.05+.18*sprint)*amount;
    upper.position.set(-cos(angle)*weight*lerp(.021,.009,sprint),hipHeight-drop,0);
    upper.rotation.set(lean, -twist*(.088+.087*sprint), .033*twist);
    if (head) head.rotation.set(-.81*lean, -.72*upper.rotation.y, -.68*upper.rotation.z);

    for (let i=0; i<2; i++) {
      const t = phase + i*.5, side = i ? 1 : -1;
      const forward = weight*lerp(sample(walk,t,0),sample(run,t,0),sprint);
      const lift = weight*Math.max(0,lerp(sample(walk,t,1),sample(run,t,1),sprint));
      const pitch = weight*lerp(sample(walk,t,2),sample(run,t,2),sprint);
      // Rotation autour du talon à l'attaque, puis de la pointe à la poussée.
      const ankle = .097*cos(pitch) + Math.max(.077*sin(pitch),-.19*sin(pitch));
      const down = .925-drop-ankle-lift;
      // Amortir l'extension maximale pour éviter le verrouillage brutal du genou.
      const reachLimit = hypot(forward,down);
      const margin = lerp(.007,.03,sprint)*weight;
      const length = margin > .0001 && reachLimit > .828-margin
        ? .828-margin*Math.exp((.828-margin-reachLimit)/margin)
        : clamp(reachLimit,.033,.828);
      // Cinématique inverse du couple cuisse / tibia, genou vers l'avant.
      const hip = atan2(forward,down)+acos(clamp((length**2+.43**2-.398**2)/(.86*length),-1,1));
      const knee = -acos(clamp((length**2-.43**2-.398**2)/(2*.43*.398),-1,1));
      const leg = legs[i];
      leg.position.y = hipHeight-drop;
      leg.rotation.y = toeOut[i]*(1-.82*amount);
      leg.rotation.x = lerp(hip,i ? .98 : -.12,airborne);
      knees[i].rotation.x = lerp(knee,i ? -.94 : -1.29,airborne);
      if (feet[i]) feet[i].rotation.x = lerp(pitch-hip-knee,-.23,airborne);

      const swing = -side*sin(angle+.26);
      const reach = id === 1 ? .93 : id === 2 ? 1.05 : 1;
      arms[i].rotation.x = -.07 - lean + weight*(swing*reach*(.38+.34*sprint)-.08-.26*sprint)
        + airborne*(-.41-side*.58);
      elbows[i].rotation.x = .18 + weight*(.29+.79*sprint+.15*swing+.09*side*cos(angle))
        + .72*airborne;
    }
  }
  return { bind, rest, step };
}
