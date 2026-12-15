// High-craft ink-and-watercolor procedural renderer for 13th-century Anatolian Seljuk City Interior.
// Pre-rendered once to an offscreen canvas (matching the warm sunlit palette, sepia ink linework,
// and painterly paper-grain texture of scene_oba.jpg) so runtime FPS stays locked at 60 FPS!

function seededRandom(seed: number) {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Draws a slightly organic hand-inked line matching illustrated ink-and-watercolor art */
function inkLine(
  ctx: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  width = 1.6,
  color = 'rgba(56, 36, 22, 0.78)'
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  const mx = (x1 + x2) * 0.5 + (y2 - y1) * 0.008;
  const my = (y1 + y2) * 0.5 + (x1 - x2) * 0.008;
  ctx.quadraticCurveTo(mx, my, x2, y2);
  ctx.stroke();
  ctx.restore();
}

function drawStoneMasonry(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  baseColors: string[],
  rand: () => number,
  courseH = 12
) {
  ctx.save();
  ctx.beginPath();
  ctx.rect(x, y, w, h);
  ctx.clip();

  // Warm base wash
  const g = ctx.createLinearGradient(x, y, x, y + h);
  g.addColorStop(0, baseColors[0]);
  g.addColorStop(1, baseColors[baseColors.length - 1]);
  ctx.fillStyle = g;
  ctx.fillRect(x, y, w, h);

  // Individual ashlar stone courses with slight warm/cool painterly variation
  const rows = Math.ceil(h / courseH);
  for (let r = 0; r < rows; r++) {
    const ry = y + r * courseH;
    let rx = x - (r % 2) * 11;
    while (rx < x + w) {
      const bw = 18 + Math.floor(rand() * 16);
      const tone = baseColors[Math.floor(rand() * baseColors.length)];
      ctx.fillStyle = tone;
      ctx.globalAlpha = 0.42;
      ctx.fillRect(rx + 1, ry + 1, bw - 2, courseH - 2);
      ctx.globalAlpha = 1;
      ctx.strokeStyle = 'rgba(72, 48, 30, 0.24)';
      ctx.lineWidth = 0.9;
      ctx.strokeRect(rx + 0.5, ry + 0.5, bw - 1, courseH - 1);
      rx += bw;
    }
  }

  // Subtle vertical watercolor weathering streaks
  for (let i = 0; i < Math.floor(w / 18); i++) {
    const sx = x + rand() * w;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(65, 42, 24, 0.06)' : 'rgba(255, 246, 224, 0.08)';
    ctx.fillRect(sx, y, 4 + rand() * 10, h);
  }

  ctx.restore();
}

function drawTiledRoof(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  peakH: number,
  rand: () => number
) {
  ctx.save();
  const rg = ctx.createLinearGradient(x, y - peakH, x, y);
  rg.addColorStop(0, '#b85334');
  rg.addColorStop(0.6, '#963d25');
  rg.addColorStop(1, '#6e2a19');
  ctx.fillStyle = rg;
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.lineTo(x + w * 0.14, y - peakH);
  ctx.lineTo(x + w * 0.86, y - peakH);
  ctx.lineTo(x + w + 10, y);
  ctx.closePath();
  ctx.fill();

  // Terracotta tile ribs
  ctx.strokeStyle = 'rgba(56, 24, 14, 0.35)';
  ctx.lineWidth = 1;
  for (let tx = x; tx <= x + w; tx += 9) {
    const ratio = (tx - x) / w;
    const topX = x + w * 0.14 + ratio * w * 0.72;
    ctx.beginPath();
    ctx.moveTo(topX, y - peakH + 1);
    ctx.lineTo(tx, y - 1);
    ctx.stroke();
  }
  // Horizontal ridge rows
  for (let row = 1; row <= 3; row++) {
    const ry = y - (peakH * row) / 4;
    ctx.strokeStyle = 'rgba(255, 215, 175, 0.16)';
    ctx.beginPath();
    ctx.moveTo(x + (w * 0.14 * row) / 4, ry);
    ctx.lineTo(x + w - (w * 0.14 * row) / 4, ry);
    ctx.stroke();
  }

  // Ink border
  ctx.strokeStyle = 'rgba(54, 32, 18, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(x - 10, y);
  ctx.lineTo(x + w * 0.14, y - peakH);
  ctx.lineTo(x + w * 0.86, y - peakH);
  ctx.lineTo(x + w + 10, y);
  ctx.closePath();
  ctx.stroke();

  // Deep eave shadow cast onto wall below
  ctx.fillStyle = 'rgba(42, 24, 14, 0.32)';
  ctx.fillRect(x - 4, y, w + 8, 8 + rand() * 2);
  ctx.restore();
}

function drawPointedArch(
  ctx: CanvasRenderingContext2D,
  cx: number,
  bottomY: number,
  halfW: number,
  h: number,
  fill: string | CanvasGradient
) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.moveTo(cx - halfW, bottomY);
  ctx.lineTo(cx - halfW, bottomY - h * 0.58);
  ctx.quadraticCurveTo(cx - halfW * 0.85, bottomY - h * 0.92, cx, bottomY - h);
  ctx.quadraticCurveTo(cx + halfW * 0.85, bottomY - h * 0.92, cx + halfW, bottomY - h * 0.58);
  ctx.lineTo(cx + halfW, bottomY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(54, 34, 20, 0.82)';
  ctx.lineWidth = 1.6;
  ctx.stroke();
  ctx.restore();
}

function drawAnatolianCarpet(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  mainCol: string,
  accentCol: string
) {
  ctx.save();
  ctx.fillStyle = mainCol;
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = '#f5e4be';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(x + 3, y + 3, w - 6, h - 6);
  // Central geometric medallion
  ctx.fillStyle = accentCol;
  ctx.beginPath();
  ctx.moveTo(x + w / 2, y + 7);
  ctx.lineTo(x + w - 6, y + h / 2);
  ctx.lineTo(x + w / 2, y + h - 7);
  ctx.lineTo(x + 6, y + h / 2);
  ctx.closePath();
  ctx.fill();
  // Bottom fringe
  ctx.strokeStyle = '#f2e3c6';
  ctx.lineWidth = 1;
  for (let fx = x + 2; fx <= x + w - 2; fx += 3) {
    ctx.beginPath();
    ctx.moveTo(fx, y + h);
    ctx.lineTo(fx, y + h + 4);
    ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(48, 28, 16, 0.78)';
  ctx.strokeRect(x, y, w, h);
  ctx.restore();
}

function drawCumbaHouse(
  ctx: CanvasRenderingContext2D,
  x: number,
  groundY: number,
  w: number,
  h: number,
  rand: () => number,
  plasterCol = '#ebd9b9'
) {
  const lowerH = Math.round(h * 0.48);
  const upperH = h - lowerH;
  const upperY = groundY - h;

  // Ground stone floor
  drawStoneMasonry(ctx, x, groundY - lowerH, w, lowerH, ['#cbb692', '#bfa780', '#ad946e'], rand, 11);
  ctx.strokeStyle = 'rgba(56, 36, 22, 0.75)';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(x, groundY - lowerH, w, lowerH);

  // Diagonal wooden corbel brackets supporting Cumba overhang
  ctx.strokeStyle = '#4e311d';
  ctx.lineWidth = 3;
  [x + 6, x + w * 0.35, x + w * 0.65, x + w - 6].forEach((bx) => {
    ctx.beginPath();
    ctx.moveTo(bx, groundY - lowerH + 14);
    ctx.lineTo(bx + (bx < x + w / 2 ? -5 : 5), groundY - lowerH);
    ctx.stroke();
  });

  // Overhanging upper Cumba plaster story
  const pg = ctx.createLinearGradient(x - 6, upperY, x - 6, groundY - lowerH);
  pg.addColorStop(0, plasterCol);
  pg.addColorStop(1, '#d3bc96');
  ctx.fillStyle = pg;
  ctx.fillRect(x - 6, upperY, w + 12, upperH);

  // Timber half-beam framing (authentic Anatolian ahşap hatıl!)
  ctx.strokeStyle = '#573620';
  ctx.lineWidth = 2.6;
  ctx.strokeRect(x - 6, upperY, w + 12, upperH);
  inkLine(ctx, x - 6, upperY + upperH * 0.5, x + w + 6, upperY + upperH * 0.5, 1.8, '#5c3a22');
  inkLine(ctx, x + w * 0.5, upperY, x + w * 0.5, groundY - lowerH, 1.8, '#5c3a22');

  // Carved wooden lattice windows (kafesli pencere)
  const winCount = w > 125 ? 3 : 2;
  for (let i = 0; i < winCount; i++) {
    const wx = x + (w / (winCount + 1)) * (i + 1);
    const wy = upperY + upperH * 0.72;
    drawPointedArch(ctx, wx, wy, 9, 26, '#362216');
    // Warm sunlit shutter & wooden lattice bars
    ctx.strokeStyle = '#8b5e34';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(wx, wy - 24);
    ctx.lineTo(wx, wy);
    ctx.moveTo(wx - 8, wy - 12);
    ctx.lineTo(wx + 8, wy - 12);
    ctx.stroke();
  }

  // Hanging kilim on balcony occasionally
  if (rand() > 0.35) {
    drawAnatolianCarpet(ctx, x + w * 0.12, groundY - lowerH - 4, 22, 30, '#9e2b25', '#d99b38');
  }

  // Terracotta roof
  drawTiledRoof(ctx, x - 6, upperY, w + 12, 34, rand);
}

/**
 * Generates and caches a crisp 1320x680 painterly 13th-century Anatolian Seljuk City Interior street.
 */
export function buildPainterlyCityCanvas(worldW: number, h: number): HTMLCanvasElement {
  const off = document.createElement('canvas');
  off.width = Math.max(1000, Math.round(worldW));
  off.height = Math.max(520, Math.round(h));
  const ctx = off.getContext('2d')!;
  const rand = seededRandom(1299);

  const W = off.width;
  const H = off.height;
  const groundY = Math.round(H * 0.78);

  // 1. WARM SUNLIT GOLDEN SKY (matching scene_oba.jpg!)
  const skyG = ctx.createLinearGradient(0, 0, 0, H * 0.55);
  skyG.addColorStop(0, '#c8d6dc');
  skyG.addColorStop(0.35, '#e8dcc0');
  skyG.addColorStop(0.75, '#f4dfb7');
  skyG.addColorStop(1, '#e8c48d');
  ctx.fillStyle = skyG;
  ctx.fillRect(0, 0, W, H);

  // Painterly sunlit cumulus clouds
  for (let i = 0; i < 8; i++) {
    const cx = (i / 8) * W + 60;
    const cy = H * (0.12 + (i % 3) * 0.065);
    const cg = ctx.createRadialGradient(cx, cy, 8, cx, cy, 78);
    cg.addColorStop(0, 'rgba(255, 250, 232, 0.78)');
    cg.addColorStop(0.55, 'rgba(247, 226, 186, 0.36)');
    cg.addColorStop(1, 'rgba(240, 210, 165, 0)');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.ellipse(cx, cy, 88, 28, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. DISTANT ANATOLIAN HILLS & INNER CITY MOSQUE DOMES / MINARETS
  const hillG = ctx.createLinearGradient(0, groundY - 220, 0, groundY - 90);
  hillG.addColorStop(0, '#c4b8a1');
  hillG.addColorStop(1, '#a99a7f');
  ctx.fillStyle = hillG;
  ctx.beginPath();
  ctx.moveTo(0, groundY - 125);
  ctx.quadraticCurveTo(W * 0.2, groundY - 210, W * 0.42, groundY - 155);
  ctx.quadraticCurveTo(W * 0.68, groundY - 225, W, groundY - 140);
  ctx.lineTo(W, groundY);
  ctx.lineTo(0, groundY);
  ctx.closePath();
  ctx.fill();

  // Distant Seljuk Ulu Camii (Dome + Fluted Brick Minaret) rising behind the street!
  const drawMosque = (mx: number, my: number, sc: number) => {
    ctx.save();
    ctx.fillStyle = '#cdbba0';
    ctx.fillRect(mx - 48 * sc, my - 34 * sc, 96 * sc, 60 * sc);
    // Turquoise-slate Seljuk dome
    const dg = ctx.createRadialGradient(mx - 8 * sc, my - 52 * sc, 4, mx, my - 34 * sc, 36 * sc);
    dg.addColorStop(0, '#6d9196');
    dg.addColorStop(1, '#3b585e');
    ctx.fillStyle = dg;
    ctx.beginPath();
    ctx.arc(mx, my - 34 * sc, 34 * sc, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = 'rgba(54,36,24,0.6)';
    ctx.lineWidth = 1.3;
    ctx.stroke();
    // Minaret
    ctx.fillStyle = '#d4bfa0';
    ctx.fillRect(mx + 46 * sc, my - 118 * sc, 13 * sc, 136 * sc);
    ctx.strokeRect(mx + 46 * sc, my - 118 * sc, 13 * sc, 136 * sc);
    // Balcony (Şerefe)
    ctx.fillStyle = '#b49b76';
    ctx.fillRect(mx + 42 * sc, my - 96 * sc, 21 * sc, 6 * sc);
    // Conical spire
    ctx.fillStyle = '#475569';
    ctx.beginPath();
    ctx.moveTo(mx + 44 * sc, my - 118 * sc);
    ctx.lineTo(mx + 52.5 * sc, my - 142 * sc);
    ctx.lineTo(mx + 61 * sc, my - 118 * sc);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  };
  drawMosque(W * 0.34, groundY - 115, 0.92);
  drawMosque(W * 0.77, groundY - 122, 0.78);

  // Atmospheric golden sunlit mist behind foreground buildings
  const mistG = ctx.createLinearGradient(0, groundY - 210, 0, groundY - 60);
  mistG.addColorStop(0, 'rgba(247, 230, 194, 0.05)');
  mistG.addColorStop(1, 'rgba(247, 230, 194, 0.38)');
  ctx.fillStyle = mistG;
  ctx.fillRect(0, groundY - 210, W, 150);

  // Tall Anatolian Cypress trees tucked between city courtyards
  const drawCypress = (cx: number, baseY: number, ch: number) => {
    const cg = ctx.createLinearGradient(cx - 10, baseY - ch, cx + 10, baseY);
    cg.addColorStop(0, '#4a6b3e');
    cg.addColorStop(1, '#263d22');
    ctx.fillStyle = cg;
    ctx.beginPath();
    ctx.moveTo(cx, baseY - ch);
    ctx.quadraticCurveTo(cx - 14, baseY - ch * 0.32, cx - 8, baseY);
    ctx.lineTo(cx + 8, baseY);
    ctx.quadraticCurveTo(cx + 14, baseY - ch * 0.32, cx, baseY - ch);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(32, 46, 24, 0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
  };
  [0.03, 0.24, 0.40, 0.62, 0.80, 0.97].forEach((r, i) => {
    drawCypress(W * r, groundY - 30, 150 + (i % 2) * 32);
  });

  // 3. CONTINUOUS INNER-CITY ROW OF CUMBA HOUSES & ARCHED COURTYARD WALLS (100% INSIDE THE CITY!)
  drawCumbaHouse(ctx, W * 0.01, groundY, W * 0.19, 175, rand, '#efe0c3');
  drawCumbaHouse(ctx, W * 0.21, groundY, W * 0.18, 154, rand, '#e5d3b2');
  drawCumbaHouse(ctx, W * 0.40, groundY, W * 0.21, 168, rand, '#eedec0');
  drawCumbaHouse(ctx, W * 0.62, groundY, W * 0.16, 158, rand, '#e4d1ae');

  // 4. FIVE FOCAL HAND-INKED CITY LANDMARKS ON THE STREET:

  // (A) x = 0.14 — ÇARŞI & HALI PAZARI
  const bx = W * 0.14;
  // Timber awning poles
  ctx.fillStyle = '#52321c';
  ctx.fillRect(bx - 64, groundY - 96, 6, 96);
  ctx.fillRect(bx + 58, groundY - 96, 6, 96);
  // Draped striped Anatolian bazaar awning
  for (let s = 0; s < 6; s++) {
    ctx.fillStyle = s % 2 === 0 ? '#9e2b25' : '#efe1c2';
    ctx.beginPath();
    ctx.moveTo(bx - 70 + s * 23.5, groundY - 94);
    ctx.lineTo(bx - 62 + s * 23.5, groundY - 114);
    ctx.lineTo(bx - 38.5 + s * 23.5, groundY - 114);
    ctx.lineTo(bx - 46.5 + s * 23.5, groundY - 94);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(54,32,18,0.65)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  // Hanging Anatolian carpets & spice stall
  drawAnatolianCarpet(ctx, bx - 56, groundY - 84, 30, 52, '#8c2320', '#e0a93b');
  drawAnatolianCarpet(ctx, bx + 26, groundY - 84, 28, 48, '#1e4a52', '#d97736');
  // Wooden spice counter & heaped spice mounds
  ctx.fillStyle = '#6e4526';
  ctx.fillRect(bx - 22, groundY - 34, 46, 32);
  ctx.strokeStyle = '#3d2412';
  ctx.strokeRect(bx - 22, groundY - 34, 46, 32);
  ['#c83226', '#e69f24', '#3f7a38'].forEach((col, i) => {
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.arc(bx - 12 + i * 13, groundY - 34, 7, Math.PI, 0);
    ctx.fill();
  });

  // (B) x = 0.34 — ŞADIRVAN MEYDANI (Carved Octagonal Marble Fountain)
  const fx = W * 0.34;
  // Stone base steps
  drawStoneMasonry(ctx, fx - 44, groundY - 12, 88, 12, ['#d6c5a7', '#c4b190'], rand, 6);
  drawStoneMasonry(ctx, fx - 34, groundY - 38, 68, 28, ['#e5d9c3', '#d4c3a4'], rand, 9);
  ctx.strokeStyle = 'rgba(56,36,22,0.75)';
  ctx.strokeRect(fx - 34, groundY - 38, 68, 28);
  // Sparkling basin top
  ctx.fillStyle = '#5ba8bd';
  ctx.fillRect(fx - 31, groundY - 40, 62, 5);
  // Center marble column & carved wooden canopy roof
  ctx.fillStyle = '#dfd1b8';
  ctx.fillRect(fx - 6, groundY - 68, 12, 30);
  ctx.fillStyle = '#52321c';
  ctx.fillRect(fx - 30, groundY - 102, 5, 64);
  ctx.fillRect(fx + 25, groundY - 102, 5, 64);
  const domeG = ctx.createLinearGradient(fx, groundY - 128, fx, groundY - 98);
  domeG.addColorStop(0, '#3a6b6e');
  domeG.addColorStop(1, '#234447');
  ctx.fillStyle = domeG;
  ctx.beginPath();
  ctx.moveTo(fx - 44, groundY - 98);
  ctx.quadraticCurveTo(fx, groundY - 134, fx + 44, groundY - 98);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = 'rgba(42,26,16,0.8)';
  ctx.lineWidth = 1.6;
  ctx.stroke();

  // (C) x = 0.54 — SELÇUKLU KERVAN HANI (Monumental Carved Honey-Sandstone Taçkapı Portal!)
  const hx = W * 0.54;
  drawStoneMasonry(ctx, hx - 66, groundY - 156, 132, 156, ['#dfd0b2', '#cfb994', '#bfa57c'], rand, 12);
  ctx.strokeStyle = 'rgba(54,34,20,0.82)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(hx - 66, groundY - 156, 132, 156);
  // Ornate carved Seljuk cornice & geometric frame
  ctx.fillStyle = '#b99f77';
  ctx.fillRect(hx - 70, groundY - 164, 140, 11);
  ctx.strokeRect(hx - 70, groundY - 164, 140, 11);
  ctx.strokeStyle = '#735130';
  ctx.lineWidth = 2.5;
  ctx.strokeRect(hx - 46, groundY - 142, 92, 140);
  ctx.strokeStyle = '#9c784c';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(hx - 40, groundY - 136, 80, 134);
  // Warm sunlit/lantern-lit pointed archway entrance
  const innGrad = ctx.createRadialGradient(hx, groundY - 38, 4, hx, groundY - 42, 54);
  innGrad.addColorStop(0, '#f8be56');
  innGrad.addColorStop(0.45, '#8c441c');
  innGrad.addColorStop(1, '#2a180f');
  drawPointedArch(ctx, hx, groundY, 27, 92, innGrad);
  // Timber sign hanging beside Han
  ctx.fillStyle = '#5c381f';
  ctx.fillRect(hx + 48, groundY - 82, 24, 16);
  ctx.strokeStyle = '#f5d08a';
  ctx.strokeRect(hx + 48, groundY - 82, 24, 16);

  // (D) x = 0.72 — USTA DEMİRCİ OCAĞI (Built into the City Arcade!)
  const sx = W * 0.72;
  // Open timber forge shed
  ctx.fillStyle = '#4e311d';
  ctx.fillRect(sx - 54, groundY - 96, 6, 96);
  ctx.fillRect(sx + 48, groundY - 96, 6, 96);
  drawTiledRoof(ctx, sx - 54, groundY - 92, 108, 22, rand);
  // Stone chimney & brick hearth
  drawStoneMasonry(ctx, sx + 10, groundY - 122, 34, 122, ['#94887a', '#7c7164', '#655c52'], rand, 9);
  ctx.strokeStyle = 'rgba(42,26,16,0.8)';
  ctx.strokeRect(sx + 10, groundY - 122, 34, 122);
  // Glowing red-gold forge fire mouth
  const hearthG = ctx.createRadialGradient(sx + 27, groundY - 32, 2, sx + 27, groundY - 32, 20);
  hearthG.addColorStop(0, '#fff7c2');
  hearthG.addColorStop(0.5, '#f97316');
  hearthG.addColorStop(1, '#451206');
  drawPointedArch(ctx, sx + 27, groundY - 22, 11, 22, hearthG);
  // Stump + Iron Anvil + Weapon Rack
  ctx.fillStyle = '#5c3b22';
  ctx.fillRect(sx - 24, groundY - 18, 18, 18);
  ctx.fillStyle = '#334155';
  ctx.fillRect(sx - 30, groundY - 26, 28, 9);
  ctx.strokeStyle = '#1e293b';
  ctx.strokeRect(sx - 30, groundY - 26, 28, 9);
  // Weapon rack with steel blades
  ctx.strokeStyle = '#4e311d';
  ctx.lineWidth = 2.4;
  ctx.strokeRect(sx - 48, groundY - 46, 18, 44);
  ctx.strokeStyle = '#cbd5e1';
  ctx.lineWidth = 2;
  for (let b = 0; b < 3; b++) {
    ctx.beginPath();
    ctx.moveTo(sx - 44 + b * 5, groundY - 44);
    ctx.lineTo(sx - 44 + b * 5, groundY - 12);
    ctx.stroke();
  }

  // (E) x = 0.89 — BEY KONAĞI & DİVAN (Grand Two-Story Seljuk Stone Residence!)
  const lx = W * 0.89;
  drawStoneMasonry(ctx, lx - 86, groundY - 188, 172, 188, ['#e6d7bb', '#d5c29f', '#c2ab83'], rand, 12);
  ctx.strokeStyle = 'rgba(54,34,20,0.85)';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(lx - 86, groundY - 188, 172, 188);
  // Crenellated cornice + tiled roof crest
  drawTiledRoof(ctx, lx - 84, groundY - 188, 168, 32, rand);
  // Triple arched upper Divan loggia
  [-42, 0, 42].forEach((off) => {
    drawPointedArch(ctx, lx + off, groundY - 106, 14, 42, '#3a2417');
  });
  // Carved stone balcony balustrade
  ctx.fillStyle = '#d4c19e';
  ctx.fillRect(lx - 68, groundY - 106, 136, 12);
  ctx.strokeStyle = 'rgba(56,36,22,0.75)';
  ctx.strokeRect(lx - 68, groundY - 106, 136, 12);
  // Grand arched Bey Konak entrance
  const doorG = ctx.createLinearGradient(lx, groundY - 80, lx, groundY);
  doorG.addColorStop(0, '#4a2b18');
  doorG.addColorStop(1, '#24140a');
  drawPointedArch(ctx, lx, groundY, 26, 78, doorG);
  // Double studded oak doors
  inkLine(ctx, lx, groundY - 76, lx, groundY, 2, '#1c1008');

  // 5. FOREGROUND SUNLIT COBBLESTONE STREET (Perspective Stone Slabs + Diagonal Cast Shadows!)
  const streetG = ctx.createLinearGradient(0, groundY, 0, H);
  streetG.addColorStop(0, '#c2aa84');
  streetG.addColorStop(0.32, '#a9916d');
  streetG.addColorStop(1, '#6e5a41');
  ctx.fillStyle = streetG;
  ctx.fillRect(0, groundY, W, H - groundY);

  // Soft building shadow along the wall curb
  const curbG = ctx.createLinearGradient(0, groundY, 0, groundY + 24);
  curbG.addColorStop(0, 'rgba(52, 34, 20, 0.42)');
  curbG.addColorStop(1, 'rgba(52, 34, 20, 0)');
  ctx.fillStyle = curbG;
  ctx.fillRect(0, groundY, W, 24);

  // Hand-inked flagstone/cobblestone paving rows
  for (let row = 0; row < 7; row++) {
    const ry = groundY + 4 + row * ((H - groundY) / 7);
    const slabH = 7 + row * 1.4;
    let rx = -(row % 2) * 16;
    while (rx < W) {
      const slabW = 24 + Math.floor(rand() * 18) + row * 3;
      ctx.fillStyle = rand() > 0.5 ? 'rgba(245, 232, 206, 0.16)' : 'rgba(65, 46, 30, 0.14)';
      ctx.beginPath();
      ctx.roundRect(rx + 1, ry, slabW - 2, slabH - 2, 3);
      ctx.fill();
      ctx.strokeStyle = 'rgba(62, 42, 26, 0.24)';
      ctx.lineWidth = 0.85;
      ctx.stroke();
      rx += slabW;
    }
  }

  // 6. PAINTERLY PAPER GRAIN & WARM GOLDEN SUNLIGHT OVERLAY (Unifies with scene_oba.jpg!)
  const sunShaft = ctx.createLinearGradient(0, 0, W * 0.55, H);
  sunShaft.addColorStop(0, 'rgba(255, 242, 200, 0.16)');
  sunShaft.addColorStop(0.5, 'rgba(255, 224, 160, 0.05)');
  sunShaft.addColorStop(1, 'rgba(60, 38, 22, 0.12)');
  ctx.fillStyle = sunShaft;
  ctx.fillRect(0, 0, W, H);

  // Subtle fine paper/canvas grain speckles
  for (let i = 0; i < 1800; i++) {
    const gx = rand() * W;
    const gy = rand() * H;
    ctx.fillStyle = rand() > 0.5 ? 'rgba(255,248,230,0.06)' : 'rgba(55,36,20,0.05)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  return off;
}
