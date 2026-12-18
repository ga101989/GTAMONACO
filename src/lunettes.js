// Les lunettes restent propres à la galerie.
export function eyewear(model) {
  const frame = model.getObjectByName("Solaires");
  if (!frame) return null;

  const lenses = [];
  frame.traverse(part => {
    if (part.isMesh && part.material.name === "Verre clair") lenses.push(part);
  });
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
    frame.visible = mode !== "none";
    for (const lens of lenses) lens.material = mode === "sun" ? tinted : clear;
  }
  apply(frame.userData.eyewear ?? "sun");
  return {
    get mode() { return mode; },
    hasClear: Boolean(clear),
    toggle(choice) {
      if (choice === "sun" || (clear && choice === "clear"))
        apply(mode === choice ? "none" : choice);
    },
  };
}
