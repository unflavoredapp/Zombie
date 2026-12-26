function pine(ctx, x, base, h, w, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, base - h);
  ctx.lineTo(x + w * 0.55, base - h * 0.62);
  ctx.lineTo(x + w * 0.28, base - h * 0.62);
  ctx.lineTo(x + w * 0.78, base - h * 0.34);
  ctx.lineTo(x + w * 0.38, base - h * 0.34);
  ctx.lineTo(x + w, base);
  ctx.lineTo(x - w, base);
  ctx.lineTo(x - w * 0.38, base - h * 0.34);
  ctx.lineTo(x - w * 0.78, base - h * 0.34);
  ctx.lineTo(x - w * 0.28, base - h * 0.62);
  ctx.lineTo(x - w * 0.55, base - h * 0.62);
  ctx.closePath();
  ctx.fill();
  ctx.fillRect(x - Math.max(1.5, w * 0.06), base - h * 0.08, Math.max(3, w * 0.12), h * 0.1);
}

function grass(ctx, w, h, seed) {
  for (let i = 0; i < 90; i++) {
    const x = ((i * 97 + seed) % 1000) / 1000 * w;
    const y = h * 0.78 + ((i * 53) % 70);
    const tall = 16 + (i % 11) * 3;
    ctx.strokeStyle = `rgba(${18 + (i % 5) * 4}, ${22 + (i % 4) * 3}, ${14}, ${0.35 + (i % 4) * 0.08})`;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(x, y + tall);
    ctx.quadraticCurveTo(x + ((i % 5) - 2) * 4, y + tall * 0.4, x + ((i % 3) - 1) * 6, y);
    ctx.stroke();
  }
}

export function paintBackdrop(canvas, mood = "menu") {
  if (!canvas) return;
  const w = canvas.clientWidth || 1280;
  const h = canvas.clientHeight || 720;
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext("2d");
  const dusk = mood === "load";

  const sky = ctx.createLinearGradient(0, 0, 0, h);
  if (dusk) {
    sky.addColorStop(0, "#1a2430");
    sky.addColorStop(0.38, "#3d4a58");
    sky.addColorStop(0.7, "#2a3034");
    sky.addColorStop(1, "#121410");
  } else {
    sky.addColorStop(0, "#0a1018");
    sky.addColorStop(0.32, "#1a2430");
    sky.addColorStop(0.62, "#141c22");
    sky.addColorStop(1, "#080a08");
  }
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);

  const moonX = w * 0.74;
  const moonY = h * 0.16;
  const moonGlow = ctx.createRadialGradient(moonX, moonY, 4, moonX, moonY, h * 0.28);
  moonGlow.addColorStop(0, dusk ? "rgba(230,220,190,0.55)" : "rgba(214,224,236,0.7)");
  moonGlow.addColorStop(0.18, "rgba(180,196,214,0.18)");
  moonGlow.addColorStop(1, "rgba(180,196,214,0)");
  ctx.fillStyle = moonGlow;
  ctx.fillRect(0, 0, w, h * 0.55);
  ctx.fillStyle = dusk ? "rgba(236,228,210,0.85)" : "rgba(226,232,240,0.92)";
  ctx.beginPath();
  ctx.arc(moonX, moonY, dusk ? 16 : 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "rgba(20,28,36,0.18)";
  ctx.beginPath();
  ctx.arc(moonX + 6, moonY - 4, 16, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 22; i++) {
    const x = (i / 21) * w + ((i * 13) % 17) - 8;
    pine(ctx, x, h * 0.58, 120 + ((i * 41) % 90), 26 + (i % 4) * 7, dusk ? "#1c2824" : "#0b1210");
  }
  for (let i = 0; i < 16; i++) {
    const x = (i / 15) * w + ((i * 19) % 23) - 10;
    pine(ctx, x, h * 0.7, 170 + ((i * 29) % 80), 34 + (i % 3) * 8, dusk ? "#121a18" : "#070b09");
  }

  const mist = ctx.createLinearGradient(0, h * 0.4, 0, h * 0.72);
  mist.addColorStop(0, "rgba(150,168,184,0)");
  mist.addColorStop(0.55, dusk ? "rgba(176,186,196,0.28)" : "rgba(140,156,172,0.16)");
  mist.addColorStop(1, "rgba(10,12,14,0.05)");
  ctx.fillStyle = mist;
  ctx.fillRect(0, h * 0.38, w, h * 0.4);

  const roadTop = h * 0.58;
  ctx.fillStyle = dusk ? "#2c3236" : "#1a1e22";
  ctx.beginPath();
  ctx.moveTo(w * 0.46, roadTop);
  ctx.lineTo(w * 0.62, roadTop);
  ctx.lineTo(w * 0.92, h);
  ctx.lineTo(w * 0.22, h);
  ctx.fill();
  ctx.strokeStyle = "rgba(220,214,196,0.28)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.48, roadTop + 4);
  ctx.lineTo(w * 0.28, h);
  ctx.moveTo(w * 0.6, roadTop + 4);
  ctx.lineTo(w * 0.86, h);
  ctx.stroke();
  ctx.strokeStyle = "rgba(214,176,74,0.55)";
  ctx.setLineDash([18, 16]);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(w * 0.54, roadTop + 8);
  ctx.lineTo(w * 0.58, h);
  ctx.stroke();
  ctx.setLineDash([]);

  const cabinX = w * 0.78;
  const cabinY = h * 0.46;
  ctx.fillStyle = "#1c1610";
  ctx.fillRect(cabinX, cabinY, w * 0.13, h * 0.2);
  ctx.fillStyle = "#120e0a";
  ctx.beginPath();
  ctx.moveTo(cabinX - 10, cabinY);
  ctx.lineTo(cabinX + w * 0.065, cabinY - h * 0.09);
  ctx.lineTo(cabinX + w * 0.145, cabinY);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#f0c27a";
  ctx.fillRect(cabinX + w * 0.05, cabinY + h * 0.07, 14, 20);
  ctx.fillStyle = "#2a2118";
  ctx.fillRect(cabinX + w * 0.02, cabinY + h * 0.12, 10, h * 0.08);
  const cabinGlow = ctx.createRadialGradient(cabinX + w * 0.055, cabinY + h * 0.09, 4, cabinX + w * 0.055, cabinY + h * 0.09, 110);
  cabinGlow.addColorStop(0, "rgba(255,196,110,0.5)");
  cabinGlow.addColorStop(1, "rgba(255,196,110,0)");
  ctx.fillStyle = cabinGlow;
  ctx.fillRect(cabinX - 50, cabinY - 30, w * 0.24, h * 0.32);
  ctx.fillStyle = "rgba(8,8,8,0.55)";
  ctx.beginPath();
  ctx.ellipse(cabinX + w * 0.055, cabinY + h * 0.1, 4, 10, 0, 0, Math.PI * 2);
  ctx.fill();

  const carX = w * 0.5;
  const carY = h * 0.6;
  const carW = w * 0.3;
  const carH = h * 0.16;
  ctx.fillStyle = "rgba(0,0,0,0.4)";
  ctx.beginPath();
  ctx.ellipse(carX + carW * 0.52, carY + carH * 0.92, carW * 0.46, 14, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#9aa0a4";
  ctx.beginPath();
  ctx.moveTo(carX + carW * 0.08, carY + carH * 0.42);
  ctx.lineTo(carX + carW * 0.22, carY + carH * 0.28);
  ctx.lineTo(carX + carW * 0.7, carY + carH * 0.3);
  ctx.lineTo(carX + carW * 0.96, carY + carH * 0.48);
  ctx.lineTo(carX + carW * 0.98, carY + carH * 0.72);
  ctx.lineTo(carX + carW * 0.06, carY + carH * 0.74);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#7d868c";
  ctx.beginPath();
  ctx.moveTo(carX + carW * 0.28, carY + carH * 0.3);
  ctx.lineTo(carX + carW * 0.36, carY + carH * 0.06);
  ctx.lineTo(carX + carW * 0.66, carY + carH * 0.08);
  ctx.lineTo(carX + carW * 0.72, carY + carH * 0.3);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#1c2830";
  ctx.fillRect(carX + carW * 0.38, carY + carH * 0.1, carW * 0.12, carH * 0.16);
  ctx.fillRect(carX + carW * 0.52, carY + carH * 0.1, carW * 0.12, carH * 0.16);
  ctx.fillStyle = "#aeb6ba";
  ctx.beginPath();
  ctx.moveTo(carX + carW * 0.66, carY + carH * 0.36);
  ctx.lineTo(carX + carW * 0.7, carY + carH * 0.02);
  ctx.lineTo(carX + carW * 0.9, carY + carH * 0.08);
  ctx.lineTo(carX + carW * 0.88, carY + carH * 0.34);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#6d757a";
  ctx.fillRect(carX + carW * 0.72, carY + carH * 0.12, carW * 0.14, 3);
  ctx.fillStyle = "#2c3236";
  ctx.fillRect(carX + carW * 0.74, carY + carH * 0.34, carW * 0.16, carH * 0.12);
  const lampX = carX + carW * 0.8;
  const lampY = carY + carH * 0.28;
  const lamp = ctx.createRadialGradient(lampX, lampY, 2, lampX, lampY, 130);
  lamp.addColorStop(0, "rgba(255,214,140,0.9)");
  lamp.addColorStop(0.28, "rgba(255,176,80,0.32)");
  lamp.addColorStop(1, "rgba(255,176,80,0)");
  ctx.fillStyle = lamp;
  ctx.fillRect(lampX - 140, lampY - 100, 280, 210);
  ctx.fillStyle = "#ffe6b0";
  ctx.fillRect(lampX - 4, lampY - 18, 7, 16);
  ctx.fillStyle = "#101010";
  ctx.beginPath();
  ctx.arc(carX + carW * 0.26, carY + carH * 0.78, 18, 0, Math.PI * 2);
  ctx.arc(carX + carW * 0.76, carY + carH * 0.78, 18, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#8a8478";
  ctx.beginPath();
  ctx.arc(carX + carW * 0.26, carY + carH * 0.78, 7, 0, Math.PI * 2);
  ctx.arc(carX + carW * 0.76, carY + carH * 0.78, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#5a4634";
  ctx.fillRect(carX + carW * 0.2, carY + carH * 0.78, 7, 16);
  ctx.fillStyle = "#d7d2c6";
  ctx.fillRect(carX + carW * 0.94, carY + carH * 0.46, 10, 8);
  ctx.fillStyle = "#c4493c";
  ctx.fillRect(carX + carW * 0.06, carY + carH * 0.5, 8, 6);

  ctx.fillStyle = dusk ? "#3a4030" : "#141810";
  ctx.fillRect(0, h * 0.74, w, h * 0.26);
  grass(ctx, w, h, 3);
  grass(ctx, w, h, 41);

  const groundFog = ctx.createLinearGradient(0, h * 0.68, 0, h);
  groundFog.addColorStop(0, "rgba(20,24,22,0)");
  groundFog.addColorStop(1, "rgba(6,8,8,0.55)");
  ctx.fillStyle = groundFog;
  ctx.fillRect(0, h * 0.68, w, h * 0.32);

  const left = ctx.createLinearGradient(0, 0, w * 0.58, 0);
  left.addColorStop(0, "rgba(4,4,4,0.88)");
  left.addColorStop(0.55, "rgba(4,4,4,0.42)");
  left.addColorStop(1, "rgba(4,4,4,0)");
  ctx.fillStyle = left;
  ctx.fillRect(0, 0, w, h);

  const vignette = ctx.createRadialGradient(w * 0.62, h * 0.5, h * 0.2, w * 0.55, h * 0.55, h * 0.85);
  vignette.addColorStop(0, "rgba(0,0,0,0)");
  vignette.addColorStop(1, "rgba(0,0,0,0.45)");
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, w, h);
}
