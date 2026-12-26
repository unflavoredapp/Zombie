import * as THREE from "./engine/index.js";
import { GLTFLoader } from "./engine/gltf.js";
import { VALLEY_PROPS } from "./props.js";

const FILES = [
  "pine", "pine_b", "sedan", "cabin", "knife", "pistol", "rifle", "walker", "corpse", "billboard", "sign",
  ...VALLEY_PROPS,
];

export async function loadGameModels() {
  const loader = new GLTFLoader();
  const loaded = {};
  await Promise.all(
    FILES.map(async (name) => {
      const gltf = await loader.loadAsync(`./models/${name}.glb`);
      gltf.scene.traverse((node) => {
        if (node.isMesh) {
          node.castShadow = true;
          node.receiveShadow = true;
          const mats = Array.isArray(node.material) ? node.material : [node.material];
          for (const mat of mats) {
            if (mat && mat.map) mat.map.colorSpace = THREE.SRGBColorSpace;
            if (mat && mat.alphaMap) mat.transparent = false;
            if (mat && mat.alphaTest === 0 && mat.name === "Needles") mat.alphaTest = 0.35;
          }
        }
      });
      loaded[name] = gltf.scene;
    })
  );
  return loaded;
}
