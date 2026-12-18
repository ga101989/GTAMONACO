import { BoxGeometry, Matrix4 } from "three";
import { ecefToGame } from "./src/geo-ion.js";

// Tuile autonome sans texture ni requête vers ion.
export function fixture() {
  const box = new BoxGeometry(18, 20, 14);
  const { position, normal } = box.attributes;
  const batch = new Uint16Array(position.count);
  const arrays = [position.array, normal.array, batch, box.index.array];
  let length = 0;
  const bufferViews = arrays.map(({ byteLength }) => {
    const byteOffset = length;
    length += byteLength;
    return { buffer: 0, byteOffset, byteLength };
  });
  const model = {
    asset: { version: "2.0" },
    scene: 0, scenes: [{ nodes: [0] }], nodes: [{ mesh: 0 }],
    meshes: [{ primitives: [{
      attributes: { POSITION: 0, NORMAL: 1, _BATCHID: 2 }, indices: 3,
    }] }],
    buffers: [{ byteLength: length }], bufferViews,
    accessors: [
      { bufferView: 0, componentType: 5126, count: position.count, type: "VEC3",
        min: [-9, -10, -7], max: [9, 10, 7] },
      { bufferView: 1, componentType: 5126, count: normal.count, type: "VEC3" },
      { bufferView: 2, componentType: 5123, count: batch.length, type: "SCALAR" },
      { bufferView: 3, componentType: 5123, count: box.index.count, type: "SCALAR" },
    ],
  };
  const text = new TextEncoder().encode(JSON.stringify(model));
  const padded = Math.ceil(text.length / 4) * 4;
  const glb = new ArrayBuffer(28 + padded + length);
  const view = new DataView(glb), bytes = new Uint8Array(glb);
  const word = (offset, value) => view.setUint32(offset, value, true);
  word(0, 0x46546c67); // glTF
  word(4, 2);
  word(8, glb.byteLength);
  word(12, padded);
  word(16, 0x4e4f534a); // JSON
  bytes.set(text, 20);
  bytes.fill(32, 20 + text.length, 20 + padded);
  word(20 + padded, length);
  word(24 + padded, 0x004e4942); // BIN
  arrays.forEach((array, i) => bytes.set(
    new Uint8Array(array.buffer, array.byteOffset, array.byteLength),
    28 + padded + bufferViews[i].byteOffset,
  ));

  // Le lecteur redresse le glTF de Y vers Z avant le passage en ECEF.
  const transform = ecefToGame().invert()
    .multiply(new Matrix4().makeTranslation(20, 45, -88))
    .multiply(new Matrix4().makeRotationX(-Math.PI / 2));
  const json = {
    asset: { version: "1.1" }, geometricError: 50,
    root: {
      transform: transform.toArray(), refine: "REPLACE", geometricError: 0,
      boundingVolume: { box: [0, 0, 0, 9, 0, 0, 0, 7, 0, 0, 0, 10] },
      content: { uri: "casino.glb" },
    },
  };
  return { json, glb };
}
