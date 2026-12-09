import * as THREE from 'three';
import type { BunkerCoverTier } from '../data/rpg';
import type { StageConfig } from '../data/stages';
import type { BattleTextureSet } from './textures';
import type { WorldAnimatedHandles } from './models';
import { getBunkerBackdropConfig } from '../data/bunkerBackdrops';

import propInnUrl from '../assets/bunker/prop_inn.jpeg';
import propPaifangUrl from '../assets/bunker/prop_paifang.jpeg';
import propTeahouseUrl from '../assets/bunker/prop_teahouse.jpeg';
import propBarrelUrl from '../assets/bunker/prop_barrel.jpeg';
import propPineBambooUrl from '../assets/bunker/prop_pine_bamboo.jpeg';
import propRockUrl from '../assets/bunker/prop_rock.png';
import propLanternUrl from '../assets/bunker/prop_lantern.png';

export type DestructibleKind =
  | 'house_1f_left'
  | 'house_1f_door'
  | 'house_1f_right'
  | 'house_2f'
  | 'house_roof'
  | 'paifang_left'
  | 'paifang_right'
  | 'paifang_lintel'
  | 'teahouse_shop'
  | 'teahouse_roof'
  | 'barrel'
  | 'pine_bamboo'
  | 'rock'
  | 'lantern';

export type PropAssetKey =
  | 'inn'
  | 'paifang'
  | 'teahouse'
  | 'barrel'
  | 'pine_bamboo'
  | 'rock'
  | 'lantern';

export type SpotBehavior =
  | 'prop_peek'
  | 'window_1f'
  | 'window_2f'
  | 'doorway_rush'
  | 'balcony_sign'
  | 'roof_ridge'
  | 'alley_peek';

export interface AmbushSpotSpec {
  behavior: SpotBehavior;
  /** World-space position while hidden/retracted */
  hideX: number;
  hideY: number;
  hideZ: number;
  /** World-space position when popped out to fire */
  peekX: number;
  peekY: number;
  peekZ: number;
  altPeekDirs?: Array<{ dx: number; dy: number; dz: number }>;
  scaleMul?: number;
}

export interface UvRect {
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

export interface DestructibleSpec {
  id: number;
  /** 所屬邏輯建築／景物群組編號（如客棧 5 區塊共用同一個 structureId） */
  structureId: number;
  kind: DestructibleKind;
  assetKey: PropAssetKey;
  tier: BunkerCoverTier;
  category: 'prop' | 'building';
  isBackgroundLayer: boolean;
  label: string;
  /** Base world anchor (bottom-center of this destructible section) */
  x: number;
  y: number;
  z: number;
  /** Visual plane dimensions in world units */
  width: number;
  height: number;
  /** Collision AABB half-extents relative to (x, y..y+height, z) */
  halfWidth: number;
  halfDepth: number;
  /** Normalized UV slice (top-left origin 0..1) inside source asset */
  uvRect: UvRect;
  /** Whether source artwork slice is horizontally mirrored */
  flipX?: boolean;
  /** Whether this block holds hidden treasure shimmer cracks & guaranteed tactical drop */
  isTreasure?: boolean;
  treasureTone?: 'gold' | 'jade';
  /** Optional window/door openings (world X/Y bounds) where peeking enemies take aim/hit priority */
  openings: Array<{ minX: number; maxX: number; minY: number; maxY: number }>;
  /** If ALL listed supportIds are destroyed, this upper section chain-collapses! */
  supportIds?: number[];
  /** Debris tint class */
  debrisStyle: 'wood' | 'stone' | 'tile' | 'foliage';
  /** Up to 4 staggered ambush positions attached to this cover */
  spots: AmbushSpotSpec[];
}

export interface CoverDamageHole {
  u: number;
  v: number;
  radius: number;
  seed: number;
  ringPts: number[];
}

export interface CoverDamageCrack {
  u: number;
  v: number;
  radius: number;
  seed: number;
  rays: number;
}

export interface CoverMeshBundle {
  group: THREE.Group;
  body: THREE.Group;
  cardMesh: THREE.Mesh;
  cardMat: THREE.MeshBasicMaterial;
  clipPlane: THREE.Plane;
  cardTexture: THREE.CanvasTexture;
  cardCanvas: HTMLCanvasElement;
  cardCtx: CanvasRenderingContext2D;
  baseCanvas: HTMLCanvasElement;
  rubbleGroup: THREE.Group;
  swayParts: Array<{ obj: THREE.Object3D; phase: number; amp: number }>;
  flashMaterials: THREE.MeshBasicMaterial[];
  ownedMaterials: THREE.Material[];
  ownedGeometries: THREE.BufferGeometry[];
  tier: BunkerCoverTier;
  damageTier: 0 | 1 | 2 | 3;
  lastDamageTexAt: number;
  holes: CoverDamageHole[];
  cracks: CoverDamageCrack[];
  dirtyDamageTex: boolean;
  isBackgroundLayer: boolean;
  brightness: number;
  flipX: boolean;
  isTreasure: boolean;
  treasureTone: 'gold' | 'jade';
  halfWidth: number;
  halfDepth: number;
  height: number;
  centerHeight: number;
  hitRadius: number;
  label: string;
}

export interface BunkerGalleryTextures {
  courtyardRoad: THREE.CanvasTexture;
  dustCloud: THREE.CanvasTexture;
  dispose: () => void;
}

const PROP_ASSET_URLS: Record<PropAssetKey, string> = {
  inn: propInnUrl,
  paifang: propPaifangUrl,
  teahouse: propTeahouseUrl,
  barrel: propBarrelUrl,
  pine_bamboo: propPineBambooUrl,
  rock: propRockUrl,
  lantern: propLanternUrl,
};

const CUTOUT_CACHE = new Map<string, Promise<HTMLCanvasElement>>();

function paintProceduralFallbackProp(
  canvas: HTMLCanvasElement,
  key: PropAssetKey,
): void {
  canvas.width = 384;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 384, 384);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.strokeStyle = '#181411';
  ctx.lineWidth = 6;

  if (key === 'inn' || key === 'teahouse') {
    ctx.fillStyle = '#ddd0b8';
    ctx.fillRect(46, 120, 292, 230);
    ctx.strokeRect(46, 120, 292, 230);
    ctx.fillStyle = '#5e3c24';
    ctx.fillRect(72, 160, 76, 105);
    ctx.fillRect(236, 160, 76, 105);
    ctx.fillStyle = '#332d28';
    ctx.beginPath();
    ctx.moveTo(16, 128);
    ctx.quadraticCurveTo(192, 26, 368, 128);
    ctx.lineTo(340, 146);
    ctx.lineTo(44, 146);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else if (key === 'paifang') {
    ctx.fillStyle = '#cfc7ba';
    ctx.fillRect(64, 150, 44, 200);
    ctx.strokeRect(64, 150, 44, 200);
    ctx.fillRect(276, 150, 44, 200);
    ctx.strokeRect(276, 150, 44, 200);
    ctx.fillStyle = '#3a342e';
    ctx.fillRect(28, 72, 328, 86);
    ctx.strokeRect(28, 72, 328, 86);
  } else if (key === 'barrel') {
    ctx.fillStyle = '#9c6e3b';
    ctx.beginPath();
    ctx.ellipse(192, 205, 104, 130, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.strokeStyle = '#241f1a';
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.moveTo(98, 155);
    ctx.lineTo(286, 155);
    ctx.moveTo(98, 255);
    ctx.lineTo(286, 255);
    ctx.stroke();
  } else if (key === 'pine_bamboo') {
    ctx.fillStyle = '#3c6a3f';
    ctx.beginPath();
    ctx.arc(146, 175, 86, 0, Math.PI * 2);
    ctx.arc(236, 195, 76, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  } else if (key === 'lantern') {
    ctx.fillStyle = '#8b8378';
    ctx.fillRect(156, 180, 72, 160);
    ctx.strokeRect(156, 180, 72, 160);
    ctx.fillStyle = '#f5ca64';
    ctx.fillRect(142, 118, 100, 68);
    ctx.strokeRect(142, 118, 100, 68);
    ctx.fillStyle = '#474139';
    ctx.beginPath();
    ctx.moveTo(106, 120);
    ctx.lineTo(192, 54);
    ctx.lineTo(278, 120);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  } else {
    ctx.fillStyle = '#736c63';
    ctx.beginPath();
    ctx.moveTo(46, 336);
    ctx.quadraticCurveTo(92, 120, 194, 96);
    ctx.quadraticCurveTo(300, 118, 344, 336);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }
}

/**
 * 邊緣泛洪自動去背演算法（Edge-Seeded Flood Fill）：
 * 從圖片四邊外圍執行泛洪搜尋，僅將連通外部的純白／近白底色（R,G,B > 240）
 * 轉為透明（Alpha = 0）並進行 1px 抗鋸齒柔化，完整保留建築白牆與燈籠紙面。
 */
export function floodFillCutoutCanvas(img: HTMLImageElement): HTMLCanvasElement {
  const maxDim = 768;
  const srcW = Math.max(1, img.naturalWidth || img.width || 512);
  const srcH = Math.max(1, img.naturalHeight || img.height || 512);
  const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
  const w = Math.max(8, Math.round(srcW * scale));
  const h = Math.max(8, Math.round(srcH * scale));

  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const total = w * h;
  const bgMask = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;

  const isBgPixel = (idx: number): boolean => {
    const o = idx * 4;
    const a = data[o + 3];
    if (a < 28) return true;
    const r = data[o];
    const g = data[o + 1];
    const b = data[o + 2];
    return r > 240 && g > 240 && b > 240;
  };

  const trySeed = (x: number, y: number) => {
    const idx = y * w + x;
    if (bgMask[idx] === 0 && isBgPixel(idx)) {
      bgMask[idx] = 1;
      queue[tail++] = idx;
    }
  };

  for (let x = 0; x < w; x++) {
    trySeed(x, 0);
    trySeed(x, h - 1);
  }
  for (let y = 1; y < h - 1; y++) {
    trySeed(0, y);
    trySeed(w - 1, y);
  }

  while (head < tail) {
    const idx = queue[head++];
    const x = idx % w;
    const y = (idx - x) / w;

    if (x > 0) {
      const n = idx - 1;
      if (bgMask[n] === 0 && isBgPixel(n)) {
        bgMask[n] = 1;
        queue[tail++] = n;
      }
    }
    if (x + 1 < w) {
      const n = idx + 1;
      if (bgMask[n] === 0 && isBgPixel(n)) {
        bgMask[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y > 0) {
      const n = idx - w;
      if (bgMask[n] === 0 && isBgPixel(n)) {
        bgMask[n] = 1;
        queue[tail++] = n;
      }
    }
    if (y + 1 < h) {
      const n = idx + w;
      if (bgMask[n] === 0 && isBgPixel(n)) {
        bgMask[n] = 1;
        queue[tail++] = n;
      }
    }
  }

  // Clear exterior background pixels to alpha = 0
  for (let i = 0; i < total; i++) {
    if (bgMask[i] === 1) {
      data[i * 4 + 3] = 0;
    }
  }

  // 1px anti-aliased edge softening on boundary pixels touching the flooded exterior
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      if (bgMask[i] === 1) continue;
      if (
        bgMask[i - 1] === 1 ||
        bgMask[i + 1] === 1 ||
        bgMask[i - w] === 1 ||
        bgMask[i + w] === 1
      ) {
        const o = i * 4;
        const lum = (data[o] + data[o + 1] + data[o + 2]) / 3;
        if (lum > 215) {
          const factor = Math.max(0.18, Math.min(1, (255 - lum) / 48));
          data[o + 3] = Math.round(data[o + 3] * factor);
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}

/**
 * 載入並快取去背後的物件 Canvas；若個別圖片載入失敗則安全退回程式繪製，絕不報錯。
 */
export function loadCutoutInkTexture(key: PropAssetKey): Promise<HTMLCanvasElement> {
  const cached = CUTOUT_CACHE.get(key);
  if (cached) return cached;

  const url = PROP_ASSET_URLS[key];
  const promise = new Promise<HTMLCanvasElement>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        resolve(floodFillCutoutCanvas(img));
      } catch {
        const fallback = document.createElement('canvas');
        paintProceduralFallbackProp(fallback, key);
        resolve(fallback);
      }
    };
    img.onerror = () => {
      const fallback = document.createElement('canvas');
      paintProceduralFallbackProp(fallback, key);
      resolve(fallback);
    };
    img.src = url;
  });

  CUTOUT_CACHE.set(key, promise);
  return promise;
}

function createDustCloudTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  // 多層柔邊徑向暈染構成水墨赭灰塵霧朵，兼顧淺底與暗夜場景辨識度
  const puffs: Array<[number, number, number, number]> = [
    [64, 66, 56, 0.92],
    [44, 62, 36, 0.72],
    [86, 62, 34, 0.72],
    [64, 46, 38, 0.78],
  ];
  for (const [px, py, rad, alpha] of puffs) {
    const grad = ctx.createRadialGradient(px, py, rad * 0.12, px, py, rad);
    grad.addColorStop(0, `rgba(178, 165, 146, ${(0.88 * alpha).toFixed(2)})`);
    grad.addColorStop(0.45, `rgba(132, 121, 106, ${(0.62 * alpha).toFixed(2)})`);
    grad.addColorStop(0.78, `rgba(74, 66, 58, ${(0.24 * alpha).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(60, 54, 48, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.generateMipmaps = false;
  return tex;
}

/** Pre-warm all 7 cutout ink textures when entering bunker mode. */
export function createBunkerGalleryTextures(_stage: StageConfig): BunkerGalleryTextures {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  const dustCloud = createDustCloudTexture();

  (Object.keys(PROP_ASSET_URLS) as PropAssetKey[]).forEach((k) => {
    void loadCutoutInkTexture(k);
  });

  return {
    courtyardRoad: tex,
    dustCloud,
    dispose: () => {
      tex.dispose();
      dustCloud.dispose();
    },
  };
}

/**
 * 將去背後的原始 Canvas 依據 `uvRect` 獨立裁切並繪製到該區塊專屬的 `384×384` Canvas 上，
 * 同時可調整背景層建築亮度（0.88）拉開前後景深。
 */
function renderUvSliceIntoBlockCanvas(
  target: HTMLCanvasElement,
  baseBackup: HTMLCanvasElement,
  sourceCanvas: HTMLCanvasElement,
  uv: UvRect,
  brightness: number,
  flipX = false,
): void {
  const w = target.width;
  const h = target.height;
  const sx = Math.max(0, Math.floor(uv.u0 * sourceCanvas.width));
  const sy = Math.max(0, Math.floor(uv.v0 * sourceCanvas.height));
  const sw = Math.max(2, Math.floor((uv.u1 - uv.u0) * sourceCanvas.width));
  const sh = Math.max(2, Math.floor((uv.v1 - uv.v0) * sourceCanvas.height));

  const ctx = target.getContext('2d')!;
  ctx.clearRect(0, 0, w, h);
  ctx.save();
  if (brightness < 0.99) {
    ctx.filter = `brightness(${brightness.toFixed(2)})`;
  }
  if (flipX) {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.drawImage(sourceCanvas, sx, sy, sw, sh, 0, 0, w, h);
  ctx.restore();

  // Save pristine base slice for deterministic crack & hole redraws
  const bCtx = baseBackup.getContext('2d')!;
  bCtx.clearRect(0, 0, w, h);
  bCtx.drawImage(target, 0, 0);
}

/** Deterministic PRNG for clean repeatable crack branches */
function seededRand(seed: number): () => number {
  let s = seed | 0 || 1337;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 0x85ebca6b);
    s = Math.imul(s ^ (s >>> 13), 0xc2b2ae35);
    return ((s ^ (s >>> 16)) >>> 0) / 4294967296;
  };
}

function makeJaggedRingPts(seed: number, verts = 11): number[] {
  const rand = seededRand(seed);
  const pts: number[] = [];
  for (let v = 0; v < verts; v++) {
    pts.push(0.68 + rand() * 0.52);
  }
  return pts;
}

/**
 * 確定性重繪建築區塊的完整累計損傷貼圖：
 * 1. 先繪製去背後的建築原圖 (`baseCanvas`)
 * 2. 依序重繪 `bundle.cracks` 全部歷史蜘蛛網裂紋與燻煙 (`source-atop`)
 * 3. 依序針對 `bundle.holes` 全部歷史破洞繪製深焦墨邊緣 (`source-atop`) 並以 `destination-out` 永久挖空
 * 確保任何受擊破洞只會持續累積擴大，在壓垮清空前絕不復原消失。
 */
export function redrawCoverDamage(bundle: CoverMeshBundle): void {
  const ctx = bundle.cardCtx;
  const w = bundle.cardCanvas.width;
  const h = bundle.cardCanvas.height;

  ctx.clearRect(0, 0, w, h);
  ctx.drawImage(bundle.baseCanvas, 0, 0);

  if (
    bundle.damageTier === 0 &&
    bundle.cracks.length === 0 &&
    bundle.holes.length === 0
  ) {
    bundle.dirtyDamageTex = false;
    bundle.cardTexture.needsUpdate = true;
    return;
  }

  ctx.save();

  // 1. 依序重畫所有累積龜裂與焦黑燻煙
  ctx.globalCompositeOperation = 'source-atop';
  ctx.strokeStyle = 'rgba(20, 15, 11, 0.92)';
  ctx.lineCap = 'round';
  for (const crack of bundle.cracks) {
    const rand = seededRand(crack.seed);
    const cx = crack.u * w;
    const cy = crack.v * h;
    const rays = crack.rays;
    for (let i = 0; i < rays; i++) {
      const ang = (i / rays) * Math.PI * 2 + (rand() - 0.5) * 0.45;
      const len = crack.radius * (1.7 + rand() * 1.55);
      const midR = len * 0.52;
      const mx = cx + Math.cos(ang + 0.16) * midR;
      const my = cy + Math.sin(ang + 0.16) * midR;
      const ex = cx + Math.cos(ang - 0.12) * len;
      const ey = cy + Math.sin(ang - 0.12) * len;
      ctx.lineWidth = bundle.damageTier >= 2 ? 3.8 : 2.8;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(mx, my);
      ctx.lineTo(ex, ey);
      ctx.stroke();

      if (i % 2 === 0) {
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(
          cx + Math.cos(ang + 0.55) * midR * 0.92,
          cy + Math.sin(ang + 0.55) * midR * 0.92,
        );
        ctx.stroke();
      }
    }

    const scorch = ctx.createRadialGradient(
      cx,
      cy,
      crack.radius * 0.55,
      cx,
      cy,
      crack.radius * 1.85,
    );
    scorch.addColorStop(0, 'rgba(18, 13, 10, 0.68)');
    scorch.addColorStop(0.55, 'rgba(26, 20, 15, 0.3)');
    scorch.addColorStop(1, 'rgba(26, 20, 15, 0)');
    ctx.fillStyle = scorch;
    ctx.beginPath();
    ctx.arc(cx, cy, crack.radius * 1.85, 0, Math.PI * 2);
    ctx.fill();

    // 藏寶微光：受損出現龜裂時自裂縫透出淡金／翠玉靈寶微光
    if (bundle.isTreasure) {
      const isGold = bundle.treasureTone !== 'jade';
      const glowGrad = ctx.createRadialGradient(
        cx,
        cy,
        2,
        cx,
        cy,
        crack.radius * 1.48,
      );
      glowGrad.addColorStop(
        0,
        isGold ? 'rgba(255, 224, 96, 0.72)' : 'rgba(72, 245, 168, 0.72)',
      );
      glowGrad.addColorStop(
        0.55,
        isGold ? 'rgba(255, 196, 48, 0.28)' : 'rgba(34, 206, 132, 0.28)',
      );
      glowGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = glowGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, crack.radius * 1.48, 0, Math.PI * 2);
      ctx.fill();

      ctx.save();
      ctx.strokeStyle = isGold
        ? 'rgba(255, 236, 128, 0.92)'
        : 'rgba(136, 255, 200, 0.92)';
      ctx.lineWidth = bundle.damageTier >= 2 ? 2.2 : 1.6;
      const tRand = seededRand(crack.seed);
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * Math.PI * 2 + (tRand() - 0.5) * 0.45;
        const len = crack.radius * (1.7 + tRand() * 1.55);
        const midR = len * 0.52;
        const mx = cx + Math.cos(ang + 0.16) * midR;
        const my = cy + Math.sin(ang + 0.16) * midR;
        const ex = cx + Math.cos(ang - 0.12) * len;
        const ey = cy + Math.sin(ang - 0.12) * len;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(mx, my);
        ctx.lineTo(ex, ey);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // 2. 依序挖出全部累積破洞並為尚未鏤空的洞緣描上深焦墨輪廓
  for (const hole of bundle.holes) {
    const cx = hole.u * w;
    const cy = hole.v * h;
    const verts = hole.ringPts.length;
    const pts: Array<[number, number]> = [];
    for (let v = 0; v < verts; v++) {
      const a = (v / verts) * Math.PI * 2;
      const rr = hole.radius * hole.ringPts[v];
      pts.push([cx + Math.cos(a) * rr, cy + Math.sin(a) * rr]);
    }

    ctx.globalCompositeOperation = 'source-atop';
    ctx.strokeStyle = '#140f0c';
    ctx.lineWidth = 8.5;
    ctx.beginPath();
    pts.forEach(([px, py], idx) =>
      idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py),
    );
    ctx.closePath();
    ctx.stroke();

    ctx.globalCompositeOperation = 'destination-out';
    ctx.fillStyle = '#000';
    ctx.beginPath();
    pts.forEach(([px, py], idx) =>
      idx === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py),
    );
    ctx.closePath();
    ctx.fill();
  }

  ctx.restore();
  bundle.dirtyDamageTex = false;
  bundle.cardTexture.needsUpdate = true;
}

/**
 * 記錄每次受擊於持久化 `holes` / `cracks` 陣列，並於 0.06s 節流窗口外重繪 CanvasTexture。
 * 即使在 0.06s 節流期內受到連射，座標仍完整保存並標記 `dirtyDamageTex = true`，稍後由 `flushPendingCoverDamage` 補畫。
 */
export function paintCoverDamage(
  bundle: CoverMeshBundle,
  tier: 0 | 1 | 2 | 3,
  hitU = 0.5,
  hitV = 0.5,
  nowSec = 0,
): void {
  const tierChanged = tier > bundle.damageTier;
  if (tier > bundle.damageTier) {
    bundle.damageTier = tier;
  }

  const u = Math.max(0.14, Math.min(0.86, hitU));
  const v = Math.max(0.14, Math.min(0.86, hitV));
  const seed = Math.round(
    u * 997 + v * 577 + bundle.holes.length * 131 + tier * 53 + 17,
  );
  const rand = seededRand(seed);
  const radius =
    tier === 0
      ? 18 + rand() * 7
      : tier === 1
        ? 25 + rand() * 9
        : tier === 2
          ? 34 + rand() * 11
          : 44 + rand() * 13;

  bundle.holes.push({
    u,
    v,
    radius,
    seed,
    ringPts: makeJaggedRingPts(seed + 19),
  });
  bundle.cracks.push({
    u,
    v,
    radius,
    seed: seed + 7,
    rays: 5 + tier * 2,
  });

  // 跨越重損／瀕毀階段時額外於屋角或邊緣崩出 1 處碎裂缺口（僅加一次，永久保留）
  if (tierChanged && tier >= 2) {
    const chipSeed = 4099 + tier * 173 + bundle.holes.length * 29;
    const chipRand = seededRand(chipSeed);
    const edgeU =
      tier === 2
        ? chipRand() < 0.5
          ? 0.16 + chipRand() * 0.16
          : 0.68 + chipRand() * 0.16
        : 0.22 + chipRand() * 0.56;
    const edgeV = 0.14 + chipRand() * 0.2;
    const chipRadius = 22 + chipRand() * 14;
    bundle.holes.push({
      u: edgeU,
      v: edgeV,
      radius: chipRadius,
      seed: chipSeed,
      ringPts: makeJaggedRingPts(chipSeed + 11, 9),
    });
    bundle.cracks.push({
      u: edgeU,
      v: edgeV,
      radius: chipRadius * 0.9,
      seed: chipSeed + 23,
      rays: 6,
    });
  }

  bundle.dirtyDamageTex = true;

  if (tierChanged || nowSec - bundle.lastDamageTexAt >= 0.06) {
    bundle.lastDamageTexAt = nowSec;
    redrawCoverDamage(bundle);
  }
}

export function flushPendingCoverDamage(
  bundle: CoverMeshBundle,
  nowSec: number,
): void {
  if (!bundle.dirtyDamageTex) return;
  if (nowSec - bundle.lastDamageTexAt < 0.06) return;
  bundle.lastDamageTexAt = nowSec;
  redrawCoverDamage(bundle);
}

interface StructureInstancePlan {
  assetKey: PropAssetKey;
  layer: 'back' | 'mid' | 'front';
  structureId: number;
  cx: number;
  z: number;
  scale: number;
  flipX: boolean;
  isBackgroundLayer: boolean;
}

const STRUCTURE_FOOTPRINT_WIDTH: Record<PropAssetKey, number> = {
  inn: 9.4,
  paifang: 6.9,
  teahouse: 6.6,
  pine_bamboo: 3.15,
  rock: 3.05,
  barrel: 2.1,
  lantern: 1.85,
};

function appendStructureBlocks(
  specs: DestructibleSpec[],
  plan: StructureInstancePlan,
  nextIdRef: { value: number },
): void {
  const { cx, z, scale, flipX, structureId, isBackgroundLayer } = plan;
  const mx = (relX: number) => cx + (flipX ? -relX : relX) * scale;
  const mOpen = (
    minRelX: number,
    maxRelX: number,
    minRelY: number,
    maxRelY: number,
  ) => ({
    minX: cx + (flipX ? -maxRelX : minRelX) * scale,
    maxX: cx + (flipX ? -minRelX : maxRelX) * scale,
    minY: minRelY * scale,
    maxY: maxRelY * scale,
  });
  const mSpot = (
    behavior: SpotBehavior,
    hideRel: [number, number, number],
    peekRel: [number, number, number],
    scaleMul?: number,
    altDirs?: Array<{ dx: number; dy: number; dz: number }>,
  ): AmbushSpotSpec => ({
    behavior,
    hideX: mx(hideRel[0]),
    hideY: hideRel[1] * scale,
    hideZ: z + hideRel[2],
    peekX: mx(peekRel[0]),
    peekY: peekRel[1] * scale,
    peekZ: z + peekRel[2],
    scaleMul,
    altPeekDirs: altDirs?.map((d) => ({
      dx: (flipX ? -d.dx : d.dx) * scale,
      dy: d.dy * scale,
      dz: d.dz,
    })),
  });

  if (plan.assetKey === 'inn') {
    const id1fL = nextIdRef.value++;
    const id1fD = nextIdRef.value++;
    const id1fR = nextIdRef.value++;
    const id2f = nextIdRef.value++;
    const idRoof = nextIdRef.value++;

    specs.push(
      {
        id: id1fL,
        structureId,
        kind: 'house_1f_left',
        assetKey: 'inn',
        tier: 'large',
        category: 'building',
        isBackgroundLayer,
        label: '客棧一樓左牆',
        x: mx(-3.0),
        y: 0,
        z,
        width: 3.1 * scale,
        height: 3.15 * scale,
        halfWidth: 1.5 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.05, v0: 0.58, u1: 0.38, v1: 0.93 },
        flipX,
        openings: [mOpen(-3.95, -2.15, 0.95, 2.35)],
        debrisStyle: 'wood',
        spots: [
          mSpot('window_1f', [-3.0, 0.65, -0.7], [-2.95, 0.88, 0.7], 0.88),
          mSpot('alley_peek', [-3.85, 0, -0.6], [-4.75, 0, 0.4]),
        ],
      },
      {
        id: id1fD,
        structureId,
        kind: 'house_1f_door',
        assetKey: 'inn',
        tier: 'large',
        category: 'building',
        isBackgroundLayer,
        label: '客棧一樓正門',
        x: mx(0),
        y: 0,
        z: z + 0.08,
        width: 2.95 * scale,
        height: 3.15 * scale,
        halfWidth: 1.4 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.38, v0: 0.58, u1: 0.62, v1: 0.93 },
        flipX,
        openings: [mOpen(-0.95, 0.95, 0.2, 2.55)],
        debrisStyle: 'wood',
        spots: [
          mSpot('doorway_rush', [0, 0, -0.78], [0, 0, 1.22], undefined, [
            { dx: 0.7, dy: 0, dz: 0.3 },
            { dx: -0.7, dy: 0, dz: 0.3 },
          ]),
        ],
      },
      {
        id: id1fR,
        structureId,
        kind: 'house_1f_right',
        assetKey: 'inn',
        tier: 'large',
        category: 'building',
        isBackgroundLayer,
        label: '客棧一樓右牆',
        x: mx(3.0),
        y: 0,
        z,
        width: 3.1 * scale,
        height: 3.15 * scale,
        halfWidth: 1.5 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.62, v0: 0.58, u1: 0.95, v1: 0.93 },
        flipX,
        openings: [mOpen(2.15, 3.95, 0.95, 2.35)],
        debrisStyle: 'wood',
        spots: [
          mSpot('window_1f', [3.0, 0.65, -0.7], [2.95, 0.88, 0.7], 0.88),
          mSpot('alley_peek', [3.75, 0, -0.6], [4.9, 0, 0.6]),
        ],
      },
      {
        id: id2f,
        structureId,
        kind: 'house_2f',
        assetKey: 'inn',
        tier: 'large',
        category: 'building',
        isBackgroundLayer,
        label: '客棧二樓陽台',
        x: mx(0),
        y: 3.0 * scale,
        z: z + 0.05,
        width: 9.0 * scale,
        height: 2.55 * scale,
        halfWidth: 4.3 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.05, v0: 0.36, u1: 0.95, v1: 0.6 },
        flipX,
        openings: [
          mOpen(-3.05, -1.05, 3.4, 5.0),
          mOpen(1.15, 3.15, 3.4, 5.0),
        ],
        supportIds: [id1fL, id1fD, id1fR],
        debrisStyle: 'wood',
        spots: [
          mSpot('window_2f', [-2.05, 3.3, -0.75], [-2.0, 3.42, 0.65], 0.86),
          mSpot('window_2f', [2.15, 3.3, -0.75], [2.1, 3.42, 0.65], 0.86),
        ],
      },
      {
        id: idRoof,
        structureId,
        kind: 'house_roof',
        assetKey: 'inn',
        tier: 'large',
        category: 'building',
        isBackgroundLayer,
        label: '客棧飛簷大屋頂',
        x: mx(0),
        y: 5.42 * scale,
        z: z + 0.1,
        width: 9.4 * scale,
        height: 3.1 * scale,
        halfWidth: 4.5 * scale,
        halfDepth: 0.5,
        uvRect: { u0: 0.05, v0: 0.08, u1: 0.95, v1: 0.37 },
        flipX,
        openings: [],
        supportIds: [id2f],
        debrisStyle: 'tile',
        spots: [
          mSpot('roof_ridge', [-1.75, 5.8, -0.8], [-1.75, 7.45, 0.25], 0.84),
          mSpot('roof_ridge', [1.75, 5.8, -0.8], [1.75, 7.45, 0.25], 0.84),
        ],
      },
    );
    return;
  }

  if (plan.assetKey === 'paifang') {
    const idL = nextIdRef.value++;
    const idR = nextIdRef.value++;
    const idTop = nextIdRef.value++;
    specs.push(
      {
        id: idL,
        structureId,
        kind: 'paifang_left',
        assetKey: 'paifang',
        tier: 'medium',
        category: 'building',
        isBackgroundLayer,
        label: '牌坊左石柱',
        x: mx(-1.9),
        y: 0,
        z,
        width: 2.55 * scale,
        height: 3.15 * scale,
        halfWidth: 1.05 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.04, v0: 0.54, u1: 0.42, v1: 0.89 },
        flipX,
        openings: [],
        debrisStyle: 'stone',
        spots: [mSpot('prop_peek', [-1.95, 0, -0.65], [-3.05, 0, 0.45])],
      },
      {
        id: idR,
        structureId,
        kind: 'paifang_right',
        assetKey: 'paifang',
        tier: 'medium',
        category: 'building',
        isBackgroundLayer,
        label: '牌坊右石柱',
        x: mx(1.9),
        y: 0,
        z,
        width: 2.55 * scale,
        height: 3.15 * scale,
        halfWidth: 1.05 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.58, v0: 0.54, u1: 0.96, v1: 0.89 },
        flipX,
        openings: [],
        debrisStyle: 'stone',
        spots: [mSpot('prop_peek', [1.9, 0, -0.65], [0.2, 0, 0.65])],
      },
      {
        id: idTop,
        structureId,
        kind: 'paifang_lintel',
        assetKey: 'paifang',
        tier: 'large',
        category: 'building',
        isBackgroundLayer,
        label: '牌坊橫匾瓦頂',
        x: mx(0),
        y: 2.95 * scale,
        z: z + 0.05,
        width: 6.9 * scale,
        height: 3.25 * scale,
        halfWidth: 3.35 * scale,
        halfDepth: 0.5,
        uvRect: { u0: 0.04, v0: 0.14, u1: 0.96, v1: 0.55 },
        flipX,
        openings: [],
        supportIds: [idL, idR],
        debrisStyle: 'tile',
        spots: [mSpot('roof_ridge', [0, 3.8, -0.8], [0, 5.55, 0.4], 0.86)],
      },
    );
    return;
  }

  if (plan.assetKey === 'teahouse') {
    const idShop = nextIdRef.value++;
    const idRoof = nextIdRef.value++;
    specs.push(
      {
        id: idShop,
        structureId,
        kind: 'teahouse_shop',
        assetKey: 'teahouse',
        tier: 'medium',
        category: 'building',
        isBackgroundLayer,
        label: '街邊茶肆店面',
        x: mx(0),
        y: 0,
        z,
        width: 6.2 * scale,
        height: 2.85 * scale,
        halfWidth: 2.9 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.05, v0: 0.52, u1: 0.95, v1: 0.84 },
        flipX,
        openings: [mOpen(-1.8, 1.7, 0.4, 2.3)],
        debrisStyle: 'wood',
        spots: [
          mSpot('window_1f', [-0.6, 0.25, -0.75], [-0.6, 0.72, 0.75], 0.88),
          mSpot('alley_peek', [1.6, 0, -0.65], [2.6, 0, 0.75]),
        ],
      },
      {
        id: idRoof,
        structureId,
        kind: 'teahouse_roof',
        assetKey: 'teahouse',
        tier: 'medium',
        category: 'building',
        isBackgroundLayer,
        label: '街邊茶肆瓦頂',
        x: mx(0),
        y: 2.7 * scale,
        z: z + 0.05,
        width: 6.6 * scale,
        height: 2.75 * scale,
        halfWidth: 3.1 * scale,
        halfDepth: 0.45,
        uvRect: { u0: 0.05, v0: 0.21, u1: 0.95, v1: 0.53 },
        flipX,
        openings: [],
        supportIds: [idShop],
        debrisStyle: 'tile',
        spots: [mSpot('roof_ridge', [0, 3.2, -0.8], [0, 4.95, 0.3], 0.85)],
      },
    );
    return;
  }

  if (plan.assetKey === 'pine_bamboo') {
    const id = nextIdRef.value++;
    specs.push({
      id,
      structureId,
      kind: 'pine_bamboo',
      assetKey: 'pine_bamboo',
      tier: 'small',
      category: 'prop',
      isBackgroundLayer,
      label: '古松翠竹',
      x: mx(0),
      y: 0,
      z,
      width: 3.12 * scale,
      height: 3.55 * scale,
      halfWidth: 1.28 * scale,
      halfDepth: 0.5,
      uvRect: { u0: 0.04, v0: 0.04, u1: 0.96, v1: 0.96 },
      flipX,
      openings: [],
      debrisStyle: 'foliage',
      spots: [mSpot('alley_peek', [0, 0, -0.75], [-1.35, 0, 0.35])],
    });
    return;
  }

  if (plan.assetKey === 'rock') {
    const id = nextIdRef.value++;
    specs.push({
      id,
      structureId,
      kind: 'rock',
      assetKey: 'rock',
      tier: 'medium',
      category: 'prop',
      isBackgroundLayer,
      label: '水墨巨岩',
      x: mx(0),
      y: 0,
      z,
      width: 3.0 * scale,
      height: 2.45 * scale,
      halfWidth: 1.32 * scale,
      halfDepth: 0.58,
      uvRect: { u0: 0.04, v0: 0.04, u1: 0.96, v1: 0.96 },
      flipX,
      openings: [],
      debrisStyle: 'stone',
      spots: [mSpot('prop_peek', [0, 0, -0.8], [1.45, 0, 0.1])],
    });
    return;
  }

  if (plan.assetKey === 'lantern') {
    const id = nextIdRef.value++;
    specs.push({
      id,
      structureId,
      kind: 'lantern',
      assetKey: 'lantern',
      tier: 'small',
      category: 'prop',
      isBackgroundLayer,
      label: '青石燈籠',
      x: mx(0),
      y: 0,
      z,
      width: 1.82 * scale,
      height: 2.7 * scale,
      halfWidth: 0.72 * scale,
      halfDepth: 0.5,
      uvRect: { u0: 0.04, v0: 0.04, u1: 0.96, v1: 0.96 },
      flipX,
      openings: [],
      debrisStyle: 'stone',
      spots: [mSpot('prop_peek', [0, 0, -0.7], [1.3, 0, -0.1])],
    });
    return;
  }

  // barrel
  const id = nextIdRef.value++;
  specs.push({
    id,
    structureId,
    kind: 'barrel',
    assetKey: 'barrel',
    tier: 'small',
    category: 'prop',
    isBackgroundLayer,
    label: '街面酒桶',
    x: mx(0),
    y: 0,
    z,
    width: 2.08 * scale,
    height: 2.12 * scale,
    halfWidth: 0.91 * scale,
    halfDepth: 0.55,
    uvRect: { u0: 0.04, v0: 0.04, u1: 0.96, v1: 0.96 },
    flipX,
    openings: [],
    debrisStyle: 'wood',
    spots: [mSpot('prop_peek', [0, 0, -0.7], [1.35, 0, 0])],
  });
}

function assignRowNonOverlappingX(
  items: Array<{ assetKey: PropAssetKey; scale: number }>,
  minX: number,
  maxX: number,
  minGap: number,
): number[] {
  if (items.length === 0) return [];
  const widths = items.map((it) => STRUCTURE_FOOTPRINT_WIDTH[it.assetKey] * it.scale);
  const totalOccupied = widths.reduce((acc, w) => acc + w, 0) + Math.max(0, items.length - 1) * minGap;
  const span = maxX - minX;
  const rawSlack = span - totalOccupied;

  // 若剛好極寬（例如兩座大客棧並排），按比例收斂間距確保絕不重疊且不溢出視野
  const gapScale = rawSlack < 0 ? 0.55 : 1;
  const effGap = minGap * gapScale;
  const slack = Math.max(0, span - widths.reduce((acc, w) => acc + w, 0) - (items.length - 1) * effGap);

  const weights: number[] = [];
  let weightSum = 0;
  for (let i = 0; i <= items.length; i++) {
    const wt = 0.35 + Math.random();
    weights.push(wt);
    weightSum += wt;
  }

  const centers: number[] = [];
  let cursor = minX + (weights[0] / weightSum) * slack;
  for (let i = 0; i < items.length; i++) {
    const w = widths[i];
    centers.push(cursor + w * 0.5);
    cursor += w + effGap + (weights[i + 1] / weightSum) * slack;
  }
  return centers;
}

/**
 * v1.5.4 動態秘境抽籤佈局：
 * 每次進入「秘境伏魔」關卡，從三層景深隨機抽取合計 **6～10 座（件）**可重複出現的建築／街面景物：
 * - 後排大型建築區（1～2 座）：客棧（5 區連鎖）、牌坊（3 區連鎖）、茶肆（2 區連鎖）
 * - 中景側翼掩護區（2～4 件）：茶肆、水墨巨岩、古松翠竹
 * - 前景邊角脆性區（2～4 件）：酒桶、青石燈籠、水墨巨岩
 * 並執行防重疊排布、重複元件水平鏡像（`flipX`）＋`±8%` 縮放變化＋深度微錯開，
 * 同時隨機挑選 **2～3 座**標記「藏寶微光」（龜裂時透出淡金／翠玉微光，≤50% 必掉戰術法寶）。
 */
export function buildDestructibleLayout(_stage: StageConfig): DestructibleSpec[] {
  const backPool: PropAssetKey[] = ['inn', 'paifang', 'teahouse'];
  const midPool: PropAssetKey[] = ['teahouse', 'rock', 'pine_bamboo'];
  const frontPool: PropAssetKey[] = ['barrel', 'lantern', 'rock'];
  const pickFrom = <T,>(arr: T[]): T => arr[Math.floor(Math.random() * arr.length)];

  const backCount = Math.random() < 0.62 ? 2 : 1;
  let midCount = 2 + Math.floor(Math.random() * 3); // 2..4
  let frontCount = 2 + Math.floor(Math.random() * 3); // 2..4

  while (backCount + midCount + frontCount > 10) {
    if (frontCount > 2 && frontCount >= midCount) frontCount -= 1;
    else if (midCount > 2) midCount -= 1;
    else frontCount -= 1;
  }
  while (backCount + midCount + frontCount < 6) {
    if (midCount < 4) midCount += 1;
    else frontCount += 1;
  }

  const backKeys: PropAssetKey[] = [];
  for (let i = 0; i < backCount; i++) {
    backKeys.push(pickFrom(backPool));
  }
  // 確保後排至少有一座建築主體（若抽中全茶肆仍維持豐富度；若皆為同款則鏡像區分）

  const midKeys: PropAssetKey[] = [];
  let midTeahouses = 0;
  for (let i = 0; i < midCount; i++) {
    let k = pickFrom(midPool);
    if (k === 'teahouse' && midTeahouses >= 1) {
      k = Math.random() < 0.5 ? 'rock' : 'pine_bamboo';
    }
    if (k === 'teahouse') midTeahouses += 1;
    midKeys.push(k);
  }

  const frontKeys: PropAssetKey[] = [];
  for (let i = 0; i < frontCount; i++) {
    frontKeys.push(pickFrom(frontPool));
  }

  const usedCount = new Map<PropAssetKey, number>();
  const lastFlip = new Map<PropAssetKey, boolean>();

  const buildRowTraits = (
    keys: PropAssetKey[],
    baseScaleMap?: Partial<Record<PropAssetKey, number>>,
  ) =>
    keys.map((assetKey) => {
      const count = usedCount.get(assetKey) ?? 0;
      usedCount.set(assetKey, count + 1);

      const baseScale = baseScaleMap?.[assetKey] ?? 1.0;
      const flipX =
        count === 0
          ? Math.random() < 0.35
          : !(lastFlip.get(assetKey) ?? false);
      lastFlip.set(assetKey, flipX);

      // 重複素材時套用 ±8% 縮放差異（0.92..1.08）與鏡像變化避免複製感
      const scaleJitter =
        count === 0
          ? 0.97 + Math.random() * 0.06
          : count % 2 === 1
            ? 0.92 + Math.random() * 0.04
            : 1.03 + Math.random() * 0.05;

      return {
        assetKey,
        scale: Number((baseScale * scaleJitter).toFixed(3)),
        flipX,
        repeatIndex: count,
      };
    });

  // 後排若兩座寬體同出，略微收斂基準比例使水平餘裕充沛
  const backTraits = buildRowTraits(
    backKeys,
    backCount === 2 ? { inn: 0.92, paifang: 0.95, teahouse: 0.96 } : undefined,
  );
  const midTraits = buildRowTraits(midKeys, { teahouse: 0.8 });
  const frontTraits = buildRowTraits(frontKeys, { rock: 0.92 });

  const backXs = assignRowNonOverlappingX(backTraits, -12.2, 12.2, 0.9);
  const midXs = assignRowNonOverlappingX(midTraits, -11.4, 11.4, 0.75);
  const frontXs = assignRowNonOverlappingX(frontTraits, -10.4, 10.4, 0.85);

  const plans: StructureInstancePlan[] = [];
  let nextStructureId = 1;

  backTraits.forEach((tr, idx) => {
    const baseZ = tr.assetKey === 'paifang' ? -4.65 : tr.assetKey === 'teahouse' ? -3.75 : -4.05;
    const zStagger = tr.repeatIndex > 0 ? (idx % 2 === 0 ? -0.32 : 0.32) : (Math.random() - 0.5) * 0.28;
    plans.push({
      assetKey: tr.assetKey,
      layer: 'back',
      structureId: nextStructureId++,
      cx: Number(backXs[idx].toFixed(2)),
      z: Number((baseZ + zStagger).toFixed(2)),
      scale: tr.scale,
      flipX: tr.flipX,
      isBackgroundLayer: true,
    });
  });

  midTraits.forEach((tr, idx) => {
    const baseZ = tr.assetKey === 'teahouse' ? -1.85 : tr.assetKey === 'pine_bamboo' ? -1.25 : -0.75;
    const zStagger = tr.repeatIndex > 0 ? (idx % 2 === 0 ? -0.38 : 0.34) : (Math.random() - 0.5) * 0.35;
    plans.push({
      assetKey: tr.assetKey,
      layer: 'mid',
      structureId: nextStructureId++,
      cx: Number(midXs[idx].toFixed(2)),
      z: Number((baseZ + zStagger).toFixed(2)),
      scale: tr.scale,
      flipX: tr.flipX,
      isBackgroundLayer: tr.assetKey === 'teahouse',
    });
  });

  frontTraits.forEach((tr, idx) => {
    const baseZ = tr.assetKey === 'barrel' ? 1.48 : tr.assetKey === 'lantern' ? 1.08 : 0.78;
    const zStagger = tr.repeatIndex > 0 ? (idx % 2 === 0 ? -0.28 : 0.28) : (Math.random() - 0.5) * 0.25;
    plans.push({
      assetKey: tr.assetKey,
      layer: 'front',
      structureId: nextStructureId++,
      cx: Number(frontXs[idx].toFixed(2)),
      z: Number((baseZ + zStagger).toFixed(2)),
      scale: tr.scale,
      flipX: tr.flipX,
      isBackgroundLayer: false,
    });
  });

  const specs: DestructibleSpec[] = [];
  const nextIdRef = { value: 1 };
  for (const p of plans) {
    appendStructureBlocks(specs, p, nextIdRef);
  }

  // 隨機選取 2～3 座邏輯建築／景物標記「藏寶微光」（優先選主樓門牆或中大型景物）
  const candidateStructureIds = plans
    .slice()
    .sort((a, b) => {
      const score = (k: PropAssetKey) =>
        k === 'inn' || k === 'paifang' || k === 'teahouse' ? 0 : k === 'rock' ? 1 : 2;
      return score(a.assetKey) - score(b.assetKey) || Math.random() - 0.5;
    })
    .map((p) => p.structureId);
  const treasureGoal = Math.min(
    candidateStructureIds.length,
    2 + (Math.random() < 0.5 ? 1 : 0),
  );

  for (let i = 0; i < treasureGoal; i++) {
    const sid = candidateStructureIds[i];
    const groupBlocks = specs.filter((sp) => sp.structureId === sid);
    const primary =
      groupBlocks.find((sp) => sp.kind === 'house_1f_door' || sp.kind === 'teahouse_shop') ??
      groupBlocks.find((sp) => sp.y <= 0.1) ??
      groupBlocks[0];
    if (primary) {
      primary.isTreasure = true;
      primary.treasureTone = i % 2 === 0 ? 'gold' : 'jade';
    }
  }

  return specs;
}

function buildSmokingRubbleGroup(
  spec: DestructibleSpec,
  regGeo: <T extends THREE.BufferGeometry>(g: T) => T,
  regMat: <T extends THREE.Material>(m: T) => T,
): THREE.Group {
  const rubble = new THREE.Group();
  const baseColor =
    spec.debrisStyle === 'wood'
      ? 0x5c3e26
      : spec.debrisStyle === 'tile'
        ? 0x3b3530
        : spec.debrisStyle === 'foliage'
          ? 0x395838
          : 0x625c53;
  const darkColor = 0x211c17;

  const mainMat = regMat(
    new THREE.MeshBasicMaterial({ color: baseColor, transparent: true, opacity: 0.96 }),
  );
  const darkMat = regMat(
    new THREE.MeshBasicMaterial({ color: darkColor, transparent: true, opacity: 0.92 }),
  );
  const smokeMat = regMat(
    new THREE.MeshBasicMaterial({
      color: 0x26211c,
      transparent: true,
      opacity: 0.45,
      depthWrite: false,
    }),
  );

  const spreadW = Math.max(1.2, spec.width * 0.42);
  const pieceCount = Math.min(11, Math.max(5, Math.round(spec.width * 1.4)));
  for (let i = 0; i < pieceCount; i++) {
    const px = ((i / Math.max(1, pieceCount - 1)) - 0.5) * spreadW * 1.7;
    const pz = ((i % 3) - 1) * 0.34;
    const isBeam = spec.debrisStyle === 'wood' || spec.debrisStyle === 'tile';
    const geo = isBeam
      ? regGeo(new THREE.BoxGeometry(0.42 + (i % 3) * 0.22, 0.16, 0.28))
      : regGeo(new THREE.DodecahedronGeometry(0.24 + (i % 3) * 0.08, 0));
    const piece = new THREE.Mesh(geo, i % 2 === 0 ? mainMat : darkMat);
    piece.position.set(px, 0.14 + (i % 2) * 0.1, pz);
    piece.rotation.set((i % 3) * 0.3, i * 0.9, (i % 2 === 0 ? 1 : -1) * 0.45);
    rubble.add(piece);
  }

  // Faint scorched ink dust mound & smoke puffs
  const mound = new THREE.Mesh(
    regGeo(new THREE.CircleGeometry(spreadW * 0.9, 14)),
    smokeMat,
  );
  mound.rotation.x = -Math.PI / 2;
  mound.position.y = 0.02;
  rubble.add(mound);

  return rubble;
}

/**
 * 為每一個建築切分區塊或道具建立獨立 `384×384` Canvas + `THREE.CanvasTexture`（絕無血條或數字）。
 */
export function createDestructibleMesh(
  spec: DestructibleSpec,
  _stage: StageConfig,
  maxAnisotropy = 4,
): CoverMeshBundle {
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];
  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const regMat = <T extends THREE.Material>(m: T): T => {
    ownedMaterials.push(m);
    return m;
  };

  const group = new THREE.Group();
  group.position.set(spec.x, spec.y, spec.z);

  const body = new THREE.Group();
  group.add(body);

  // 獨立 384x384 離屏 Canvas（每個區塊各自持有，互不污染）
  const cardCanvas = document.createElement('canvas');
  cardCanvas.width = 384;
  cardCanvas.height = 384;
  const cardCtx = cardCanvas.getContext('2d')!;
  const baseCanvas = document.createElement('canvas');
  baseCanvas.width = 384;
  baseCanvas.height = 384;

  // 預先繪製幾何骨架佔位直至去背貼圖非同步解析完成（毫秒級完成）
  const tempFallback = document.createElement('canvas');
  paintProceduralFallbackProp(tempFallback, spec.assetKey);
  const brightness = spec.isBackgroundLayer ? 0.88 : 1.0;
  const flipX = Boolean(spec.flipX);
  renderUvSliceIntoBlockCanvas(
    cardCanvas,
    baseCanvas,
    tempFallback,
    spec.uvRect,
    brightness,
    flipX,
  );

  const cardTexture = new THREE.CanvasTexture(cardCanvas);
  cardTexture.colorSpace = THREE.SRGBColorSpace;
  cardTexture.anisotropy = Math.max(1, Math.min(6, maxAnisotropy));
  cardTexture.minFilter = THREE.LinearFilter;
  cardTexture.magFilter = THREE.LinearFilter;
  cardTexture.generateMipmaps = false;

  const clipPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);

  const cardMat = regMat(
    new THREE.MeshBasicMaterial({
      map: cardTexture,
      transparent: true,
      alphaTest: 0.08,
      side: THREE.DoubleSide,
      clippingPlanes: [clipPlane],
    }),
  );

  const planeGeo = regGeo(new THREE.PlaneGeometry(spec.width, spec.height));
  planeGeo.translate(0, spec.height * 0.5, 0);
  const cardMesh = new THREE.Mesh(planeGeo, cardMat);
  cardMesh.renderOrder = spec.isBackgroundLayer ? 2 : 5;
  body.add(cardMesh);

  // Ground contact shadow on floor props (skip for upper 2F/roof layers)
  if (spec.y <= 0.1) {
    const shMat = regMat(
      new THREE.MeshBasicMaterial({
        color: 0x16120e,
        transparent: true,
        opacity: 0.42,
        depthWrite: false,
      }),
    );
    const shGeo = regGeo(new THREE.CircleGeometry(Math.max(0.9, spec.width * 0.46), 16));
    const sh = new THREE.Mesh(shGeo, shMat);
    sh.rotation.x = -Math.PI / 2;
    sh.scale.set(1, 0.36, 1);
    sh.position.y = 0.02;
    body.add(sh);
  }

  const rubbleGroup = buildSmokingRubbleGroup(spec, regGeo, regMat);
  rubbleGroup.position.y = -spec.y;
  rubbleGroup.visible = false;
  group.add(rubbleGroup);

  const bundle: CoverMeshBundle = {
    group,
    body,
    cardMesh,
    cardMat,
    clipPlane,
    cardTexture,
    cardCanvas,
    cardCtx,
    baseCanvas,
    rubbleGroup,
    swayParts: [],
    flashMaterials: [cardMat],
    ownedMaterials,
    ownedGeometries,
    tier: spec.tier,
    damageTier: 0,
    lastDamageTexAt: -10,
    holes: [],
    cracks: [],
    dirtyDamageTex: false,
    isBackgroundLayer: spec.isBackgroundLayer,
    brightness,
    flipX,
    isTreasure: Boolean(spec.isTreasure),
    treasureTone: spec.treasureTone ?? 'gold',
    halfWidth: spec.halfWidth,
    halfDepth: spec.halfDepth,
    height: spec.height,
    centerHeight: spec.height * 0.5,
    hitRadius: Math.max(spec.halfWidth * 0.88, 1.15),
    label: spec.label,
  };

  // Load real flood-filled cutout image and paint this block's UV slice
  void loadCutoutInkTexture(spec.assetKey).then((sourceCanvas) => {
    renderUvSliceIntoBlockCanvas(
      cardCanvas,
      baseCanvas,
      sourceCanvas,
      spec.uvRect,
      brightness,
      flipX,
    );
    // Re-apply all accumulated cracks & holes if player hit this block before load settled
    if (bundle.holes.length > 0 || bundle.cracks.length > 0 || bundle.damageTier > 0) {
      redrawCoverDamage(bundle);
    } else {
      cardTexture.needsUpdate = true;
    }
  });

  return bundle;
}

export function disposeCoverBundle(bundle: CoverMeshBundle): void {
  bundle.cardTexture.dispose();
  for (const g of bundle.ownedGeometries) g.dispose();
  for (const m of bundle.ownedMaterials) m.dispose();
}

/**
 * 建立「秘境伏魔」地面接地影捕捉層、前景軌道金線與遠景飄浮雲霧，
 * 讓 16～18 處手繪水墨去背建築群與 3D 主角／妖魔自然融於純淨留白底圖之前。
 */
export function buildBunkerArena(
  scene: THREE.Scene,
  stage: StageConfig,
  textures: BattleTextureSet,
  _galleryTex: BunkerGalleryTextures,
): WorldAnimatedHandles {
  const bgCfg = getBunkerBackdropConfig(stage.id);
  const handles: WorldAnimatedHandles = {
    haloRings: [],
    clouds: [],
    wisps: [],
    groundArray: null,
  };

  // Transparent ink contact-shadow plane along courtyard floor
  const shadowCatcher = new THREE.Mesh(
    new THREE.PlaneGeometry(120, 90),
    new THREE.ShadowMaterial({
      color: 0x16110c,
      opacity: bgCfg.groundShadowOpacity,
    }),
  );
  shadowCatcher.rotation.x = -Math.PI / 2;
  shadowCatcher.position.set(0, 0, -14);
  shadowCatcher.receiveShadow = true;
  scene.add(shadowCatcher);

  // Subtle golden horizontal lane rail beneath player (z = 8.25)
  const lineGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(21.5, 0.08),
    new THREE.MeshBasicMaterial({
      color: 0xd4a442,
      transparent: true,
      opacity: 0.38,
      depthWrite: false,
    }),
  );
  lineGlow.rotation.x = -Math.PI / 2;
  lineGlow.position.set(0, 0.025, 8.25);
  scene.add(lineGlow);

  // Soft ink-mist clouds drifting quietly in far upper distance
  for (let i = 0; i < 4; i++) {
    const cw = 9.5 + (i % 2) * 3.5;
    const ch = 2.0 + (i % 2) * 0.8;
    const cloud = new THREE.Mesh(
      new THREE.PlaneGeometry(cw, ch),
      new THREE.MeshBasicMaterial({
        map: textures.cloud,
        transparent: true,
        opacity: 0.14,
        depthWrite: false,
      }),
    );
    const bx = -16 + i * 11;
    cloud.position.set(bx, 10.8 + (i % 2) * 2.2, -32 - i * 3);
    scene.add(cloud);
    handles.clouds.push({
      mesh: cloud,
      baseX: bx,
      speed: 0.06 + (i % 2) * 0.03,
      phase: i * 1.6,
    });
  }

  return handles;
}
