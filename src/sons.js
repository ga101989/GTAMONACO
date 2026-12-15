export function sounds() {
  let context, engine, horn, siren;
  function tone(type, freq) {
    const osc = context.createOscillator(),
      gain = context.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.value = 0;
    osc.connect(gain);
    gain.connect(context.destination);
    osc.start();
    return (volume, f) => {
      gain.gain.setTargetAtTime(volume, context.currentTime, 0.045);
      if (f) osc.frequency.setTargetAtTime(f, context.currentTime, 0.06);
    };
  }
  return {
    start() {
      if (!window.AudioContext) return;
      if (!context) {
        context = new AudioContext();
        engine = tone("triangle", 48);
        horn = tone("square", 388);
        siren = tone("sine", 600);
      }
      context.resume();
    },
    update(car, h, alarm) {
      if (!context) return;
      const v = Math.abs(car?.speed || 0);
      engine(
        car?.type === 2 ? 0.069 : car?.type !== undefined ? 0.105 : 0,
        43 + v * 1.65 + (v % 10) * 5,
      );
      horn(car && h ? 0.036 : 0);
      siren(alarm ? 0.053 : 0, 690 + 230 * Math.sin(context.currentTime * 6));
    },
    stop() {
      context?.suspend();
    },
  };
}
