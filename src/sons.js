import tireSample from "../assets/sons/pneus.mp3";

// Synthèse du cycle moteur à partir d'impulsions d'échappement et d'admission.
export function sounds() {
  let context, output, exhaust, intake, road, turbo, rubber, tire, horn, siren, profile;
  function tone(type, freq) {
    const osc = context.createOscillator(), gain = context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0;
    osc.connect(gain).connect(output);
    osc.start();
    return {osc,gain};
  }
  function noise(buffer, type, frequency) {
    const source = context.createBufferSource(), filter = context.createBiquadFilter(), gain = context.createGain();
    source.buffer = buffer;
    source.loop = true;
    filter.type = type;
    filter.frequency.value = frequency;
    filter.Q.value = .7;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(output);
    source.start();
    return {source,filter,gain};
  }
  function loopTires(recording) {
    // Boucler le milieu du crissement avec un fondu court aux raccords.
    const rate = recording.sampleRate;
    const start = Math.round(.40*rate), end = Math.min(recording.length,Math.round(2.65*rate));
    const fade = Math.round(.18*rate), length = end-start-fade;
    const loop = context.createBuffer(recording.numberOfChannels,length,rate);
    for (let channel=0; channel<recording.numberOfChannels; channel++) {
      const input = recording.getChannelData(channel), data = loop.getChannelData(channel);
      data.set(input.subarray(start+fade,end));
      for (let i=0; i<fade; i++) {
        const t = i/fade, pos = length-fade+i;
        data[pos] = data[pos]*(1-t)+input[start+i]*t;
      }
    }
    tire = noise(loop,"highpass",450);
  }
  function wave(cylinders, brightness) {
    const real = new Float32Array(65), imag = new Float32Array(65);
    for(let harmonic=1; harmonic<real.length; harmonic++) {
      let x=0, y=0;
      for(let firing=0; firing<cylinders; firing++) {
        const phase = 2*Math.PI*harmonic*(firing/cylinders + .007*Math.sin(firing*2.7));
        const force = 1+.17*Math.cos(firing*2.35);
        x += Math.cos(phase)*force;
        y -= Math.sin(phase)*force;
      }
      const envelope = Math.exp(-harmonic/brightness) / Math.sqrt(harmonic);
      real[harmonic] = x*envelope;
      imag[harmonic] = y*envelope;
    }
    return context.createPeriodicWave(real,imag);
  }
  function volume(node,value,rate=.045) {
    node.gain.gain.setTargetAtTime(value,context.currentTime,rate);
  }
  function frequency(node,value) {
    node.osc.frequency.setTargetAtTime(value, context.currentTime,.045);
  }
  function filter(node,value) {
    node.filter.frequency.setTargetAtTime(value,context.currentTime,.07);
  }
  return {
    start() {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      if (!context) {
        context = new Audio();
        output = context.createDynamicsCompressor();
        output.threshold.value = -16;
        output.ratio.value = 3;
        output.connect(context.destination);
        const buffer = context.createBuffer(1, context.sampleRate*2,context.sampleRate);
        const data = buffer.getChannelData(0);
        let last=0;
        for(let i=0;i<data.length;i++) {
          last = .82*last+.18*(Math.random()*2-1);
          data[i] = last;
        }
        exhaust = tone("triangle",8);
        intake = tone("triangle",8);
        road = noise(buffer,"lowpass",650);
        turbo = noise(buffer,"bandpass",1600);
        rubber = noise(buffer,"bandpass",1800);
        rubber.filter.Q.value = 3.2;
        fetch(tireSample).then(response => response.arrayBuffer())
          .then(data => context.decodeAudioData(data)).then(loopTires)
          .catch(error => console.warn("Son des pneus indisponible",error));
        horn = tone("triangle",390);
        siren = tone("sine",600);
      }
      context.resume().catch(()=>{});
    },
    update(car,h,alarm) {
      if (!context) return;
      const engine = car?.engine;
      if (engine) {
        const {rpm,load,boost,profile:next} = engine;
        if (profile !== next) {
          profile = next;
          exhaust.osc.setPeriodicWave(wave(profile.cylinders, 17));
          intake.osc.setPeriodicWave(wave(profile.cylinders, 36));
        }
        const rev = rpm/profile.limit;
        frequency(exhaust,rpm/120);
        frequency(intake,rpm/120*1.003);
        volume(exhaust,(.075+.115*load)*profile.bass*(.62+.38*rev));
        volume(intake,(.018+.065*load)*(.25+.75*rev));
        const speed = Math.abs(car.speed);
        filter(road,240+speed*37);
        volume(road,Math.min(.13,speed*.003));
        filter(turbo,900+rev*2100);
        volume(turbo,boost*.13);
      } else {
        for(const node of [exhaust,intake,road,turbo]) volume(node,0);
      }
      // Le crissement enregistré suit le glissement, y compris à la sortie du drift.
      const slip = car?.skid || 0;
      filter(rubber,1050+900*slip);
      volume(rubber,slip*(tire ? .035 : .16),.045);
      if (tire) {
        tire.source.playbackRate.setTargetAtTime(.90+.20*slip,context.currentTime,.065);
        volume(tire,slip*.46,.045);
      }
      volume(horn,car && h ? .065 : 0);
      volume(siren,alarm ? .053 : 0);
      frequency(siren,690+230*Math.sin(context.currentTime*6));
    },
    stop() {
      context?.suspend().catch(()=>{});
    },
  };
}
