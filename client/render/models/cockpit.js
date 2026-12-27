// The glass of a cockpit: what its screens show, drawn once on a canvas each (a horizon, a moving map, the engines, the weapons), after
// photographs of the screens in the big army helicopters. screens(list): meshes for [kind, w, h, x, y, z, tilt] in a cockpit's own frame.
import * as THREE from 'three';

const N = 256;
const mats = new Map();
const G = '#5dff8a', AMB = '#ffc14a', DIM = 'rgba(93, 255, 138, 0.45)';
const DRAW = {
  // the flight display: sky and earth, the ladder, the tapes either side
  pfd(g) {
    g.fillStyle = '#1c5fb0';
    g.fillRect(0, 0, N, 136);
    g.fillStyle = '#7a4a1e';
    g.fillRect(0, 136, N, N);
    g.strokeStyle = '#fff';
    g.lineWidth = 2;
    for (let k = -3; k <= 3; k++) {
      const w = k ? (k % 2 ? 18 : 34) : 128, y = 136 + k * 22;
      g.beginPath();
      g.moveTo(128 - w, y);
      g.lineTo(128 + w, y);
      g.stroke();
    }
    g.strokeStyle = '#ffd400';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(72, 136), g.lineTo(108, 136), g.lineTo(108, 148);
    g.moveTo(184, 136), g.lineTo(148, 136), g.lineTo(148, 148);
    g.stroke();
    g.fillStyle = 'rgba(0, 0, 0, 0.72)';
    g.fillRect(0, 26, 46, 204);
    g.fillRect(210, 26, 46, 204);
    g.fillRect(0, 230, N, 26);
    g.fillStyle = '#fff';
    g.font = 'bold 15px monospace';
    for (let k = 0; k < 7; k++) {
      g.fillText(String(140 - k * 10), 8, 50 + k * 29);
      g.fillText(String(900 - k * 100), 214, 50 + k * 29);
    }
    g.fillText('N   3   6   E  12', 40, 249);
  },
  // the map: contour lines, the river, the way
  map(g) {
    g.fillStyle = '#04120a';
    g.fillRect(0, 0, N, N);
    g.strokeStyle = DIM;
    for (let k = 0; k < 9; k++) {
      g.beginPath();
      for (let a = 0; a <= 6.3; a += 0.2) g.lineTo(90 + Math.cos(a) * (18 + k * 17) + Math.sin(a * 3 + k) * 7, 120 + Math.sin(a) * (14 + k * 14) + Math.cos(a * 2) * 9);
      g.stroke();
    }
    g.strokeStyle = '#3c9dff';
    g.lineWidth = 7;
    g.beginPath();
    g.moveTo(40, 0);
    g.bezierCurveTo(80, 80, 20, 150, 90, N);
    g.stroke();
    g.strokeStyle = AMB;
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(128, 200), g.lineTo(168, 120), g.lineTo(212, 46);
    g.stroke();
    g.fillStyle = G;
    g.beginPath();
    g.moveTo(128, 184), g.lineTo(138, 210), g.lineTo(118, 210);
    g.fill();
    g.strokeStyle = G;
    g.strokeRect(162, 114, 12, 12);
    g.font = 'bold 14px monospace';
    g.fillText('NAV  2.4 KM', 8, 20);
  },
  // the engines: bars and dials
  eng(g) {
    g.fillStyle = '#05080a';
    g.fillRect(0, 0, N, N);
    g.font = 'bold 14px monospace';
    ['TQ', 'TGT', 'NG', 'OIL', 'NR', 'FUEL'].forEach((t, k) => {
      const x = 14 + k * 40, h = [104, 132, 146, 90, 150, 118][k];
      g.fillStyle = '#26323a';
      g.fillRect(x, 40, 11, 170), g.fillRect(x + 15, 40, 11, 170);
      g.fillStyle = k === 1 ? AMB : G;
      g.fillRect(x, 210 - h, 11, h), g.fillRect(x + 15, 210 - h + 5, 11, h - 5);
      g.fillStyle = '#ff4438';
      g.fillRect(x - 2, 52, 30, 3);
      g.fillStyle = '#dfe8ec';
      g.fillText(t, x - 3, 230);
    });
    g.fillText('ENG 1 2', 90, 24);
  },
  // the weapons: the gunship from above with what hangs on it
  wpn(g) {
    g.fillStyle = '#04120a';
    g.fillRect(0, 0, N, N);
    g.strokeStyle = G;
    g.fillStyle = G;
    g.lineWidth = 2;
    g.beginPath();
    g.ellipse(128, 110, 14, 62, 0, 0, 7);
    g.moveTo(128, 172), g.lineTo(128, 226);
    g.moveTo(44, 118), g.lineTo(212, 118);
    g.moveTo(108, 224), g.lineTo(148, 224);
    g.stroke();
    for (const x of [58, 84, 164, 190]) g.strokeRect(x - 8, 98, 16, 40), g.fillRect(x - 5, 102, 10, 14);
    g.font = 'bold 15px monospace';
    g.fillText('RKT 38   GUN 300', 50, 24);
    g.fillText('ARM', 16, 244), g.fillText('LASE', 200, 244);
  },
};
function mat(kind) {
  let m = mats.get(kind);
  if (m) return m;
  const cv = document.createElement('canvas');
  cv.width = cv.height = N;
  DRAW[kind](cv.getContext('2d'));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace;
  mats.set(kind, (m = new THREE.MeshBasicMaterial({ map: t, toneMapped: false, color: 0xb8b8b8 })));
  return m;
}
const plane = new THREE.PlaneGeometry(1, 1);
export function screens(list) {
  const g = new THREE.Group();
  g.name = 'screens';
  for (const [kind, w, h, x, y, z, tilt] of list) {
    const m = new THREE.Mesh(plane, mat(kind));
    m.scale.set(w, h, 1);
    m.position.set(x, y, z);
    m.rotation.x = tilt;
    g.add(m);
  }
  return g;
}
