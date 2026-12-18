// Un état par joueur, partagé entre le personnage et sa copie dans la galerie.
export function eyewear(model, preview) {
  const frames = [model, preview].map(root => root.getObjectByName("Solaires"));
  if (frames.some(frame => !frame)) return null;

  const lenses = [];
  for (const frame of frames) {
    frame.traverse(part => {
      if (part.isMesh && part.material.name === "Verre clair") lenses.push(part);
    });
  }
  const clear = lenses[0]?.material;
  const tinted = clear?.clone();
  if (tinted) {
    tinted.name = "Verre brun";
    tinted.color.set(0x71412b);
    tinted.transparent = false;
    tinted.opacity = 1;
    tinted.roughness = .28;
  }
  let mode;
  function apply(next) {
    mode = next;
    for (const frame of frames) frame.visible = mode !== "none";
    for (const lens of lenses) lens.material = mode === "sun" ? tinted : clear;
  }
  apply(frames[0].userData.eyewear ?? "sun");
  return {
    get mode() { return mode; },
    hasClear: Boolean(clear),
    toggle(choice) {
      if (choice === "sun" || (clear && choice === "clear"))
        apply(mode === choice ? "none" : choice);
    },
  };
}
