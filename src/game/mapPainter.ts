import { CHINESE_NUMERALS, STAGES } from '../data/stages';

// Authentic ~1:4.3 vertical hanging scroll dimensions
export const SCROLL_W = 540;
export const SCROLL_H = 2360;

// Strictly fixed central vertical axis X (zero diagonal or zig-zag!)
export const AXIS_X = SCROLL_W * 0.5;

// Bottom node (Stage 1: inside golden concentric rings) -> Top node (Stage 9: crown of 18-tier pagoda)
export const NODE_BOTTOM_Y = Math.round(SCROLL_H * 0.728);
export const NODE_TOP_Y = Math.round(SCROLL_H * 0.214);

/**
 * Returns the exact vertical Y coordinate for stage `stageId` (1..9).
 * All 9 nodes are strictly equidistant along the single central vertical axis X = AXIS_X.
 */
export function getNodeY(stageId: number): number {
  const idx = Math.max(0, Math.min(8, stageId - 1));
  return NODE_BOTTOM_Y - (idx / 8) * (NODE_BOTTOM_Y - NODE_TOP_Y);
}

/** Deterministic pseudo-random helper so procedural scroll details stay stable. */
function mulberry32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Renders the complete built-in procedural hand-painted antique scroll 《三界九天圖》
 * onto an offscreen canvas (used as fallback when CUSTOM_MAP_URL is empty/unavailable,
 * or when the player toggles to the hand-painted ink edition).
 */
export function createProceduralScrollCanvas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = SCROLL_W;
  canvas.height = SCROLL_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const rand = mulberry32(168903);
  const cx = AXIS_X;

  // 1. Aged rice-paper base gradient (#DFC9A1 -> #C6AA7E)
  const bgGrad = ctx.createLinearGradient(0, 0, 0, SCROLL_H);
  bgGrad.addColorStop(0, '#c8ae82');
  bgGrad.addColorStop(0.14, '#dbc59d');
  bgGrad.addColorStop(0.42, '#dfc9a1');
  bgGrad.addColorStop(0.7, '#d3ba8f');
  bgGrad.addColorStop(0.9, '#c6aa7e');
  bgGrad.addColorStop(1, '#b6996d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, SCROLL_W, SCROLL_H);

  // Subtle horizontal silk crease aging & side darkening
  const edgeGrad = ctx.createLinearGradient(0, 0, SCROLL_W, 0);
  edgeGrad.addColorStop(0, 'rgba(74, 54, 32, 0.28)');
  edgeGrad.addColorStop(0.08, 'rgba(74, 54, 32, 0.04)');
  edgeGrad.addColorStop(0.5, 'rgba(255, 245, 220, 0.05)');
  edgeGrad.addColorStop(0.92, 'rgba(74, 54, 32, 0.04)');
  edgeGrad.addColorStop(1, 'rgba(74, 54, 32, 0.28)');
  ctx.fillStyle = edgeGrad;
  ctx.fillRect(0, 0, SCROLL_W, SCROLL_H);

  // Foxing blotches & water-stain wash
  for (let i = 0; i < 65; i++) {
    const bx = rand() * SCROLL_W;
    const by = rand() * SCROLL_H;
    const br = 24 + rand() * 88;
    const g = ctx.createRadialGradient(bx, by, 2, bx, by, br);
    const tone = rand() > 0.45 ? '116, 89, 54' : '82, 66, 46';
    g.addColorStop(0, `rgba(${tone}, ${0.03 + rand() * 0.055})`);
    g.addColorStop(1, `rgba(${tone}, 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(bx, by, br, 0, Math.PI * 2);
    ctx.fill();
  }

  // Fine horizontal paper fibers
  ctx.lineWidth = 0.7;
  for (let i = 0; i < 950; i++) {
    const fx = rand() * SCROLL_W;
    const fy = rand() * SCROLL_H;
    const fl = 8 + rand() * 34;
    ctx.strokeStyle =
      rand() > 0.5
        ? `rgba(255, 244, 218, ${0.05 + rand() * 0.08})`
        : `rgba(74, 58, 38, ${0.04 + rand() * 0.07})`;
    ctx.beginPath();
    ctx.moveTo(fx, fy);
    ctx.lineTo(fx + fl, fy + (rand() - 0.5) * 2.5);
    ctx.stroke();
  }

  // Faint horizontal antique scroll mounting fold lines
  ctx.strokeStyle = 'rgba(72, 54, 34, 0.14)';
  ctx.lineWidth = 1;
  for (let y = 180; y < SCROLL_H; y += 210) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(SCROLL_W, y);
    ctx.stroke();
  }

  // 2. Bottom underworld chambers & mountain gate (y: 0.79 -> 1.0)
  const gateTop = SCROLL_H * 0.795;

  // Dark ink waves at very bottom
  ctx.fillStyle = '#3f3d39';
  ctx.beginPath();
  ctx.moveTo(0, SCROLL_H * 0.962);
  for (let x = 0; x <= SCROLL_W; x += 27) {
    ctx.quadraticCurveTo(
      x + 13.5,
      SCROLL_H * 0.952 + (x % 54 === 0 ? -4 : 5),
      x + 27,
      SCROLL_H * 0.962,
    );
  }
  ctx.lineTo(SCROLL_W, SCROLL_H);
  ctx.lineTo(0, SCROLL_H);
  ctx.closePath();
  ctx.fill();

  // Subterranean courtyard grid with small tiled roof gates
  const gridTop = SCROLL_H * 0.892;
  const gridBottom = SCROLL_H * 0.958;
  ctx.fillStyle = 'rgba(222, 206, 173, 0.72)';
  ctx.fillRect(10, gridTop, SCROLL_W - 20, gridBottom - gridTop);
  ctx.strokeStyle = '#3a342c';
  ctx.lineWidth = 1.2;
  for (let row = 0; row <= 2; row++) {
    const ry = gridTop + ((gridBottom - gridTop) / 2) * row;
    ctx.beginPath();
    ctx.moveTo(10, ry);
    ctx.lineTo(SCROLL_W - 10, ry);
    ctx.stroke();
  }
  const cols = 5;
  for (let c = 0; c <= cols; c++) {
    const rx = 10 + ((SCROLL_W - 20) / cols) * c;
    ctx.beginPath();
    ctx.moveTo(rx, gridTop);
    ctx.lineTo(rx, gridBottom);
    ctx.stroke();
    if (c < cols) {
      for (let r = 0; r < 2; r++) {
        const cellX = rx + (SCROLL_W - 20) / cols / 2;
        const cellY = gridTop + r * ((gridBottom - gridTop) / 2) + 28;
        drawMiniRoof(ctx, cellX, cellY, 72, 13, '#3c3a35', '#c8a34c');
      }
    }
  }

  // Yellow-ochre forecourt & heavy ink city wall with vermilion mountain gate
  ctx.fillStyle = '#c5ad63';
  ctx.fillRect(0, SCROLL_H * 0.858, SCROLL_W, SCROLL_H * 0.034);
  ctx.fillStyle = '#474642';
  ctx.fillRect(0, SCROLL_H * 0.822, SCROLL_W, SCROLL_H * 0.044);

  // Vermilion double gate doors (山門)
  const doorW = 86;
  const doorH = 74;
  const doorY = SCROLL_H * 0.852;
  ctx.fillStyle = '#c7a455';
  ctx.beginPath();
  ctx.moveTo(cx - 60, doorY);
  ctx.lineTo(cx, doorY - 38);
  ctx.lineTo(cx + 60, doorY);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#25211c';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = '#a83226';
  ctx.fillRect(cx - doorW / 2, doorY, doorW, doorH);
  ctx.strokeStyle = '#231d18';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - doorW / 2, doorY, doorW, doorH);
  ctx.beginPath();
  ctx.moveTo(cx, doorY);
  ctx.lineTo(cx, doorY + doorH);
  ctx.stroke();
  // Golden gate studs
  ctx.fillStyle = '#2b2019';
  for (let r = 0; r < 5; r++) {
    for (let c = 0; c < 4; c++) {
      ctx.beginPath();
      ctx.arc(cx - 32 + c * 9, doorY + 12 + r * 12, 1.5, 0, Math.PI * 2);
      ctx.arc(cx + 8 + c * 9, doorY + 12 + r * 12, 1.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Diagonal flanking courtyard walls & vermilion side corridors
  ctx.fillStyle = '#b4482d';
  ctx.beginPath();
  ctx.moveTo(74, gateTop - 22);
  ctx.lineTo(148, gateTop + 18);
  ctx.lineTo(148, gateTop + 72);
  ctx.lineTo(74, gateTop + 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(SCROLL_W - 74, gateTop - 22);
  ctx.lineTo(SCROLL_W - 148, gateTop + 18);
  ctx.lineTo(SCROLL_W - 148, gateTop + 72);
  ctx.lineTo(SCROLL_W - 74, gateTop + 42);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Mountain gate roof hall above text block
  drawPagodaRoof(ctx, cx, SCROLL_H * 0.822, 198, 28, '#2f2d29', '#a83226', '#dfc06e');

  // 3. Concentric golden water wave rings (七金山 / 香水海) centered around Stage 1!
  const seaY = NODE_BOTTOM_Y;
  ctx.save();
  // Outer dark-ink circular mountain sea
  ctx.fillStyle = '#53514b';
  ctx.strokeStyle = '#24201b';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.ellipse(cx, seaY + 8, 248, 128, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // 7 concentric golden wave rings
  for (let ring = 7; ring >= 1; ring--) {
    const rx = 54 + ring * 22;
    const ry = 26 + ring * 10.6;
    ctx.fillStyle = ring % 2 === 1 ? '#cbb263' : '#53524c';
    ctx.beginPath();
    ctx.ellipse(cx, seaY + 2, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(30, 27, 24, 0.55)';
    ctx.lineWidth = 1.1;
    ctx.stroke();
  }
  ctx.restore();

  // Four cardinal continent vermilion plaques around the sea
  drawSmallPlaque(ctx, cx - 220, seaY + 4, 22, 38, '西');
  drawSmallPlaque(ctx, cx + 220, seaY + 4, 22, 38, '東');
  drawSmallPlaque(ctx, cx, seaY + 112, 22, 34, '南');

  // 4. Inverted dark-ink Mount Sumeru (須彌山) & mid-tier mountain ring wall
  const sumeruBaseY = seaY - 12;
  const sumeruMidY = SCROLL_H * 0.625;
  ctx.save();
  const rockGrad = ctx.createLinearGradient(cx - 110, sumeruMidY, cx + 110, sumeruBaseY);
  rockGrad.addColorStop(0, '#302d28');
  rockGrad.addColorStop(0.5, '#4b463e');
  rockGrad.addColorStop(1, '#26231e');
  ctx.fillStyle = rockGrad;
  ctx.beginPath();
  ctx.moveTo(cx - 72, sumeruBaseY);
  ctx.bezierCurveTo(cx - 88, sumeruBaseY - 75, cx - 122, sumeruMidY + 55, cx - 128, sumeruMidY);
  ctx.lineTo(cx + 128, sumeruMidY);
  ctx.bezierCurveTo(cx + 122, sumeruMidY + 55, cx + 88, sumeruBaseY - 75, cx + 72, sumeruBaseY);
  ctx.closePath();
  ctx.fill();

  // Ink brushstroke rock texture strokes on Mount Sumeru
  ctx.strokeStyle = 'rgba(20, 18, 15, 0.62)';
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 42; i++) {
    const t = rand();
    const ry = sumeruMidY + t * (sumeruBaseY - sumeruMidY);
    const halfW = 122 - t * 48;
    const side = rand() > 0.5 ? 1 : -1;
    const rx = cx + side * (halfW * (0.55 + rand() * 0.45));
    ctx.beginPath();
    ctx.moveTo(rx, ry);
    ctx.lineTo(rx - side * (12 + rand() * 18), ry + 14 + rand() * 16);
    ctx.stroke();
  }
  ctx.restore();

  // Sun (日宮) & Moon (月宮) orbs flanking Mount Sumeru
  // Moon (left)
  ctx.fillStyle = '#d8cfa6';
  ctx.strokeStyle = '#3a342a';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx - 165, SCROLL_H * 0.665, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawSmallPlaque(ctx, cx - 196, SCROLL_H * 0.642, 18, 42, '月宮');

  // Sun (right)
  ctx.fillStyle = '#c4512d';
  ctx.beginPath();
  ctx.arc(cx + 165, SCROLL_H * 0.665, 22, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  drawSmallPlaque(ctx, cx + 196, SCROLL_H * 0.642, 18, 42, '日宮');

  // 4 tiered Sumeru waist palaces
  for (let i = 0; i < 4; i++) {
    const py = sumeruBaseY - 34 - i * 44;
    const pw = 132 + i * 6;
    drawPagodaRoof(ctx, cx, py, pw, 22, '#2d2b28', '#b5492b', '#dbb559');
  }

  // Sweeping embracing ring-mountain wall (鐵圍／持雙山) around Sumeru summit
  ctx.save();
  ctx.fillStyle = 'rgba(222, 204, 168, 0.85)';
  ctx.strokeStyle = '#332f29';
  ctx.lineWidth = 22;
  ctx.beginPath();
  ctx.ellipse(cx, SCROLL_H * 0.562, 224, 118, 0, 0.14 * Math.PI, 0.86 * Math.PI);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx - 134, SCROLL_H * 0.562, 104, Math.PI * 0.55, Math.PI * 1.28);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(cx + 134, SCROLL_H * 0.562, 104, -Math.PI * 0.28, Math.PI * 0.45);
  ctx.stroke();

  // Inner ink crag details along outer rim
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 2;
  for (let a = 0; a < 18; a++) {
    const ang = -0.3 + a * 0.21;
    const lx = cx - 220 + Math.cos(ang) * 18;
    const ly = SCROLL_H * 0.52 + a * 11;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx + 16, ly + 8);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(SCROLL_W - lx, ly);
    ctx.lineTo(SCROLL_W - lx - 16, ly + 8);
    ctx.stroke();
  }
  ctx.restore();

  // Flanking peak crags inside upper ring wall
  drawInkPeak(ctx, cx - 148, SCROLL_H * 0.515, 76, 98);
  drawInkPeak(ctx, cx + 148, SCROLL_H * 0.515, 76, 98);
  drawSmallPlaque(ctx, cx - 148, SCROLL_H * 0.51, 20, 44, '善見');
  drawSmallPlaque(ctx, cx + 148, SCROLL_H * 0.51, 20, 44, '星宿');

  // Grand central Sumeru summit halls (帝釋宮)
  drawPagodaRoof(ctx, cx - 102, SCROLL_H * 0.578, 84, 24, '#36332e', '#b74d2e', '#d6b25b');
  drawPagodaRoof(ctx, cx + 102, SCROLL_H * 0.578, 84, 24, '#36332e', '#b74d2e', '#d6b25b');
  drawPagodaRoof(ctx, cx, SCROLL_H * 0.592, 220, 32, '#282622', '#b33d29', '#e5be5c');
  drawSmallPlaque(ctx, cx, SCROLL_H * 0.608, 22, 42, '帝釋宮');

  drawPagodaRoof(ctx, cx, SCROLL_H * 0.542, 194, 28, '#2b2824', '#ae3b28', '#e3ba56');

  // 5. Central 18-Tier Pagoda Tower rising strictly straight up along AXIS_X!
  const towerBottomY = SCROLL_H * 0.512;
  const towerTopY = SCROLL_H * 0.232;
  const tiers = 16;
  for (let i = 0; i < tiers; i++) {
    const t = i / (tiers - 1);
    const ty = towerBottomY - t * (towerBottomY - towerTopY);
    const tw = 172 - t * 64;
    const th = 22 - t * 4;

    // Floating auspicious vermilion-ochre clouds on alternating sides
    if (i % 2 === 0) {
      drawScrollCloud(ctx, cx - tw * 0.5 - 22, ty + 4, -1);
      drawScrollCloud(ctx, cx + tw * 0.5 + 22, ty - 2, 1);
    }

    // Side pavilion on right at upper third (matching original antique scroll!)
    if (i === 11) {
      drawPagodaRoof(ctx, cx + 116, ty + 4, 108, 20, '#312e2a', '#a83827', '#dbb456');
      drawSmallPlaque(ctx, cx + 116, ty - 14, 18, 34, '大梵');
    }

    drawPagodaRoof(ctx, cx, ty, tw, th, '#2c2925', '#b1442a', '#dfb859');
  }

  // 6. Top plaque 「色界十八天」 (at Stage 9 crown!)
  const crownY = NODE_TOP_Y - 12;
  ctx.fillStyle = '#c4a75c';
  ctx.fillRect(cx - 48, crownY - 26, 96, 48);
  ctx.fillStyle = '#a83226';
  ctx.fillRect(cx - 42, crownY - 20, 84, 36);
  ctx.strokeStyle = '#241f1a';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 48, crownY - 26, 96, 48);
  drawVerticalText(ctx, '色界', cx + 14, crownY - 13, 14, '#1e1610', true);
  drawVerticalText(ctx, '十八天', cx - 14, crownY - 16, 11, '#1e1610', true);

  // 7. Four Formless Heavens (無色界有四天) vertical central column
  const colBottom = crownY - 26;
  const colTop = SCROLL_H * 0.118;
  const formlessNames = ['空無邊天', '識無邊天', '無所有天', '非想非非'];
  const segH = (colBottom - colTop) / 4;
  for (let i = 0; i < 4; i++) {
    const sy = colBottom - (i + 1) * segH;
    ctx.fillStyle = i % 2 === 0 ? '#c36b43' : '#b24b31';
    ctx.fillRect(cx - 16, sy, 32, segH);
    ctx.strokeStyle = '#2b221b';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(cx - 16, sy, 32, segH);
    drawVerticalText(ctx, formlessNames[i], cx, sy + 7, 10, '#221810', false);
  }

  // Flanking gold-ochre pillars
  drawVerticalPlaqueBox(ctx, cx - 76, colTop + 26, 26, 110, '壽八萬大劫');
  drawVerticalPlaqueBox(ctx, cx + 76, colTop + 26, 26, 110, '六萬四千劫');

  // 「無色界 / 有四天」 plaque box
  ctx.fillStyle = '#d3b978';
  ctx.fillRect(cx - 48, SCROLL_H * 0.088, 96, 62);
  ctx.strokeStyle = '#2a221b';
  ctx.lineWidth = 2;
  ctx.strokeRect(cx - 48, SCROLL_H * 0.088, 96, 62);
  ctx.beginPath();
  ctx.moveTo(cx, SCROLL_H * 0.088);
  ctx.lineTo(cx, SCROLL_H * 0.088 + 62);
  ctx.stroke();
  drawVerticalText(ctx, '無色界', cx + 24, SCROLL_H * 0.095, 16, '#231b15', true);
  drawVerticalText(ctx, '有四天', cx - 24, SCROLL_H * 0.095, 16, '#231b15', true);

  // 8. Grand Top Gabled Plaque 「三界九地之圖」
  const topBoxY = SCROLL_H * 0.036;
  // Vermilion ornamental cloud wings flanking gable
  ctx.fillStyle = '#ba4a2f';
  ctx.strokeStyle = '#2a2018';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(cx - 56, topBoxY + 12);
  ctx.bezierCurveTo(cx - 102, topBoxY - 8, cx - 106, topBoxY + 42, cx - 72, topBoxY + 58);
  ctx.bezierCurveTo(cx - 108, topBoxY + 72, cx - 96, topBoxY + 106, cx - 56, topBoxY + 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + 56, topBoxY + 12);
  ctx.bezierCurveTo(cx + 102, topBoxY - 8, cx + 106, topBoxY + 42, cx + 72, topBoxY + 58);
  ctx.bezierCurveTo(cx + 108, topBoxY + 72, cx + 96, topBoxY + 106, cx + 56, topBoxY + 96);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Gable roof triangle
  ctx.fillStyle = '#cfad64';
  ctx.beginPath();
  ctx.moveTo(cx - 62, topBoxY + 18);
  ctx.lineTo(cx, topBoxY - 48);
  ctx.lineTo(cx + 62, topBoxY + 18);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#dbc497';
  ctx.beginPath();
  ctx.moveTo(cx - 46, topBoxY + 14);
  ctx.lineTo(cx, topBoxY - 34);
  ctx.lineTo(cx + 46, topBoxY + 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Plaque body
  ctx.fillStyle = '#d6ba7b';
  ctx.fillRect(cx - 54, topBoxY + 18, 108, 86);
  ctx.strokeRect(cx - 54, topBoxY + 18, 108, 86);
  ctx.fillStyle = '#b1442c';
  ctx.fillRect(cx - 44, topBoxY + 26, 88, 70);
  ctx.strokeRect(cx - 44, topBoxY + 26, 88, 70);

  drawVerticalText(ctx, '三界九', cx + 18, topBoxY + 33, 18, '#1e1610', true);
  drawVerticalText(ctx, '地之圖', cx - 18, topBoxY + 33, 18, '#1e1610', true);

  // 9. Authentic classical vertical calligraphy inscriptions flanking the scroll
  const leftCols = [
    { x: 46, y: 120, text: '修道斷俱生煩惱有十' },
    { x: 96, y: 265, text: '欲界有四色界有三無色界' },
    { x: 54, y: 560, text: '諸天妙高層疊直上九霄' },
    { x: 108, y: 690, text: '清淨劍意斬除三界妖氛' },
    { x: 52, y: 940, text: '俱舍頌曰妙高山高八萬由旬' },
    { x: 98, y: 1010, text: '七重金山環繞香水大海' },
    { x: 48, y: 1520, text: '月宮清輝照徹幽冥渡口' },
  ];
  const rightCols = [
    { x: SCROLL_W - 46, y: 130, text: '無色界四天超然物外' },
    { x: SCROLL_W - 96, y: 270, text: '色界十八天層樓聳翠' },
    { x: SCROLL_W - 52, y: 550, text: '御劍凌虛步步登臨仙闕' },
    { x: SCROLL_W - 104, y: 740, text: '四禪諸天金光普照十方' },
    { x: SCROLL_W - 52, y: 920, text: '妙高山王周匝四洲日月迴環' },
    { x: SCROLL_W - 98, y: 1030, text: '南天門巍峨鎮守九重天階' },
    { x: SCROLL_W - 48, y: 1510, text: '日宮曜靈破盡萬妖迷障' },
  ];
  leftCols.forEach((c) => drawVerticalText(ctx, c.text, c.x, c.y, 13, 'rgba(34, 28, 22, 0.74)', false));
  rightCols.forEach((c) => drawVerticalText(ctx, c.text, c.x, c.y, 13, 'rgba(34, 28, 22, 0.74)', false));

  // Vintage collector vermilion seals
  drawCollectorSeal(ctx, 140, 875, 22, '九天');
  drawCollectorSeal(ctx, 412, 1085, 20, '古卷');
  drawCollectorSeal(ctx, 136, 1280, 19, '劍心');

  // Subtle framed inner hairline border
  ctx.strokeStyle = 'rgba(56, 44, 30, 0.42)';
  ctx.lineWidth = 2;
  ctx.strokeRect(6, 6, SCROLL_W - 12, SCROLL_H - 12);

  return canvas;
}

function drawPagodaRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  h: number,
  roofColor: string,
  wallColor: string,
  goldColor: string,
) {
  const hw = w * 0.5;
  // Supporting wall/columns under eaves
  ctx.fillStyle = wallColor;
  ctx.fillRect(cx - hw * 0.58, y + h * 0.35, w * 0.58, h * 0.92);
  ctx.strokeStyle = '#231d17';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx - hw * 0.58, y + h * 0.35, w * 0.58, h * 0.92);

  // Gold horizontal beam & vertical pillar stripes
  ctx.fillStyle = goldColor;
  ctx.fillRect(cx - hw * 0.58, y + h * 0.35, w * 0.58, 3);
  ctx.fillStyle = '#231d17';
  ctx.fillRect(cx - hw * 0.2, y + h * 0.5, w * 0.2, h * 0.75);

  // Curved upturned traditional ink roof
  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.62, y - h * 0.25);
  ctx.lineTo(cx + hw * 0.62, y - h * 0.25);
  ctx.quadraticCurveTo(cx + hw * 0.85, y + h * 0.25, cx + hw, y + h * 0.32);
  ctx.quadraticCurveTo(cx + hw * 0.82, y + h * 0.5, cx + hw * 0.66, y + h * 0.45);
  ctx.lineTo(cx - hw * 0.66, y + h * 0.45);
  ctx.quadraticCurveTo(cx - hw * 0.82, y + h * 0.5, cx - hw, y + h * 0.32);
  ctx.quadraticCurveTo(cx - hw * 0.85, y + h * 0.25, cx - hw * 0.62, y - h * 0.25);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#181512';
  ctx.lineWidth = 1.1;
  ctx.stroke();

  // Subtle tile ridge highlight
  ctx.strokeStyle = 'rgba(223, 201, 161, 0.25)';
  ctx.beginPath();
  ctx.moveTo(cx - hw * 0.58, y - h * 0.14);
  ctx.lineTo(cx + hw * 0.58, y - h * 0.14);
  ctx.stroke();
}

function drawMiniRoof(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  h: number,
  roofColor: string,
  trimColor: string,
) {
  ctx.fillStyle = roofColor;
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.42, y - h * 0.5);
  ctx.lineTo(cx + w * 0.42, y - h * 0.5);
  ctx.lineTo(cx + w * 0.54, y + h * 0.45);
  ctx.lineTo(cx - w * 0.54, y + h * 0.45);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = trimColor;
  ctx.fillRect(cx - w * 0.38, y + h * 0.45, w * 0.76, 6);
}

function drawScrollCloud(ctx: CanvasRenderingContext2D, x: number, y: number, dir: 1 | -1) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir, 1);
  ctx.fillStyle = 'rgba(186, 126, 74, 0.58)';
  ctx.strokeStyle = 'rgba(62, 42, 26, 0.52)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(-14, 4);
  ctx.bezierCurveTo(-12, -8, 2, -10, 6, -2);
  ctx.bezierCurveTo(16, -6, 26, 2, 18, 8);
  ctx.bezierCurveTo(8, 12, -8, 10, -14, 4);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function drawInkPeak(ctx: CanvasRenderingContext2D, cx: number, baseY: number, w: number, h: number) {
  ctx.fillStyle = '#38342e';
  ctx.beginPath();
  ctx.moveTo(cx - w * 0.5, baseY + h * 0.4);
  ctx.quadraticCurveTo(cx - w * 0.3, baseY - h * 0.35, cx, baseY - h * 0.6);
  ctx.quadraticCurveTo(cx + w * 0.3, baseY - h * 0.35, cx + w * 0.5, baseY + h * 0.4);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 1.4;
  ctx.stroke();
}

function drawSmallPlaque(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  w: number,
  h: number,
  text: string,
) {
  ctx.fillStyle = '#b4452b';
  ctx.fillRect(cx - w / 2, cy - h / 2, w, h);
  ctx.strokeStyle = '#241d16';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(cx - w / 2, cy - h / 2, w, h);
  drawVerticalText(ctx, text, cx, cy - h / 2 + 6, Math.min(11, w - 5), '#f2dec0', true);
}

function drawVerticalPlaqueBox(
  ctx: CanvasRenderingContext2D,
  cx: number,
  y: number,
  w: number,
  h: number,
  text: string,
) {
  ctx.fillStyle = '#cba85c';
  ctx.fillRect(cx - w / 2, y, w, h);
  ctx.strokeStyle = '#2d2319';
  ctx.lineWidth = 1.4;
  ctx.strokeRect(cx - w / 2, y, w, h);
  drawVerticalText(ctx, text, cx, y + 12, 12, '#241c14', false);
}

function drawVerticalText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  startY: number,
  size: number,
  color: string,
  bold: boolean,
) {
  ctx.save();
  ctx.fillStyle = color;
  ctx.font = `${bold ? '700' : '500'} ${size}px "Noto Serif TC", "Songti TC", serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  const chars = Array.from(text);
  for (let i = 0; i < chars.length; i++) {
    ctx.fillText(chars[i], cx, startY + i * (size * 1.12));
  }
  ctx.restore();
}

function drawCollectorSeal(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  label: string,
) {
  ctx.save();
  ctx.strokeStyle = 'rgba(168, 50, 38, 0.56)';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = 'rgba(168, 50, 38, 0.54)';
  ctx.font = '700 10px "Noto Serif TC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, cx, cy);
  ctx.restore();
}

export interface MapOverlayState {
  time: number;
  unlockedStage: number; // highest unlocked (1..9)
  clearedStages: Set<number>;
  selectedStage: number; // stage currently focused for play
  hoveredStage: number | null;
  playerY: number; // strictly animated along Y on X = AXIS_X
  isAscending: boolean;
  arrivalPulse: number; // 0..1 shockwave timer upon arriving at new stage
  arrivalY: number;
}

/**
 * Draws the sacred straight vertical golden pillar of light,
 * 9 strictly center-aligned golden ring nodes, subtle flanking tier labels,
 * rising golden motes, and the animated white-robed ink swordsman sprite.
 */
export function drawMapOverlay(ctx: CanvasRenderingContext2D, state: MapOverlayState): void {
  const {
    time,
    unlockedStage,
    clearedStages,
    selectedStage,
    hoveredStage,
    playerY,
    isAscending,
    arrivalPulse,
    arrivalY,
  } = state;

  const cx = AXIS_X;
  const topY = NODE_TOP_Y;
  const botY = NODE_BOTTOM_Y;
  const unlockedTopY = Math.min(playerY, getNodeY(unlockedStage));

  ctx.save();

  // 1. Subtle dim guide aura along full vertical axis (Stage 1 -> Stage 9)
  const guideGrad = ctx.createLinearGradient(cx - 26, 0, cx + 26, 0);
  guideGrad.addColorStop(0, 'rgba(232, 188, 82, 0)');
  guideGrad.addColorStop(0.5, 'rgba(232, 188, 82, 0.28)');
  guideGrad.addColorStop(1, 'rgba(232, 188, 82, 0)');
  ctx.fillStyle = guideGrad;
  ctx.fillRect(cx - 26, topY, 52, botY - topY);

  // Thin crisp guide core up to top node
  ctx.fillStyle = 'rgba(255, 240, 192, 0.55)';
  ctx.fillRect(cx - 2.2, topY, 4.4, botY - topY);

  // 2. Intense luminous vertical golden pillar up to current unlocked/player height
  const litTop = Math.min(unlockedTopY, botY);
  const pulse = 0.88 + 0.12 * Math.sin(time * 2.6);

  if (botY > litTop || unlockedStage >= 1) {
    const beamTop = Math.max(topY, litTop - (isAscending ? 34 : 0));
    const beamH = Math.max(24, botY - beamTop);

    const outerBeam = ctx.createLinearGradient(cx - 46, 0, cx + 46, 0);
    outerBeam.addColorStop(0, 'rgba(232, 188, 82, 0)');
    outerBeam.addColorStop(0.32, `rgba(232, 188, 82, ${0.22 * pulse})`);
    outerBeam.addColorStop(0.5, `rgba(255, 232, 152, ${0.62 * pulse})`);
    outerBeam.addColorStop(0.68, `rgba(232, 188, 82, ${0.22 * pulse})`);
    outerBeam.addColorStop(1, 'rgba(232, 188, 82, 0)');
    ctx.fillStyle = outerBeam;
    ctx.fillRect(cx - 46, beamTop, 92, beamH);

    // Inner brilliant core (strictly vertical at cx!)
    const coreGrad = ctx.createLinearGradient(cx - 7, 0, cx + 7, 0);
    coreGrad.addColorStop(0, 'rgba(255, 246, 206, 0)');
    coreGrad.addColorStop(0.5, 'rgba(255, 251, 232, 0.96)');
    coreGrad.addColorStop(1, 'rgba(255, 246, 206, 0)');
    ctx.fillStyle = coreGrad;
    ctx.fillRect(cx - 7, beamTop, 14, beamH);
  }

  // Soft vertical golden energy rays rising steadily along the entire axis
  const moteCount = isAscending ? 38 : 24;
  for (let i = 0; i < moteCount; i++) {
    const seed = (i * 0.3719) % 1;
    const speed = isAscending ? 0.24 : 0.085;
    const progress = (seed + time * speed) % 1;
    const my = botY - progress * (botY - topY);
    const sway = Math.sin(i * 4.1 + time * 1.4) * (isAscending ? 10 : 7);
    const bright = my >= litTop - 40;
    const r = (bright ? 2.6 : 1.7) * (0.65 + 0.35 * Math.sin(time * 4 + i));
    ctx.fillStyle = bright
      ? `rgba(255, 248, 214, ${0.85 * Math.sin(progress * Math.PI)})`
      : `rgba(232, 188, 82, ${0.42 * Math.sin(progress * Math.PI)})`;
    ctx.beginPath();
    ctx.arc(cx + sway, my, r, 0, Math.PI * 2);
    ctx.fill();
  }

  // 3. Arrival expanding golden lotus shockwave ring
  if (arrivalPulse > 0) {
    const p = 1 - arrivalPulse; // 0 -> 1
    const rx = 28 + p * 98;
    const ry = 13 + p * 44;
    ctx.save();
    ctx.strokeStyle = `rgba(255, 236, 166, ${(1 - p) * 0.95})`;
    ctx.lineWidth = 4 * (1 - p) + 0.8;
    ctx.beginPath();
    ctx.ellipse(cx, arrivalY, rx, ry, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.strokeStyle = `rgba(232, 188, 82, ${(1 - p) * 0.65})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(cx, arrivalY, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // 4. Draw all 9 strictly vertically aligned golden lotus nodes (Stage 1..9)
  for (let i = 0; i < STAGES.length; i++) {
    const stage = STAGES[i];
    const ny = getNodeY(stage.id);
    const isCleared = clearedStages.has(stage.id);
    const isUnlocked = stage.id <= unlockedStage;
    const isSelected = stage.id === selectedStage;
    const isHovered = stage.id === hoveredStage;

    // Soft ambient radial halo behind the ring
    const haloR = isSelected ? 52 : isHovered ? 44 : isUnlocked ? 38 : 30;
    const halo = ctx.createRadialGradient(cx, ny, 4, cx, ny, haloR);
    if (isSelected) {
      halo.addColorStop(0, 'rgba(255, 248, 210, 0.92)');
      halo.addColorStop(0.42, 'rgba(232, 188, 82, 0.52)');
      halo.addColorStop(1, 'rgba(232, 188, 82, 0)');
    } else if (isCleared) {
      halo.addColorStop(0, 'rgba(255, 240, 188, 0.78)');
      halo.addColorStop(0.45, 'rgba(232, 188, 82, 0.36)');
      halo.addColorStop(1, 'rgba(232, 188, 82, 0)');
    } else if (isUnlocked) {
      halo.addColorStop(0, 'rgba(255, 236, 178, 0.72)');
      halo.addColorStop(0.5, 'rgba(232, 188, 82, 0.28)');
      halo.addColorStop(1, 'rgba(232, 188, 82, 0)');
    } else {
      halo.addColorStop(0, 'rgba(232, 188, 82, 0.32)');
      halo.addColorStop(0.55, 'rgba(232, 188, 82, 0.12)');
      halo.addColorStop(1, 'rgba(232, 188, 82, 0)');
    }
    ctx.fillStyle = halo;
    ctx.beginPath();
    ctx.ellipse(cx, ny, haloR, haloR * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();

    // Luminous perspective golden ring pedestal (matching ai___________2ae8cfeb.jfif)
    const rx = isSelected ? 27 : isHovered ? 25 : 22;
    const ry = rx * 0.44;

    // Dark ink drop shadow underneath disk for antique contrast
    ctx.fillStyle = 'rgba(24, 18, 12, 0.48)';
    ctx.beginPath();
    ctx.ellipse(cx, ny + 3.5, rx + 2, ry + 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    // Inner bright disc
    const discGrad = ctx.createRadialGradient(cx, ny - 1, 2, cx, ny, rx);
    if (isUnlocked) {
      discGrad.addColorStop(0, '#fffdf2');
      discGrad.addColorStop(0.55, '#f6d882');
      discGrad.addColorStop(1, '#c99332');
    } else {
      discGrad.addColorStop(0, 'rgba(248, 232, 184, 0.85)');
      discGrad.addColorStop(0.65, 'rgba(204, 165, 86, 0.7)');
      discGrad.addColorStop(1, 'rgba(128, 96, 44, 0.75)');
    }
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.ellipse(cx, ny, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();

    // Double golden/ink rim bevel
    ctx.strokeStyle = isSelected ? '#fffdf0' : isUnlocked ? '#ffefc0' : 'rgba(242, 212, 134, 0.65)';
    ctx.lineWidth = isSelected ? 2.4 : 1.6;
    ctx.stroke();

    ctx.strokeStyle = 'rgba(54, 36, 16, 0.52)';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, ny, rx * 0.72, ry * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating subtle rune ticks on active selected pedestal
    if (isSelected) {
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 246, 214, 0.9)';
      ctx.lineWidth = 1.4;
      for (let t = 0; t < 8; t++) {
        const ang = time * 0.9 + (t * Math.PI) / 4;
        const x1 = cx + Math.cos(ang) * (rx + 4);
        const y1 = ny + Math.sin(ang) * (ry + 2.2);
        const x2 = cx + Math.cos(ang) * (rx + 9);
        const y2 = ny + Math.sin(ang) * (ry + 4.4);
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
      }
      ctx.restore();
    }

    // Miniature flanking calligraphy slip (alternating side labels remain quiet;
    // active/hovered gets crisp warm parchment highlighting)
    const showDetailed = isSelected || isHovered;
    const side = stage.id % 2 === 1 ? 1 : -1;
    const labelX = cx + side * 44;

    drawNodeCallout(ctx, {
      x: labelX,
      y: ny,
      side,
      numeral: CHINESE_NUMERALS[i],
      name: stage.name,
      realm: stage.realm,
      isCleared,
      isUnlocked,
      isHighlighted: showDetailed,
      isBoss: stage.hasBoss,
    });
  }

  // 5. Ascending light orb & trailing vertical flare during climb
  if (isAscending) {
    const trailGrad = ctx.createLinearGradient(cx, playerY, cx, playerY + 115);
    trailGrad.addColorStop(0, 'rgba(255, 250, 224, 0.92)');
    trailGrad.addColorStop(0.35, 'rgba(78, 226, 236, 0.55)');
    trailGrad.addColorStop(1, 'rgba(232, 188, 82, 0)');
    ctx.fillStyle = trailGrad;
    ctx.fillRect(cx - 10, playerY, 20, 115);
  }

  // 6. Animated White-Robed Water-Ink Swordsman Sprite (strictly on X = AXIS_X!)
  drawSwordsmanSprite(ctx, cx, playerY - 2, time, isAscending);

  ctx.restore();
}

function drawNodeCallout(
  ctx: CanvasRenderingContext2D,
  opts: {
    x: number;
    y: number;
    side: 1 | -1;
    numeral: string;
    name: string;
    realm: string;
    isCleared: boolean;
    isUnlocked: boolean;
    isHighlighted: boolean;
    isBoss: boolean;
  },
) {
  const { x, y, side, numeral, name, isCleared, isUnlocked, isHighlighted, isBoss } = opts;
  ctx.save();

  const text = `${numeral}・${name}`;
  ctx.font = `${isHighlighted ? '700' : '600'} ${isHighlighted ? 13 : 11.5}px "Noto Serif TC", serif`;
  const textW = ctx.measureText(text).width;
  const padX = isHighlighted ? 10 : 7;
  const boxW = textW + padX * 2 + (isCleared ? 17 : 0);
  const boxH = isHighlighted ? 26 : 21;
  const bx = side === 1 ? x + 8 : x - 8 - boxW;
  const by = y - boxH / 2;

  // Fine hairline gold/ink connector to node
  ctx.strokeStyle = isHighlighted
    ? 'rgba(255, 236, 174, 0.95)'
    : isUnlocked
      ? 'rgba(232, 188, 82, 0.55)'
      : 'rgba(60, 48, 34, 0.35)';
  ctx.lineWidth = isHighlighted ? 1.4 : 0.9;
  ctx.beginPath();
  ctx.moveTo(x - side * 12, y);
  ctx.lineTo(side === 1 ? bx : bx + boxW, y);
  ctx.stroke();

  // Traditional rectangular parchment plaque (sharp antique corners, zero rounded pills)
  ctx.fillStyle = isHighlighted
    ? 'rgba(30, 25, 20, 0.92)'
    : isUnlocked
      ? 'rgba(232, 214, 178, 0.88)'
      : 'rgba(214, 194, 156, 0.68)';
  ctx.fillRect(bx, by, boxW, boxH);

  ctx.strokeStyle = isHighlighted
    ? '#e8bc52'
    : isBoss
      ? 'rgba(168, 50, 38, 0.72)'
      : isUnlocked
        ? 'rgba(92, 68, 36, 0.68)'
        : 'rgba(74, 62, 46, 0.35)';
  ctx.lineWidth = isHighlighted ? 1.4 : 0.9;
  ctx.strokeRect(bx, by, boxW, boxH);

  // Label text
  ctx.fillStyle = isHighlighted
    ? '#f8ead0'
    : isUnlocked
      ? '#1e1b18'
      : 'rgba(48, 40, 32, 0.68)';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, bx + padX, y + 0.5);

  // Cleared miniature vermilion seal stamp 「斬」
  if (isCleared) {
    const sx = bx + boxW - 12;
    ctx.fillStyle = '#a83226';
    ctx.fillRect(sx - 6.5, y - 6.5, 13, 13);
    ctx.fillStyle = '#f8ead0';
    ctx.font = '700 8.5px "Noto Serif TC", serif';
    ctx.textAlign = 'center';
    ctx.fillText('斬', sx, y + 0.5);
  }

  ctx.restore();
}

/**
 * Draws the miniature hand-inked white-robed swordsman standing on the golden ring
 * along the scroll's central vertical axis (modeled directly on the user's reference art).
 */
function drawSwordsmanSprite(
  ctx: CanvasRenderingContext2D,
  x: number,
  footY: number,
  time: number,
  isAscending: boolean,
) {
  const bob = isAscending ? Math.sin(time * 16) * 2.5 - 6 : Math.sin(time * 2.8) * 1.4;
  const wind = Math.sin(time * (isAscending ? 10 : 3.2)) * (isAscending ? 5.5 : 2.6);
  const y = footY + bob;

  ctx.save();
  ctx.translate(x, y);

  // Glowing golden-white aura behind the swordsman for high legibility against ink scroll
  const aura = ctx.createRadialGradient(0, -24, 4, 0, -24, 38);
  aura.addColorStop(0, 'rgba(255, 251, 232, 0.95)');
  aura.addColorStop(0.5, isAscending ? 'rgba(78, 226, 236, 0.42)' : 'rgba(232, 188, 82, 0.42)');
  aura.addColorStop(1, 'rgba(232, 188, 82, 0)');
  ctx.fillStyle = aura;
  ctx.beginPath();
  ctx.arc(0, -24, 38, 0, Math.PI * 2);
  ctx.fill();

  // Contact shadow on pedestal
  ctx.fillStyle = 'rgba(25, 20, 14, 0.42)';
  ctx.beginPath();
  ctx.ellipse(0, 1 - bob * 0.4, 14, 4.5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Floating spirit sword angled behind right hand with cyan-gold gleam
  ctx.save();
  ctx.translate(15, -24);
  ctx.rotate(isAscending ? -Math.PI * 0.42 : 0.48 + Math.sin(time * 3) * 0.05);
  ctx.strokeStyle = 'rgba(78, 226, 236, 0.72)';
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(0, -18);
  ctx.lineTo(0, 14);
  ctx.stroke();

  ctx.strokeStyle = '#f8fdff';
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(0, -19);
  ctx.lineTo(0, 13);
  ctx.stroke();

  // Gold crossguard & hilt
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(-4, 7);
  ctx.lineTo(4, 7);
  ctx.moveTo(0, 7);
  ctx.lineTo(0, 14);
  ctx.stroke();
  ctx.restore();

  // Flowing long ink hair / scarf ribbon
  ctx.fillStyle = '#1e1b18';
  ctx.beginPath();
  ctx.moveTo(-2, -46);
  ctx.quadraticCurveTo(-12 - wind * 0.6, -38, -14 - wind, -24);
  ctx.quadraticCurveTo(-8 - wind * 0.3, -30, -4, -40);
  ctx.closePath();
  ctx.fill();

  // Dark ink trousers & grounded boots
  ctx.fillStyle = '#25211d';
  ctx.beginPath();
  ctx.moveTo(-6, -16);
  ctx.lineTo(-10, -2);
  ctx.lineTo(-5, -1);
  ctx.lineTo(-1, -13);
  ctx.lineTo(3, -1);
  ctx.lineTo(9, -2);
  ctx.lineTo(6, -16);
  ctx.closePath();
  ctx.fill();

  // Fluttering lower white robe tails with crisp ink outlines
  ctx.fillStyle = '#f2ead9';
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.moveTo(-7, -23);
  ctx.quadraticCurveTo(-15 - wind * 0.4, -13, -17 - wind * 0.7, -5);
  ctx.lineTo(-5, -9);
  ctx.lineTo(0, -15);
  ctx.lineTo(5, -9);
  ctx.lineTo(16 - wind * 0.4, -6);
  ctx.quadraticCurveTo(13, -15, 7, -23);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Upper white robe & wide sleeves
  ctx.beginPath();
  ctx.moveTo(-6, -38);
  ctx.lineTo(-16, -25);
  ctx.lineTo(-11, -21);
  ctx.lineTo(-6, -28);
  ctx.lineTo(-6, -22);
  ctx.lineTo(6, -22);
  ctx.lineTo(6, -28);
  ctx.lineTo(14, -22);
  ctx.lineTo(17, -27);
  ctx.lineTo(6, -38);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Crossed lapel ink line & dark waist sash
  ctx.beginPath();
  ctx.moveTo(-4, -37);
  ctx.lineTo(4, -25);
  ctx.stroke();
  ctx.fillStyle = '#1e1b18';
  ctx.fillRect(-7.5, -25, 15, 4);

  // Flowing sash ribbon ends
  ctx.strokeStyle = '#a83226';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.moveTo(2, -21);
  ctx.quadraticCurveTo(4 - wind * 0.4, -14, 1 - wind * 0.6, -9);
  ctx.stroke();

  // Head & classic daoist topknot
  ctx.fillStyle = '#f2e4cc';
  ctx.strokeStyle = '#1e1b18';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(0, -44, 5.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Hair cap & topknot bun
  ctx.fillStyle = '#1e1b18';
  ctx.beginPath();
  ctx.arc(0, -45.5, 5.1, Math.PI, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(0, -51.5, 2.7, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}
