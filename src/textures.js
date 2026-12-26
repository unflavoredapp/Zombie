import * as THREE from "./engine/index.js";

function canvasTexture(draw, size = 256, repeat = 1) {
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  draw(canvas.getContext("2d"), size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.wrapS = THREE.RepeatWrapping;
  texture.wrapT = THREE.RepeatWrapping;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.repeat.set(repeat, repeat);
  texture.anisotropy = 4;
  return texture;
}

export function groundTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#3a4030";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2800; i++) {
      const x = (i * 47) % size;
      const y = (i * 91) % size;
      const shade = 48 + (i % 42);
      const mud = i % 5 === 0;
      ctx.fillStyle = mud
        ? `rgba(${shade + 8}, ${shade - 4}, ${shade - 16}, 0.45)`
        : `rgba(${shade - 8}, ${shade + 6}, ${shade - 18}, 0.5)`;
      ctx.fillRect(x, y, 2 + (i % 4), 2 + (i % 3));
    }
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(70, 62, 42, ${0.08 + (i % 5) * 0.02})`;
      ctx.beginPath();
      ctx.ellipse((i * 73) % size, (i * 41) % size, 18 + (i % 20), 8 + (i % 9), i, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(18, 22, 14, 0.35)";
    for (let i = 0; i < 120; i++) {
      const x = (i * 37) % size;
      const y = (i * 19) % size;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 7) - 3) * 4, y - 8 - (i % 6));
      ctx.stroke();
    }
  }, 512, 18);
}

export function asphaltTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#2c3034";
    ctx.fillRect(0, 0, size, size);
    for (let i = 0; i < 2400; i++) {
      const shade = 30 + (i % 40);
      ctx.fillStyle = `rgba(${shade}, ${shade + 2}, ${shade + 4}, 0.4)`;
      ctx.fillRect((i * 17) % size, (i * 29) % size, 1 + (i % 3), 1 + (i % 2));
    }
    ctx.strokeStyle = "rgba(12, 12, 14, 0.45)";
    for (let i = 0; i < 16; i++) {
      ctx.beginPath();
      ctx.moveTo((i * 41) % size, (i * 23) % size);
      ctx.lineTo((i * 67) % size, (i * 53) % size);
      ctx.stroke();
    }
  }, 512, 1);
}

export function barkTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#2a1c14";
    ctx.fillRect(0, 0, size, size);
    for (let x = 0; x < size; x += 3) {
      const shade = 18 + ((x * 13) % 22);
      ctx.fillStyle = `rgb(${shade + 16}, ${shade + 8}, ${shade})`;
      ctx.fillRect(x, 0, 2, size);
    }
    ctx.fillStyle = "rgba(0,0,0,0.25)";
    for (let y = 0; y < size; y += 18) ctx.fillRect(0, y, size, 2);
  }, 256, 1);
}

export function needleTexture() {
  return canvasTexture((ctx, size) => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "#1c3018";
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "#2c4a28";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.5, size * 0.04);
    ctx.lineTo(size * 0.5, size * 0.96);
    ctx.stroke();
    for (let y = 10; y < size - 8; y += 4) {
      const reach = 16 + (y / size) * size * 0.38;
      for (let side = -1; side <= 1; side += 2) {
        ctx.strokeStyle = y % 8 === 0 ? "#4d7340" : "#2f542c";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(size * 0.5, y);
        ctx.lineTo(size * 0.5 + side * reach, y + 7);
        ctx.stroke();
      }
    }
  }, 256, 1);
}

export function clothTexture() {
  return canvasTexture((ctx, size) => {
    ctx.fillStyle = "#1a1c1e";
    ctx.fillRect(0, 0, size, size);
    for (let y = 0; y < size; y += 3) {
      ctx.fillStyle = y % 6 === 0 ? "#222528" : "#141618";
      ctx.fillRect(0, y, size, 1);
    }
  }, 128, 2);
}

export function bladeTexture() {
  return canvasTexture((ctx, size) => {
    const g = ctx.createLinearGradient(0, 0, size, size);
    g.addColorStop(0, "#f2f6f8");
    g.addColorStop(0.45, "#9aa3aa");
    g.addColorStop(1, "#e7eef2");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    ctx.strokeStyle = "rgba(255,255,255,0.35)";
    for (let i = 0; i < 12; i++) {
      ctx.beginPath();
      ctx.moveTo(0, i * 18);
      ctx.lineTo(size, i * 18 + 30);
      ctx.stroke();
    }
  }, 128, 1);
}
