import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

// Remplace les joueurs procéduraux par les GLB intégrés à la page, s'ils existent.
export function loadAvatars(heroes) {
  return Promise.all(heroes.map(async (hero, id) => {
    const source = document.getElementById("avatar" + id);
    if (!source) return;
    try {
      const bytes = Uint8Array.from(atob(source.textContent), c => c.charCodeAt(0));
      const { scene: model } = await new GLTFLoader().parseAsync(bytes.buffer, "");
      model.traverse(o => {
        if (o.isMesh) o.castShadow = o.receiveShadow = true;
      });
      hero.installAvatar(model);
    } catch (error) {
      console.warn("Modèle indisponible", hero.name, error);
    }
  }));
}
