import assert from "node:assert/strict";
import {mouvement,delta} from "./src/conduite.js";
import {engineProfile} from "./src/moteur.js";

const references = [
  ["gt3",3.2,296,7],
  ["turbo",5.5,250,4],
  ["golf",5.9,250,6],
  ["amr23",2.6,351,8],
];
const throttle = new Set(["z"]), brakes = new Set([" "]);
for (const [id,targetTime,targetSpeed,gearCount] of references) {
  for (const hz of [30,60,120]) {
    const dt = 1/hz;
    const car = {type:1,spec:{id},speed:0,yaw:0,heading:0,steer:0};
    const profile = engineProfile(car);
    let elapsed = 0, time100, gears = new Set();
    while (elapsed < 180 && car.speed*3.6 < targetSpeed*.999) {
      mouvement(car,dt,throttle);
      elapsed += dt;
      gears.add(car.engine.gear);
      if (time100 === undefined && car.speed*3.6 >= 100) time100 = elapsed;
      assert(car.engine.rpm <= profile.limit+1);
    }
    assert(Math.abs(time100-targetTime)<.2,id+" : chrono 0–100");
    assert(Math.abs(car.speed*3.6-targetSpeed)<.5,id+" : vitesse maximale");
    assert.equal(gears.size,gearCount,id+" : nombre de rapports");
    for (const [speedKmh,assist] of [[40,1],[75,1.15],[150,1.30]]) {
      car.speed = speedKmh/3.6;
      car.steer = 1;
      const steered = mouvement(car,dt,new Set(["a"]));
      const velocity = Math.abs(car.speed);
      const lateral = profile.grip*(id==="amr23" ? 1+Math.min(1.7,(velocity/65)**2) : 1);
      const actual = Math.abs(steered.yaw-car.yaw)/dt;
      const expected = Math.min(Math.tan(profile.lock)*velocity/profile.wheelbase,lateral*assist/velocity);
      assert(Math.abs(actual-expected)<.01,id+" : assistance au braquage à "+speedKmh+" km/h");
    }
    car.speed = 100/3.6;
    let stopping = 0;
    while (car.speed > 0 && stopping < 5) { mouvement(car,dt,brakes); stopping += dt; }
    assert.equal(car.speed,0,id+" : freinage");
    for (let i=0;i<hz;i++) mouvement(car,dt,new Set(["s"]));
    assert(car.speed<0 && car.engine.gear===-1,id+" : marche arrière");
    if (hz===120) console.log(id, time100.toFixed(2)+" s",targetSpeed+" km/h",gearCount+" rapports");
  }
}

// Rayon à faible vitesse, mesuré au centre du véhicule par la cinématique.
// Les diamètres annoncés aux roues ou entre murs incluent la largeur du véhicule.
for (const [id,maxRadius] of [["gt3",4.0],["turbo",3.7],["golf",4.1],["amr23",8.6]]) {
  const car = {type:1,spec:{id},speed:3,yaw:0,heading:0,steer:1};
  const dt = 1/120;
  const steered = mouvement(car,dt,new Set(["a"]));
  const radius = Math.abs(car.speed*dt/steered.yaw);
  assert(radius <= maxRadius,id+" : rayon de braquage en manœuvre");
  assert(Math.abs(car.wheelAngle-engineProfile(car).lock)<.01);
  console.log(id, "rayon à basse vitesse",radius.toFixed(2)+" m");
}

// Le frein à main provoque un angle de dérive durable, et le contre-braquage
// après relâchement recentre la trajectoire à toutes les fréquences testées.
for (const [id] of references) {
  for (const hz of [30,60,120]) {
    for (const [turn,counter,sign] of [["q","d",1],["d","q",-1]]) {
      const dt = 1/hz;
      const car = {type:1,spec:{id},speed:60/3.6,yaw:0,heading:0,steer:0};
      const step = keys => { car.yaw = mouvement(car,dt,keys).yaw; };
      const driftKeys = new Set(["z"," ",turn]);
      for (let i=0;i<2*hz;i++) step(driftKeys);
      assert(car.speed*3.6 > 50,id+" : drift maintenu avec les gaz");
      assert(sign*delta(car.yaw-car.heading) > .3,id+" : glissement latéral");
      assert(car.drift > .95 && car.skid > .8,id+" : dérapage audible");
      const counterKeys = new Set(["z",counter]);
      for (let i=0;i<hz/5;i++) step(counterKeys);
      assert(sign*delta(car.yaw-car.heading) < .3,id+" : contre-braquage");
      for (let i=0;i<hz;i++) step(throttle);
      assert(Math.abs(delta(car.yaw-car.heading)) < .03 && car.skid < .01,id+" : retour à l’adhérence");
    }
  }
}
const scooter = {type:2,speed:15,yaw:0,heading:0,steer:0};
mouvement(scooter,1/60,new Set([" ","q","z"]));
assert.equal(scooter.drift,0);
assert(scooter.speed < 15);
console.log("Drift à gauche et à droite, maintien aux gaz, contre-braquage et retour à l’adhérence vérifiés.");
