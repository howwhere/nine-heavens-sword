import * as THREE from 'three';
import type { StageConfig } from '../data/stages';

export interface BattleTextureSet {
  sky: THREE.CanvasTexture;
  road: THREE.CanvasTexture;
  wall: THREE.CanvasTexture;
  shadow: THREE.CanvasTexture;
  cloud: THREE.CanvasTexture;
  arrayGlyph: THREE.CanvasTexture;
  talisman: THREE.CanvasTexture;
  dispose: () => void;
}

function makeNoise(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function configureColorTex(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

/**
 * Generates procedural antique rice-paper sky, bluestone stair slabs,
 * stone wall ashlar, radial contact shadow, ink cloud puffs, Taiji array,
 * and talisman textures with zero external image dependencies.
 */
export function createBattleTextures(
  stage: StageConfig,
  maxAnisotropy: number,
): BattleTextureSet {
  const rand = makeNoise(stage.id * 9187 + 42);
  const aniso = Math.max(1, Math.min(8, maxAnisotropy));

  // 1. Aged rice-paper sky backdrop (with subtle paper fiber + watercolor washes)
  const skyC = document.createElement('canvas');
  skyC.width = 512;
  skyC.height = 512;
  const sCtx = skyC.getContext('2d')!;
  const sg = sCtx.createLinearGradient(0, 0, 0, 512);
  sg.addColorStop(0, stage.skyTop);
  sg.addColorStop(0.54, stage.skyMid);
  sg.addColorStop(1, stage.skyHorizon);
  sCtx.fillStyle = sg;
  sCtx.fillRect(0, 0, 512, 512);

  // Soft ink-wash blooms on rice paper
  for (let i = 0; i < 48; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const r = 30 + rand() * 110;
    const g = sCtx.createRadialGradient(x, y, 2, x, y, r);
    const col = stage.isDarkSky
      ? rand() > 0.5
        ? '78, 120, 140'
        : '20, 22, 34'
      : rand() > 0.45
        ? '138, 112, 76'
        : '252, 240, 210';
    g.addColorStop(0, `rgba(${col}, ${0.04 + rand() * 0.06})`);
    g.addColorStop(1, `rgba(${col}, 0)`);
    sCtx.fillStyle = g;
    sCtx.beginPath();
    sCtx.arc(x, y, r, 0, Math.PI * 2);
    sCtx.fill();
  }

  // Rice-paper fine horizontal fiber streaks
  sCtx.lineWidth = 0.8;
  for (let i = 0; i < 420; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    const len = 12 + rand() * 52;
    sCtx.strokeStyle = stage.isDarkSky
      ? `rgba(232, 210, 170, ${0.015 + rand() * 0.025})`
      : `rgba(82, 62, 38, ${0.03 + rand() * 0.045})`;
    sCtx.beginPath();
    sCtx.moveTo(x, y);
    sCtx.lineTo(x + len, y + (rand() - 0.5) * 3);
    sCtx.stroke();
  }

  // Starfield for Stage 9 (九重天巔)
  if (stage.themeId === 'nine_heavens_apex') {
    for (let i = 0; i < 210; i++) {
      const x = rand() * 512;
      const y = rand() * 340;
      const r = 0.5 + rand() * 1.6;
      sCtx.fillStyle =
        rand() > 0.25
          ? `rgba(255, 240, 200, ${0.35 + rand() * 0.65})`
          : `rgba(120, 232, 245, ${0.4 + rand() * 0.5})`;
      sCtx.beginPath();
      sCtx.arc(x, y, r, 0, Math.PI * 2);
      sCtx.fill();
    }
  }
  const sky = configureColorTex(skyC, aniso);

  // 2. Bluestone flagstone & stair tread road texture
  const roadC = document.createElement('canvas');
  roadC.width = 512;
  roadC.height = 512;
  const rCtx = roadC.getContext('2d')!;
  rCtx.fillStyle = stage.roadBase;
  rCtx.fillRect(0, 0, 512, 512);

  // Varied slab tints across horizontal rows
  const rows = 8;
  const rowH = 512 / rows;
  for (let row = 0; row < rows; row++) {
    const cols = row % 2 === 0 ? 4 : 5;
    const colW = 512 / cols;
    const ry = row * rowH;

    // Slight step-edge top highlight & lower shadow to emphasize stairway treads
    const treadGrad = rCtx.createLinearGradient(0, ry, 0, ry + rowH);
    treadGrad.addColorStop(0, 'rgba(255, 246, 224, 0.16)');
    treadGrad.addColorStop(0.18, 'rgba(255, 246, 224, 0.02)');
    treadGrad.addColorStop(0.84, 'rgba(22, 18, 14, 0.08)');
    treadGrad.addColorStop(1, 'rgba(18, 14, 10, 0.28)');
    rCtx.fillStyle = treadGrad;
    rCtx.fillRect(0, ry, 512, rowH);

    for (let c = 0; c < cols; c++) {
      const shade = (rand() - 0.5) * 0.14;
      rCtx.fillStyle =
        shade > 0
          ? `rgba(255, 248, 228, ${shade})`
          : `rgba(24, 20, 16, ${-shade})`;
      rCtx.fillRect(c * colW + 2, ry + 2, colW - 4, rowH - 4);
    }

    // Hand-inked horizontal seam
    rCtx.strokeStyle = stage.roadSeam;
    rCtx.lineWidth = 2.6;
    rCtx.beginPath();
    rCtx.moveTo(0, ry + 1);
    rCtx.lineTo(512, ry + 1);
    rCtx.stroke();

    // Vertical mortar joints
    rCtx.lineWidth = 1.9;
    for (let c = 1; c < cols; c++) {
      const cx = c * colW + (rand() - 0.5) * 6;
      rCtx.beginPath();
      rCtx.moveTo(cx, ry);
      rCtx.lineTo(cx, ry + rowH);
      rCtx.stroke();
    }
  }

  // Ink speckle & ancient weathering strokes
  for (let i = 0; i < 650; i++) {
    const x = rand() * 512;
    const y = rand() * 512;
    rCtx.fillStyle =
      rand() > 0.45
        ? `rgba(30, 26, 22, ${0.04 + rand() * 0.09})`
        : `rgba(245, 234, 206, ${0.04 + rand() * 0.07})`;
    rCtx.fillRect(x, y, 2 + rand() * 7, 1 + rand() * 3);
  }

  // Subtle central imperial carved border runner
  rCtx.strokeStyle =
    stage.id >= 7 ? 'rgba(232, 188, 82, 0.48)' : 'rgba(30, 27, 24, 0.25)';
  rCtx.lineWidth = 3;
  rCtx.beginPath();
  rCtx.moveTo(28, 0);
  rCtx.lineTo(28, 512);
  rCtx.moveTo(484, 0);
  rCtx.lineTo(484, 512);
  rCtx.stroke();

  const road = configureColorTex(roadC, aniso, 1, 5.5);

  // 3. Stone terrace wall ashlar texture
  const wallC = document.createElement('canvas');
  wallC.width = 256;
  wallC.height = 256;
  const wCtx = wallC.getContext('2d')!;
  wCtx.fillStyle = stage.isDarkSky ? '#3f4748' : '#a89b84';
  wCtx.fillRect(0, 0, 256, 256);
  for (let row = 0; row < 6; row++) {
    const ry = row * (256 / 6);
    const offset = row % 2 === 0 ? 0 : 32;
    for (let c = -1; c < 5; c++) {
      const s = (rand() - 0.5) * 0.16;
      wCtx.fillStyle =
        s > 0 ? `rgba(240,228,200,${s})` : `rgba(24,20,16,${-s})`;
      wCtx.fillRect(c * 64 + offset, ry, 62, 256 / 6 - 2);
    }
    wCtx.strokeStyle = 'rgba(30, 27, 24, 0.55)';
    wCtx.lineWidth = 1.6;
    wCtx.beginPath();
    wCtx.moveTo(0, ry);
    wCtx.lineTo(256, ry);
    wCtx.stroke();
    for (let c = 0; c < 4; c++) {
      const vx = (c * 64 + offset) % 256;
      wCtx.beginPath();
      wCtx.moveTo(vx, ry);
      wCtx.lineTo(vx, ry + 256 / 6);
      wCtx.stroke();
    }
  }
  const wall = configureColorTex(wallC, aniso, 4, 1.5);

  // 4. Soft radial contact shadow decal
  const shC = document.createElement('canvas');
  shC.width = 128;
  shC.height = 128;
  const shCtx = shC.getContext('2d')!;
  const shG = shCtx.createRadialGradient(64, 64, 6, 64, 64, 58);
  shG.addColorStop(0, 'rgba(18, 15, 12, 0.62)');
  shG.addColorStop(0.55, 'rgba(18, 15, 12, 0.28)');
  shG.addColorStop(1, 'rgba(18, 15, 12, 0)');
  shCtx.fillStyle = shG;
  shCtx.fillRect(0, 0, 128, 128);
  const shadow = configureColorTex(shC, 1);

  // 5. Drifting ink-wash cloud puff
  const clC = document.createElement('canvas');
  clC.width = 256;
  clC.height = 128;
  const clCtx = clC.getContext('2d')!;
  const puffs = [
    [68, 72, 48],
    [118, 56, 56],
    [168, 66, 46],
    [198, 76, 36],
    [42, 80, 32],
  ];
  const cloudRgb = stage.isDarkSky
    ? stage.themeId === 'ghost_ferry'
      ? '90, 145, 138'
      : '95, 102, 132'
    : stage.id >= 7
      ? '252, 236, 188'
      : '240, 228, 200';
  for (const [px, py, pr] of puffs) {
    const cg = clCtx.createRadialGradient(px, py, 4, px, py, pr);
    cg.addColorStop(0, `rgba(${cloudRgb}, 0.58)`);
    cg.addColorStop(0.55, `rgba(${cloudRgb}, 0.24)`);
    cg.addColorStop(1, `rgba(${cloudRgb}, 0)`);
    clCtx.fillStyle = cg;
    clCtx.beginPath();
    clCtx.arc(px, py, pr, 0, Math.PI * 2);
    clCtx.fill();
  }
  // Delicate ink swirl highlight line inside cloud
  clCtx.strokeStyle = stage.isDarkSky
    ? 'rgba(232, 188, 82, 0.16)'
    : 'rgba(66, 58, 48, 0.18)';
  clCtx.lineWidth = 2;
  clCtx.beginPath();
  clCtx.moveTo(42, 74);
  clCtx.bezierCurveTo(85, 42, 145, 40, 204, 72);
  clCtx.stroke();
  const cloud = configureColorTex(clC, 1);

  // 6. Sacred Taiji & Bagua golden ground array (for Celestial stages / landing)
  const arC = document.createElement('canvas');
  arC.width = 512;
  arC.height = 512;
  const aCtx = arC.getContext('2d')!;
  aCtx.translate(256, 256);
  const goldStroke =
    stage.themeId === 'ghost_ferry'
      ? 'rgba(94, 235, 195, 0.65)'
      : 'rgba(232, 188, 82, 0.85)';
  aCtx.strokeStyle = goldStroke;
  aCtx.lineWidth = 5;
  aCtx.beginPath();
  aCtx.arc(0, 0, 236, 0, Math.PI * 2);
  aCtx.stroke();
  aCtx.lineWidth = 2.5;
  aCtx.beginPath();
  aCtx.arc(0, 0, 212, 0, Math.PI * 2);
  aCtx.stroke();
  aCtx.beginPath();
  aCtx.arc(0, 0, 152, 0, Math.PI * 2);
  aCtx.stroke();

  // 8 trigrams around ring
  const trigrams = [
    [1, 1, 1],
    [0, 1, 1],
    [1, 0, 1],
    [0, 0, 1],
    [1, 1, 0],
    [0, 1, 0],
    [1, 0, 0],
    [0, 0, 0],
  ];
  for (let i = 0; i < 8; i++) {
    aCtx.save();
    aCtx.rotate((i * Math.PI) / 4);
    aCtx.fillStyle = goldStroke;
    for (let b = 0; b < 3; b++) {
      const y = -168 - b * 13;
      if (trigrams[i][b] === 1) {
        aCtx.fillRect(-26, y, 52, 6);
      } else {
        aCtx.fillRect(-26, y, 21, 6);
        aCtx.fillRect(5, y, 21, 6);
      }
    }
    aCtx.restore();
  }

  // Central Taiji S-curve
  aCtx.lineWidth = 4;
  aCtx.beginPath();
  aCtx.arc(0, 0, 118, 0, Math.PI * 2);
  aCtx.stroke();
  aCtx.beginPath();
  aCtx.arc(0, -59, 59, -Math.PI / 2, Math.PI / 2);
  aCtx.arc(0, 59, 59, -Math.PI / 2, Math.PI / 2, true);
  aCtx.stroke();
  aCtx.fillStyle = goldStroke;
  aCtx.beginPath();
  aCtx.arc(0, -59, 13, 0, Math.PI * 2);
  aCtx.arc(0, 59, 13, 0, Math.PI * 2);
  aCtx.fill();
  const arrayGlyph = configureColorTex(arC, aniso);

  // 7. Taoist yellow-vermilion talisman strip (Stage 3 puppets)
  const tlC = document.createElement('canvas');
  tlC.width = 64;
  tlC.height = 128;
  const tCtx = tlC.getContext('2d')!;
  tCtx.fillStyle = '#e8c456';
  tCtx.fillRect(0, 0, 64, 128);
  tCtx.strokeStyle = '#a83226';
  tCtx.lineWidth = 4;
  tCtx.strokeRect(5, 5, 54, 118);
  tCtx.beginPath();
  tCtx.moveTo(32, 16);
  tCtx.lineTo(32, 110);
  tCtx.moveTo(16, 36);
  tCtx.lineTo(48, 36);
  tCtx.moveTo(18, 58);
  tCtx.bezierCurveTo(46, 52, 18, 82, 46, 86);
  tCtx.moveTo(20, 102);
  tCtx.lineTo(44, 102);
  tCtx.stroke();
  const talisman = configureColorTex(tlC, 1);

  return {
    sky,
    road,
    wall,
    shadow,
    cloud,
    arrayGlyph,
    talisman,
    dispose: () => {
      sky.dispose();
      road.dispose();
      wall.dispose();
      shadow.dispose();
      cloud.dispose();
      arrayGlyph.dispose();
      talisman.dispose();
    },
  };
}
