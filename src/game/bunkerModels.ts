import * as THREE from 'three';
import type { StageConfig } from '../data/stages';
import type { BattleTextureSet } from './textures';
import type { WorldAnimatedHandles } from './models';

import { getBunkerBackdropConfig } from '../data/bunkerBackdrops';

export type DestructibleKind =
  | 'barrel_left'
  | 'barrel_right'
  | 'crate_left'
  | 'house_1f_left'
  | 'house_1f_right'
  | 'house_2f'
  | 'house_roof'
  | 'side_house'
  | 'alley_cover'
  | 'stone_lantern'
  | 'rock_boulder'
  | 'bamboo_fence'
  | 'barricade'
  | 'stone_arch'
  | 'totem_pillar'
  | 'bronze_cauldron'
  | 'jade_balustrade'
  | 'kiosk_pavilion'
  | 'ruin_wall';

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
  /** Allowed peek variation along X when leaning out */
  altPeekDirs?: Array<{ dx: number; dy: number; dz: number }>;
  /** Scale tweak for enemies nestled inside tighter windows */
  scaleMul?: number;
}

export interface DestructibleSpec {
  id: number;
  kind: DestructibleKind;
  category: 'prop' | 'building';
  label: string;
  /** Base world anchor (bottom-center of this destructible section) */
  x: number;
  y: number;
  z: number;
  /** Collision AABB half-extents relative to (x, y..y+height, z) */
  halfWidth: number;
  halfDepth: number;
  height: number;
  /** Optional window/door openings (world X/Y bounds) where peeking enemies take aim/hit priority */
  openings: Array<{ minX: number; maxX: number; minY: number; maxY: number }>;
  /** If ALL listed supportIds are destroyed, this upper section chain-collapses! */
  supportIds?: number[];
  /** Debris tint class */
  debrisStyle: 'wood' | 'stone' | 'tile' | 'foliage';
  /** Up to 4 staggered ambush positions attached to this cover */
  spots: AmbushSpotSpec[];
}

export interface CoverMeshBundle {
  group: THREE.Group;
  body: THREE.Group;
  /** Progressive chip pieces hidden as ratio drops below 0.75, 0.50, 0.25 */
  chipStage1: THREE.Group;
  chipStage2: THREE.Group;
  chipStage3: THREE.Group;
  /** Branching ink cracks & scorch marks revealed at <= 0.75, <= 0.50, <= 0.25 */
  crackStage1: THREE.Group;
  crackStage2: THREE.Group;
  crackStage3: THREE.Group;
  /** Swaying hanging signboard/lantern pivots animated subtly in render loop */
  swayParts: Array<{ obj: THREE.Object3D; phase: number; amp: number }>;
  /** Permanent low scorched rubble pile revealed once destroyed */
  rubbleGroup: THREE.Group;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarInnerWidth: number;
  flashMaterials: THREE.MeshStandardMaterial[];
  ownedMaterials: THREE.Material[];
  ownedGeometries: THREE.BufferGeometry[];
  halfWidth: number;
  halfDepth: number;
  height: number;
  centerHeight: number;
  hitRadius: number;
  label: string;
}

export interface BunkerGalleryTextures {
  plaster: THREE.CanvasTexture;
  timber: THREE.CanvasTexture;
  roofTile: THREE.CanvasTexture;
  barrelWood: THREE.CanvasTexture;
  courtyardRoad: THREE.CanvasTexture;
  signMain: THREE.CanvasTexture;
  signSide: THREE.CanvasTexture;
  dispose: () => void;
}

interface RealmPalette {
  plasterHex: string;
  plasterShade: string;
  plasterTint: number;
  timberHex: string;
  timberDark: number;
  stoneBase: number;
  stoneQuoin: number;
  roofHex: string;
  roofLine: string;
  roofRidge: number;
  roofTint: number;
  barrelHex: string;
  hoopColor: number;
  roadBase: string;
  roadStroke: string;
  accentGlow: number;
  foliage: number;
  signTextMain: string;
  signTextSide: string;
  signBg: string;
  signInk: string;
  pillarColor: number;
  sideWallTint: number;
}

function getRealmPalette(stage: StageConfig): RealmPalette {
  if (stage.realm === '人界') {
    const isBamboo = stage.themeId === 'mist_bamboo';
    const isTemple = stage.themeId === 'ancient_temple';
    return {
      plasterHex: isTemple ? '#d9cbb3' : '#eadbc2',
      plasterShade: '#b8a586',
      plasterTint: isTemple ? 0xe6dac4 : 0xf4e8d2,
      timberHex: '#6b472b',
      timberDark: 0x452d1a,
      stoneBase: 0x7a7366,
      stoneQuoin: 0x8d8678,
      roofHex: isBamboo ? '#536e5b' : '#b23c2c',
      roofLine: isBamboo ? '#2a3a2f' : '#5e1c14',
      roofRidge: isBamboo ? 0x3b4d40 : 0x7b281c,
      roofTint: isBamboo ? 0x9ab8a0 : 0xf2b9ad,
      barrelHex: '#c6995d',
      hoopColor: 0x36312c,
      roadBase: '#e4c788',
      roadStroke: '#c79e54',
      accentGlow: 0xf7cf65,
      foliage: isBamboo ? 0x3f6e45 : 0x4f783b,
      signTextMain: isTemple ? '古剎' : isBamboo ? '竹軒' : '醉仙',
      signTextSide: isTemple ? '禪院' : '茶酒',
      signBg: '#d8b77c',
      signInk: '#1e160f',
      pillarColor: 0x5c3b22,
      sideWallTint: 0xdccbb0,
    };
  }
  if (stage.realm === '靈界') {
    const isGhost = stage.themeId === 'ghost_ferry';
    const isPenglai = stage.themeId === 'penglai_island';
    return {
      plasterHex: isPenglai ? '#cadad4' : isGhost ? '#788488' : '#a89684',
      plasterShade: isPenglai ? '#92aba2' : '#4a5357',
      plasterTint: isPenglai ? 0xd9ece5 : isGhost ? 0x9aa9ae : 0xc5b29e,
      timberHex: isPenglai ? '#46585e' : '#312c2c',
      timberDark: 0x221f20,
      stoneBase: 0x4c5256,
      stoneQuoin: 0x626b70,
      roofHex: isPenglai ? '#2f7270' : isGhost ? '#294854' : '#6c382c',
      roofLine: '#152329',
      roofRidge: isPenglai ? 0xcfa852 : 0x3a5d66,
      roofTint: isPenglai ? 0x9fd8d2 : 0x8fb2bc,
      barrelHex: isPenglai ? '#6c8b86' : '#5a504b',
      hoopColor: isPenglai ? 0xc49c48 : 0x262426,
      roadBase: isGhost ? '#6d7572' : isPenglai ? '#c8c4a6' : '#a98d68',
      roadStroke: isGhost ? '#4c5350' : '#85704f',
      accentGlow: isGhost ? 0x3ef7b5 : isPenglai ? 0x6ce8e0 : 0xe86c36,
      foliage: isGhost ? 0x2d544c : 0x446858,
      signTextMain: isGhost ? '幽冥' : isPenglai ? '蓬萊' : '妖墟',
      signTextSide: isGhost ? '渡口' : '靈坊',
      signBg: isGhost ? '#4f5a5c' : '#a59a7f',
      signInk: isGhost ? '#9ffce0' : '#1b1714',
      pillarColor: isPenglai ? 0x375257 : 0x332d2d,
      sideWallTint: isGhost ? 0x7c8c92 : 0xb5a894,
    };
  }
  // 仙界 (Stages 7–9)
  const isApex = stage.themeId === 'nine_heavens_apex';
  return {
    plasterHex: isApex ? '#dad1c2' : '#f3ebda',
    plasterShade: '#b9aa8f',
    plasterTint: isApex ? 0xe0d6c5 : 0xfaf3e4,
    timberHex: '#8d2b20',
    timberDark: 0x5c1912,
    stoneBase: 0xd0c6b2,
    stoneQuoin: 0xe6decb,
    roofHex: isApex ? '#9e3824' : '#c9932e',
    roofLine: isApex ? '#42160c' : '#6f4c10',
    roofRidge: 0xe8bc52,
    roofTint: isApex ? 0xeb9c7a : 0xffe296,
    barrelHex: '#d5c7a2',
    hoopColor: 0xc99636,
    roadBase: isApex ? '#9c8e78' : '#e7d9b4',
    roadStroke: isApex ? '#756650' : '#c6b07c',
    accentGlow: isApex ? 0xffa64d : 0x56f0f5,
    foliage: 0x4d7e65,
    signTextMain: isApex ? '九霄' : stage.themeId === 'jade_pond' ? '瑤池' : '南天',
    signTextSide: isApex ? '魔殿' : '仙闕',
    signBg: '#2b1b14',
    signInk: '#ffd966',
    pillarColor: 0x9c2c21,
    sideWallTint: 0xe6dcc8,
  };
}

function makePropSpots(
  x: number,
  y: number,
  z: number,
  halfW: number,
  halfD: number,
  height: number,
  behavior: SpotBehavior = 'prop_peek',
  scaleMul = 0.9,
): AmbushSpotSpec[] {
  const side = Math.max(1.25, halfW + 0.72);
  const topRise = Math.max(0.55, Math.min(1.65, height * 0.42));
  const hideZ = z - halfD - 0.55;
  const peekZ = z + 0.15;
  return [
    {
      behavior,
      hideX: x,
      hideY: y,
      hideZ,
      peekX: x + (x <= 0 ? side : -side),
      peekY: y,
      peekZ,
      altPeekDirs: [
        { dx: -side, dy: 0, dz: halfD + 0.65 },
        { dx: side, dy: 0, dz: halfD + 0.65 },
        { dx: 0, dy: topRise, dz: halfD + 0.45 },
      ],
      scaleMul,
    },
    {
      behavior,
      hideX: x - halfW * 0.35,
      hideY: y,
      hideZ: hideZ - 0.5,
      peekX: x - side - 0.2,
      peekY: y,
      peekZ: peekZ - 0.15,
      altPeekDirs: [
        { dx: -side * 0.85, dy: 0, dz: halfD + 0.85 },
        { dx: 0.25, dy: topRise + 0.15, dz: halfD + 0.7 },
      ],
      scaleMul: scaleMul * 0.96,
    },
    {
      behavior,
      hideX: x + halfW * 0.35,
      hideY: y,
      hideZ: hideZ - 0.5,
      peekX: x + side + 0.2,
      peekY: y,
      peekZ: peekZ - 0.15,
      altPeekDirs: [
        { dx: side * 0.85, dy: 0, dz: halfD + 0.85 },
        { dx: -0.25, dy: topRise + 0.15, dz: halfD + 0.7 },
      ],
      scaleMul: scaleMul * 0.96,
    },
    {
      behavior,
      hideX: x,
      hideY: y,
      hideZ: hideZ - 1.05,
      peekX: x,
      peekY: y + topRise + 0.2,
      peekZ: z - 0.1,
      altPeekDirs: [
        { dx: -side * 1.05, dy: 0.1, dz: halfD + 1.2 },
        { dx: side * 1.05, dy: 0.1, dz: halfD + 1.2 },
      ],
      scaleMul: scaleMul * 0.92,
    },
  ];
}

function makeKioskSpots(x: number, y: number, z: number): AmbushSpotSpec[] {
  const lean = x <= 0 ? 1 : -1;
  return [
    {
      behavior: y > 1 ? 'window_2f' : 'window_1f',
      hideX: x,
      hideY: y + 0.85,
      hideZ: z - 0.85,
      peekX: x,
      peekY: y + 1.05,
      peekZ: z + 0.32,
      altPeekDirs: [
        { dx: 0, dy: 0.22, dz: 1.18 },
        { dx: lean * 0.45, dy: 0.2, dz: 1.18 },
      ],
      scaleMul: 0.86,
    },
    {
      behavior: 'balcony_sign',
      hideX: x + lean * 1.2,
      hideY: y + 1.85,
      hideZ: z - 0.55,
      peekX: x + lean * 2.15,
      peekY: y + 1.95,
      peekZ: z + 0.45,
      scaleMul: 0.82,
    },
    {
      behavior: 'roof_ridge',
      hideX: x - lean * 0.5,
      hideY: y + 3.05,
      hideZ: z - 0.75,
      peekX: x - lean * 0.35,
      peekY: y + 3.55,
      peekZ: z + 0.25,
      scaleMul: 0.84,
    },
    {
      behavior: y > 1 ? 'window_2f' : 'doorway_rush',
      hideX: x - lean * 1.1,
      hideY: y,
      hideZ: z - 0.9,
      peekX: x + lean * 2.35,
      peekY: y,
      peekZ: z + 0.6,
      scaleMul: 0.88,
    },
  ];
}

function makeArchSpots(x: number, z: number): AmbushSpotSpec[] {
  return [
    {
      behavior: 'doorway_rush',
      hideX: x,
      hideY: 0,
      hideZ: z - 1.3,
      peekX: x,
      peekY: 0,
      peekZ: z + 0.45,
      altPeekDirs: [
        { dx: 0, dy: 0, dz: 1.75 },
        { dx: -0.45, dy: 0, dz: 1.8 },
        { dx: 0.45, dy: 0, dz: 1.8 },
      ],
      scaleMul: 0.92,
    },
    {
      behavior: 'prop_peek',
      hideX: x - 1.45,
      hideY: 0,
      hideZ: z - 0.9,
      peekX: x - 2.45,
      peekY: 0,
      peekZ: z + 0.2,
      scaleMul: 0.9,
    },
    {
      behavior: 'prop_peek',
      hideX: x + 1.45,
      hideY: 0,
      hideZ: z - 0.9,
      peekX: x + 2.45,
      peekY: 0,
      peekZ: z + 0.2,
      scaleMul: 0.9,
    },
    {
      behavior: 'roof_ridge',
      hideX: x,
      hideY: 3.15,
      hideZ: z - 0.8,
      peekX: x,
      peekY: 3.65,
      peekZ: z + 0.15,
      scaleMul: 0.82,
    },
  ];
}

function makeRuinWallSpots(x: number, z: number): AmbushSpotSpec[] {
  return [
    {
      behavior: 'window_1f',
      hideX: x,
      hideY: 0.72,
      hideZ: z - 0.9,
      peekX: x,
      peekY: 0.92,
      peekZ: z + 0.28,
      scaleMul: 0.86,
    },
    {
      behavior: 'prop_peek',
      hideX: x - 1.2,
      hideY: 0,
      hideZ: z - 0.95,
      peekX: x - 2.45,
      peekY: 0,
      peekZ: z + 0.25,
      scaleMul: 0.9,
    },
    {
      behavior: 'prop_peek',
      hideX: x + 1.2,
      hideY: 0,
      hideZ: z - 0.95,
      peekX: x + 2.45,
      peekY: 0,
      peekZ: z + 0.25,
      scaleMul: 0.9,
    },
    {
      behavior: 'prop_peek',
      hideX: x,
      hideY: 1.55,
      hideZ: z - 0.85,
      peekX: x + 0.25,
      peekY: 2.25,
      peekZ: z + 0.15,
      scaleMul: 0.84,
    },
  ];
}

function makeSpec(
  id: number,
  kind: DestructibleKind,
  label: string,
  x: number,
  z: number,
  opts?: { y?: number; supportIds?: number[]; debris?: 'wood' | 'stone' | 'tile' | 'foliage' },
): DestructibleSpec {
  const y = opts?.y ?? 0;
  const supportIds = opts?.supportIds;

  switch (kind) {
    case 'barrel_left':
    case 'barrel_right':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.04,
        halfDepth: 0.96,
        height: 1.94,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'wood',
        spots: makePropSpots(x, y, z, 1.04, 0.96, 1.94, 'prop_peek', 0.9),
      };
    case 'crate_left':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.42,
        halfDepth: 1.02,
        height: 2.02,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'wood',
        spots: makePropSpots(x, y, z, 1.42, 1.02, 2.02, 'prop_peek', 0.9),
      };
    case 'alley_cover':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.65,
        halfDepth: 0.95,
        height: 1.85,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'foliage',
        spots: makePropSpots(x, y, z, 1.65, 0.95, 1.85, 'alley_peek', 0.88),
      };
    case 'stone_lantern':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 0.98,
        halfDepth: 0.92,
        height: 2.92,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: makePropSpots(x, y, z, 0.98, 0.92, 2.55, 'prop_peek', 0.88),
      };
    case 'rock_boulder':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.55,
        halfDepth: 1.1,
        height: 2.28,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: makePropSpots(x, y, z, 1.55, 1.1, 2.25, 'prop_peek', 0.9),
      };
    case 'bamboo_fence':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.85,
        halfDepth: 0.58,
        height: 2.35,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'foliage',
        spots: makePropSpots(x, y, z, 1.85, 0.58, 2.25, 'alley_peek', 0.88),
      };
    case 'barricade':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.82,
        halfDepth: 0.72,
        height: 2.05,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'wood',
        spots: makePropSpots(x, y, z, 1.82, 0.72, 2.0, 'alley_peek', 0.9),
      };
    case 'totem_pillar':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 0.96,
        halfDepth: 0.92,
        height: 4.35,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: [
          ...makePropSpots(x, y, z, 0.96, 0.92, 2.8, 'prop_peek', 0.88).slice(0, 3),
          {
            behavior: 'roof_ridge',
            hideX: x,
            hideY: y + 3.65,
            hideZ: z - 0.75,
            peekX: x,
            peekY: y + 4.18,
            peekZ: z + 0.15,
            scaleMul: 0.82,
          },
        ],
      };
    case 'bronze_cauldron':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.28,
        halfDepth: 1.15,
        height: 2.45,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: makePropSpots(x, y, z, 1.28, 1.15, 2.35, 'prop_peek', 0.9),
      };
    case 'jade_balustrade':
      return {
        id,
        kind,
        category: 'prop',
        label,
        x,
        y,
        z,
        halfWidth: 1.92,
        halfDepth: 0.56,
        height: 1.72,
        openings: [],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: makePropSpots(x, y, z, 1.92, 0.56, 1.72, 'prop_peek', 0.9),
      };
    case 'stone_arch':
      return {
        id,
        kind,
        category: 'building',
        label,
        x,
        y,
        z,
        halfWidth: 2.05,
        halfDepth: 0.82,
        height: 3.95,
        openings: [{ minX: x - 0.96, maxX: x + 0.96, minY: y + 0.05, maxY: y + 2.75 }],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: makeArchSpots(x, z),
      };
    case 'ruin_wall':
      return {
        id,
        kind,
        category: 'building',
        label,
        x,
        y,
        z,
        halfWidth: 2.0,
        halfDepth: 0.65,
        height: 2.75,
        openings: [{ minX: x - 0.72, maxX: x + 0.72, minY: y + 0.85, maxY: y + 2.25 }],
        supportIds,
        debrisStyle: opts?.debris ?? 'stone',
        spots: makeRuinWallSpots(x, z),
      };
    case 'side_house':
      return {
        id,
        kind,
        category: 'building',
        label,
        x,
        y,
        z,
        halfWidth: 2.35,
        halfDepth: 1.55,
        height: 6.2,
        openings: [{ minX: x - 0.95, maxX: x + 0.95, minY: y + 3.0, maxY: y + 4.85 }],
        supportIds,
        debrisStyle: opts?.debris ?? 'tile',
        spots: [
          {
            behavior: 'window_2f',
            hideX: x,
            hideY: y + 2.4,
            hideZ: z - 0.9,
            peekX: x,
            peekY: y + 3.3,
            peekZ: z + 1.35,
            scaleMul: 0.84,
          },
          {
            behavior: 'alley_peek',
            hideX: x - 1.2,
            hideY: y,
            hideZ: z - 1.1,
            peekX: x - 2.9,
            peekY: y,
            peekZ: z + 1.2,
            scaleMul: 0.88,
          },
          {
            behavior: 'alley_peek',
            hideX: x + 1.2,
            hideY: y,
            hideZ: z - 1.1,
            peekX: x + 2.9,
            peekY: y,
            peekZ: z + 1.2,
            scaleMul: 0.88,
          },
          {
            behavior: 'roof_ridge',
            hideX: x,
            hideY: y + 5.3,
            hideZ: z - 1.1,
            peekX: x,
            peekY: y + 6.35,
            peekZ: z + 0.35,
            scaleMul: 0.78,
          },
        ],
      };
    case 'kiosk_pavilion':
    default:
      return {
        id,
        kind: 'kiosk_pavilion',
        category: 'building',
        label,
        x,
        y,
        z,
        halfWidth: 2.05,
        halfDepth: 1.25,
        height: 3.95,
        openings: [{ minX: x - 1.02, maxX: x + 1.02, minY: y + 0.72, maxY: y + 2.65 }],
        supportIds,
        debrisStyle: opts?.debris ?? 'tile',
        spots: makeKioskSpots(x, y, z),
      };
  }
}

/**
 * Returns a bespoke 9-piece destructible layout for each of the 9 stages,
 * framing the open central vista of each stage's hand-painted ink-wash backdrop
 * so iconic landmarks stay unobstructed while preserving multi-elevation arcade gameplay.
 */
export function buildDestructibleLayout(stage: StageConfig): DestructibleSpec[] {
  switch (stage.id) {
    case 1:
      // 壹・青雲山腳 — Keep central winding stone steps & vermilion mountain gate wide open!
      return [
        makeSpec(0, 'barrel_left', '左前酒桶', -7.2, 2.5, { debris: 'wood' }),
        makeSpec(1, 'barrel_right', '右前酒桶', 7.2, 2.5, { debris: 'wood' }),
        makeSpec(2, 'crate_left', '山道茶箱', -4.7, -1.6, { debris: 'wood' }),
        makeSpec(3, 'rock_boulder', '階畔青苔岩', 4.9, -1.8, { debris: 'stone' }),
        makeSpec(4, 'rock_boulder', '左崖青石岩', -8.8, -1.8, { debris: 'stone' }),
        makeSpec(5, 'barricade', '古松木柵', 8.5, -1.9, { debris: 'wood' }),
        makeSpec(6, 'kiosk_pavilion', '山門左亭閣', -8.2, -6.2, { debris: 'tile' }),
        makeSpec(7, 'kiosk_pavilion', '松林右望亭', 8.4, -6.2, { debris: 'tile' }),
        makeSpec(8, 'alley_cover', '松蔭灌木堆', 11.2, -4.4, { debris: 'foliage' }),
      ];

    case 2:
      // 貳・迷霧竹林 — Symmetrical mossy stone lanterns & bamboo fences framing the flagstone path!
      return [
        makeSpec(0, 'stone_lantern', '前左石燈籠', -6.6, 2.7, { debris: 'stone' }),
        makeSpec(1, 'stone_lantern', '前右石燈籠', 6.6, 2.7, { debris: 'stone' }),
        makeSpec(2, 'stone_lantern', '中左石燈籠', -5.2, -1.9, { debris: 'stone' }),
        makeSpec(3, 'stone_lantern', '中右石燈籠', 5.2, -1.9, { debris: 'stone' }),
        makeSpec(4, 'bamboo_fence', '左岸青竹籬', -9.2, -0.8, { debris: 'foliage' }),
        makeSpec(5, 'bamboo_fence', '右岸青竹籬', 9.2, -0.8, { debris: 'foliage' }),
        makeSpec(6, 'barrel_left', '竹釀藥酒桶', -8.9, 3.0, { debris: 'wood' }),
        makeSpec(7, 'kiosk_pavilion', '竹軒觀霧亭', -8.6, -6.4, { debris: 'tile' }),
        makeSpec(8, 'alley_cover', '密竹石叢', 8.6, -5.8, { debris: 'foliage' }),
      ];

    case 3:
      // 參・古剎荒村 — Left-flank 2-story stacked ruin watch-house (chain collapse!) + right broken stone archway & cottage, keeping hilltop temple & crescent moon open!
      return [
        makeSpec(0, 'barrel_left', '左前舊酒桶', -6.9, 2.6, { debris: 'wood' }),
        makeSpec(1, 'barrel_right', '右前舊酒桶', 7.4, 2.6, { debris: 'wood' }),
        makeSpec(2, 'ruin_wall', '荒村左殘垣', -4.9, -1.4, { debris: 'stone' }),
        makeSpec(3, 'ruin_wall', '荒村破樓一樓', -9.0, -5.2, { debris: 'stone' }),
        makeSpec(4, 'kiosk_pavilion', '荒村破樓二樓', -9.0, -5.2, {
          y: 2.55,
          supportIds: [3],
          debris: 'tile',
        }),
        makeSpec(5, 'stone_arch', '殘破石牌坊', 5.3, -2.2, { debris: 'stone' }),
        makeSpec(6, 'crate_left', '棄置破木箱', 9.2, -0.9, { debris: 'wood' }),
        makeSpec(7, 'side_house', '古村東側屋', 9.4, -7.8, { debris: 'tile' }),
        makeSpec(8, 'alley_cover', '枯藤雜草堆', 11.4, -4.0, { debris: 'foliage' }),
      ];

    case 4:
      // 肆・幽冥渡口 — Dark cyan pier, mossy gate left, jade soul lanterns & black reefs keeping ferry boat & green wisps open!
      return [
        makeSpec(0, 'barrel_left', '左前鎮魂甕', -7.2, 2.6, { debris: 'stone' }),
        makeSpec(1, 'barrel_right', '右前鎮魂甕', 7.2, 2.6, { debris: 'stone' }),
        makeSpec(2, 'barricade', '腐木棧橋柵', -6.5, -1.5, { debris: 'wood' }),
        makeSpec(3, 'stone_arch', '幽冥鬼門坊', -8.0, -5.8, { debris: 'stone' }),
        makeSpec(4, 'stone_lantern', '渡口鬼火燈', -4.1, -3.5, { debris: 'stone' }),
        makeSpec(5, 'crate_left', '沉船靈木箱', 4.6, -1.8, { debris: 'wood' }),
        makeSpec(6, 'rock_boulder', '黑水礁石', 8.4, -2.0, { debris: 'stone' }),
        makeSpec(7, 'kiosk_pavilion', '幽魂望樓', 8.9, -6.3, { debris: 'tile' }),
        makeSpec(8, 'rock_boulder', '冥岸鬼岩', 11.4, -4.8, { debris: 'stone' }),
      ];

    case 5:
      // 伍・萬妖荒原 — Ancient carved runic totem pillars & black desert boulders echoing the painting!
      return [
        makeSpec(0, 'barrel_left', '荒原皮囊桶', -7.6, 2.7, { debris: 'wood' }),
        makeSpec(1, 'crate_left', '行軍破木箱', 7.6, 2.5, { debris: 'wood' }),
        makeSpec(2, 'totem_pillar', '左翼圖騰柱', -7.4, -2.4, { debris: 'stone' }),
        makeSpec(3, 'totem_pillar', '右翼圖騰柱', 7.4, -2.4, { debris: 'stone' }),
        makeSpec(4, 'rock_boulder', '黑曜沙岩', -4.5, -1.2, { debris: 'stone' }),
        makeSpec(5, 'rock_boulder', '裂風巨石', 4.6, -1.5, { debris: 'stone' }),
        makeSpec(6, 'totem_pillar', '遠古荒碑', -5.6, -7.0, { debris: 'stone' }),
        makeSpec(7, 'rock_boulder', '斷崖黑岩', -10.2, -5.2, { debris: 'stone' }),
        makeSpec(8, 'barricade', '枯骨木柵', 9.6, -5.6, { debris: 'wood' }),
      ];

    case 6:
      // 陸・蓬萊仙島 — Carved crane huabiao pillars, teal cliff pavilion & jade lanterns framing cloud sea & suspended stair bridge!
      return [
        makeSpec(0, 'barrel_left', '雲海仙釀罇', -7.3, 2.6, { debris: 'stone' }),
        makeSpec(1, 'barrel_right', '青玉靈泉甕', 7.3, 2.6, { debris: 'stone' }),
        makeSpec(2, 'totem_pillar', '前右仙鶴柱', 4.9, -1.6, { debris: 'stone' }),
        makeSpec(3, 'totem_pillar', '守崖華表柱', 9.4, -2.0, { debris: 'stone' }),
        makeSpec(4, 'stone_lantern', '懸橋青玉燈', -4.7, -2.0, { debris: 'stone' }),
        makeSpec(5, 'stone_lantern', '仙崖玉燈', 7.4, -5.8, { debris: 'stone' }),
        makeSpec(6, 'kiosk_pavilion', '懸崖觀雲亭', -8.8, -5.6, { debris: 'tile' }),
        makeSpec(7, 'rock_boulder', '蒼松浮岩', -9.4, -0.7, { debris: 'stone' }),
        makeSpec(8, 'totem_pillar', '雲橋石柱', -5.2, -7.2, { debris: 'stone' }),
      ];

    case 7:
      // 柒・南天門前 — White jade railings, golden thunder-pattern cauldrons & side gatehouse leaving South Heaven Gate wide open!
      return [
        makeSpec(0, 'jade_balustrade', '左前白玉欄', -6.8, 2.6, { debris: 'stone' }),
        makeSpec(1, 'jade_balustrade', '右前白玉欄', 6.8, 2.6, { debris: 'stone' }),
        makeSpec(2, 'bronze_cauldron', '左尊雷紋鼎', -5.5, -1.8, { debris: 'stone' }),
        makeSpec(3, 'bronze_cauldron', '右尊雷紋鼎', 5.7, -1.8, { debris: 'stone' }),
        makeSpec(4, 'barrel_left', '左金箍玉罇', -9.5, 0.8, { debris: 'stone' }),
        makeSpec(5, 'barrel_right', '右金箍玉罇', 9.5, 0.8, { debris: 'stone' }),
        makeSpec(6, 'kiosk_pavilion', '守門仙亭', -8.9, -6.0, { debris: 'tile' }),
        makeSpec(7, 'totem_pillar', '蟠龍金華表', 9.6, -5.6, { debris: 'stone' }),
        makeSpec(8, 'stone_lantern', '南天玉燈', -4.6, -6.8, { debris: 'stone' }),
      ];

    case 8:
      // 捌・瑤池幻境 — Golden lotus vessels, twin lakeside pavilions & jade railings framing the mirror pond & golden rune circles!
      return [
        makeSpec(0, 'barrel_left', '左金蓮玉缸', -7.2, 2.7, { debris: 'stone' }),
        makeSpec(1, 'barrel_right', '右金蓮玉缸', 7.2, 2.7, { debris: 'stone' }),
        makeSpec(2, 'stone_lantern', '左畔蓮花燈', -5.3, -1.6, { debris: 'stone' }),
        makeSpec(3, 'stone_lantern', '右畔蓮花燈', 5.3, -1.6, { debris: 'stone' }),
        makeSpec(4, 'jade_balustrade', '左水榭玉欄', -9.3, 0.2, { debris: 'stone' }),
        makeSpec(5, 'jade_balustrade', '右水榭玉欄', 9.3, 0.2, { debris: 'stone' }),
        makeSpec(6, 'kiosk_pavilion', '西岸水榭亭', -8.8, -5.8, { debris: 'tile' }),
        makeSpec(7, 'kiosk_pavilion', '東岸水榭亭', 8.8, -5.8, { debris: 'tile' }),
        makeSpec(8, 'bronze_cauldron', '金絲香爐鼎', 5.4, -6.0, { debris: 'stone' }),
      ];

    case 9:
    default:
      // 玖・九重天巔 — Symmetrical grand cauldrons, jade railings & huabiao pillars leaving the glowing Taiji Bagua circle & heavenly palace open for the Boss!
      return [
        makeSpec(0, 'jade_balustrade', '左壇白玉欄', -7.3, 2.7, { debris: 'stone' }),
        makeSpec(1, 'jade_balustrade', '右壇白玉欄', 7.3, 2.7, { debris: 'stone' }),
        makeSpec(2, 'bronze_cauldron', '左鎮殿雷紋鼎', -5.9, -1.4, { debris: 'stone' }),
        makeSpec(3, 'bronze_cauldron', '右鎮殿雷紋鼎', 5.9, -1.4, { debris: 'stone' }),
        makeSpec(4, 'barrel_left', '赤金靈酒罇', -9.7, 0.8, { debris: 'stone' }),
        makeSpec(5, 'barrel_right', '赤金仙露罇', 9.7, 0.8, { debris: 'stone' }),
        makeSpec(6, 'totem_pillar', '左天宮華表', -5.4, -6.3, { debris: 'stone' }),
        makeSpec(7, 'totem_pillar', '右天宮華表', 5.4, -6.3, { debris: 'stone' }),
        makeSpec(8, 'kiosk_pavilion', '九霄偏殿樓', -9.5, -5.8, { debris: 'tile' }),
      ];
  }
}

function makeCanvasTexture(
  w: number,
  h: number,
  maxAniso: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = maxAniso;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export function createBunkerGalleryTextures(
  stage: StageConfig,
  maxAniso: number,
): BunkerGalleryTextures {
  const pal = getRealmPalette(stage);

  // 1. Hand-inked plaster wall with subtle brush wash & fine mortar speckles
  const plaster = makeCanvasTexture(256, 256, maxAniso, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, pal.plasterHex);
    g.addColorStop(1, pal.plasterShade);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);

    // Subtle watercolor blotches
    for (let i = 0; i < 42; i++) {
      const rx = ((i * 73) % w);
      const ry = ((i * 131) % h);
      const rad = 18 + (i % 5) * 12;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,250,240,0.09)' : 'rgba(54,42,30,0.06)';
      ctx.beginPath();
      ctx.arc(rx, ry, rad, 0, Math.PI * 2);
      ctx.fill();
    }
    // Fine weathered ink speckles & horizontal plaster trowel streaks
    for (let i = 0; i < 180; i++) {
      const x = (i * 97) % w;
      const y = (i * 53) % h;
      ctx.fillStyle = 'rgba(42,34,26,0.07)';
      ctx.fillRect(x, y, 8 + (i % 14), 1.5);
    }
  });

  // 2. Dark hand-brushed timber grain
  const timber = makeCanvasTexture(128, 256, maxAniso, (ctx, w, h) => {
    ctx.fillStyle = pal.timberHex;
    ctx.fillRect(0, 0, w, h);
    for (let x = 0; x < w; x += 4) {
      ctx.fillStyle = x % 8 === 0 ? 'rgba(18,12,8,0.28)' : 'rgba(255,228,186,0.07)';
      ctx.fillRect(x, 0, 2, h);
    }
    for (let i = 0; i < 16; i++) {
      ctx.strokeStyle = 'rgba(22,14,8,0.22)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      const bx = (i * 19) % w;
      ctx.moveTo(bx, 0);
      ctx.bezierCurveTo(bx + 5, h * 0.35, bx - 4, h * 0.7, bx + 2, h);
      ctx.stroke();
    }
  });

  // 3. Overlapping ancient Chinese roof tiles (筒瓦)
  const roofTile = makeCanvasTexture(256, 256, maxAniso, (ctx, w, h) => {
    ctx.fillStyle = pal.roofHex;
    ctx.fillRect(0, 0, w, h);

    const rows = 8;
    const cols = 10;
    const rh = h / rows;
    const cw = w / cols;

    for (let r = 0; r < rows; r++) {
      const y = r * rh;
      const rowGrad = ctx.createLinearGradient(0, y, 0, y + rh);
      rowGrad.addColorStop(0, 'rgba(255,244,225,0.18)');
      rowGrad.addColorStop(0.65, 'rgba(0,0,0,0.02)');
      rowGrad.addColorStop(1, 'rgba(18,10,8,0.34)');
      ctx.fillStyle = rowGrad;
      ctx.fillRect(0, y, w, rh);

      // Horizontal overlapping tile drip line
      ctx.strokeStyle = pal.roofLine;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      for (let c = 0; c < cols; c++) {
        ctx.arc(c * cw + cw * 0.5, y + rh - 2, cw * 0.5, 0, Math.PI, false);
      }
      ctx.stroke();
    }
    // Vertical tile flutes
    for (let c = 0; c <= cols; c++) {
      const x = c * cw;
      ctx.fillStyle = 'rgba(20,12,10,0.32)';
      ctx.fillRect(x - 1.5, 0, 3, h);
      ctx.fillStyle = 'rgba(255,245,228,0.16)';
      ctx.fillRect(x + 2, 0, 2.5, h);
    }
  }, 2, 1);

  // 4. Banded wooden wine barrel staves
  const barrelWood = makeCanvasTexture(256, 256, maxAniso, (ctx, w, h) => {
    ctx.fillStyle = pal.barrelHex;
    ctx.fillRect(0, 0, w, h);
    const staves = 12;
    const sw = w / staves;
    for (let i = 0; i < staves; i++) {
      const x = i * sw;
      const shade = (i % 3 === 0 ? 0.08 : i % 3 === 1 ? -0.05 : 0.02);
      ctx.fillStyle =
        shade > 0 ? `rgba(255,242,210,${shade})` : `rgba(38,24,12,${-shade})`;
      ctx.fillRect(x, 0, sw, h);
      ctx.fillStyle = 'rgba(28,18,10,0.58)';
      ctx.fillRect(x, 0, 2.2, h);
      // Wood grain knot streaks
      ctx.fillStyle = 'rgba(42,26,12,0.16)';
      ctx.fillRect(x + sw * 0.42, (i * 41) % 140, 2, 65);
    }
    // Top & bottom subtle vignette shadow
    const vg = ctx.createLinearGradient(0, 0, 0, h);
    vg.addColorStop(0, 'rgba(24,16,8,0.34)');
    vg.addColorStop(0.2, 'rgba(0,0,0,0)');
    vg.addColorStop(0.8, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(24,16,8,0.42)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, w, h);
  });

  // 5. Sunlit brushed sandy-earth & flagstone courtyard street
  const courtyardRoad = makeCanvasTexture(512, 512, maxAniso, (ctx, w, h) => {
    ctx.fillStyle = pal.roadBase;
    ctx.fillRect(0, 0, w, h);
    // Longitudinal hand-inked sandy brush trails (just like classic arcade painted earth!)
    for (let i = 0; i < 240; i++) {
      const x = (i * 29) % w;
      const y = (i * 83) % h;
      const len = 40 + (i % 6) * 28;
      ctx.fillStyle =
        i % 3 === 0 ? pal.roadStroke : 'rgba(255,246,220,0.22)';
      ctx.globalAlpha = 0.28 + (i % 4) * 0.08;
      ctx.fillRect(x, y, 2 + (i % 3), len);
    }
    ctx.globalAlpha = 1;
    // Scattered warm pebbles & subtle stone seams
    for (let i = 0; i < 95; i++) {
      const x = (i * 113) % w;
      const y = (i * 67) % h;
      ctx.fillStyle = 'rgba(62,48,30,0.16)';
      ctx.fillRect(x, y, 6 + (i % 9), 2.2);
    }
  }, 3, 3);

  const drawSign = (text: string) =>
    makeCanvasTexture(128, 192, maxAniso, (ctx, w, h) => {
      ctx.fillStyle = pal.signBg;
      ctx.fillRect(0, 0, w, h);
      // Wood frame lines
      ctx.strokeStyle = pal.signInk;
      ctx.lineWidth = 7;
      ctx.strokeRect(7, 7, w - 14, h - 14);
      ctx.lineWidth = 2;
      ctx.strokeRect(15, 15, w - 30, h - 30);

      // Vertical brushed characters
      ctx.fillStyle = pal.signInk;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 58px "Ma Shan Zheng", "DFKai-SB", "BiauKai", serif';
      const chars = Array.from(text);
      if (chars.length === 2) {
        ctx.fillText(chars[0], w * 0.5, h * 0.34);
        ctx.fillText(chars[1], w * 0.5, h * 0.69);
      } else {
        ctx.fillText(text, w * 0.5, h * 0.52);
      }
      // Tiny vermilion stamp corner
      ctx.fillStyle = '#a83226';
      ctx.fillRect(w - 30, h - 30, 12, 12);
    });

  const signMain = drawSign(pal.signTextMain);
  const signSide = drawSign(pal.signTextSide);

  return {
    plaster,
    timber,
    roofTile,
    barrelWood,
    courtyardRoad,
    signMain,
    signSide,
    dispose: () => {
      plaster.dispose();
      timber.dispose();
      roofTile.dispose();
      barrelWood.dispose();
      courtyardRoad.dispose();
      signMain.dispose();
      signSide.dispose();
    },
  };
}

/**
 * Builds one richly composite, progressively destructible structure/prop
 * matching the Cabal / Blood Bros gallery layout in ancient Chinese ink-wash style.
 */
export function createDestructibleMesh(
  stage: StageConfig,
  spec: DestructibleSpec,
  textures: BattleTextureSet,
  galleryTex: BunkerGalleryTextures,
  barSegments = 5,
): CoverMeshBundle {
  const pal = getRealmPalette(stage);
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const chipStage1 = new THREE.Group();
  const chipStage2 = new THREE.Group();
  const chipStage3 = new THREE.Group();
  body.add(chipStage1, chipStage2, chipStage3);

  const crackStage1 = new THREE.Group();
  const crackStage2 = new THREE.Group();
  const crackStage3 = new THREE.Group();
  crackStage1.visible = false;
  crackStage2.visible = false;
  crackStage3.visible = false;
  body.add(crackStage1, crackStage2, crackStage3);

  const rubbleGroup = new THREE.Group();
  rubbleGroup.visible = false;
  group.add(rubbleGroup);

  const swayParts: Array<{ obj: THREE.Object3D; phase: number; amp: number }> = [];
  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const ownedGeometries: THREE.BufferGeometry[] = [];

  const regGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    ownedGeometries.push(g);
    return g;
  };
  const regStd = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(m);
    ownedMaterials.push(m);
    return m;
  };
  const regBasic = (params: THREE.MeshBasicMaterialParameters) => {
    const m = new THREE.MeshBasicMaterial(params);
    ownedMaterials.push(m);
    return m;
  };

  const outlineMat = regBasic({ color: 0x18130e, side: THREE.BackSide });
  const addInkOutline = (mesh: THREE.Mesh, sx = 1.035, sy = 1.03, sz = 1.035) => {
    const out = new THREE.Mesh(mesh.geometry, outlineMat);
    out.scale.set(sx, sy, sz);
    mesh.add(out);
  };

  const plasterMat = regStd({
    map: galleryTex.plaster,
    color: pal.plasterTint,
    roughness: 0.88,
    metalness: 0.04,
  });
  const timberMat = regStd({
    map: galleryTex.timber,
    roughness: 0.78,
    metalness: 0.08,
  });
  const pillarMat = regStd({
    color: pal.pillarColor,
    map: galleryTex.timber,
    roughness: 0.58,
    metalness: 0.14,
  });
  const stoneMat = regStd({
    color: pal.stoneBase,
    map: textures.wall,
    roughness: 0.9,
    metalness: 0.05,
  });
  const quoinMat = regStd({
    color: pal.stoneQuoin,
    roughness: 0.86,
    metalness: 0.06,
  });
  const roofMat = regStd({
    map: galleryTex.roofTile,
    color: pal.roofTint,
    roughness: 0.56,
    metalness: 0.16,
  });
  const ridgeMat = regStd({
    color: pal.roofRidge,
    roughness: 0.42,
    metalness: 0.35,
  });
  const darkVoidMat = regBasic({ color: 0x120d0a });
  const barrelMat = regStd({
    map: galleryTex.barrelWood,
    roughness: 0.72,
    metalness: 0.06,
  });
  const hoopMat = regStd({
    color: pal.hoopColor,
    roughness: 0.36,
    metalness: 0.72,
  });
  const goldTrimMat = regStd({
    color: 0xd8b256,
    roughness: 0.34,
    metalness: 0.68,
  });
  const foliageMat = regStd({
    color: pal.foliage,
    roughness: 0.9,
    metalness: 0.02,
  });
  const glowMat = regBasic({ color: pal.accentGlow });

  // Ground contact shadow only for ground-level sections (y === 0)
  if (spec.y <= 0.05) {
    const sh = new THREE.Mesh(
      regGeo(new THREE.PlaneGeometry(spec.halfWidth * 2.55, spec.halfDepth * 2.65)),
      regBasic({
        map: textures.shadow,
        transparent: true,
        depthWrite: false,
        opacity: spec.category === 'prop' ? 0.58 : 0.46,
      }),
    );
    sh.rotation.x = -Math.PI / 2;
    sh.position.y = 0.025;
    group.add(sh);
  }

  // Helper to attach branching spiderweb ink cracks on front face
  const crackInkMat = regBasic({ color: 0x0e0b09, depthWrite: false });
  const scorchMat = regBasic({
    color: 0x1a1410,
    transparent: true,
    opacity: 0.48,
    depthWrite: false,
  });
  const emberMat = regBasic({ color: 0xd87a2a, depthWrite: false });

  const addCrackWeb = (
    target: THREE.Group,
    cx: number,
    cy: number,
    cz: number,
    scale: number,
    includeEmber = false,
  ) => {
    const branches: Array<[number, number, number, number, number]> = [
      [0, 0, 0.09, 0.95, 0.32],
      [0.24, -0.2, 0.075, 0.72, -0.78],
      [-0.28, -0.18, 0.075, 0.68, 0.92],
      [0.12, 0.34, 0.065, 0.55, -0.35],
      [-0.18, 0.28, 0.06, 0.52, 0.58],
    ];
    for (const [bx, by, bw, bl, rot] of branches) {
      const m = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(bw * scale, bl * scale, 0.06)),
        crackInkMat,
      );
      m.position.set(cx + bx * scale, cy + by * scale, cz);
      m.rotation.z = rot;
      target.add(m);
      if (includeEmber) {
        const em = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(bw * scale * 0.4, bl * scale * 0.72, 0.08)),
          emberMat,
        );
        em.position.set(cx + bx * scale, cy + by * scale, cz + 0.01);
        em.rotation.z = rot;
        target.add(em);
      }
    }
    const patch = new THREE.Mesh(
      regGeo(new THREE.CircleGeometry(0.46 * scale, 7)),
      scorchMat,
    );
    patch.position.set(cx, cy, cz - 0.005);
    target.add(patch);
  };

  // === BUILD DISTINCT COMPOSITE GEOMETRY BY KIND ===
  if (spec.kind === 'barrel_left' || spec.kind === 'barrel_right') {
    // Classic bulged oak wine barrel / spirit urn using LatheGeometry!
    const pts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.84, 0.0),
      new THREE.Vector2(0.98, 0.48),
      new THREE.Vector2(1.06, 0.98),
      new THREE.Vector2(0.99, 1.5),
      new THREE.Vector2(0.84, 1.92),
      new THREE.Vector2(0.0, 1.92),
    ];
    const cask = new THREE.Mesh(regGeo(new THREE.LatheGeometry(pts, 14)), barrelMat);
    cask.castShadow = true;
    cask.receiveShadow = true;
    addInkOutline(cask, 1.045, 1.025, 1.045);
    body.add(cask);

    // Lower permanent iron hoop
    const hBot = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.94, 0.055, 6, 16)),
      hoopMat,
    );
    hBot.rotation.x = Math.PI / 2;
    hBot.position.y = 0.36;
    body.add(hBot);

    // Mid iron hoop (breaks off in chipStage2!)
    const hMid = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(1.05, 0.058, 6, 16)),
      hoopMat,
    );
    hMid.rotation.x = Math.PI / 2;
    hMid.position.y = 1.02;
    chipStage2.add(hMid);

    // Upper hoop + recessed lid + realm ornament (breaks off in chipStage1!)
    const hTop = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.94, 0.055, 6, 16)),
      hoopMat,
    );
    hTop.rotation.x = Math.PI / 2;
    hTop.position.y = 1.62;
    chipStage1.add(hTop);

    const lidRim = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.82, 0.06, 6, 14)),
      stage.realm === '仙界' ? goldTrimMat : timberMat,
    );
    lidRim.rotation.x = Math.PI / 2;
    lidRim.position.y = 1.92;
    chipStage1.add(lidRim);

    // Extra side cork / red paper wine seal (`酒`)
    const seal = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.46, 0.46, 0.06)),
      regStd({
        color: stage.realm === '靈界' ? 0x2c6e62 : 0xb23426,
        roughness: 0.7,
        metalness: 0.05,
      }),
    );
    seal.position.set(0, 1.06, 1.04);
    seal.rotation.z = Math.PI / 4;
    chipStage3.add(seal);

    // Cracks across curved front
    addCrackWeb(crackStage1, -0.25, 1.28, 1.03, 0.65);
    addCrackWeb(crackStage2, 0.25, 0.82, 1.06, 0.85);
    addCrackWeb(crackStage3, -0.05, 0.62, 1.07, 1.0, true);

    // Low smashed stave rubble pile on destroy
    for (let i = 0; i < 6; i++) {
      const stave = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.28, 0.1, 0.92)),
        i % 2 === 0 ? barrelMat : timberMat,
      );
      const ang = (i / 6) * Math.PI * 2 + 0.3;
      stave.position.set(Math.cos(ang) * 0.45, 0.08 + (i % 2) * 0.05, Math.sin(ang) * 0.4);
      stave.rotation.set(0.12 * (i % 3 - 1), ang, 0.14 * (i % 2 ? 1 : -1));
      rubbleGroup.add(stave);
    }
    const brokenHoop = new THREE.Mesh(
      regGeo(new THREE.TorusGeometry(0.76, 0.04, 5, 12, Math.PI * 1.35)),
      hoopMat,
    );
    brokenHoop.rotation.x = Math.PI / 2 + 0.12;
    brokenHoop.position.set(0.15, 0.12, 0.08);
    rubbleGroup.add(brokenHoop);
  } else if (spec.kind === 'crate_left') {
    // Low stacked antique cargo crate + green woven grain sacks (just like reference left wall!)
    const mainCrate = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.75, 1.15, 1.15)),
      barrelMat,
    );
    mainCrate.position.set(-0.75, 0.58, 0);
    mainCrate.castShadow = true;
    mainCrate.receiveShadow = true;
    addInkOutline(mainCrate, 1.04);
    body.add(mainCrate);

    // Diagonal brace on crate
    const brace = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.55, 0.16, 0.08)),
      timberMat,
    );
    brace.position.set(-0.75, 0.58, 0.59);
    brace.rotation.z = 0.46;
    chipStage2.add(brace);

    // Green/moss woven sacks heaped right next to the crate
    const sackPositions: Array<[number, number, number, number, THREE.Group]> = [
      [0.65, 0.42, 0.12, 0.62, body],
      [1.22, 0.36, -0.06, 0.52, chipStage3],
      [0.82, 0.96, 0.02, 0.5, chipStage1],
      [-0.65, 1.35, -0.05, 0.45, chipStage1],
    ];
    for (const [sx, sy, sz, sr, parent] of sackPositions) {
      const sack = new THREE.Mesh(
        regGeo(new THREE.DodecahedronGeometry(sr, 1)),
        foliageMat,
      );
      sack.scale.set(1.22, 0.78, 0.92);
      sack.position.set(sx, sy, sz);
      sack.castShadow = true;
      addInkOutline(sack, 1.05);
      parent.add(sack);
    }

    addCrackWeb(crackStage1, -0.8, 0.75, 0.6, 0.62);
    addCrackWeb(crackStage2, 0.4, 0.52, 0.68, 0.78);
    addCrackWeb(crackStage3, -0.2, 0.48, 0.66, 0.95, true);

    for (let i = 0; i < 6; i++) {
      const plank = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.95, 0.09, 0.24)),
        i % 3 === 0 ? foliageMat : barrelMat,
      );
      plank.position.set(-1.1 + i * 0.44, 0.09 + (i % 2) * 0.04, (i % 3 - 1) * 0.28);
      plank.rotation.y = i * 0.75;
      rubbleGroup.add(plank);
    }
  } else if (spec.kind === 'house_1f_left') {
    // 1F Left facade of the grand 2-story ancient building with TWO REAL RECESSED DARK WINDOWS!
    const w = 6.7;
    const h = 4.0;
    const d = 1.9;

    // Stone foundation plinth
    const plinth = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w + 0.2, 0.52, d + 0.16)), stoneMat);
    plinth.position.set(0, 0.26, 0);
    plinth.receiveShadow = true;
    addInkOutline(plinth, 1.015, 1.04, 1.02);
    body.add(plinth);

    // Lower solid wall below windows (y = 0.52 .. 1.72)
    const lowerWall = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 1.22, d)), plasterMat);
    lowerWall.position.set(0, 1.12, 0);
    lowerWall.castShadow = true;
    lowerWall.receiveShadow = true;
    body.add(lowerWall);

    // Top lintel header above windows (y = 3.28 .. 4.0)
    const upperWall = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 0.74, d)), plasterMat);
    upperWall.position.set(0, 3.63, 0);
    upperWall.castShadow = true;
    body.add(upperWall);

    // Three vertical plaster piers flanking the 2 window openings (local X: win1 = -1.5, win2 = +1.5, width = 1.55)
    const piers: Array<[number, number]> = [
      [-2.82, 1.08], // outer left
      [0.0, 1.45], // center pillar between the 2 windows
      [2.82, 1.08], // inner right connecting to doorway
    ];
    for (const [px, pw] of piers) {
      const pier = new THREE.Mesh(regGeo(new THREE.BoxGeometry(pw, 1.58, d)), plasterMat);
      pier.position.set(px, 2.5, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      body.add(pier);
    }

    // Dark recessed interior backing behind both windows
    const backVoid = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(w - 0.8, 1.85)), darkVoidMat);
    backVoid.position.set(0, 2.52, -0.78);
    body.add(backVoid);

    // Heavy horizontal timber crossbeam separating 1F and 2F
    const beamTop = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w + 0.28, 0.38, d + 0.28)),
      timberMat,
    );
    beamTop.position.set(0, h - 0.14, 0.04);
    addInkOutline(beamTop, 1.012, 1.06, 1.03);
    body.add(beamTop);

    // Left corner stacked stone quoins (iconic classic arcade detail!)
    for (let q = 0; q < 5; q++) {
      const quoin = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(q % 2 === 0 ? 0.62 : 0.44, 0.56, d + 0.16)),
        quoinMat,
      );
      quoin.position.set(-w * 0.5 + (q % 2 === 0 ? 0.22 : 0.15), 0.8 + q * 0.64, 0.02);
      addInkOutline(quoin, 1.05);
      (q >= 3 ? chipStage2 : body).add(quoin);
    }

    // Vertical timber corner & center posts
    for (const px of [-w * 0.5 + 0.55, 0, w * 0.5 - 0.16]) {
      const post = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.28, h - 0.4, 0.22)),
        pillarMat,
      );
      post.position.set(px, h * 0.5, d * 0.5 + 0.05);
      addInkOutline(post, 1.06, 1.01, 1.08);
      body.add(post);
    }

    // Two detailed wooden window frames, sills & breakable lattice bars!
    for (const wx of [-1.5, 1.5]) {
      const sill = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(1.78, 0.18, 0.46)),
        quoinMat,
      );
      sill.position.set(wx, 1.72, d * 0.5 + 0.14);
      addInkOutline(sill, 1.03);
      body.add(sill);

      const lintel = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(1.82, 0.2, 0.36)),
        timberMat,
      );
      lintel.position.set(wx, 3.28, d * 0.5 + 0.1);
      body.add(lintel);

      // Left/right window jambs
      for (const sx of [-0.78, 0.78]) {
        const jamb = new THREE.Mesh(
          regGeo(new THREE.BoxGeometry(0.14, 1.5, 0.32)),
          timberMat,
        );
        jamb.position.set(wx + sx, 2.5, d * 0.5 + 0.06);
        body.add(jamb);
      }

      // Breakable decorative wooden window shutter / top lattice (shatters at <= 75%!)
      const latticeTop = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(1.48, 0.12, 0.1)),
        timberMat,
      );
      latticeTop.position.set(wx, 2.98, d * 0.5 - 0.04);
      chipStage1.add(latticeTop);

      const shutter = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.32, 1.42, 0.1)),
        pillarMat,
      );
      shutter.position.set(wx + (wx < 0 ? -0.96 : 0.96), 2.5, d * 0.5 + 0.14);
      shutter.rotation.y = wx < 0 ? 0.3 : -0.3;
      chipStage1.add(shutter);
    }

    // Hanging small warm lantern under center-left eave (breaks in chipStage3)
    const lanPivot = new THREE.Group();
    lanPivot.position.set(0, 3.45, d * 0.5 + 0.32);
    const lanOrb = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.24, 8, 8)), glowMat);
    lanOrb.scale.set(0.88, 1.15, 0.88);
    lanOrb.position.y = -0.32;
    lanPivot.add(lanOrb);
    chipStage3.add(lanPivot);
    swayParts.push({ obj: lanPivot, phase: 0.4, amp: 0.1 });

    // Heavy branching spiderweb cracks right under windows (exact screenshot vibe!)
    addCrackWeb(crackStage1, 1.4, 1.18, d * 0.5 + 0.05, 0.95);
    addCrackWeb(crackStage2, -1.4, 1.15, d * 0.5 + 0.05, 1.15);
    addCrackWeb(crackStage2, 0.05, 2.55, d * 0.5 + 0.05, 0.82);
    addCrackWeb(crackStage3, 1.2, 1.25, d * 0.5 + 0.06, 1.35, true);
    addCrackWeb(crackStage3, -1.7, 2.4, d * 0.5 + 0.06, 1.1, true);

    // Permanent crumbling brick/plaster wall stub on destroy
    for (let i = 0; i < 8; i++) {
      const blk = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.75 + (i % 3) * 0.25, 0.35 + (i % 4) * 0.16, 0.9)),
        i % 2 === 0 ? stoneMat : plasterMat,
      );
      blk.position.set(-2.6 + i * 0.74, 0.22 + (i % 3) * 0.08, (i % 2 ? 0.18 : -0.15));
      blk.rotation.set(0.08 * (i % 2), i * 0.4, (i % 3 - 1) * 0.18);
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'house_1f_right') {
    // 1F Center-Right Main Doorway + Right-side Slanted Timber Porch Awning!
    const w = 5.8;
    const h = 4.0;
    const d = 1.9;

    const plinthL = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.4, 0.42, d + 0.14)), stoneMat);
    plinthL.position.set(-2.2, 0.21, 0);
    body.add(plinthL);
    const plinthR = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.0, 0.42, d + 0.14)), stoneMat);
    plinthR.position.set(1.9, 0.21, 0);
    body.add(plinthR);

    // Left pier of doorway
    const pierL = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.4, 3.6, d)), plasterMat);
    pierL.position.set(-2.2, 2.0, 0);
    pierL.castShadow = true;
    pierL.receiveShadow = true;
    body.add(pierL);

    // Right stone-faced pier of doorway
    const pierR = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.95, 3.6, d)), stoneMat);
    pierR.position.set(1.9, 2.0, 0);
    pierR.castShadow = true;
    pierR.receiveShadow = true;
    body.add(pierR);

    // Header above doorway
    const header = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 0.95, d)), plasterMat);
    header.position.set(0, 3.52, 0);
    header.castShadow = true;
    body.add(header);

    // Top crossbeam
    const beamTop = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w + 0.28, 0.38, d + 0.28)),
      timberMat,
    );
    beamTop.position.set(0, h - 0.14, 0.04);
    addInkOutline(beamTop, 1.012, 1.06, 1.03);
    body.add(beamTop);

    // Deep dark doorway interior
    const doorVoid = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(2.45, 3.1)), darkVoidMat);
    doorVoid.position.set(-0.35, 1.55, -0.78);
    body.add(doorVoid);

    // Stone arch / timber doorframe posts around doorway
    for (const dx of [-1.52, 0.85]) {
      const jamb = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.3, 3.15, d + 0.18)), pillarMat);
      jamb.position.set(dx, 1.58, 0.05);
      addInkOutline(jamb, 1.05, 1.01, 1.05);
      body.add(jamb);
    }
    const doorLintel = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(2.85, 0.28, d + 0.26)),
      pillarMat,
    );
    doorLintel.position.set(-0.34, 3.15, 0.08);
    addInkOutline(doorLintel, 1.03);
    body.add(doorLintel);

    // Right-side stone corner quoins
    for (let q = 0; q < 5; q++) {
      const quoin = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(q % 2 === 0 ? 0.56 : 0.4, 0.54, d + 0.18)),
        quoinMat,
      );
      quoin.position.set(2.72, 0.78 + q * 0.62, 0.04);
      addInkOutline(quoin, 1.05);
      (q >= 3 ? chipStage2 : body).add(quoin);
    }

    // Iconic right-hand slanted timber awning + porch post (exact screenshot silhouette!)
    const awningBeam = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(2.65, 0.26, 2.05)),
      timberMat,
    );
    awningBeam.position.set(3.45, 3.35, 0.35);
    awningBeam.rotation.z = -0.34;
    addInkOutline(awningBeam, 1.03);
    chipStage1.add(awningBeam);

    const porchPost = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.32, 3.05, 0.32)),
      timberMat,
    );
    porchPost.position.set(4.15, 1.52, 0.85);
    porchPost.castShadow = true;
    addInkOutline(porchPost, 1.06, 1.01, 1.06);
    chipStage2.add(porchPost);

    // Hanging doorway plaque (`客棧` red/gold lintel bar)
    const doorPlaque = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.65, 0.44, 0.14)),
      stage.realm === '仙界' ? goldTrimMat : ridgeMat,
    );
    doorPlaque.position.set(-0.34, 3.55, d * 0.5 + 0.12);
    chipStage3.add(doorPlaque);

    addCrackWeb(crackStage1, -2.15, 1.85, d * 0.5 + 0.05, 0.9);
    addCrackWeb(crackStage2, 1.85, 2.1, d * 0.5 + 0.06, 1.1);
    addCrackWeb(crackStage3, -0.35, 3.45, d * 0.5 + 0.06, 1.2, true);
    addCrackWeb(crackStage3, 1.75, 1.25, d * 0.5 + 0.06, 1.15, true);

    for (let i = 0; i < 7; i++) {
      const blk = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.72 + (i % 3) * 0.24, 0.34 + (i % 3) * 0.15, 0.85)),
        i % 2 === 0 ? stoneMat : timberMat,
      );
      blk.position.set(-2.3 + i * 0.82, 0.2 + (i % 2) * 0.09, (i % 3 - 1) * 0.25);
      blk.rotation.set(0.1, i * 0.55, (i % 2 ? 1 : -1) * 0.16);
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'house_2f') {
    // 2F Grand Upper Story (local y = 0..3.7, sits on top of 1F at world y = 4.0)
    const w = 12.4;
    const h = 3.7;
    const d = 2.0;

    // Slight overhang wooden floor joist ledge
    const ledge = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w + 0.55, 0.26, d + 0.5)),
      timberMat,
    );
    ledge.position.set(0, 0.13, 0.1);
    addInkOutline(ledge, 1.01, 1.08, 1.03);
    body.add(ledge);

    // Solid bottom strip under 2F windows (y = 0.26..1.1)
    const sillBand = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 0.88, d)), plasterMat);
    sillBand.position.set(0, 0.68, 0);
    sillBand.castShadow = true;
    body.add(sillBand);

    // Top strip above 2F windows (y = 2.9..3.7)
    const topBand = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, 0.82, d)), plasterMat);
    topBand.position.set(0, 3.29, 0);
    topBand.castShadow = true;
    body.add(topBand);

    // 3 plaster wall piers creating TWO wide 2F window openings at local X = -3.75 (world -6.75) and +1.05 (world -1.95)
    const piers: Array<[number, number]> = [
      [-5.45, 1.5], // far left
      [-1.35, 3.0], // broad center plaster wall (holds hanging signboard!)
      [4.1, 4.2], // right wing (behind wooden balcony & right signboard!)
    ];
    for (const [px, pw] of piers) {
      const pier = new THREE.Mesh(regGeo(new THREE.BoxGeometry(pw, 1.85, d)), plasterMat);
      pier.position.set(px, 2.02, 0);
      pier.castShadow = true;
      pier.receiveShadow = true;
      body.add(pier);
    }

    // Dark recessed interior behind both 2F windows
    const voidL = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(2.1, 2.0)), darkVoidMat);
    voidL.position.set(-3.75, 2.02, -0.78);
    body.add(voidL);
    const voidR = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(2.1, 2.0)), darkVoidMat);
    voidR.position.set(1.05, 2.02, -0.78);
    body.add(voidR);

    // Heavy vertical half-timber framing posts (classic arcade facade rhythm!)
    for (const px of [-6.0, -4.72, -2.78, 0.08, 2.02, 4.25, 6.0]) {
      const post = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.32, h - 0.15, 0.24)),
        pillarMat,
      );
      post.position.set(px, h * 0.5, d * 0.5 + 0.06);
      addInkOutline(post, 1.06, 1.01, 1.08);
      body.add(post);
    }

    // Top crossbeam under roof eaves
    const beamTop = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w + 0.45, 0.34, d + 0.35)),
      timberMat,
    );
    beamTop.position.set(0, h - 0.12, 0.08);
    body.add(beamTop);

    // Window sills & lintels
    for (const wx of [-3.75, 1.05]) {
      const sill = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(2.12, 0.2, 0.44)),
        timberMat,
      );
      sill.position.set(wx, 1.1, d * 0.5 + 0.14);
      addInkOutline(sill, 1.02);
      body.add(sill);

      const lintel = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(2.18, 0.22, 0.38)),
        timberMat,
      );
      lintel.position.set(wx, 2.94, d * 0.5 + 0.12);
      body.add(lintel);

      // Decorative cross-bar inside upper window (breaks at <=75%)
      const bar = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.88, 0.11, 0.1)), timberMat);
      bar.position.set(wx, 2.52, d * 0.5 - 0.05);
      chipStage1.add(bar);
    }

    // Center swaying calligraphy wooden signboard (`醉仙` / `幽冥` / `九霄`)!
    const bracketL = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.05, 0.05, 1.35, 6)),
      hoopMat,
    );
    bracketL.rotation.z = Math.PI / 2;
    bracketL.position.set(-1.35, 2.72, d * 0.5 + 0.52);
    chipStage1.add(bracketL);

    const signPivot1 = new THREE.Group();
    signPivot1.position.set(-1.35, 2.7, d * 0.5 + 0.58);
    const signBoard1 = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.08, 1.62, 0.12)),
      regStd({ map: galleryTex.signMain, roughness: 0.65, metalness: 0.08 }),
    );
    signBoard1.position.y = -0.88;
    addInkOutline(signBoard1, 1.05, 1.03, 1.25);
    signPivot1.add(signBoard1);
    chipStage1.add(signPivot1);
    swayParts.push({ obj: signPivot1, phase: 0.0, amp: 0.08 });

    // Right-side overhanging wooden balcony + iron hanging signboard (matches upper-right green circle!)
    const balcDeck = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(2.95, 0.22, 1.45)),
      timberMat,
    );
    balcDeck.position.set(5.15, 0.35, d * 0.5 + 0.62);
    addInkOutline(balcDeck, 1.02);
    body.add(balcDeck);

    const balcRail = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(2.95, 0.16, 0.16)),
      pillarMat,
    );
    balcRail.position.set(5.15, 1.15, d * 0.5 + 1.25);
    chipStage2.add(balcRail);
    for (const rx of [3.85, 4.72, 5.58, 6.45]) {
      const bal = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.12, 0.8, 0.12)), pillarMat);
      bal.position.set(rx, 0.75, d * 0.5 + 1.25);
      chipStage2.add(bal);
    }

    const bracketR = new THREE.Mesh(
      regGeo(new THREE.CylinderGeometry(0.055, 0.055, 2.25, 6)),
      hoopMat,
    );
    bracketR.rotation.z = Math.PI / 2;
    bracketR.position.set(5.65, 2.65, d * 0.5 + 0.72);
    chipStage3.add(bracketR);

    const signPivot2 = new THREE.Group();
    signPivot2.position.set(5.95, 2.63, d * 0.5 + 0.72);
    const signBoard2 = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.18, 1.5, 0.12)),
      regStd({ map: galleryTex.signSide, roughness: 0.68, metalness: 0.08 }),
    );
    signBoard2.position.y = -0.82;
    addInkOutline(signBoard2, 1.05, 1.03, 1.25);
    signPivot2.add(signBoard2);
    chipStage3.add(signPivot2);
    swayParts.push({ obj: signPivot2, phase: 2.1, amp: 0.11 });

    addCrackWeb(crackStage1, -1.4, 1.65, d * 0.5 + 0.06, 1.1);
    addCrackWeb(crackStage2, 3.6, 2.1, d * 0.5 + 0.06, 1.25);
    addCrackWeb(crackStage2, -5.2, 2.0, d * 0.5 + 0.06, 0.95);
    addCrackWeb(crackStage3, -1.3, 1.55, d * 0.5 + 0.07, 1.45, true);
    addCrackWeb(crackStage3, 3.9, 1.6, d * 0.5 + 0.07, 1.35, true);
    // Upper section leaves small broken joists when shattered (no floating floor block)
  } else if (spec.kind === 'house_roof') {
    // Sweeping Ancient Chinese Flying-Eave Gable Roof (local y = 0..3.05, sits at world y = 7.7)
    const rw = 13.6;

    // Front sloping tile roof plane
    const slope = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(rw, 0.42, 3.7)),
      roofMat,
    );
    slope.position.set(0, 1.45, 0.15);
    slope.rotation.x = 0.72;
    slope.castShadow = true;
    addInkOutline(slope, 1.012, 1.12, 1.02);
    body.add(slope);

    // Triangular center gable wall filler (keeps silhouette rich & architectural)
    const gableShape = new THREE.Shape();
    gableShape.moveTo(-6.2, 0);
    gableShape.lineTo(0, 2.75);
    gableShape.lineTo(6.2, 0);
    gableShape.closePath();
    const gableGeo = regGeo(
      new THREE.ExtrudeGeometry(gableShape, { depth: 1.6, bevelEnabled: false }),
    );
    gableGeo.translate(0, 0, -0.8);
    const gableMesh = new THREE.Mesh(gableGeo, plasterMat);
    gableMesh.position.set(0, 0.02, -0.35);
    body.add(gableMesh);

    // Upturned flying eave tips on left & right (飛簷!)
    for (const sx of [-1, 1]) {
      const tip = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(1.75, 0.34, 2.55)),
        ridgeMat,
      );
      tip.position.set(sx * (rw * 0.5 + 0.25), 0.72, 0.35);
      tip.rotation.z = sx * 0.36;
      addInkOutline(tip, 1.04);
      chipStage1.add(tip);
    }

    // Ornamental main ridge beam + twin dragon-tail finials (螭吻)
    const ridge = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(rw - 0.8, 0.44, 0.56)),
      ridgeMat,
    );
    ridge.position.set(0, 2.78, -0.45);
    addInkOutline(ridge, 1.015, 1.08, 1.08);
    chipStage2.add(ridge);

    for (const sx of [-1, 1]) {
      const finial = new THREE.Mesh(
        regGeo(new THREE.ConeGeometry(0.32, 0.92, 4)),
        goldTrimMat,
      );
      finial.position.set(sx * (rw * 0.5 - 0.75), 3.15, -0.45);
      finial.rotation.z = -sx * 0.25;
      chipStage1.add(finial);
    }

    // Stone chimney / incense flue right of center (echoes reference screenshot!)
    const chimney = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.25, 2.15, 1.15)),
      quoinMat,
    );
    chimney.position.set(2.55, 2.15, -0.2);
    addInkOutline(chimney, 1.04);
    chipStage3.add(chimney);

    addCrackWeb(crackStage1, -2.5, 1.25, 1.4, 1.15);
    addCrackWeb(crackStage2, 1.8, 1.45, 1.35, 1.3);
    addCrackWeb(crackStage3, -0.4, 1.35, 1.42, 1.5, true);
  } else if (spec.kind === 'side_house') {
    // Right-Side Receding Row-House lining the sunlit street alley!
    const w = 4.6;
    const h = 4.85;
    const d = 2.8;
    const sidePlaster = regStd({
      map: galleryTex.plaster,
      color: pal.sideWallTint,
      roughness: 0.88,
      metalness: 0.04,
    });

    const base = new THREE.Mesh(regGeo(new THREE.BoxGeometry(w, h, d)), sidePlaster);
    base.position.set(0, h * 0.5, 0);
    base.castShadow = true;
    base.receiveShadow = true;
    addInkOutline(base, 1.02, 1.01, 1.02);
    body.add(base);

    // Timber crossbeam & corner posts
    const midBeam = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(w + 0.22, 0.28, d + 0.22)),
      timberMat,
    );
    midBeam.position.set(0, 2.55, 0);
    body.add(midBeam);

    for (const px of [-w * 0.5 + 0.14, w * 0.5 - 0.14]) {
      const p = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.28, h, 0.28)), pillarMat);
      p.position.set(px, h * 0.5, d * 0.5 + 0.02);
      body.add(p);
    }

    // Upper window frame + dark void
    const winVoid = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.55, 1.45)), darkVoidMat);
    winVoid.position.set(0, 3.75, d * 0.5 + 0.03);
    body.add(winVoid);

    const winSill = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.85, 0.18, 0.34)), timberMat);
    winSill.position.set(0, 3.0, d * 0.5 + 0.1);
    body.add(winSill);

    // Lower dark doorway recess
    const doorVoid = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(1.3, 2.15)), darkVoidMat);
    doorVoid.position.set(0.35, 1.08, d * 0.5 + 0.03);
    body.add(doorVoid);

    // Steep red/teal/gold gable roof cap
    const roof = new THREE.Mesh(regGeo(new THREE.ConeGeometry(3.65, 2.15, 4)), roofMat);
    roof.scale.set(1.08, 1.0, 0.78);
    roof.rotation.y = Math.PI / 4;
    roof.position.set(0, h + 0.98, 0);
    addInkOutline(roof, 1.03);
    chipStage2.add(roof);

    // Small protruding alley signboard
    const signPiv = new THREE.Group();
    signPiv.position.set(w * 0.5 + 0.55, 3.45, 0.4);
    const sb = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.85, 1.08, 0.1)),
      regStd({ map: galleryTex.signSide, roughness: 0.7 }),
    );
    sb.position.y = -0.58;
    signPiv.add(sb);
    chipStage1.add(signPiv);
    swayParts.push({ obj: signPiv, phase: 3.4, amp: 0.09 });

    addCrackWeb(crackStage1, -0.8, 1.6, d * 0.5 + 0.06, 0.9);
    addCrackWeb(crackStage2, 0.9, 3.2, d * 0.5 + 0.06, 1.05);
    addCrackWeb(crackStage3, -0.2, 2.1, d * 0.5 + 0.07, 1.3, true);

    for (let i = 0; i < 6; i++) {
      const blk = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.8, 0.42, 0.95)),
        i % 2 === 0 ? stoneMat : roofMat,
      );
      blk.position.set(-1.6 + i * 0.65, 0.22, (i % 2 ? 0.3 : -0.3));
      blk.rotation.set(0.12, i * 0.7, 0.14);
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'stone_lantern') {
    // Mossy ancient Chinese / mountain stone lantern (石燈籠)
    const isJade = stage.themeId === 'ghost_ferry' || stage.themeId === 'penglai_island';
    const mossMat = regStd({
      color: isJade ? 0x2f5f57 : 0x526d44,
      roughness: 0.92,
      metalness: 0.02,
    });
    const base = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.76, 0.92, 0.42, 6)), stoneMat);
    base.position.y = 0.21;
    base.castShadow = true;
    addInkOutline(base, 1.04);
    body.add(base);

    const shaft = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.32, 0.44, 1.28, 6)), quoinMat);
    shaft.position.y = 1.02;
    shaft.castShadow = true;
    addInkOutline(shaft, 1.04);
    body.add(shaft);

    const tray = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.72, 0.42, 0.28, 6)), stoneMat);
    tray.position.y = 1.72;
    addInkOutline(tray, 1.04);
    body.add(tray);

    // Firebox frame + glowing spirit flame core
    const core = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.28, 0.28, 0.48, 6)), glowMat);
    core.position.y = 2.08;
    chipStage3.add(core);

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2 + Math.PI / 4;
      const post = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.12, 0.52, 0.12)), stoneMat);
      post.position.set(Math.cos(a) * 0.4, 2.08, Math.sin(a) * 0.4);
      addInkOutline(post, 1.06);
      body.add(post);
    }

    // Curved overhanging pagoda roof cap + finial
    const cap = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.98, 0.56, 6)), stoneMat);
    cap.position.y = 2.58;
    cap.castShadow = true;
    addInkOutline(cap, 1.04);
    chipStage2.add(cap);

    const mossCap = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.42, 0)), mossMat);
    mossCap.scale.set(1.4, 0.35, 1.1);
    mossCap.position.set(-0.22, 2.62, 0.18);
    chipStage1.add(mossCap);

    const finial = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.18, 8, 6)), goldTrimMat);
    finial.scale.set(1, 1.3, 1);
    finial.position.y = 2.94;
    chipStage1.add(finial);

    addCrackWeb(crackStage1, 0, 1.05, 0.45, 0.58);
    addCrackWeb(crackStage2, 0.12, 1.72, 0.58, 0.65);
    addCrackWeb(crackStage3, -0.08, 0.9, 0.48, 0.82, true);

    for (let i = 0; i < 5; i++) {
      const blk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.48, 0.18, 0.44)), i % 2 ? stoneMat : quoinMat);
      blk.position.set(-0.68 + i * 0.34, 0.1, (i % 2 ? 0.2 : -0.2));
      blk.rotation.y = i * 0.85;
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'rock_boulder') {
    // Layered angular ink-wash boulder cluster with moss/pine accent
    const darkRock = regStd({
      color:
        stage.themeId === 'ghost_ferry'
          ? 0x243336
          : stage.themeId === 'demon_wasteland'
            ? 0x3b332b
            : pal.stoneBase,
      map: textures.wall,
      roughness: 0.94,
      metalness: 0.04,
    });
    const main = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(1.22, 0)), darkRock);
    main.scale.set(1.18, 1.02, 0.78);
    main.position.set(-0.15, 1.02, 0);
    main.rotation.set(0.22, 0.45, -0.16);
    main.castShadow = true;
    addInkOutline(main, 1.04);
    body.add(main);

    const spire = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.86, 0)), quoinMat);
    spire.scale.set(0.82, 1.32, 0.7);
    spire.position.set(0.75, 1.12, -0.15);
    spire.rotation.set(-0.18, 0.8, 0.25);
    spire.castShadow = true;
    addInkOutline(spire, 1.04);
    chipStage2.add(spire);

    const low = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.68, 0)), darkRock);
    low.scale.set(1.25, 0.65, 0.9);
    low.position.set(-0.88, 0.42, 0.25);
    addInkOutline(low, 1.04);
    chipStage3.add(low);

    if (stage.themeId !== 'demon_wasteland') {
      const tuft = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.55, 1)), foliageMat);
      tuft.scale.set(1.4, 0.52, 0.95);
      tuft.position.set(0.08, 1.98, 0.05);
      addInkOutline(tuft, 1.04);
      chipStage1.add(tuft);
    } else {
      const peak = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.42, 0.95, 5)), darkRock);
      peak.position.set(-0.1, 2.15, -0.05);
      peak.rotation.z = -0.25;
      addInkOutline(peak, 1.05);
      chipStage1.add(peak);
    }

    addCrackWeb(crackStage1, -0.1, 1.1, 0.95, 0.75);
    addCrackWeb(crackStage2, 0.55, 0.95, 0.85, 0.85);
    addCrackWeb(crackStage3, -0.25, 0.85, 0.98, 1.05, true);

    for (let i = 0; i < 6; i++) {
      const ch = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.28 + (i % 2) * 0.1, 0)), darkRock);
      ch.scale.set(1.2, 0.45, 0.9);
      ch.position.set(-1.0 + i * 0.42, 0.14, (i % 3 - 1) * 0.28);
      rubbleGroup.add(ch);
    }
  } else if (spec.kind === 'bamboo_fence') {
    // Tied ink-wash bamboo screen barricade (青竹籬柵)
    const bambooMat = regStd({
      color: 0x6f8b67,
      roughness: 0.64,
      metalness: 0.06,
    });
    const knotMat = regStd({ color: 0x3b4935, roughness: 0.82 });
    const count = 8;
    for (let i = 0; i < count; i++) {
      const bx = -1.6 + (i / (count - 1)) * 3.2;
      const bh = 1.9 + ((i * 3) % 4) * 0.18;
      const parent = i === 0 || i === count - 1 ? chipStage1 : i % 3 === 0 ? chipStage2 : body;
      const stalk = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.14, 0.16, bh, 7)), bambooMat);
      stalk.position.set(bx, bh * 0.5, (i % 2) * 0.08 - 0.04);
      stalk.rotation.z = (i - 3.5) * 0.015;
      stalk.castShadow = true;
      addInkOutline(stalk, 1.06, 1.015, 1.06);
      parent.add(stalk);

      for (const ny of [0.65, 1.3]) {
        const ring = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.15, 0.025, 5, 8)), knotMat);
        ring.rotation.x = Math.PI / 2;
        ring.position.set(bx, ny, (i % 2) * 0.08 - 0.04);
        parent.add(ring);
      }
    }
    for (const ry of [0.58, 1.48]) {
      const rail = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.09, 0.09, 3.65, 7)), timberMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(0, ry, 0.16);
      addInkOutline(rail, 1.03);
      (ry > 1 ? chipStage3 : body).add(rail);
    }
    // Leafy bamboo sprays
    for (const [lx, ly] of [[-1.1, 2.15], [0.95, 2.22]]) {
      const leaf = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.52, 0)), foliageMat);
      leaf.scale.set(1.45, 0.45, 0.7);
      leaf.position.set(lx, ly, 0.08);
      addInkOutline(leaf, 1.04);
      chipStage1.add(leaf);
    }

    addCrackWeb(crackStage1, -0.5, 1.05, 0.28, 0.65);
    addCrackWeb(crackStage2, 0.55, 1.15, 0.28, 0.8);
    addCrackWeb(crackStage3, 0, 0.95, 0.3, 0.96, true);

    for (let i = 0; i < 6; i++) {
      const seg = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.1, 0.1, 0.85, 6)), bambooMat);
      seg.rotation.set(0, i * 0.65, Math.PI / 2);
      seg.position.set(-1.1 + i * 0.44, 0.1, (i % 2 ? 0.22 : -0.22));
      rubbleGroup.add(seg);
    }
  } else if (spec.kind === 'barricade') {
    // Timber stake & nailed plank barricade (木柵欄)
    for (let i = 0; i < 6; i++) {
      const px = -1.5 + i * 0.6;
      const ph = 1.65 + (i % 2) * 0.38;
      const post = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.15, 0.19, ph, 7)), pillarMat);
      post.position.set(px, ph * 0.5, 0);
      post.rotation.z = ((i % 3) - 1) * 0.07;
      post.castShadow = true;
      addInkOutline(post, 1.05, 1.02, 1.05);
      (i === 0 || i === 5 ? chipStage2 : body).add(post);

      const tip = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.155, 0.32, 7)), timberMat);
      tip.position.set(px, ph + 0.14, 0);
      chipStage1.add(tip);
    }
    for (const [py, rot] of [[0.62, 0.04], [1.28, -0.05]]) {
      const plank = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.45, 0.32, 0.14)), barrelMat);
      plank.position.set(0, py, 0.2);
      plank.rotation.z = rot;
      addInkOutline(plank, 1.03);
      (py > 1 ? chipStage3 : body).add(plank);
    }
    addCrackWeb(crackStage1, -0.55, 0.9, 0.32, 0.68);
    addCrackWeb(crackStage2, 0.65, 1.05, 0.32, 0.82);
    addCrackWeb(crackStage3, 0.0, 0.88, 0.34, 1.0, true);

    for (let i = 0; i < 6; i++) {
      const p = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.88, 0.14, 0.24)), i % 2 ? barrelMat : timberMat);
      p.position.set(-1.1 + i * 0.45, 0.09, (i % 2 ? 0.25 : -0.2));
      p.rotation.y = i * 0.72;
      rubbleGroup.add(p);
    }
  } else if (spec.kind === 'totem_pillar') {
    // Tall carved runic totem pillar / crane Huabiao (古老圖騰柱 / 仙鶴華表)
    const isHuabiao = stage.themeId === 'penglai_island' || stage.realm === '仙界';
    const shaftMat = regStd({
      color: isHuabiao ? 0xdfd8c7 : stage.themeId === 'demon_wasteland' ? 0x8f7a5a : pal.stoneQuoin,
      map: textures.wall,
      roughness: isHuabiao ? 0.68 : 0.92,
      metalness: isHuabiao ? 0.12 : 0.05,
    });

    const plinth = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.68, 0.56, 1.52)), stoneMat);
    plinth.position.y = 0.28;
    plinth.castShadow = true;
    addInkOutline(plinth, 1.04);
    body.add(plinth);

    const step2 = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.26, 0.34, 1.18)), quoinMat);
    step2.position.y = 0.72;
    addInkOutline(step2, 1.04);
    body.add(step2);

    const col = isHuabiao
      ? new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.42, 0.48, 2.95, 10)), shaftMat)
      : new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.92, 2.95, 0.84)), shaftMat);
    col.position.y = 2.34;
    if (!isHuabiao) col.rotation.z = spec.x < 0 ? 0.08 : -0.08;
    col.castShadow = true;
    addInkOutline(col, 1.04, 1.015, 1.04);
    body.add(col);

    // Glowing carved rune bands
    for (const ry of [1.65, 2.35, 3.0]) {
      const band = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.0, 0.11, 0.92)), isHuabiao ? goldTrimMat : glowMat);
      band.position.y = ry;
      chipStage3.add(band);
    }

    if (isHuabiao) {
      // Iconic horizontal cloud-wing boards (承露盤 + 雲板)
      const wing = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.15, 0.34, 0.16)), shaftMat);
      wing.position.y = 3.38;
      addInkOutline(wing, 1.04);
      chipStage1.add(wing);

      const plate = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.68, 0.52, 0.24, 10)), goldTrimMat);
      plate.position.y = 3.92;
      addInkOutline(plate, 1.04);
      chipStage2.add(plate);

      const lion = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.34, 0)), shaftMat);
      lion.scale.set(0.9, 1.25, 1.0);
      lion.position.y = 4.28;
      addInkOutline(lion, 1.05);
      chipStage1.add(lion);
    } else {
      // Horned desert totem crown
      const crown = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.12, 0.62, 0.98)), stoneMat);
      crown.position.y = 3.95;
      addInkOutline(crown, 1.04);
      chipStage2.add(crown);
      for (const sx of [-0.46, 0.46]) {
        const horn = new THREE.Mesh(regGeo(new THREE.ConeGeometry(0.16, 0.56, 5)), hoopMat);
        horn.position.set(sx, 4.35, 0);
        horn.rotation.z = sx < 0 ? 0.35 : -0.35;
        chipStage1.add(horn);
      }
    }

    addCrackWeb(crackStage1, 0, 2.1, 0.52, 0.68);
    addCrackWeb(crackStage2, 0.1, 2.95, 0.52, 0.78);
    addCrackWeb(crackStage3, -0.05, 1.55, 0.54, 0.96, true);

    for (let i = 0; i < 6; i++) {
      const blk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.56, 0.24, 0.5)), i % 2 ? shaftMat : stoneMat);
      blk.position.set(-0.9 + i * 0.36, 0.14, (i % 2 ? 0.24 : -0.24));
      blk.rotation.y = i * 0.7;
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'bronze_cauldron') {
    // Imperial three-legged thunder-pattern Ding cauldron (青銅雷紋鼎)
    const isApex = stage.themeId === 'nine_heavens_apex';
    const bronzeMat = regStd({
      color: isApex ? 0x5c3626 : 0x6c6548,
      roughness: 0.38,
      metalness: 0.74,
    });
    const altar = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(1.18, 1.32, 0.28, 8)), stoneMat);
    altar.position.y = 0.14;
    addInkOutline(altar, 1.03);
    body.add(altar);

    // 3 sturdy tripod legs
    for (let i = 0; i < 3; i++) {
      const a = (i * Math.PI * 2) / 3 + Math.PI / 6;
      const leg = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.2, 0.15, 0.95, 8)), bronzeMat);
      leg.position.set(Math.cos(a) * 0.68, 0.72, Math.sin(a) * 0.68);
      leg.castShadow = true;
      addInkOutline(leg, 1.05);
      body.add(leg);
    }

    // Cast bronze bowl (LatheGeometry)
    const bowlPts = [
      new THREE.Vector2(0.0, 0.0),
      new THREE.Vector2(0.76, 0.08),
      new THREE.Vector2(1.06, 0.45),
      new THREE.Vector2(1.02, 1.02),
      new THREE.Vector2(1.18, 1.16),
      new THREE.Vector2(0.95, 1.18),
      new THREE.Vector2(0.84, 0.92),
      new THREE.Vector2(0.0, 0.92),
    ];
    const bowl = new THREE.Mesh(regGeo(new THREE.LatheGeometry(bowlPts, 14)), bronzeMat);
    bowl.position.y = 0.96;
    bowl.castShadow = true;
    addInkOutline(bowl, 1.035);
    body.add(bowl);

    // Raised gold thunder-pattern rim rings
    for (const ry of [1.45, 1.98]) {
      const ring = new THREE.Mesh(regGeo(new THREE.TorusGeometry(1.06, 0.06, 6, 16)), goldTrimMat);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = ry;
      (ry > 1.7 ? chipStage2 : chipStage3).add(ring);
    }

    // Twin upright ear handles
    for (const sx of [-0.98, 0.98]) {
      const ear = new THREE.Mesh(regGeo(new THREE.TorusGeometry(0.26, 0.08, 6, 10)), goldTrimMat);
      ear.position.set(sx, 2.28, 0);
      addInkOutline(ear, 1.06);
      chipStage1.add(ear);
    }

    // Glowing incense fire crystal inside top
    const fire = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.42, 0)), glowMat);
    fire.scale.set(1.1, 1.35, 1.1);
    fire.position.y = 2.28;
    chipStage2.add(fire);

    addCrackWeb(crackStage1, -0.2, 1.48, 1.06, 0.65);
    addCrackWeb(crackStage2, 0.35, 1.62, 1.06, 0.78);
    addCrackWeb(crackStage3, 0, 1.42, 1.08, 0.98, true);

    for (let i = 0; i < 5; i++) {
      const sh = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.54, 0.16, 0.42)), i % 2 ? bronzeMat : goldTrimMat);
      sh.position.set(-0.78 + i * 0.4, 0.12, (i % 2 ? 0.28 : -0.22));
      sh.rotation.y = i * 0.9;
      rubbleGroup.add(sh);
    }
  } else if (spec.kind === 'jade_balustrade') {
    // Carved white-jade palace stone railing (白玉石欄)
    const jadeMat = regStd({
      color: 0xe9e1cf,
      map: textures.wall,
      roughness: 0.62,
      metalness: 0.12,
    });
    const curb = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.84, 0.36, 0.78)), stoneMat);
    curb.position.y = 0.18;
    curb.castShadow = true;
    addInkOutline(curb, 1.03);
    body.add(curb);

    // 2 carved panel slabs
    for (const px of [-0.9, 0.9]) {
      const panel = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.48, 0.92, 0.32)), jadeMat);
      panel.position.set(px, 0.82, 0);
      panel.castShadow = true;
      addInkOutline(panel, 1.03);
      body.add(panel);

      const trim = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.18, 0.56, 0.38)), goldTrimMat);
      trim.position.set(px, 0.82, 0);
      chipStage2.add(trim);
    }

    const handrail = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.72, 0.22, 0.52)), jadeMat);
    handrail.position.y = 1.36;
    addInkOutline(handrail, 1.03);
    chipStage3.add(handrail);

    // 3 lotus-capped stone posts
    for (const px of [-1.72, 0, 1.72]) {
      const post = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.4, 1.48, 0.48)), jadeMat);
      post.position.set(px, 0.88, 0);
      addInkOutline(post, 1.04);
      body.add(post);

      const lotus = new THREE.Mesh(regGeo(new THREE.OctahedronGeometry(0.22, 0)), goldTrimMat);
      lotus.position.set(px, 1.74, 0);
      chipStage1.add(lotus);
    }

    addCrackWeb(crackStage1, -0.85, 0.82, 0.24, 0.62);
    addCrackWeb(crackStage2, 0.85, 0.82, 0.24, 0.78);
    addCrackWeb(crackStage3, 0, 0.85, 0.3, 0.95, true);

    for (let i = 0; i < 6; i++) {
      const blk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.62, 0.18, 0.38)), jadeMat);
      blk.position.set(-1.3 + i * 0.52, 0.1, (i % 2 ? 0.2 : -0.18));
      blk.rotation.y = i * 0.6;
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'stone_arch') {
    // Miniature carved memorial archway with real recessed central doorway (殘破牌坊 / 幽冥鬼門坊)
    for (const sx of [-1.42, 1.42]) {
      const foot = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.92, 0.54, 0.92)), stoneMat);
      foot.position.set(sx, 0.27, 0);
      addInkOutline(foot, 1.04);
      body.add(foot);

      const col = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.56, 2.75, 0.56)), quoinMat);
      col.position.set(sx, 1.85, 0);
      col.castShadow = true;
      addInkOutline(col, 1.04, 1.015, 1.04);
      body.add(col);
    }
    // Lower crossbeam & plaque
    const beam = new THREE.Mesh(regGeo(new THREE.BoxGeometry(4.15, 0.42, 0.72)), stoneMat);
    beam.position.y = 2.98;
    beam.castShadow = true;
    addInkOutline(beam, 1.03);
    body.add(beam);

    const plaque = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.15, 0.52, 0.18)),
      regStd({ map: galleryTex.signSide, roughness: 0.75 }),
    );
    plaque.position.set(0, 3.05, 0.4);
    chipStage1.add(plaque);

    // Upturned mini tiled arch eave
    const eave = new THREE.Mesh(regGeo(new THREE.BoxGeometry(4.45, 0.34, 1.32)), roofMat);
    eave.position.y = 3.48;
    addInkOutline(eave, 1.03);
    chipStage2.add(eave);

    const ridge = new THREE.Mesh(regGeo(new THREE.BoxGeometry(4.62, 0.22, 0.36)), ridgeMat);
    ridge.position.y = 3.78;
    chipStage1.add(ridge);

    // Swaying lantern hung from inner arch beam
    const lantPivot = new THREE.Group();
    lantPivot.position.set(0.75, 2.78, 0.1);
    const lant = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.22, 8, 6)), glowMat);
    lant.position.y = -0.38;
    lantPivot.add(lant);
    chipStage3.add(lantPivot);
    swayParts.push({ obj: lantPivot, phase: spec.id * 1.1, amp: 0.14 });

    addCrackWeb(crackStage1, -1.42, 1.65, 0.36, 0.6);
    addCrackWeb(crackStage2, 1.42, 1.85, 0.36, 0.72);
    addCrackWeb(crackStage3, 0, 2.98, 0.42, 0.9, true);

    for (let i = 0; i < 6; i++) {
      const blk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.7, 0.26, 0.48)), i % 2 ? stoneMat : roofMat);
      blk.position.set(-1.4 + i * 0.56, 0.14, (i % 2 ? 0.26 : -0.22));
      blk.rotation.y = i * 0.75;
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'ruin_wall') {
    // Jagged ruined stone wall with a real open broken window (殘垣斷壁)
    const sill = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.92, 0.88, 0.68)), stoneMat);
    sill.position.y = 0.44;
    sill.castShadow = true;
    addInkOutline(sill, 1.03);
    body.add(sill);

    const leftWall = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.22, 1.72, 0.66)), plasterMat);
    leftWall.position.set(-1.35, 1.72, 0);
    leftWall.castShadow = true;
    addInkOutline(leftWall, 1.03);
    body.add(leftWall);

    const rightWall = new THREE.Mesh(regGeo(new THREE.BoxGeometry(1.22, 1.48, 0.66)), plasterMat);
    rightWall.position.set(1.35, 1.6, 0);
    rightWall.castShadow = true;
    addInkOutline(rightWall, 1.03);
    body.add(rightWall);

    const lintel = new THREE.Mesh(regGeo(new THREE.BoxGeometry(2.15, 0.28, 0.72)), timberMat);
    lintel.position.set(-0.08, 2.38, 0);
    lintel.rotation.z = 0.04;
    addInkOutline(lintel, 1.03);
    chipStage2.add(lintel);

    // Jagged top broken masonry blocks
    for (const [bx, by] of [[-1.5, 2.68], [-0.95, 2.62], [1.25, 2.48]]) {
      const bk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.55, 0.34, 0.64)), quoinMat);
      bk.position.set(bx, by, 0);
      addInkOutline(bk, 1.04);
      chipStage1.add(bk);
    }

    const vine = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(0.45, 0)), foliageMat);
    vine.scale.set(1.2, 0.55, 0.6);
    vine.position.set(1.45, 2.32, 0.25);
    chipStage3.add(vine);

    addCrackWeb(crackStage1, -1.35, 1.45, 0.38, 0.68);
    addCrackWeb(crackStage2, 0.0, 0.48, 0.38, 0.78);
    addCrackWeb(crackStage3, 1.25, 1.35, 0.38, 0.94, true);

    for (let i = 0; i < 6; i++) {
      const blk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.64, 0.24, 0.46)), i % 2 ? stoneMat : plasterMat);
      blk.position.set(-1.4 + i * 0.55, 0.14, (i % 2 ? 0.24 : -0.24));
      blk.rotation.y = i * 0.68;
      rubbleGroup.add(blk);
    }
  } else if (spec.kind === 'kiosk_pavilion') {
    // Compact single-tier elevated Chinese flanking pavilion with real open viewing bay, hanging calligraphy signboard & flying-eave roof!
    const deck = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.85, 0.72, 2.15)), stoneMat);
    deck.position.y = 0.36;
    deck.castShadow = true;
    addInkOutline(deck, 1.03);
    body.add(deck);

    // Dark recessed interior shadow backing behind pillars so peeking demons pop sharply!
    const backVoid = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.15, 2.05, 0.18)), darkVoidMat);
    backVoid.position.set(0, 1.72, -0.78);
    body.add(backVoid);

    // Side plaster half-walls + low balustrade railing
    const lowRail = new THREE.Mesh(regGeo(new THREE.BoxGeometry(3.52, 0.42, 0.2)), timberMat);
    lowRail.position.set(0, 0.92, 0.88);
    addInkOutline(lowRail, 1.03);
    chipStage3.add(lowRail);

    for (const sx of [-1.58, 1.58]) {
      const pF = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.16, 0.18, 2.18, 8)), pillarMat);
      pF.position.set(sx, 1.78, 0.85);
      pF.castShadow = true;
      addInkOutline(pF, 1.05, 1.015, 1.05);
      body.add(pF);

      const pB = new THREE.Mesh(regGeo(new THREE.CylinderGeometry(0.16, 0.18, 2.18, 8)), pillarMat);
      pB.position.set(sx, 1.78, -0.75);
      body.add(pB);

      const sidePanel = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.18, 1.6, 1.48)), plasterMat);
      sidePanel.position.set(sx, 1.55, 0.05);
      chipStage2.add(sidePanel);
    }

    const topBeam = new THREE.Mesh(regGeo(new THREE.BoxGeometry(4.0, 0.32, 2.2)), timberMat);
    topBeam.position.y = 2.86;
    addInkOutline(topBeam, 1.03);
    body.add(topBeam);

    // Sweeping pyramidal Chinese flying-eave roof
    const roof = new THREE.Mesh(regGeo(new THREE.ConeGeometry(3.22, 1.18, 4)), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(1.06, 1.0, 0.76);
    roof.position.y = 3.55;
    roof.castShadow = true;
    addInkOutline(roof, 1.03);
    body.add(roof);

    const finial = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.24, 8, 6)), goldTrimMat);
    finial.position.y = 4.18;
    chipStage1.add(finial);

    // Hanging swaying calligraphy signboard jutting toward center courtyard!
    const signSide = spec.x <= 0 ? 1 : -1;
    const arm = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.95, 0.08, 0.08)), hoopMat);
    arm.position.set(signSide * 2.12, 2.68, 0.55);
    chipStage1.add(arm);

    const signPivot = new THREE.Group();
    signPivot.position.set(signSide * 2.38, 2.64, 0.55);
    const signBoard = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(0.68, 1.12, 0.1)),
      regStd({ map: galleryTex.signMain, roughness: 0.72 }),
    );
    signBoard.position.y = -0.58;
    addInkOutline(signBoard, 1.04);
    signPivot.add(signBoard);
    chipStage1.add(signPivot);
    swayParts.push({ obj: signPivot, phase: spec.id * 1.4, amp: 0.12 });

    // Glowing lantern under the opposite corner eave
    const orb = new THREE.Mesh(regGeo(new THREE.SphereGeometry(0.18, 8, 6)), glowMat);
    orb.position.set(-signSide * 1.38, 2.52, 0.85);
    chipStage2.add(orb);

    addCrackWeb(crackStage1, -0.95, 0.38, 1.12, 0.65);
    addCrackWeb(crackStage2, 0.85, 2.86, 1.15, 0.75);
    addCrackWeb(crackStage3, 0, 0.42, 1.14, 0.98, true);

    for (let i = 0; i < 6; i++) {
      const blk = new THREE.Mesh(regGeo(new THREE.BoxGeometry(0.76, 0.28, 0.65)), i % 2 ? roofMat : stoneMat);
      blk.position.set(-1.45 + i * 0.58, 0.16, (i % 2 ? 0.32 : -0.28));
      blk.rotation.set(0.1, i * 0.7, 0.08);
      rubbleGroup.add(blk);
    }
  } else {
    // 'alley_cover' — Street wooden crates + ink foliage bush cluster!
    const crate1 = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.45, 1.35, 1.15)),
      barrelMat,
    );
    crate1.position.set(-0.65, 0.68, 0);
    crate1.castShadow = true;
    addInkOutline(crate1, 1.04);
    body.add(crate1);

    const crate2 = new THREE.Mesh(
      regGeo(new THREE.BoxGeometry(1.15, 1.0, 1.0)),
      timberMat,
    );
    crate2.position.set(-0.35, 1.38, -0.1);
    crate2.rotation.y = 0.18;
    addInkOutline(crate2, 1.04);
    chipStage1.add(crate2);

    // Dense ink-wash roadside bushes / bamboo tufts
    const bushSpecs: Array<[number, number, number, number, THREE.Group]> = [
      [0.65, 0.58, 0.15, 0.85, body],
      [1.38, 0.52, -0.05, 0.78, chipStage2],
      [0.95, 1.12, 0.02, 0.64, chipStage1],
      [0.12, 0.45, 0.32, 0.58, chipStage3],
    ];
    for (const [bx, by, bz, br, parent] of bushSpecs) {
      const b = new THREE.Mesh(regGeo(new THREE.DodecahedronGeometry(br, 1)), foliageMat);
      b.scale.set(1.18, 0.82, 0.9);
      b.position.set(bx, by, bz);
      addInkOutline(b, 1.04);
      parent.add(b);
    }

    addCrackWeb(crackStage1, -0.65, 0.75, 0.62, 0.68);
    addCrackWeb(crackStage2, 0.45, 0.65, 0.72, 0.82);
    addCrackWeb(crackStage3, -0.2, 0.6, 0.72, 0.98, true);

    for (let i = 0; i < 6; i++) {
      const chunk = new THREE.Mesh(
        regGeo(new THREE.BoxGeometry(0.68, 0.12, 0.34)),
        i % 2 === 0 ? barrelMat : foliageMat,
      );
      chunk.position.set(-1.1 + i * 0.46, 0.08, (i % 3 - 1) * 0.26);
      chunk.rotation.y = i * 0.8;
      rubbleGroup.add(chunk);
    }
  }

  // === Sleek Overhead Stone-Gray (#9E9A90) / Dark-Gold (#D8B86A) Durability Bar ===
  const barW = spec.category === 'prop' ? 1.85 : Math.min(3.35, spec.halfWidth * 0.72 + 1.1);
  const barH = 0.22;
  const pad = 0.045;
  const innerW = barW - pad * 2;
  const innerH = barH - pad * 2;

  const hpBarBg = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(barW, barH)),
    regBasic({ color: 0x201c18, depthTest: false, transparent: true, opacity: 0.78 }),
  );
  // Position bar cleanly so stacked building sections never overlap each other's bars
  const barY =
    spec.kind === 'house_1f_left' || spec.kind === 'house_1f_right'
      ? 0.58
      : spec.kind === 'house_2f'
        ? 0.52
        : spec.kind === 'house_roof'
          ? spec.height + 0.32
          : spec.height + 0.46;
  const barZ =
    spec.category === 'building' && spec.kind !== 'house_roof'
      ? spec.halfDepth + 0.42
      : 0;
  hpBarBg.position.set(0, barY, barZ);
  hpBarBg.renderOrder = 18;
  group.add(hpBarBg);

  const grayTrack = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(innerW, innerH)),
    regBasic({ color: 0x9e9a90, depthTest: false, transparent: true, opacity: 0.85 }),
  );
  grayTrack.position.z = 0.004;
  grayTrack.renderOrder = 19;
  hpBarBg.add(grayTrack);

  const hpBarFill = new THREE.Mesh(
    regGeo(new THREE.PlaneGeometry(innerW, innerH)),
    regBasic({ color: 0xd8b86a, depthTest: false, transparent: true, opacity: 0.94 }),
  );
  hpBarFill.position.z = 0.008;
  hpBarFill.renderOrder = 20;
  hpBarBg.add(hpBarFill);

  // Exact hit-count divider ticks for 2..12 hits; none for 1 hit; 4 standard ticks otherwise
  const clampedSegs =
    barSegments <= 1 ? 1 : barSegments <= 12 ? Math.round(barSegments) : 4;
  if (clampedSegs > 1) {
    const tickMat = regBasic({ color: 0x241f1a, depthTest: false });
    const tickW = clampedSegs >= 10 ? 0.02 : 0.028;
    for (let t = 1; t < clampedSegs; t++) {
      const tick = new THREE.Mesh(regGeo(new THREE.PlaneGeometry(tickW, innerH)), tickMat);
      tick.position.set(-innerW * 0.5 + (t / clampedSegs) * innerW, 0, 0.012);
      tick.renderOrder = 21;
      hpBarBg.add(tick);
    }
  }

  return {
    group,
    body,
    chipStage1,
    chipStage2,
    chipStage3,
    crackStage1,
    crackStage2,
    crackStage3,
    swayParts,
    rubbleGroup,
    hpBarBg,
    hpBarFill,
    hpBarInnerWidth: innerW,
    flashMaterials,
    ownedMaterials,
    ownedGeometries,
    halfWidth: spec.halfWidth,
    halfDepth: spec.halfDepth,
    height: spec.height,
    centerHeight: spec.height * 0.5,
    hitRadius: Math.max(spec.halfWidth * 0.88, 1.35),
    label: spec.label,
  };
}

export function disposeCoverBundle(bundle: CoverMeshBundle): void {
  for (const g of bundle.ownedGeometries) g.dispose();
  for (const m of bundle.ownedMaterials) m.dispose();
}

/**
 * Builds the transparent grounding & atmospheric overlay for「秘境伏魔」mode so the
 * per-stage hand-painted ink-wash `.jfif` backdrop shines 100% crisp behind the 3D
 * hero, enemies, sword-qi, and stage-matched destructible covers.
 */
export function buildBunkerArena(
  scene: THREE.Scene,
  stage: StageConfig,
  textures: BattleTextureSet,
  _galleryTex: BunkerGalleryTextures,
): WorldAnimatedHandles {
  const pal = getRealmPalette(stage);
  const bgCfg = getBunkerBackdropConfig(stage.id);
  const handles: WorldAnimatedHandles = {
    haloRings: [],
    clouds: [],
    wisps: [],
    groundArray: null,
  };

  // 1. Transparent ShadowMaterial ground plane so hero, enemies & 3D covers cast soft
  // grounding shadows directly onto each stage's painted stone steps, water, sand, or clouds!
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

  // 2. Crisp, subtle golden strafing track line along hero rail (z = 8.25)
  const lineGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(21.5, 0.1),
    new THREE.MeshBasicMaterial({
      color: 0xe8bc52,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
    }),
  );
  lineGlow.rotation.x = -Math.PI / 2;
  lineGlow.position.set(0, 0.025, 8.25);
  scene.add(lineGlow);

  // 3. Delicate drifting ink-mist wisps along the far horizon (never blocks stage landmarks)
  for (let i = 0; i < 4; i++) {
    const cw = 9.5 + (i % 2) * 3.5;
    const ch = 2.0 + (i % 2) * 0.8;
    const cloud = new THREE.Mesh(
      new THREE.PlaneGeometry(cw, ch),
      new THREE.MeshBasicMaterial({
        map: textures.cloud,
        transparent: true,
        opacity: stage.isDarkSky ? 0.12 : 0.16,
        depthWrite: false,
      }),
    );
    const bx = -16 + i * 11;
    cloud.position.set(bx, 10.5 + (i % 2) * 2.2, -32 - i * 3);
    scene.add(cloud);
    handles.clouds.push({
      mesh: cloud,
      baseX: bx,
      speed: 0.06 + (i % 2) * 0.03,
      phase: i * 1.6,
    });
  }

  // 4. Stage-specific subtle ambient spirit wisps (ghost ferry green fire / jade pond golden motes / apex sparks)
  if (stage.id === 4 || stage.id === 8 || stage.id === 9) {
    const wispColor = pal.accentGlow;
    const positions: Array<[number, number, number]> = [
      [-10.2, 2.8, -3.5],
      [10.4, 3.4, -4.2],
      [-6.8, 5.2, -8.5],
      [7.1, 4.9, -8.8],
    ];
    for (let i = 0; i < positions.length; i++) {
      const [wx, wy, wz] = positions[i];
      const orb = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.16, 0),
        new THREE.MeshBasicMaterial({
          color: wispColor,
          transparent: true,
          opacity: 0.72,
        }),
      );
      orb.position.set(wx, wy, wz);
      scene.add(orb);
      handles.wisps.push({ mesh: orb, baseY: wy, phase: i * 1.7 });
    }
  }

  return handles;
}
