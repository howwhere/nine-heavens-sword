import * as THREE from 'three';
import type { StageConfig } from '../data/stages';
import type { BattleTextureSet } from './textures';
import type { WorldAnimatedHandles } from './models';

export type DestructibleKind =
  | 'barrel_left'
  | 'barrel_right'
  | 'crate_left'
  | 'house_1f_left'
  | 'house_1f_right'
  | 'house_2f'
  | 'house_roof'
  | 'side_house'
  | 'alley_cover';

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

/**
 * Defines the classic arcade Cabal / Blood Bros inspired multi-elevation gallery layout:
 * - Left-center towering 2-story ancient Chinese pavilion (4 independently destructible sections!)
 * - Foreground left & right wooden barrels / urns (classic blue-circle cover props)
 * - Far-left cargo crate & sack pile
 * - Right-side receding street row-house & far-right alley barricade/bushes
 * Total = 9 destructible parts, 36 staggered ambush spots (comfortably holds all 30 enemies).
 */
export function buildDestructibleLayout(stage: StageConfig): DestructibleSpec[] {
  const isHuman = stage.realm === '人界';
  const isSpirit = stage.realm === '靈界';
  const barrelName = isHuman ? '酒桶' : isSpirit ? '鎮魂甕' : '仙釀玉罇';
  const housePrefix = isHuman ? '古樓' : isSpirit ? '靈閣' : '仙宮';

  return [
    // 0: Foreground Left Barrel (matches left blue circle in reference!)
    {
      id: 0,
      kind: 'barrel_left',
      category: 'prop',
      label: `左前${barrelName}`,
      x: -7.6,
      y: 0,
      z: 2.35,
      halfWidth: 1.08,
      halfDepth: 0.98,
      height: 1.98,
      openings: [],
      debrisStyle: isHuman ? 'wood' : 'stone',
      spots: [
        {
          behavior: 'prop_peek',
          hideX: -7.6,
          hideY: 0,
          hideZ: 0.85,
          peekX: -7.6,
          peekY: 1.15,
          peekZ: 0.95,
          altPeekDirs: [
            { dx: 0, dy: 1.15, dz: 0.1 },
            { dx: -1.45, dy: 0, dz: 0.15 },
            { dx: 1.45, dy: 0, dz: 0.15 },
          ],
        },
        {
          behavior: 'prop_peek',
          hideX: -8.25,
          hideY: 0,
          hideZ: 0.35,
          peekX: -9.35,
          peekY: 0,
          peekZ: 0.9,
          altPeekDirs: [
            { dx: -1.3, dy: 0, dz: 0.4 },
            { dx: 0.2, dy: 1.18, dz: 0.3 },
          ],
        },
        {
          behavior: 'prop_peek',
          hideX: -6.95,
          hideY: 0,
          hideZ: 0.25,
          peekX: -5.8,
          peekY: 0,
          peekZ: 0.95,
          altPeekDirs: [
            { dx: 1.25, dy: 0, dz: 0.5 },
            { dx: -0.2, dy: 1.22, dz: 0.3 },
          ],
        },
      ],
    },

    // 1: Foreground Right Barrel (matches right blue circle in reference!)
    {
      id: 1,
      kind: 'barrel_right',
      category: 'prop',
      label: `右前${barrelName}`,
      x: 7.35,
      y: 0,
      z: 2.35,
      halfWidth: 1.08,
      halfDepth: 0.98,
      height: 1.98,
      openings: [],
      debrisStyle: isHuman ? 'wood' : 'stone',
      spots: [
        {
          behavior: 'prop_peek',
          hideX: 7.35,
          hideY: 0,
          hideZ: 0.85,
          peekX: 7.35,
          peekY: 1.15,
          peekZ: 0.95,
          altPeekDirs: [
            { dx: 0, dy: 1.15, dz: 0.1 },
            { dx: -1.48, dy: 0, dz: 0.15 },
            { dx: 1.48, dy: 0, dz: 0.15 },
          ],
        },
        {
          behavior: 'prop_peek',
          hideX: 6.7,
          hideY: 0,
          hideZ: 0.25,
          peekX: 5.5,
          peekY: 0,
          peekZ: 0.95,
          altPeekDirs: [
            { dx: -1.3, dy: 0, dz: 0.5 },
            { dx: 0.15, dy: 1.2, dz: 0.3 },
          ],
        },
        {
          behavior: 'prop_peek',
          hideX: 8.0,
          hideY: 0,
          hideZ: 0.35,
          peekX: 9.15,
          peekY: 0,
          peekZ: 0.95,
          altPeekDirs: [
            { dx: 1.25, dy: 0, dz: 0.4 },
            { dx: -0.15, dy: 1.2, dz: 0.3 },
          ],
        },
      ],
    },

    // 2: Mid-Left Stacked Sacks / Cargo Crates (like the green sacks beside the left house!)
    {
      id: 2,
      kind: 'crate_left',
      category: 'prop',
      label: isHuman ? '西側貨箱草袋' : isSpirit ? '西側供箱' : '西側玉箱',
      x: -7.1,
      y: 0,
      z: -2.05,
      halfWidth: 1.85,
      halfDepth: 0.85,
      height: 1.55,
      openings: [],
      debrisStyle: 'wood',
      spots: [
        {
          behavior: 'prop_peek',
          hideX: -7.6,
          hideY: 0,
          hideZ: -2.95,
          peekX: -7.6,
          peekY: 0.95,
          peekZ: -2.75,
          altPeekDirs: [
            { dx: 0, dy: 0.95, dz: 0.2 },
            { dx: -1.8, dy: 0, dz: 0.4 },
          ],
        },
        {
          behavior: 'prop_peek',
          hideX: -6.3,
          hideY: 0,
          hideZ: -2.95,
          peekX: -5.2,
          peekY: 0,
          peekZ: -2.4,
          altPeekDirs: [
            { dx: 1.2, dy: 0, dz: 0.5 },
            { dx: 0, dy: 0.98, dz: 0.25 },
          ],
        },
        {
          behavior: 'prop_peek',
          hideX: -9.8,
          hideY: 0,
          hideZ: -3.2,
          peekX: -10.4,
          peekY: 0,
          peekZ: -1.8,
          altPeekDirs: [{ dx: -0.8, dy: 0, dz: 1.3 }],
        },
      ],
    },

    // 3: Main Building 1F Left Wall — houses TWO real recessed lower windows!
    {
      id: 3,
      kind: 'house_1f_left',
      category: 'building',
      label: `${housePrefix}下層窗牆`,
      x: -6.0,
      y: 0,
      z: -4.7,
      halfWidth: 3.35,
      halfDepth: 1.15,
      height: 4.0,
      openings: [
        { minX: -8.35, maxX: -6.65, minY: 1.65, maxY: 3.45 },
        { minX: -5.35, maxX: -3.65, minY: 1.65, maxY: 3.45 },
      ],
      debrisStyle: 'stone',
      spots: [
        // Left 1F window (exact match to left green circle pirate in window!)
        {
          behavior: 'window_1f',
          hideX: -7.5,
          hideY: 0.65,
          hideZ: -5.4,
          peekX: -7.5,
          peekY: 1.75,
          peekZ: -3.95,
          scaleMul: 0.82,
        },
        // Inner-left 1F window
        {
          behavior: 'window_1f',
          hideX: -4.5,
          hideY: 0.65,
          hideZ: -5.4,
          peekX: -4.5,
          peekY: 1.75,
          peekZ: -3.95,
          scaleMul: 0.82,
        },
        {
          behavior: 'window_1f',
          hideX: -7.45,
          hideY: 0.55,
          hideZ: -5.7,
          peekX: -7.45,
          peekY: 1.78,
          peekZ: -3.92,
          scaleMul: 0.8,
        },
        {
          behavior: 'window_1f',
          hideX: -4.55,
          hideY: 0.55,
          hideZ: -5.7,
          peekX: -4.55,
          peekY: 1.78,
          peekZ: -3.92,
          scaleMul: 0.8,
        },
      ],
    },

    // 4: Main Building 1F Center-Right Doorway & Porch Awning (demons burst out of doorway!)
    {
      id: 4,
      kind: 'house_1f_right',
      category: 'building',
      label: `${housePrefix}正門廊柱`,
      x: 0.25,
      y: 0,
      z: -4.7,
      halfWidth: 2.95,
      halfDepth: 1.15,
      height: 4.0,
      openings: [{ minX: -1.55, maxX: 0.95, minY: 0, maxY: 3.15 }],
      debrisStyle: 'stone',
      spots: [
        // Charging out left-of-doorway (like middle green circle under fireball!)
        {
          behavior: 'doorway_rush',
          hideX: -0.3,
          hideY: 0,
          hideZ: -5.65,
          peekX: -2.25,
          peekY: 0,
          peekZ: -1.85,
          altPeekDirs: [
            { dx: -1.9, dy: 0, dz: 3.8 },
            { dx: -0.3, dy: 0, dz: 3.4 },
            { dx: 1.85, dy: 0, dz: 3.6 },
          ],
        },
        // Charging out right-of-doorway by porch pillar (like blue-bandana runner!)
        {
          behavior: 'doorway_rush',
          hideX: 0.2,
          hideY: 0,
          hideZ: -5.65,
          peekX: 2.45,
          peekY: 0,
          peekZ: -1.4,
          altPeekDirs: [
            { dx: 2.25, dy: 0, dz: 4.2 },
            { dx: 3.6, dy: 0, dz: 3.2 },
            { dx: 0.6, dy: 0, dz: 3.5 },
          ],
        },
        {
          behavior: 'doorway_rush',
          hideX: -0.65,
          hideY: 0,
          hideZ: -5.85,
          peekX: -0.45,
          peekY: 0,
          peekZ: -2.4,
        },
        {
          behavior: 'doorway_rush',
          hideX: 0.6,
          hideY: 0,
          hideZ: -5.85,
          peekX: 3.65,
          peekY: 0,
          peekZ: -2.5,
        },
      ],
    },

    // 5: Main Building 2F Upper Story (2 windows + hanging signboard + right-side balcony perch!)
    {
      id: 5,
      kind: 'house_2f',
      category: 'building',
      label: `${housePrefix}二層樓閣`,
      x: -3.0,
      y: 4.0,
      z: -4.75,
      halfWidth: 6.25,
      halfDepth: 1.2,
      height: 3.7,
      openings: [
        { minX: -7.75, maxX: -5.75, minY: 4.95, maxY: 7.05 },
        { minX: -2.95, maxX: -0.95, minY: 4.95, maxY: 7.05 },
      ],
      supportIds: [3, 4],
      debrisStyle: 'wood',
      spots: [
        // 2F Left Window
        {
          behavior: 'window_2f',
          hideX: -6.75,
          hideY: 4.05,
          hideZ: -5.5,
          peekX: -6.75,
          peekY: 5.05,
          peekZ: -3.98,
          scaleMul: 0.82,
        },
        // 2F Right Window
        {
          behavior: 'window_2f',
          hideX: -1.95,
          hideY: 4.05,
          hideZ: -5.5,
          peekX: -1.95,
          peekY: 5.05,
          peekZ: -3.98,
          scaleMul: 0.82,
        },
        // Right overhanging signboard / veranda perch (matches upper-right green circle!)
        {
          behavior: 'balcony_sign',
          hideX: 1.9,
          hideY: 4.45,
          hideZ: -5.4,
          peekX: 2.35,
          peekY: 4.75,
          peekZ: -3.45,
          altPeekDirs: [
            { dx: 0.45, dy: 0.3, dz: 1.95 },
            { dx: 1.45, dy: 0.1, dz: 1.8 },
          ],
          scaleMul: 0.86,
        },
        {
          behavior: 'balcony_sign',
          hideX: 1.4,
          hideY: 4.4,
          hideZ: -5.65,
          peekX: 3.35,
          peekY: 4.35,
          peekZ: -3.55,
          scaleMul: 0.84,
        },
      ],
    },

    // 6: Main Building Tiled Gable Roof (flying eaves + chimney ridge)
    {
      id: 6,
      kind: 'house_roof',
      category: 'building',
      label: `${housePrefix}飛簷屋頂`,
      x: -3.0,
      y: 7.7,
      z: -4.75,
      halfWidth: 6.9,
      halfDepth: 1.65,
      height: 3.05,
      openings: [],
      supportIds: [5],
      debrisStyle: 'tile',
      spots: [
        {
          behavior: 'roof_ridge',
          hideX: -5.8,
          hideY: 7.5,
          hideZ: -6.2,
          peekX: -5.6,
          peekY: 8.65,
          peekZ: -4.4,
          scaleMul: 0.8,
        },
        {
          behavior: 'roof_ridge',
          hideX: -0.6,
          hideY: 7.5,
          hideZ: -6.2,
          peekX: -0.8,
          peekY: 8.85,
          peekZ: -4.3,
          scaleMul: 0.8,
        },
        {
          behavior: 'roof_ridge',
          hideX: -3.1,
          hideY: 8.1,
          hideZ: -6.3,
          peekX: -3.1,
          peekY: 9.75,
          peekZ: -4.2,
          scaleMul: 0.82,
        },
      ],
    },

    // 7: Right-Side Receding Street Row-House (matches blue/red townhouses behind alley!)
    {
      id: 7,
      kind: 'side_house',
      category: 'building',
      label: isHuman ? '長街客舍' : isSpirit ? '長街幽閣' : '仙街偏殿',
      x: 5.45,
      y: 0,
      z: -9.6,
      halfWidth: 2.35,
      halfDepth: 1.65,
      height: 6.4,
      openings: [{ minX: 4.45, maxX: 6.45, minY: 3.1, maxY: 4.9 }],
      debrisStyle: 'tile',
      spots: [
        {
          behavior: 'window_2f',
          hideX: 5.45,
          hideY: 2.4,
          hideZ: -10.3,
          peekX: 5.45,
          peekY: 3.3,
          peekZ: -8.1,
          scaleMul: 0.85,
        },
        {
          behavior: 'alley_peek',
          hideX: 6.2,
          hideY: 0,
          hideZ: -10.9,
          peekX: 7.95,
          peekY: 0,
          peekZ: -7.4,
          altPeekDirs: [
            { dx: 1.7, dy: 0, dz: 3.5 },
            { dx: 2.8, dy: 0, dz: 4.5 },
          ],
        },
        {
          behavior: 'alley_peek',
          hideX: 4.2,
          hideY: 0,
          hideZ: -10.6,
          peekX: 4.75,
          peekY: 0,
          peekZ: -5.8,
        },
        {
          behavior: 'roof_ridge',
          hideX: 5.5,
          hideY: 5.5,
          hideZ: -10.8,
          peekX: 5.5,
          peekY: 6.6,
          peekZ: -9.0,
          scaleMul: 0.78,
        },
      ],
    },

    // 8: Far-Right Alley Barricade & Bushes (matches far-right green circle shooter!)
    {
      id: 8,
      kind: 'alley_cover',
      category: 'prop',
      label: isHuman ? '巷口木箱草叢' : isSpirit ? '巷口斷柵' : '巷口玉欄',
      x: 11.1,
      y: 0,
      z: -6.8,
      halfWidth: 2.05,
      halfDepth: 1.05,
      height: 1.75,
      openings: [],
      debrisStyle: 'foliage',
      spots: [
        {
          behavior: 'alley_peek',
          hideX: 11.4,
          hideY: 0,
          hideZ: -8.0,
          peekX: 9.75,
          peekY: 0,
          peekZ: -5.9,
          altPeekDirs: [
            { dx: -1.65, dy: 0, dz: 2.1 },
            { dx: 0.0, dy: 1.05, dz: 0.7 },
          ],
        },
        {
          behavior: 'alley_peek',
          hideX: 10.6,
          hideY: 0,
          hideZ: -8.4,
          peekX: 10.9,
          peekY: 1.05,
          peekZ: -7.2,
          altPeekDirs: [
            { dx: 0.3, dy: 1.05, dz: 1.2 },
            { dx: -2.1, dy: 0, dz: 2.6 },
          ],
        },
        {
          behavior: 'alley_peek',
          hideX: 12.1,
          hideY: 0,
          hideZ: -8.6,
          peekX: 12.15,
          peekY: 0,
          peekZ: -4.9,
        },
        {
          behavior: 'alley_peek',
          hideX: 10.1,
          hideY: 0,
          hideZ: -9.1,
          peekX: 8.55,
          peekY: 0,
          peekZ: -4.8,
        },
      ],
    },
  ];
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
  } else {
    // 'alley_cover' — Far-right street wooden crates + ink foliage bush cluster!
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
 * Builds the expansive low-angle ancient Chinese ink-wash street & courtyard backdrop
 * behind the destructible tavern/shrine/palace gallery (no boxed-in void!).
 */
export function buildBunkerArena(
  scene: THREE.Scene,
  stage: StageConfig,
  textures: BattleTextureSet,
  galleryTex: BunkerGalleryTextures,
): WorldAnimatedHandles {
  const pal = getRealmPalette(stage);
  const handles: WorldAnimatedHandles = {
    haloRings: [],
    clouds: [],
    wisps: [],
    groundArray: null,
  };

  // 1. Sky dome (parchment / realm horizon texture)
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(165, 24, 16),
    new THREE.MeshBasicMaterial({
      map: textures.sky,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  scene.add(sky);

  // 2. Vast sunlit sandy-flagstone courtyard & receding street ground plane (extends far to horizon)
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 140),
    new THREE.MeshStandardMaterial({
      map: galleryTex.courtyardRoad,
      roughness: 0.92,
      metalness: 0.03,
    }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(0, 0, -28);
  ground.receiveShadow = true;
  scene.add(ground);

  // Subtle embedded Bagua ink ring in center foreground courtyard
  const arrayMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(11.5, 11.5),
    new THREE.MeshBasicMaterial({
      map: textures.arrayGlyph,
      transparent: true,
      opacity: stage.isDarkSky ? 0.22 : 0.14,
      depthWrite: false,
    }),
  );
  arrayMesh.rotation.x = -Math.PI / 2;
  arrayMesh.position.set(0, 0.02, 2.2);
  scene.add(arrayMesh);
  handles.groundArray = arrayMesh;

  // Crisp subtle golden strafing track line along hero rail (z = 8.25)
  const lineGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(22.5, 0.12),
    new THREE.MeshBasicMaterial({
      color: 0xe8bc52,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    }),
  );
  lineGlow.rotation.x = -Math.PI / 2;
  lineGlow.position.set(0, 0.03, 8.25);
  scene.add(lineGlow);

  // 3. Distant receding right-side village houses & pier/crates down the alley (matches reference depth!)
  const distWallMat = new THREE.MeshStandardMaterial({
    map: galleryTex.plaster,
    color: pal.sideWallTint,
    roughness: 0.9,
  });
  const distRoofMat = new THREE.MeshStandardMaterial({
    map: galleryTex.roofTile,
    color: pal.roofTint,
    roughness: 0.65,
  });
  const distWoodMat = new THREE.MeshStandardMaterial({
    map: galleryTex.timber,
    roughness: 0.82,
  });
  const distOutline = new THREE.MeshBasicMaterial({
    color: 0x1a1510,
    side: THREE.BackSide,
  });

  // Two receding background row-houses further down the alley (non-blocking scenery)
  const rowHouses: Array<[number, number, number, number, number]> = [
    [6.1, -17.5, 4.4, 5.4, 3.0],
    [6.6, -24.5, 4.0, 4.6, 2.8],
    [-13.8, -11.5, 5.2, 6.4, 3.2], // distant left neighbor behind left margin
  ];
  for (const [rx, rz, rw, rh, rd] of rowHouses) {
    const hg = new THREE.Group();
    hg.position.set(rx, 0, rz);
    const box = new THREE.Mesh(new THREE.BoxGeometry(rw, rh, rd), distWallMat);
    box.position.y = rh * 0.5;
    const out = new THREE.Mesh(box.geometry, distOutline);
    out.scale.set(1.02, 1.01, 1.02);
    box.add(out);
    hg.add(box);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(rw * 0.82, 2.2, 4), distRoofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = rh + 1.05;
    hg.add(roof);
    scene.add(hg);
  }

  // Far-back wooden stockade crates lining the distant horizon harbor/courtyard
  for (let i = 0; i < 6; i++) {
    const cr = new THREE.Mesh(
      new THREE.BoxGeometry(1.9, 1.15 + (i % 3) * 0.45, 1.4),
      distWoodMat,
    );
    cr.position.set(11.5 + i * 2.2, (1.15 + (i % 3) * 0.45) * 0.5, -24 - (i % 2) * 2.5);
    scene.add(cr);
  }

  // Distant stone mountain silhouette ridge + floating ink clouds
  const mtnMat = new THREE.MeshBasicMaterial({
    color: stage.isDarkSky ? 0x252d32 : 0x8a8376,
    transparent: true,
    opacity: stage.isDarkSky ? 0.72 : 0.48,
  });
  const mtnSpecs: Array<[number, number, number, number]> = [
    [-38, -56, 22, 19],
    [-14, -64, 28, 25],
    [16, -68, 26, 17],
    [42, -58, 24, 21],
  ];
  for (const [mx, mz, mr, mh] of mtnSpecs) {
    const peak = new THREE.Mesh(new THREE.ConeGeometry(mr, mh, 6), mtnMat);
    peak.scale.set(1.35, 1, 0.5);
    peak.position.set(mx, mh * 0.42, mz);
    scene.add(peak);
  }

  // Distant floating golden halo rings in upper sky (subtle 三界御劍行 signature motif)
  for (let i = 0; i < 2; i++) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(8.5 + i * 3.2, 8.75 + i * 3.2, 48),
      new THREE.MeshBasicMaterial({
        color: stage.pagodaAccent,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: stage.isDarkSky ? 0.24 : 0.16,
        depthWrite: false,
      }),
    );
    ring.position.set(13.5, 14.5, -48 - i * 3);
    scene.add(ring);
    handles.haloRings.push(ring);
  }

  // Drifting ink-wash clouds across the right-hand open sky
  for (let i = 0; i < 9; i++) {
    const cw = 9 + (i % 3) * 4.5;
    const ch = 2.6 + (i % 2) * 1.4;
    const cloud = new THREE.Mesh(
      new THREE.PlaneGeometry(cw, ch),
      new THREE.MeshBasicMaterial({
        map: textures.cloud,
        transparent: true,
        opacity: stage.isDarkSky ? 0.28 : 0.42,
        depthWrite: false,
      }),
    );
    const bx = -22 + i * 9.5;
    cloud.position.set(bx, 11.5 + (i % 4) * 2.8, -36 - (i % 3) * 8);
    scene.add(cloud);
    handles.clouds.push({
      mesh: cloud,
      baseX: bx,
      speed: 0.08 + (i % 3) * 0.04,
      phase: i * 1.25,
    });
  }

  // Subtle decorative interior courtyard back-shrine revealed when main 2-story house is demolished!
  const shrine = new THREE.Group();
  shrine.position.set(-3.0, 0, -14.5);
  const sBase = new THREE.Mesh(
    new THREE.BoxGeometry(8.8, 0.7, 2.2),
    new THREE.MeshStandardMaterial({ color: pal.stoneBase, roughness: 0.9 }),
  );
  sBase.position.y = 0.35;
  shrine.add(sBase);
  for (const px of [-3.2, 3.2]) {
    const p = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.34, 4.4, 8),
      new THREE.MeshStandardMaterial({ color: pal.pillarColor, roughness: 0.6 }),
    );
    p.position.set(px, 2.5, 0);
    shrine.add(p);
    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.32, 0),
      new THREE.MeshBasicMaterial({ color: pal.accentGlow }),
    );
    orb.position.set(px, 5.1, 0);
    shrine.add(orb);
    handles.wisps.push({ mesh: orb, baseY: 5.1, phase: px });
  }
  const sBeam = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.48, 0.9), distRoofMat);
  sBeam.position.y = 4.65;
  shrine.add(sBeam);
  scene.add(shrine);

  return handles;
}
