// A picture of the ground from straight above, as if from the air: the world as it is drawn, without anybody or anything that moves in it. For the
// deploy screen's map (ui/deploy.js). Drawn once a match, into a target of its own, by the game's own renderer.
import * as THREE from 'three';

const KEEP = new Set(['terrain', 'water', 'static-world', 'lifted-props', 'parked']);
const UP = 90; // m over it

// box: { x, z, span } (m), n: px a side. North (-z) up. -> a canvas
export function aerial(view, scene, box, n = 1024) {
  const r = view.renderer, h = box.span / 2;
  const cam = new THREE.OrthographicCamera(-h, h, h, -h, 1, UP * 2);
  cam.up.set(0, 0, -1);
  cam.position.set(box.x, box.y + UP, box.z);
  cam.lookAt(box.x, box.y, box.z);
  cam.updateMatrixWorld(true);
  const rt = new THREE.WebGLRenderTarget(n, n, { type: THREE.HalfFloatType, samples: 4 });
  const hid = scene.children.filter((o) => o.visible && !o.isLight && !o.isCamera && !KEEP.has(o.name));
  scene.getObjectByName('static-world')?.traverse((o) => o.visible && o.isMesh && o.material.userData?.overhead && hid.push(o)); // (indoors: the ceilings off)
  const fog = scene.fog?.density, was = [r.getRenderTarget(), r.autoClear, r.shadowMap.needsUpdate];
  const px = new Uint16Array(n * n * 4);
  try {
    for (const o of hid) o.visible = false;
    if (fog !== undefined) scene.fog.density = 0;
    r.shadowMap.needsUpdate = false;
    r.setRenderTarget(rt);
    r.autoClear = true;
    r.render(scene, cam);
    r.readRenderTargetPixels(rt, 0, 0, n, n, px);
  } finally {
    for (const o of hid) o.visible = true;
    if (fog !== undefined) scene.fog.density = fog;
    r.setRenderTarget(was[0]);
    r.autoClear = was[1];
    r.shadowMap.needsUpdate = was[2];
    rt.dispose();
  }
  // (its light as bright on every map: the middle of it at the same grey)
  const f = THREE.DataUtils.fromHalfFloat, lum = [];
  for (let i = 0; i < px.length; i += 4 * 97) lum.push(f(px[i]) * 0.3 + f(px[i + 1]) * 0.6 + f(px[i + 2]) * 0.1);
  lum.sort((a, b) => a - b);
  const k = 0.2 / Math.max(0.005, lum[lum.length >> 1]), curve = new Uint8ClampedArray(65536);
  for (let i = 0; i < 31744; i++) curve[i] = 255 * (1 - Math.exp(-1.25 * f(i) * k)) ** (1 / 2.2);
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d'), img = g.createImageData(n, n), d = img.data;
  for (let y = 0; y < n; y++) for (let x = 0, i = (n - 1 - y) * n * 4, o = y * n * 4; x < n; x++, i += 4, o += 4) {
    d[o] = curve[px[i]];
    d[o + 1] = curve[px[i + 1]];
    d[o + 2] = curve[px[i + 2]];
    d[o + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return cv;
}
