// The hands at the bomb (render/models/bombhands.js), a frame at each time asked for: ?what=arm|cut&t=0.5,1.2,...&cols=4&zoom=1&orbit=yaw,pitch
import * as THREE from 'three';
import { BombHands, VIEW } from '../render/models/bombhands.js';
import { whenHand } from '../render/models/weapons/handmodel.js';
const q = new URLSearchParams(location.search);
const ts = (q.get('t') || '0.6,1,1.4,2,2.9,3.1,3.45,3.8').split(',').map(Number), cols = +q.get('cols') || 4, rows = Math.ceil(ts.length / cols);
const W = innerWidth, H = innerHeight, w = Math.floor(W / cols), h = Math.floor(H / rows);
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
document.body.append(r.domElement);
const S = new THREE.Scene();
S.background = new THREE.Color(0x777b72);
const hemi = new THREE.HemisphereLight(0xffffff, 0x444440, 2.1), dir = new THREE.DirectionalLight(0xfff4e0, 2.4);
dir.position.set(-0.4, 1, 0.6);
S.add(hemi, dir);
const cam = new THREE.PerspectiveCamera(68, w / h, 0.01, 20);
const [oy, op] = (q.get('orbit') || '0,0').split(',').map(Number), zoom = +q.get('zoom') || 1;
const c = new THREE.Vector3(...(q.get('at') || `${VIEW.x},${VIEW.y},${VIEW.z}`).split(',').map(Number));
if (oy || op || zoom !== 1) {
  const d = c.length() / zoom;
  cam.position.set(c.x + Math.sin(oy) * Math.cos(op) * d, c.y + Math.sin(op) * d, c.z + Math.cos(oy) * Math.cos(op) * d);
  cam.lookAt(c);
}
const B = new BombHands();
S.add(B.group);
whenHand(() => {
  setTimeout(() => {
    B.group.visible = true;
    r.setScissorTest(true);
    ts.forEach((t, i) => {
      B.pose(q.get('what') === 'cut' ? 2 : 1, t, 22 - t);
      const x = (i % cols) * w, y = H - (Math.floor(i / cols) + 1) * h;
      r.setViewport(x, y, w, h);
      r.setScissor(x, y, w, h);
      r.render(S, cam);
    });
    window.__ready = true;
  }, 300);
});
