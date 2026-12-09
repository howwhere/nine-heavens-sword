import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { StageConfig } from '../data/stages';
import {
  BOSS_CORE_DAMAGE_MULT,
  BOSS_CORE_WINDUP_SEC,
  BUNKER_AUTO_CLEAR_STONES_BY_TIER,
  BUNKER_BREAK_VULN_MULT,
  BUNKER_BREAK_VULN_SEC,
  BUNKER_COVER_DEFAULT_HITS,
  BUNKER_DEMOLITION_RATIO,
  BUNKER_DOUBLE_TAP_MS,
  BUNKER_ROLL_COOLDOWN_SEC,
  BUNKER_ROLL_INVULN_SEC,
  BUNKER_THUNDER_INIT,
  BUNKER_THUNDER_MAX,
  BUNKER_THUNDER_STONE_BAG,
  BUNKER_TOTAL_ENEMIES,
  BUNKER_TOTAL_WAVES,
  BUNKER_TRIPLE_SHOT_SEC,
  BUNKER_WAVE_INTERVAL,
  BUNKER_WAVE_SIZE,
  CRIT_DAMAGE_MULT,
  FURY_BUFF_DURATION,
  HEADSHOT_DAMAGE_MULT,
  HEADSHOT_TOP_RATIO,
  QI_WIDTH_SPECS,
  clampBunkerCoverHits,
  computeComboCritChance,
  computeReducedDamage,
  getBunkerBossAttack,
  getBunkerBossHp,
  getBunkerCoverHp,
  getBunkerDemolitionBonus,
  getBunkerEnemyAttack,
  getBunkerEnemyHp,
  getBunkerFullClearBonus,
  getEnemyOrbColor,
  getPotionDef,
  getScaledCoverDurability,
  getSwordQiColorDef,
  rollBunkerEnemyStoneDrop,
  rollEnemyExp,
  type BattleRuntimeSettings,
  type BunkerCoverMode,
  type HealPotionId,
  type PotionId,
  type SwordQiColorDef,
} from '../data/rpg';
import { createBattleTextures, type BattleTextureSet } from './textures';
import {
  animateSwordsmanRig,
  applySwordsmanEquipment,
  createCrescentSwordQi,
  createEnemyMesh,
  createEnemyProjectile,
  createSpiritStoneMesh,
  createSwordsman,
  detectSoftwareWebGL,
  type EnemyMeshBundle,
  type SwordsmanRig,
  type WorldAnimatedHandles,
} from './models';
import {
  buildBunkerArena,
  buildDestructibleLayout,
  createBunkerGalleryTextures,
  createDestructibleMesh,
  disposeCoverBundle,
  flushPendingCoverDamage,
  paintCoverDamage,
  type AmbushSpotSpec,
  type BunkerGalleryTextures,
  type CoverMeshBundle,
  type DestructibleSpec,
} from './bunkerModels';
import { soundEngine } from './audio';
import {
  FIRE_COOLDOWN,
  HERO_SCALE,
  PLAYER_Z,
  type BattleEngineCallbacks,
  type BattlePlayerLoadout,
  type FloatingDamageEvent,
} from './battleEngine';

const BUNKER_PLAYER_HALF_X = 9.4;
const STATIC_CAM_POS = new THREE.Vector3(0, 3.65, 17.5);
const STATIC_CAM_LOOK = new THREE.Vector3(0, 3.15, -7.8);
const COVER_COLLAPSE_DURATION = 0.65;
const COVER_CHAIN_STAGGER_SEC = 0.12;

export interface BunkerHudMeta {
  waveCurrent: number;
  waveTotal: number;
  nextWaveSec: number;
  coversAlive: number;
  coversTotal: number;
  enemyHp: number;
  enemyAtk: number;
  coverHp: number;
  coverMode: BunkerCoverMode;
  coverHits: number;
  breakVulnTimer: number;
  thunderTalismans: number;
  thunderMax: number;
  tripleShotTimer: number;
  rollCooldown: number;
  rollMaxCooldown: number;
  demolitionRatio: number;
}

export interface BunkerBattleOptions {
  hpPoints: number;
  spiritPoints: number;
  coverMode?: BunkerCoverMode;
  coverHits?: number;
  onBunkerMeta?: (meta: BunkerHudMeta) => void;
  onAllCoversBroken?: () => void;
}

interface ActiveCover {
  id: number;
  spec: DestructibleSpec;
  hp: number;
  maxHp: number;
  damageTier: 0 | 1 | 2 | 3;
  halfDropTriggered: boolean;
  stageClearCollapseMode?: boolean;
  autoClearStones?: number;
  destroyed: boolean;
  collapsing: boolean;
  collapseTimer: number;
  collapseSinkDist: number;
  collapseDustRemaining: number;
  collapseDustTotal: number;
  collapseDustAccum: number;
  collapseChipAccum: number;
  rubbleTimer: number;
  fadingOut: boolean;
  fadeTimer: number;
  removed: boolean;
  pendingCollapseDelay: number;
  flashTimer: number;
  hitShakeTimer: number;
  bundle: CoverMeshBundle;
  slots: Array<number | null>;
}

type BunkerEnemyArchetype = 'runner' | 'sniper' | 'bomber';

type BunkerEnemyState =
  | 'entering'
  | 'hiding'
  | 'peek_out'
  | 'peek_return'
  | 'falling_stun'
  | 'stunned'
  | 'exposed'
  | 'boss';

interface ActiveBunkerEnemy {
  id: number;
  archetype: BunkerEnemyArchetype;
  bundle: EnemyMeshBundle;
  x: number;
  y: number;
  z: number;
  velY: number;
  spinZ: number;
  baseScale: number;
  homeX: number;
  homeY: number;
  homeZ: number;
  hp: number;
  maxHp: number;
  attack: number;
  isBoss: boolean;
  isWinged: boolean;
  state: BunkerEnemyState;
  canHide: boolean;
  coverId: number | null;
  slotIndex: number;
  spot: AmbushSpotSpec | null;
  peekX: number;
  peekY: number;
  peekZ: number;
  peekTimer: number;
  peekFired: boolean;
  peekHoldTimer: number;
  peekElapsed: number;
  stunTimer: number;
  windupTimer: number;
  exposedAttackTimer: number;
  dashPauseTimer: number;
  dashTargetX: number;
  age: number;
  phase: number;
  flashTimer: number;
  enterSpeed: number;
  isLateWave: boolean;
  bossStrafeTimer?: number;
  bossTargetX?: number;
  bossPhase2Barrage?: boolean;
  bossSweepDir?: -1 | 1;
}

interface TripleVolleyState {
  comboEnemyIds: Set<number>;
  anyHit: boolean;
}

interface ActiveProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  targetId: number | null;
  damage: number;
  isFury: boolean;
  extraHitRadius: number;
  canSweepMultiple: boolean;
  maxSweepHits: number;
  hitEnemyIds: Set<number>;
  hitCoverIds: Set<number>;
  postHitTimer: number;
  volley: TripleVolleyState;
}

interface ActiveEnemyProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  attack: number;
  age: number;
  isBoss: boolean;
  isBomb: boolean;
  gravity: number;
  targetX: number;
  warningRing: THREE.Mesh | null;
  unblockable?: boolean;
}

type PickupKind = 'triple_shot' | 'stones' | 'dew_heal' | 'thunder_scroll';

interface ActivePickup {
  kind: PickupKind;
  mesh: THREE.Group;
  ring: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  grounded: boolean;
  age: number;
}

interface ActiveSpiritStone {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  grounded: boolean;
  bounces: number;
  phase: number;
  vacuuming: boolean;
  vacuumDelay: number;
  vacuumSpeed: number;
}

interface ActiveRollAfterimage {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
}

interface ActiveLightningBolt {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
}

type ParticleKind =
  | 'ink'
  | 'stone'
  | 'wood'
  | 'tile'
  | 'foliage'
  | 'gold'
  | 'brightGold'
  | 'flame'
  | 'smoke'
  | 'emerald'
  | 'qi'
  | 'boss';

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  growTo?: number;
  gravity: number;
}

interface ActiveShockRing {
  mesh: THREE.Mesh;
  age: number;
  life: number;
  maxScale: number;
}

interface ActiveDustCloud {
  sprite: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  velX: number;
  velY: number;
  velZ: number;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  baseOpacity: number;
}

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _v3 = new THREE.Vector3();
const _v4 = new THREE.Vector3();
const _proj = new THREE.Vector3();
const _ndc = new THREE.Vector2();
const _closest = new THREE.Vector3();
const _hitPt = new THREE.Vector3();

function pointToSegmentInfo(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
): { distSq: number; t: number } {
  _v1.subVectors(b, a);
  _v2.subVectors(p, a);
  const lenSq = _v1.lengthSq();
  if (lenSq < 1e-6) return { distSq: p.distanceToSquared(a), t: 0 };
  const t = Math.max(0, Math.min(1, _v2.dot(_v1) / lenSq));
  _v3.copy(a).addScaledVector(_v1, t);
  return { distSq: p.distanceToSquared(_v3), t };
}

/** 線段 AB 與垂直圓柱體 [baseY, topY] 碰撞檢測，回傳命中的線段參數 t 與世界高度 hitY */
function segmentToVerticalCylinderHit(
  a: THREE.Vector3,
  b: THREE.Vector3,
  cx: number,
  baseY: number,
  topY: number,
  cz: number,
  rad: number,
): { t: number; hitY: number } | null {
  const padY = Math.min(0.45, rad * 0.28);
  const yMin = baseY - padY;
  const yMax = topY + padY * 0.85;
  const dy = b.y - a.y;

  let tYMin = 0;
  let tYMax = 1;
  if (Math.abs(dy) < 1e-6) {
    if (a.y < yMin || a.y > yMax) return null;
  } else {
    let t1 = (yMin - a.y) / dy;
    let t2 = (yMax - a.y) / dy;
    if (t1 > t2) {
      const tmp = t1;
      t1 = t2;
      t2 = tmp;
    }
    tYMin = Math.max(0, t1);
    tYMax = Math.min(1, t2);
    if (tYMin > tYMax) return null;
  }

  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const lenXzSq = dx * dx + dz * dz;
  let tXz = tYMin;
  if (lenXzSq > 1e-7) {
    tXz = ((cx - a.x) * dx + (cz - a.z) * dz) / lenXzSq;
  }
  const t = THREE.MathUtils.clamp(tXz, tYMin, tYMax);
  const hx = a.x + dx * t;
  const hz = a.z + dz * t;
  const distXzSq = (hx - cx) * (hx - cx) + (hz - cz) * (hz - cz);
  if (distXzSq > rad * rad) return null;

  return {
    t,
    hitY: a.y + dy * t,
  };
}

function segmentIntersectsAabb(
  a: THREE.Vector3,
  b: THREE.Vector3,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = 1;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dz = b.z - a.z;

  if (Math.abs(dx) < 1e-7) {
    if (a.x < minX || a.x > maxX) return null;
  } else {
    const inv = 1 / dx;
    let t1 = (minX - a.x) * inv;
    let t2 = (maxX - a.x) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dy) < 1e-7) {
    if (a.y < minY || a.y > maxY) return null;
  } else {
    const inv = 1 / dy;
    let t1 = (minY - a.y) * inv;
    let t2 = (maxY - a.y) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(dz) < 1e-7) {
    if (a.z < minZ || a.z > maxZ) return null;
  } else {
    const inv = 1 / dz;
    let t1 = (minZ - a.z) * inv;
    let t2 = (maxZ - a.z) * inv;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin;
}

function rayIntersectsAabbDist(
  ray: THREE.Ray,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number,
): number | null {
  let tmin = 0;
  let tmax = Infinity;
  const { origin: o, direction: d } = ray;

  if (Math.abs(d.x) < 1e-7) {
    if (o.x < minX || o.x > maxX) return null;
  } else {
    let t1 = (minX - o.x) / d.x;
    let t2 = (maxX - o.x) / d.x;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(d.y) < 1e-7) {
    if (o.y < minY || o.y > maxY) return null;
  } else {
    let t1 = (minY - o.y) / d.y;
    let t2 = (maxY - o.y) / d.y;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  if (Math.abs(d.z) < 1e-7) {
    if (o.z < minZ || o.z > maxZ) return null;
  } else {
    let t1 = (minZ - o.z) / d.z;
    let t2 = (maxZ - o.z) / d.z;
    if (t1 > t2) [t1, t2] = [t2, t1];
    tmin = Math.max(tmin, t1);
    tmax = Math.min(tmax, t2);
    if (tmin > tmax) return null;
  }

  return tmin > 0 ? tmin : null;
}

/**
 * 秘境伏魔《荒野大鏢客》街機破陣 3D 引擎（v1.5.0）：
 * - 16～18 處手繪水墨去背建築與街景（無血條、四階段蜘蛛網龜裂/透明貫穿破洞、壓垮 1.6s 徹底清空）
 * - 三級耐久倍率（小 0.4× / 中 1.0× / 大 2.0×）、打物掉寶（三才散射訣、靈石、甘露果、天雷符）
 * - 右鍵 / F 五雷轟頂符全屏清場、劍氣凌空劈彈、Shift/雙擊禦風翻滾、多兵種游擊＋拆城破陣賞
 */
export class BunkerBattleEngine {
  private container: HTMLElement;
  private stage: StageConfig;
  private loadout: BattlePlayerLoadout;
  private callbacks: BattleEngineCallbacks;
  private options: BunkerBattleOptions;

  private readonly stageEnemyHp: number;
  private readonly stageEnemyAtk: number;
  private readonly coverMode: BunkerCoverMode;
  private readonly stageCoverHits: number;
  private readonly stageCoverHp: number;
  private readonly stageBossHp: number;
  private readonly stageBossAtk: number;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex: THREE.Texture | null = null;
  private textures: BattleTextureSet;
  private galleryTex: BunkerGalleryTextures;
  private worldHandles: WorldAnimatedHandles;
  private swordsman: SwordsmanRig;
  private raycaster = new THREE.Raycaster();

  private particleGeo = new THREE.DodecahedronGeometry(0.18, 0);
  private plankGeo = new THREE.BoxGeometry(0.42, 0.12, 0.18);
  private puffGeo = new THREE.SphereGeometry(0.36, 7, 6);
  private ringGeo = new THREE.RingGeometry(0.34, 0.56, 24);
  private afterimageGeo = new THREE.PlaneGeometry(1.45, 2.35);
  private particleMats: Record<ParticleKind, THREE.MeshBasicMaterial>;

  private screenShake = true;
  private autoFireToggle = false;
  private doubleTapRoll = true;
  private swordQiColor: SwordQiColorDef = getSwordQiColorDef('cyan_gold');

  private disposed = false;
  private paused = false;
  private ended = false;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;

  private playerX = 0;
  private playerVelX = 0;
  private readonly playerY = 0;
  private moveLeft = false;
  private moveRight = false;
  private touchLeft = false;
  private touchRight = false;
  private touchMoveAxis = 0;
  private runDustAccum = 0;

  // 禦風翻滾狀態
  private lastFacingDir: -1 | 1 = 1;
  private lastTapLeftMs = -9999;
  private lastTapRightMs = -9999;
  private rollTimer = 0;
  private rollDir: -1 | 1 = 1;
  private rollCooldownTimer = 0;
  private rollAfterimageAccum = 0;

  // 五雷轟頂符 & 三才散射訣狀態
  private thunderTalismans = BUNKER_THUNDER_INIT;
  private tripleShotTimer = 0;

  private pointerClientX = 0;
  private pointerClientY = 0;
  private lastTouchInputAt = -9999;
  private isFiring = false;
  private autoFiring = false;
  private mouseDownAt = 0;
  private suppressHoldUntilUp = false;
  private fireTimer = 0;
  private slashIndex = 0;
  private swordRecoil = 0;
  private fireKick = 0;
  private shakeIntensity = 0;
  private quakeTimer = 0;
  private quakeDuration = 0.55;
  private quakeAmp = 0;

  private combo = 0;
  private bossCoreWasExposed = false;
  private allCoversBrokenTriggered = false;
  private breakVulnTimer = 0;
  private breakVulnHudAccum = 0;

  private aimPoint = new THREE.Vector3(0, 2.8, -5);
  private lockedEnemyId: number | null = null;
  private lockedScreenX = 0;
  private lockedScreenY = 0;

  private hp = 100;
  private maxHp = 100;
  private heroHpHighlightTimer = 0;
  private playerInvulnTimer = 0;
  private furyTimer = 0;
  private furyHudAccum = 0;
  private metaHudAccum = 0;
  private potions: Record<PotionId, number> = {
    small_heal: 0,
    great_heal: 0,
    fury_powder: 0,
  };
  private selectedHealPotion: HealPotionId = 'small_heal';
  private stonesEarned = 0;
  private expEarned = 0;
  private stoneSoundCount = 0;
  private stoneSoundCooldown = 0;
  private nextAutoCollapseSfxAt = 0;

  private readonly normalTotal: number;
  private wavesSpawned = 0;
  private nextWaveTimer = 0;
  private spawnedCount = 0;
  private killedCount = 0;
  private nextEnemyId = 1;
  private bossSpawned = false;
  private bossDelayTimer = 0.85;

  private covers: ActiveCover[] = [];
  private coverById = new Map<number, ActiveCover>();
  private enemies: ActiveBunkerEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private enemyProjectiles: ActiveEnemyProjectile[] = [];
  private pickups: ActivePickup[] = [];
  private spiritStones: ActiveSpiritStone[] = [];
  private rollAfterimages: ActiveRollAfterimage[] = [];
  private lightningBolts: ActiveLightningBolt[] = [];
  private particles: ActiveParticle[] = [];
  private shockRings: ActiveShockRing[] = [];
  private dustClouds: ActiveDustCloud[] = [];

  private width = 1;
  private height = 1;

  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseUpBound: () => void;
  private handleContextMenuBound: (e: MouseEvent) => void;
  private handleBlurBound: () => void;
  private handleContextLostBound: (e: Event) => void;

  constructor(
    container: HTMLElement,
    stage: StageConfig,
    loadout: BattlePlayerLoadout,
    callbacks: BattleEngineCallbacks,
    options: BunkerBattleOptions,
  ) {
    this.container = container;
    this.stage = stage;
    this.loadout = loadout;
    this.callbacks = callbacks;
    this.options = options;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.stageEnemyHp = getBunkerEnemyHp(stage.id, options.spiritPoints);
    this.stageEnemyAtk = getBunkerEnemyAttack(options.hpPoints);
    this.coverMode = options.coverMode === 'hp' ? 'hp' : 'hits';
    this.stageCoverHits = clampBunkerCoverHits(
      options.coverHits ?? BUNKER_COVER_DEFAULT_HITS,
    );
    this.stageCoverHp =
      this.coverMode === 'hits'
        ? this.stageCoverHits
        : getBunkerCoverHp(stage.id, options.spiritPoints);
    this.stageBossHp = getBunkerBossHp(options.spiritPoints);
    this.stageBossAtk = getBunkerBossAttack(options.hpPoints);
    this.normalTotal = stage.hasBoss
      ? BUNKER_TOTAL_ENEMIES - 1
      : BUNKER_TOTAL_ENEMIES;

    this.maxHp = Math.max(1, Math.round(loadout.maxHp));
    this.hp = this.maxHp;
    this.potions = { ...loadout.potions };
    this.selectedHealPotion = loadout.selectedHealPotion;
    this.thunderTalismans = Math.max(
      0,
      Math.min(
        BUNKER_THUNDER_MAX,
        Math.floor(loadout.thunderTalismans ?? BUNKER_THUNDER_INIT),
      ),
    );

    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight);
    this.pointerClientX = this.width * 0.48;
    this.pointerClientY = this.height * 0.44;

    this.particleMats = {
      ink: new THREE.MeshBasicMaterial({ color: 0x1b1815 }),
      stone: new THREE.MeshBasicMaterial({ color: 0xaba292 }),
      wood: new THREE.MeshBasicMaterial({ color: 0xb5844c }),
      tile: new THREE.MeshBasicMaterial({
        color:
          stage.realm === '仙界'
            ? 0xd9a23b
            : stage.realm === '靈界'
              ? 0x35646e
              : 0xb33d2d,
      }),
      foliage: new THREE.MeshBasicMaterial({ color: 0x4b7840 }),
      gold: new THREE.MeshBasicMaterial({ color: 0xd8b86a }),
      brightGold: new THREE.MeshBasicMaterial({ color: 0xffe074 }),
      flame: new THREE.MeshBasicMaterial({ color: 0xff6b22 }),
      smoke: new THREE.MeshBasicMaterial({
        color: 0x5c5349,
        transparent: true,
        opacity: 0.72,
      }),
      emerald: new THREE.MeshBasicMaterial({ color: 0x39c08b }),
      qi: new THREE.MeshBasicMaterial({ color: 0x4ee2ec }),
      boss: new THREE.MeshBasicMaterial({ color: 0xff442b }),
    };

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.domElement.id = 'battle-canvas';
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.localClippingEnabled = true;
    this.renderer.setSize(this.width, this.height, false);
    this.container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = null;
    this.scene.fog = null;

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch {
      this.envTex = null;
    }

    const aspect = this.width / this.height;
    this.camera = new THREE.PerspectiveCamera(
      this.computeStaticFov(aspect),
      aspect,
      0.2,
      240,
    );
    this.camera.position.copy(STATIC_CAM_POS);
    this.camera.lookAt(STATIC_CAM_LOOK);

    const hemi = new THREE.HemisphereLight(
      stage.ambientSky,
      stage.ambientGround,
      1.42,
    );
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      stage.keyLightColor,
      stage.keyLightIntensity * 1.08,
    );
    keyLight.position.set(14, 24, 20);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 75;
      keyLight.shadow.camera.left = -20;
      keyLight.shadow.camera.right = 20;
      keyLight.shadow.camera.top = 18;
      keyLight.shadow.camera.bottom = -12;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(stage.rimLightColor, 0.72);
    rimLight.position.set(-16, 14, -22);
    this.scene.add(rimLight);

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createBattleTextures(stage, maxAniso);
    this.galleryTex = createBunkerGalleryTextures(stage);
    this.worldHandles = buildBunkerArena(
      this.scene,
      stage,
      this.textures,
      this.galleryTex,
    );
    this.initCovers(maxAniso);

    if (loadout.runtimeSettings) {
      this.screenShake = loadout.runtimeSettings.screenShake;
      this.autoFireToggle = loadout.runtimeSettings.autoFireToggle;
      this.doubleTapRoll = loadout.runtimeSettings.doubleTapRoll ?? true;
      this.swordQiColor = getSwordQiColorDef(
        loadout.runtimeSettings.swordQiColorId,
      );
      this.particleMats.qi.color.setHex(this.swordQiColor.edgeColor);
    }

    this.swordsman = createSwordsman(this.textures.shadow, maxAniso);
    applySwordsmanEquipment(
      this.swordsman,
      loadout.weapon,
      loadout.armor,
      this.swordQiColor,
    );
    this.swordsman.root.scale.setScalar(HERO_SCALE);
    this.swordsman.root.position.set(0, 0, PLAYER_Z);
    this.scene.add(this.swordsman.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
    this.handleContextMenuBound = (e: MouseEvent) => {
      e.preventDefault();
    };
    this.handleBlurBound = this.onBlur.bind(this);
    this.handleContextLostBound = (e: Event) => {
      e.preventDefault();
      this.paused = true;
      this.callbacks.onContextLost();
    };

    window.addEventListener('resize', this.handleResizeBound);
    window.addEventListener('keydown', this.handleKeyDownBound);
    window.addEventListener('keyup', this.handleKeyUpBound);
    window.addEventListener('mousemove', this.handleMouseMoveBound);
    window.addEventListener('mouseup', this.handleMouseUpBound);
    window.addEventListener('blur', this.handleBlurBound);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDownBound);
    this.renderer.domElement.addEventListener(
      'contextmenu',
      this.handleContextMenuBound,
    );
    this.renderer.domElement.addEventListener(
      'webglcontextlost',
      this.handleContextLostBound,
    );

    this.spawnNextWave(true);
    this.emitHud();
    this.emitBunkerMeta();

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private computeStaticFov(aspect: number): number {
    if (aspect >= 1.65) return 46;
    if (aspect >= 1.35) return 52;
    if (aspect >= 1.05) return 59;
    return 67;
  }

  private initCovers(maxAniso: number): void {
    const specs = buildDestructibleLayout(this.stage);
    const baseVal =
      this.coverMode === 'hits' ? this.stageCoverHits : this.stageCoverHp;

    this.covers = [];
    this.coverById.clear();

    for (const spec of specs) {
      const bundle = createDestructibleMesh(
        spec,
        this.stage,
        maxAniso,
        this.galleryTex,
      );
      bundle.group.position.set(spec.x, spec.y, spec.z);
      this.scene.add(bundle.group);
      const scaledMax = getScaledCoverDurability(baseVal, spec.tier);
      const cover: ActiveCover = {
        id: spec.id,
        spec,
        hp: scaledMax,
        maxHp: scaledMax,
        damageTier: 0,
        halfDropTriggered: false,
        destroyed: false,
        collapsing: false,
        collapseTimer: 0,
        collapseSinkDist: spec.height * 1.08,
        collapseDustRemaining: 0,
        collapseDustTotal: 0,
        collapseDustAccum: 0,
        collapseChipAccum: 0,
        rubbleTimer: 0,
        fadingOut: false,
        fadeTimer: 0,
        removed: false,
        pendingCollapseDelay: -1,
        flashTimer: 0,
        hitShakeTimer: 0,
        bundle,
        slots: new Array<number | null>(spec.spots.length).fill(null),
      };
      this.covers.push(cover);
      this.coverById.set(spec.id, cover);
    }
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.moveLeft = false;
      this.moveRight = false;
      this.touchLeft = false;
      this.touchRight = false;
      this.touchMoveAxis = 0;
      this.isFiring = false;
      this.suppressHoldUntilUp = false;
    } else {
      this.lastTime = performance.now();
    }
  }

  public updateSettings(settings: BattleRuntimeSettings): void {
    this.screenShake = settings.screenShake;
    if (!this.screenShake) {
      this.shakeIntensity = 0;
      this.quakeTimer = 0;
      this.quakeAmp = 0;
    }
    const prevAuto = this.autoFireToggle;
    this.autoFireToggle = settings.autoFireToggle;
    if (prevAuto && !this.autoFireToggle && this.autoFiring) {
      this.autoFiring = false;
      this.emitHud();
    }
    this.doubleTapRoll = settings.doubleTapRoll ?? true;
    this.swordQiColor = getSwordQiColorDef(settings.swordQiColorId);
    this.particleMats.qi.color.setHex(this.swordQiColor.edgeColor);
    applySwordsmanEquipment(
      this.swordsman,
      this.loadout.weapon,
      this.loadout.armor,
      this.swordQiColor,
    );
  }

  public triggerJump(): void {
    this.triggerDodgeRoll();
  }

  public triggerDodgeRoll(explicitDir?: -1 | 1): boolean {
    if (this.disposed || this.ended || this.paused || this.hp <= 0) return false;
    if (this.rollTimer > 0 || this.rollCooldownTimer > 0) return false;

    const digitalDir =
      (this.moveRight || this.touchRight ? 1 : 0) -
      (this.moveLeft || this.touchLeft ? 1 : 0);
    const inputDir =
      digitalDir !== 0
        ? digitalDir
        : Math.abs(this.touchMoveAxis) > 0.05
          ? this.touchMoveAxis
          : 0;
    const dir: -1 | 1 =
      explicitDir ??
      (inputDir !== 0 ? (inputDir > 0 ? 1 : -1) : this.lastFacingDir);

    this.rollDir = dir;
    this.lastFacingDir = dir;
    this.rollTimer = 0.36;
    this.rollCooldownTimer = BUNKER_ROLL_COOLDOWN_SEC;
    this.rollAfterimageAccum = 0.09; // spawn first ghost right at start
    this.playerInvulnTimer = Math.max(
      this.playerInvulnTimer,
      BUNKER_ROLL_INVULN_SEC,
    );
    // 翻滾距離縮短 1/3（16.8 * 2/3 = 11.2）
    this.playerVelX = dir * 11.2;

    soundEngine.playDodgeRoll();
    _v1.set(this.playerX, 0.12, PLAYER_Z);
    this.spawnBurst(_v1, 5, 'ink', 3.4);
    this.emitBunkerMeta();
    return true;
  }

  public useThunderTalisman(): boolean {
    if (this.disposed || this.ended || this.paused || this.hp <= 0) return false;
    if (this.thunderTalismans <= 0) return false;

    this.thunderTalismans -= 1;
    this.callbacks.onThunderTalismanChange?.(this.thunderTalismans);
    soundEngine.playThunderTalisman();
    this.shakeIntensity = Math.max(this.shakeIntensity, 0.72);

    // 1. 100% 消除全場敵方妖氣彈與妖火罐
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      this.spawnBurst(ep.pos, 4, 'brightGold', 4.6);
      this.disposeEnemyProjectileAt(i);
    }

    // Center hero burst + announcement
    _v1.set(this.playerX, 1.8, PLAYER_Z);
    this.spawnShockRing(_v1, 7.2, 0xffe44d);
    _v2.set(this.playerX, 3.2, PLAYER_Z);
    this.emitFloatingTextAtWorld(_v2, '五雷轟頂符！', 'weakpoint');

    // 2. 比例削血制：普通妖魔固定扣除最大氣血 45%，第 9 關魔王固定扣除 10%
    const enemyIds = this.enemies.map((e) => e.id);
    for (const eid of enemyIds) {
      const idx = this.enemies.findIndex((en) => en.id === eid);
      if (idx === -1) continue;
      const e = this.enemies[idx];
      const pos = new THREE.Vector3(e.x, this.getEnemyCenterY(e), e.z);
      this.spawnLightningBolt(e.x, e.z);
      if (e.state === 'hiding') {
        e.state = 'stunned';
        e.stunTimer = 0.65;
      }
      const fixedRatio = e.isBoss ? 0.1 : 0.45;
      const fixedDamage = Math.max(1, Math.round(e.maxHp * fixedRatio));
      this.damageEnemy(idx, pos, fixedDamage, true, false, false, true);
      if (this.ended) break;
    }

    // 3. 場景所有未毀景物統一僅扣除 1 次受擊耐久（受大中小三級耐久換算影響）
    if (!this.ended) {
      const intactIds = this.covers
        .filter((c) => !c.destroyed)
        .map((c) => c.id);
      const coverShockDmg =
        this.coverMode === 'hits'
          ? 1
          : Math.max(1, Math.round(this.stageCoverHp / BUNKER_COVER_DEFAULT_HITS));
      for (const cid of intactIds) {
        const c = this.coverById.get(cid);
        if (!c || c.destroyed) continue;
        const pos = new THREE.Vector3(
          c.spec.x,
          c.spec.y + c.spec.height * 0.55,
          c.spec.z + 0.25,
        );
        this.damageCover(c, pos, coverShockDmg);
      }
    }

    this.emitHud();
    this.emitBunkerMeta();
    return true;
  }

  public setTouchMove(dir: 'left' | 'right', active: boolean): void {
    if (dir === 'left') this.touchLeft = active;
    else this.touchRight = active;
  }

  public setTouchMoveAxis(axis: number): void {
    this.touchMoveAxis = Number.isFinite(axis)
      ? THREE.MathUtils.clamp(axis, -1, 1)
      : 0;
  }

  public setTouchAimAndFire(
    clientX: number,
    clientY: number,
    firing: boolean,
  ): void {
    this.lastTouchInputAt = performance.now();
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerClientX = clientX - rect.left;
    this.pointerClientY = clientY - rect.top;
    const wasFiring = this.isFiring;
    this.isFiring = firing;
    if (!wasFiring && firing && !this.ended && !this.paused && this.fireTimer <= 0) {
      this.updateAim();
      this.fireSwordQi();
    }
  }

  public resize(): void {
    this.onResize();
  }

  private onResize(): void {
    if (this.disposed) return;
    this.width = Math.max(1, this.container.clientWidth);
    this.height = Math.max(1, this.container.clientHeight);
    const aspect = this.width / this.height;
    this.camera.aspect = aspect;
    this.camera.fov = this.computeStaticFov(aspect);
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
  }

  public useHealPotion(specificId?: HealPotionId): boolean {
    if (this.disposed || this.ended || this.paused || this.hp <= 0) return false;
    if (this.hp >= this.maxHp) return false;

    let chosen: HealPotionId | null = null;
    if (specificId) {
      if (this.potions[specificId] > 0) chosen = specificId;
    } else if (this.potions[this.selectedHealPotion] > 0) {
      chosen = this.selectedHealPotion;
    } else {
      const alt: HealPotionId =
        this.selectedHealPotion === 'small_heal' ? 'great_heal' : 'small_heal';
      if (this.potions[alt] > 0) chosen = alt;
    }
    if (!chosen) return false;

    const def = getPotionDef(chosen);
    const ratio = def.healRatio ?? 0.5;
    const prevHp = this.hp;
    this.hp = Math.min(
      this.maxHp,
      this.hp + Math.max(1, Math.round(this.maxHp * ratio)),
    );
    const healed = this.hp - prevHp;
    this.potions[chosen] = Math.max(0, this.potions[chosen] - 1);
    this.heroHpHighlightTimer = 3.0;

    _v1.set(this.playerX, this.playerY + 1.6 * HERO_SCALE, PLAYER_Z);
    this.spawnBurst(_v1, 14, 'emerald', 5.2);
    this.spawnShockRing(_v1, 2.4, 0x39c08b);
    soundEngine.playPotionUse('heal');

    _v2.set(this.playerX, this.playerY + 3.05 * HERO_SCALE, PLAYER_Z);
    this.emitFloatingTextAtWorld(_v2, `+${healed}`, 'heal');

    this.callbacks.onPotionConsumed(chosen);
    this.emitHud();
    return true;
  }

  public useFuryPotion(): boolean {
    if (this.disposed || this.ended || this.paused || this.hp <= 0) return false;
    if (this.potions.fury_powder <= 0) return false;

    this.potions.fury_powder = Math.max(0, this.potions.fury_powder - 1);
    this.furyTimer = FURY_BUFF_DURATION;
    this.furyHudAccum = 0;

    _v1.set(this.playerX, this.playerY + 1.7 * HERO_SCALE, PLAYER_Z);
    this.spawnBurst(_v1, 20, 'brightGold', 7.2);
    this.spawnShockRing(_v1, 3.8, 0xffe07a);
    soundEngine.playPotionUse('fury');

    _v2.set(this.playerX, this.playerY + 3.3 * HERO_SCALE, PLAYER_Z);
    this.emitFloatingTextAtWorld(_v2, '狂靈暴氣！', 'fury');

    this.callbacks.onPotionConsumed('fury_powder');
    this.emitHud();
    return true;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (this.paused) return;
    const nowMs = performance.now();

    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      if (!e.repeat && this.doubleTapRoll) {
        if (nowMs - this.lastTapLeftMs <= BUNKER_DOUBLE_TAP_MS) {
          this.lastTapLeftMs = -9999;
          this.triggerDodgeRoll(-1);
        } else {
          this.lastTapLeftMs = nowMs;
        }
      }
      this.moveLeft = true;
      this.lastFacingDir = -1;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      if (!e.repeat && this.doubleTapRoll) {
        if (nowMs - this.lastTapRightMs <= BUNKER_DOUBLE_TAP_MS) {
          this.lastTapRightMs = -9999;
          this.triggerDodgeRoll(1);
        } else {
          this.lastTapRightMs = nowMs;
        }
      }
      this.moveRight = true;
      this.lastFacingDir = 1;
    } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
      if (!e.repeat) {
        this.triggerDodgeRoll();
      }
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        this.triggerDodgeRoll();
      }
    } else if (!e.repeat && (e.code === 'KeyQ' || e.code === 'Digit1')) {
      this.useHealPotion();
    } else if (!e.repeat && (e.code === 'KeyE' || e.code === 'Digit2')) {
      this.useFuryPotion();
    } else if (!e.repeat && (e.code === 'KeyF' || e.code === 'Digit3')) {
      this.useThunderTalisman();
    }
  }

  private onKeyUp(e: KeyboardEvent): void {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      this.moveLeft = false;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      this.moveRight = false;
    }
  }

  private onMouseMove(e: MouseEvent): void {
    if (performance.now() - this.lastTouchInputAt < 500) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerClientX = e.clientX - rect.left;
    this.pointerClientY = e.clientY - rect.top;
  }

  private onMouseDown(e: MouseEvent): void {
    if (performance.now() - this.lastTouchInputAt < 500) return;
    if (this.ended || this.paused) return;
    if (e.button === 2) {
      e.preventDefault();
      this.useThunderTalisman();
      return;
    }
    if (e.button !== 0) return;

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerClientX = e.clientX - rect.left;
    this.pointerClientY = e.clientY - rect.top;

    if (this.autoFireToggle) {
      if (this.autoFiring) {
        this.autoFiring = false;
        this.isFiring = false;
        this.suppressHoldUntilUp = true;
        this.emitHud();
        return;
      }
      this.mouseDownAt = performance.now();
      this.suppressHoldUntilUp = false;
    }

    this.isFiring = true;
    if (this.fireTimer <= 0) {
      this.updateAim();
      this.fireSwordQi();
    }
  }

  private onMouseUp(): void {
    if (performance.now() - this.lastTouchInputAt < 500) return;
    if (this.autoFireToggle) {
      if (this.suppressHoldUntilUp) {
        this.suppressHoldUntilUp = false;
        this.isFiring = false;
        return;
      }
      if (this.isFiring && !this.ended && !this.paused) {
        const heldMs = performance.now() - this.mouseDownAt;
        if (heldMs < 280) {
          this.autoFiring = true;
          this.isFiring = false;
          this.emitHud();
          return;
        }
      }
    }
    this.isFiring = false;
  }

  private onBlur(): void {
    this.moveLeft = false;
    this.moveRight = false;
    this.touchLeft = false;
    this.touchRight = false;
    this.touchMoveAxis = 0;
    this.isFiring = false;
    this.suppressHoldUntilUp = false;
  }

  private scheduleNextTick(): void {
    if (this.disposed) return;
    if (this.isSoftwareGl) {
      this.afterDraw(() => this.tick());
    } else {
      this.frameId = requestAnimationFrame(() => this.tick());
    }
  }

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (state === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 5);
  }

  private tick(): void {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.055, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    if (!this.paused) {
      this.elapsed += dt;
      this.updateWorldDecor(dt);

      if (this.heroHpHighlightTimer > 0) {
        this.heroHpHighlightTimer = Math.max(0, this.heroHpHighlightTimer - dt);
      }

      if (!this.ended) {
        let shouldEmitMeta = false;
        if (this.furyTimer > 0) {
          this.furyTimer = Math.max(0, this.furyTimer - dt);
          this.furyHudAccum += dt;
          if (this.furyTimer === 0 || this.furyHudAccum >= 0.16) {
            this.furyHudAccum = 0;
            this.emitHud();
          }
        }
        if (this.tripleShotTimer > 0) {
          this.tripleShotTimer = Math.max(0, this.tripleShotTimer - dt);
          shouldEmitMeta = true;
        }
        if (this.rollCooldownTimer > 0) {
          this.rollCooldownTimer = Math.max(0, this.rollCooldownTimer - dt);
          shouldEmitMeta = true;
        }
        if (this.breakVulnTimer > 0) {
          this.breakVulnTimer = Math.max(0, this.breakVulnTimer - dt);
          this.breakVulnHudAccum += dt;
          if (this.breakVulnTimer === 0 || this.breakVulnHudAccum >= 0.12) {
            this.breakVulnHudAccum = 0;
            shouldEmitMeta = true;
          }
        }
        if (shouldEmitMeta) {
          this.metaHudAccum += dt;
          if (
            this.metaHudAccum >= 0.12 ||
            this.tripleShotTimer === 0 ||
            this.rollCooldownTimer === 0
          ) {
            this.metaHudAccum = 0;
            this.emitBunkerMeta();
          }
        }

        this.updatePlayer(dt);
        this.updateAim();
        this.updateWaveSpawning(dt);
        this.updateFiring(dt);
        this.updateCovers(dt);
        this.updateEnemies(dt);
        this.updateProjectiles(dt);
        this.updateEnemyProjectiles(dt);
        this.updatePickups(dt);
      } else {
        this.updatePlayerIdleVisuals(dt);
        this.updateCovers(dt);
      }

      this.updateRollAfterimages(dt);
      this.updateLightningBolts(dt);
      this.updateSpiritStones(dt);
      this.updateParticles(dt);
      this.updateStaticCamera(dt);
      this.pushCrosshairTelemetry(dt);
    }

    this.renderer.render(this.scene, this.camera);
    this.scheduleNextTick();
  }

  private updateWorldDecor(dt: number): void {
    const t = this.elapsed;
    this.worldHandles.haloRings.forEach((ring, i) => {
      ring.rotation.z += dt * (i % 2 === 0 ? 0.06 : -0.05);
    });
    for (const c of this.worldHandles.clouds) {
      c.mesh.position.x = c.baseX + Math.sin(t * c.speed + c.phase) * 3.2;
    }
    for (const w of this.worldHandles.wisps) {
      w.mesh.position.y = w.baseY + Math.sin(t * 2.0 + w.phase) * 0.25;
      w.mesh.rotation.y += dt * 1.2;
    }
    if (this.worldHandles.groundArray) {
      this.worldHandles.groundArray.rotation.z += dt * 0.08;
    }
  }

  private spawnRollAfterimage(): void {
    const mat = new THREE.MeshBasicMaterial({
      color: 0x1e252c,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    const m = new THREE.Mesh(this.afterimageGeo, mat);
    m.position.set(
      this.playerX - this.rollDir * 0.22,
      this.playerY + 1.05 * HERO_SCALE,
      PLAYER_Z - 0.14,
    );
    m.rotation.z = -this.rollDir * 0.42;
    m.scale.set(0.75 * HERO_SCALE, 0.72 * HERO_SCALE, 1);
    this.scene.add(m);
    this.rollAfterimages.push({
      mesh: m,
      mat,
      age: 0,
      life: 0.26,
    });
  }

  private updateRollAfterimages(dt: number): void {
    for (let i = this.rollAfterimages.length - 1; i >= 0; i--) {
      const a = this.rollAfterimages[i];
      a.age += dt;
      if (a.age >= a.life) {
        this.scene.remove(a.mesh);
        a.mat.dispose();
        this.rollAfterimages.splice(i, 1);
        continue;
      }
      const p = a.age / a.life;
      a.mat.opacity = 0.48 * (1 - p);
      a.mesh.scale.y = 0.72 * HERO_SCALE * (1 - p * 0.22);
    }
  }

  private spawnLightningBolt(targetX: number, targetZ: number): void {
    const h = 16;
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfef49c,
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const geo = new THREE.CylinderGeometry(0.14, 0.34, h, 6);
    const m = new THREE.Mesh(geo, mat);
    m.position.set(targetX, h * 0.5, targetZ);
    m.rotation.z = (Math.random() - 0.5) * 0.14;
    this.scene.add(m);
    this.lightningBolts.push({
      mesh: m,
      mat,
      age: 0,
      life: 0.36,
    });
  }

  private updateLightningBolts(dt: number): void {
    for (let i = this.lightningBolts.length - 1; i >= 0; i--) {
      const b = this.lightningBolts[i];
      b.age += dt;
      if (b.age >= b.life) {
        this.scene.remove(b.mesh);
        b.mesh.geometry.dispose();
        b.mat.dispose();
        this.lightningBolts.splice(i, 1);
        continue;
      }
      const p = b.age / b.life;
      b.mat.opacity = 0.96 * (1 - p);
      b.mesh.scale.x = 1 + p * 0.65;
      b.mesh.scale.z = 1 + p * 0.65;
    }
  }

  private updatePlayer(dt: number): void {
    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      this.rollAfterimageAccum += dt;
      if (this.rollAfterimageAccum >= 0.085) {
        this.rollAfterimageAccum = 0;
        if (this.rollAfterimages.length < 10) {
          this.spawnRollAfterimage();
        }
      }
      // 翻滾距離與速度縮短 1/3（16.5 * 2/3 = 11.0）
      this.playerVelX = this.rollDir * 11.0;
      this.playerX = THREE.MathUtils.clamp(
        this.playerX + this.playerVelX * dt,
        -BUNKER_PLAYER_HALF_X,
        BUNKER_PLAYER_HALF_X,
      );
      if (this.rollTimer === 0) {
        this.playerVelX *= 0.45;
      }
    } else {
      const digitalInput =
        (this.moveRight || this.touchRight ? 1 : 0) -
        (this.moveLeft || this.touchLeft ? 1 : 0);
      const input =
        Math.abs(this.touchMoveAxis) > 0.001
          ? THREE.MathUtils.clamp(digitalInput + this.touchMoveAxis, -1, 1)
          : digitalInput;
      if (input !== 0) {
        this.lastFacingDir = input > 0 ? 1 : -1;
      }
      const maxSpeed = 12.6;
      const targetVel = input * maxSpeed;
      this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVel, 12.5, dt);
      if (input === 0 && Math.abs(this.playerVelX) < 0.12) {
        this.playerVelX = 0;
      }

      this.playerX = THREE.MathUtils.clamp(
        this.playerX + this.playerVelX * dt,
        -BUNKER_PLAYER_HALF_X,
        BUNKER_PLAYER_HALF_X,
      );
      if (
        (this.playerX <= -BUNKER_PLAYER_HALF_X && this.playerVelX < 0) ||
        (this.playerX >= BUNKER_PLAYER_HALF_X && this.playerVelX > 0)
      ) {
        this.playerVelX = 0;
      }
    }

    this.swordsman.root.position.set(this.playerX, 0, PLAYER_Z);
    this.swordsman.shadow.position.y = 0.03 / HERO_SCALE;
    this.swordsman.shadow.scale.setScalar(1);
    this.swordsman.shadowMat.opacity = 0.56;

    // Boot ink dust puffs while running
    if (this.rollTimer <= 0 && Math.abs(this.playerVelX) > 3.2) {
      this.runDustAccum += dt;
      if (this.runDustAccum >= 0.085) {
        this.runDustAccum = 0;
        _v1.set(
          this.playerX - Math.sign(this.playerVelX) * 0.28,
          0.08,
          PLAYER_Z + 0.06,
        );
        this.spawnBurst(_v1, 2, 'ink', 1.9);
      }
    } else {
      this.runDustAccum = 0;
    }

    this.updatePlayerIdleVisuals(dt);
  }

  private updatePlayerIdleVisuals(dt: number): void {
    this.swordRecoil = THREE.MathUtils.damp(this.swordRecoil, 0, 14, dt);
    animateSwordsmanRig(
      this.swordsman,
      {
        elapsed: this.elapsed,
        velX: this.playerVelX,
        isAirborne: false,
        velY: 0,
        furyActive: this.furyTimer > 0,
        recoil: this.swordRecoil,
        aimPoint: this.ended ? null : this.aimPoint,
        rollTimer: this.rollTimer,
        rollDuration: 0.36,
        rollDir: this.rollDir,
      },
      dt,
    );
  }

  private getEnemyBaseY(e: ActiveBunkerEnemy): number {
    return e.y + e.bundle.body.position.y;
  }

  private getEnemyCenterY(e: ActiveBunkerEnemy): number {
    return this.getEnemyBaseY(e) + e.bundle.centerHeight * e.baseScale;
  }

  private isEnemyInsideOpening(e: ActiveBunkerEnemy, c: ActiveCover): boolean {
    if (e.state === 'hiding' || c.spec.openings.length === 0) return false;
    const ey = this.getEnemyCenterY(e);
    for (const op of c.spec.openings) {
      if (
        e.x >= op.minX - 0.38 &&
        e.x <= op.maxX + 0.38 &&
        ey >= op.minY - 0.25 &&
        ey <= op.maxY + 0.55
      ) {
        return true;
      }
    }
    return false;
  }

  private isConcealedInsideStructure(e: ActiveBunkerEnemy): boolean {
    if (e.state !== 'hiding' || !e.spot || e.coverId === null) return false;
    const c = this.coverById.get(e.coverId);
    if (!c || c.destroyed) return false;
    return (
      e.spot.behavior === 'window_1f' ||
      e.spot.behavior === 'window_2f' ||
      e.spot.behavior === 'doorway_rush' ||
      e.spot.behavior === 'balcony_sign'
    );
  }

  private updateAim(): void {
    _ndc.set(
      (this.pointerClientX / this.width) * 2 - 1,
      -(this.pointerClientY / this.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(_ndc, this.camera);
    const ray = this.raycaster.ray;

    let nearestCoverDist = Infinity;
    let aimedCover: ActiveCover | null = null;
    for (const c of this.covers) {
      if (c.destroyed) continue;
      const s = c.spec;
      const d = rayIntersectsAabbDist(
        ray,
        s.x - s.halfWidth,
        s.x + s.halfWidth,
        s.y,
        s.y + s.height,
        s.z - s.halfDepth,
        s.z + s.halfDepth,
      );
      if (d !== null && d < nearestCoverDist) {
        nearestCoverDist = d;
        aimedCover = c;
      }
    }

    let bestEnemy: ActiveBunkerEnemy | null = null;
    let bestAimY = 0;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      if (this.isConcealedInsideStructure(e)) continue;
      const baseY = this.getEnemyBaseY(e);
      const totalH = Math.max(0.8, e.bundle.bodyHeight * e.bundle.body.scale.y);
      const topY = baseY + totalH;
      const centerY = baseY + totalH * 0.5;
      _v4.set(e.x, centerY, e.z);
      _v2.subVectors(_v4, ray.origin);
      const along = _v2.dot(ray.direction);
      if (along <= 1.0) continue;

      if (aimedCover && nearestCoverDist + 0.6 < along) {
        const inWindow =
          aimedCover.id === e.coverId && this.isEnemyInsideOpening(e, aimedCover);
        const peekingOverOwn =
          aimedCover.id === e.coverId &&
          (e.state === 'peek_out' || e.state === 'peek_return');
        if (!inWindow && !peekingOverOwn) {
          continue;
        }
      }

      const tPlane =
        Math.abs(ray.direction.z) > 1e-4
          ? (e.z - ray.origin.z) / ray.direction.z
          : along;
      const probeDist = tPlane > 1 ? tPlane : along;
      _closest.copy(ray.origin).addScaledVector(ray.direction, probeDist);
      const dx = _closest.x - e.x;
      const clampedY = THREE.MathUtils.clamp(
        _closest.y,
        baseY + 0.25,
        topY - 0.08,
      );
      const dyOut =
        _closest.y < baseY
          ? baseY - _closest.y
          : _closest.y > topY
            ? _closest.y - topY
            : 0;
      const perpDist = Math.hypot(dx, dyOut);
      const magnetRadius = e.isBoss
        ? 2.45
        : e.state === 'hiding'
          ? 0.52
          : Math.max(e.bundle.hitRadius * e.baseScale * 0.85, 0.98);

      if (perpDist <= magnetRadius) {
        const score = perpDist + along * 0.01;
        if (score < bestScore) {
          bestScore = score;
          bestEnemy = e;
          bestAimY = clampedY;
        }
      }
    }

    if (bestEnemy) {
      this.aimPoint.set(bestEnemy.x, bestAimY, bestEnemy.z);
      this.lockedEnemyId = bestEnemy.id;

      _v1.copy(this.aimPoint).project(this.camera);
      this.lockedScreenX = ((_v1.x + 1) * 0.5) * this.width;
      this.lockedScreenY = ((-_v1.y + 1) * 0.5) * this.height;
    } else if (aimedCover) {
      this.lockedEnemyId = null;
      _v1.copy(ray.origin).addScaledVector(ray.direction, nearestCoverDist);
      this.aimPoint.set(_v1.x, Math.max(0.5, _v1.y), _v1.z);
    } else {
      this.lockedEnemyId = null;
      let t = 24;
      if (Math.abs(ray.direction.z) > 0.05) {
        const planeT = (-5.5 - ray.origin.z) / ray.direction.z;
        if (planeT > 3 && planeT < 60) t = planeT;
      }
      _v1.copy(ray.origin).addScaledVector(ray.direction, t);
      _v1.x = THREE.MathUtils.clamp(_v1.x, -18, 18);
      _v1.y = THREE.MathUtils.clamp(_v1.y, 0.6, 13.5);
      _v1.z = THREE.MathUtils.clamp(_v1.z, -24, PLAYER_Z - 3.0);
      this.aimPoint.copy(_v1);
    }
  }

  private updateFiring(dt: number): void {
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if ((this.isFiring || this.autoFiring) && this.fireTimer <= 0) {
      this.fireSwordQi();
    }
  }

  private spawnSingleSwordQi(
    origin: THREE.Vector3,
    dir: THREE.Vector3,
    angleOffsetRad: number,
    allowTargetLock: boolean,
    damageScale: number,
    volley: TripleVolleyState,
  ): void {
    const isFury = this.furyTimer > 0;
    const activeWidth: 1 | 2 | 3 | 4 | 5 = isFury
      ? 5
      : this.loadout.qiWidthLevel;
    const spec = QI_WIDTH_SPECS[activeWidth];
    const effectiveDamage = Math.max(
      1,
      Math.round(this.loadout.attack * (isFury ? 2 : 1) * damageScale),
    );
    const wDef = this.loadout.weapon;
    const isDualGlow = Boolean(wDef.isTaiji || isFury);

    const mesh = createCrescentSwordQi(
      activeWidth,
      this.swordQiColor.coreColor,
      this.swordQiColor.edgeColor,
      isDualGlow,
    );

    const shotDir = dir.clone();
    if (angleOffsetRad !== 0) {
      shotDir.applyAxisAngle(THREE.Object3D.DEFAULT_UP, angleOffsetRad).normalize();
    }
    const lookPt = origin.clone().addScaledVector(shotDir, 10);

    mesh.position.copy(origin);
    mesh.lookAt(lookPt);
    const tiltAngles =
      activeWidth >= 4
        ? [0.05, -0.05, 0.02, -0.07, 0.07]
        : [0.2, -0.22, 0.04, -0.3, 0.28];
    mesh.rotateZ(tiltAngles[this.slashIndex % tiltAngles.length]);
    this.scene.add(mesh);

    const speed = 68;
    const vel = shotDir.multiplyScalar(speed);
    const maxSweepHits =
      activeWidth >= 5 ? 4 : activeWidth === 4 ? 3 : activeWidth === 3 ? 2 : 1;

    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      prevPos: origin.clone(),
      vel,
      age: 0,
      targetId: allowTargetLock ? this.lockedEnemyId : null,
      damage: effectiveDamage,
      isFury,
      extraHitRadius: spec.extraHitRadius,
      canSweepMultiple: spec.canSweepMultiple,
      maxSweepHits,
      hitEnemyIds: new Set<number>(),
      hitCoverIds: new Set<number>(),
      postHitTimer: 0,
      volley,
    });
  }

  private fireSwordQi(): void {
    this.fireTimer = FIRE_COOLDOWN;
    this.swordRecoil = 1.0;
    this.fireKick = 1.0;
    this.slashIndex += 1;

    const origin = new THREE.Vector3();
    this.swordsman.swordPivot.getWorldPosition(origin);
    const dir = new THREE.Vector3().subVectors(this.aimPoint, origin).normalize();
    origin.addScaledVector(dir, 1.05 * HERO_SCALE);

    const volley: TripleVolleyState = {
      comboEnemyIds: new Set<number>(),
      anyHit: false,
    };

    if (this.tripleShotTimer > 0) {
      this.spawnSingleSwordQi(origin, dir, 0, true, 1.0, volley);
      this.spawnSingleSwordQi(origin, dir, -0.19, false, 0.6, volley);
      this.spawnSingleSwordQi(origin, dir, 0.19, false, 0.6, volley);
    } else {
      this.spawnSingleSwordQi(origin, dir, 0, true, 1.0, volley);
    }

    soundEngine.playSwordSlash();
  }

  private updateWaveSpawning(dt: number): void {
    if (this.spawnedCount < this.normalTotal) {
      this.nextWaveTimer -= dt;
      this.metaHudAccum += dt;
      if (this.nextWaveTimer <= 0) {
        this.spawnNextWave(false);
        this.metaHudAccum = 0;
        this.emitBunkerMeta();
      } else if (this.metaHudAccum >= 0.25) {
        this.metaHudAccum = 0;
        this.emitBunkerMeta();
      }
      return;
    }

    if (this.stage.hasBoss && !this.bossSpawned && this.enemies.length === 0) {
      this.bossDelayTimer -= dt;
      if (this.bossDelayTimer <= 0) {
        this.spawnBoss();
      }
    }
  }

  private spawnNextWave(isOpeningWave: boolean): void {
    const remainingNormal = this.normalTotal - this.spawnedCount;
    if (remainingNormal <= 0) return;

    const batch = Math.min(BUNKER_WAVE_SIZE, remainingNormal);
    this.wavesSpawned = Math.min(BUNKER_TOTAL_WAVES, this.wavesSpawned + 1);
    this.nextWaveTimer =
      this.spawnedCount + batch < this.normalTotal ? BUNKER_WAVE_INTERVAL : 0;

    const openingPreferred: number[] = [];
    if (isOpeningWave) {
      const buildingIds = this.covers
        .filter((c) => !c.destroyed && c.spec.category === 'building')
        .map((c) => c.id);
      const tallIds = this.covers
        .filter(
          (c) => !c.destroyed && c.spec.category === 'prop' && c.spec.height >= 2.2,
        )
        .map((c) => c.id);
      const lowIds = this.covers
        .filter(
          (c) => !c.destroyed && c.spec.category === 'prop' && c.spec.height < 2.2,
        )
        .map((c) => c.id);
      for (const id of [
        ...buildingIds.slice(0, 2),
        ...tallIds.slice(0, 2),
        ...lowIds,
      ]) {
        if (!openingPreferred.includes(id)) openingPreferred.push(id);
        if (openingPreferred.length >= batch) break;
      }
    }

    for (let i = 0; i < batch; i++) {
      const prefCoverId = isOpeningWave ? openingPreferred[i] : undefined;
      this.spawnNormalEnemy(this.spawnedCount, prefCoverId, isOpeningWave);
    }
    this.emitHud();
  }

  private assignCoverSpot(
    enemyId: number,
    preferredCoverId?: number,
    preferSniperSpot = false,
  ): { coverId: number; slotIndex: number; spot: AmbushSpotSpec } | null {
    if (preferredCoverId !== undefined) {
      const pref = this.coverById.get(preferredCoverId);
      if (pref && !pref.destroyed) {
        const freeIdx = pref.slots.findIndex((s) => s === null);
        if (freeIdx !== -1) {
          pref.slots[freeIdx] = enemyId;
          return {
            coverId: pref.id,
            slotIndex: freeIdx,
            spot: pref.spec.spots[freeIdx],
          };
        }
      }
    }

    const candidates: Array<{
      cover: ActiveCover;
      occupied: number;
      freeIdx: number;
      hasSniperSpot: boolean;
    }> = [];
    for (const c of this.covers) {
      if (c.destroyed) continue;
      let occupied = 0;
      let freeIdx = -1;
      let freeSniperIdx = -1;
      for (let s = 0; s < c.slots.length; s++) {
        if (c.slots[s] !== null) {
          occupied += 1;
        } else {
          if (freeIdx === -1) freeIdx = s;
          const b = c.spec.spots[s].behavior;
          if (
            freeSniperIdx === -1 &&
            (b === 'window_1f' ||
              b === 'window_2f' ||
              b === 'roof_ridge' ||
              b === 'balcony_sign')
          ) {
            freeSniperIdx = s;
          }
        }
      }
      if (freeIdx !== -1) {
        const chosenIdx =
          preferSniperSpot && freeSniperIdx !== -1 ? freeSniperIdx : freeIdx;
        candidates.push({
          cover: c,
          occupied,
          freeIdx: chosenIdx,
          hasSniperSpot: freeSniperIdx !== -1,
        });
      }
    }
    if (candidates.length === 0) return null;

    const sniperPool = preferSniperSpot
      ? candidates.filter((c) => c.hasSniperSpot)
      : [];
    const pool = sniperPool.length > 0 ? sniperPool : candidates;
    const minOcc = Math.min(...pool.map((c) => c.occupied));
    const tied = pool.filter((c) => c.occupied === minOcc);
    const pick = tied[Math.floor(Math.random() * tied.length)];
    pick.cover.slots[pick.freeIdx] = enemyId;
    return {
      coverId: pick.cover.id,
      slotIndex: pick.freeIdx,
      spot: pick.cover.spec.spots[pick.freeIdx],
    };
  }

  private releaseEnemySlot(e: ActiveBunkerEnemy): void {
    if (e.coverId === null) return;
    const cover = this.coverById.get(e.coverId);
    if (cover && cover.slots[e.slotIndex] === e.id) {
      cover.slots[e.slotIndex] = null;
    }
    e.coverId = null;
    e.slotIndex = -1;
    e.spot = null;
  }

  private pickPeekCoords(spot: AmbushSpotSpec): { x: number; y: number; z: number } {
    if (spot.altPeekDirs && spot.altPeekDirs.length > 0) {
      const d = spot.altPeekDirs[Math.floor(Math.random() * spot.altPeekDirs.length)];
      return {
        x: spot.hideX + d.dx,
        y: spot.hideY + d.dy,
        z: spot.hideZ + d.dz,
      };
    }
    return { x: spot.peekX, y: spot.peekY, z: spot.peekZ };
  }

  private spawnNormalEnemy(
    variantIndex: number,
    preferredCoverId?: number,
    isOpeningWave = false,
  ): void {
    const id = this.nextEnemyId++;
    this.spawnedCount += 1;

    const preferSniper = !isOpeningWave && variantIndex % 3 === 2;
    const assignment = this.assignCoverSpot(id, preferredCoverId, preferSniper);
    const spotBehavior = assignment?.spot.behavior;

    // Assign Cabal 3 enemy archetypes
    let archetype: BunkerEnemyArchetype;
    if (
      spotBehavior === 'window_1f' ||
      spotBehavior === 'window_2f' ||
      spotBehavior === 'balcony_sign' ||
      spotBehavior === 'roof_ridge'
    ) {
      archetype = variantIndex % 5 === 4 ? 'bomber' : 'sniper';
    } else if (spotBehavior === 'alley_peek' || spotBehavior === 'doorway_rush') {
      archetype = variantIndex % 3 === 1 ? 'bomber' : 'runner';
    } else {
      const mod = variantIndex % 3;
      archetype = mod === 0 ? 'runner' : mod === 1 ? 'bomber' : 'sniper';
    }

    const isWinged =
      spotBehavior === 'roof_ridge'
        ? Math.random() < 0.72
        : spotBehavior === 'window_1f' || spotBehavior === 'window_2f'
          ? false
          : Math.random() < 0.22;

    const bundle = createEnemyMesh(
      this.stage,
      variantIndex,
      false,
      this.textures,
      isWinged,
    );
    const scaleMul = assignment?.spot.scaleMul ?? 0.92;
    bundle.body.scale.multiplyScalar(scaleMul);

    let homeX = (Math.random() - 0.5) * 16;
    let homeY = 0;
    let homeZ = -1.5 - Math.random() * 8.5;
    let spawnX = homeX;
    let spawnY = 0;
    let spawnZ = homeZ;
    let startState: BunkerEnemyState = 'entering';

    if (assignment) {
      const sp = assignment.spot;
      homeX = sp.hideX;
      homeY = sp.hideY;
      homeZ = sp.hideZ;

      if (
        sp.behavior === 'window_1f' ||
        sp.behavior === 'window_2f' ||
        sp.behavior === 'doorway_rush' ||
        sp.behavior === 'balcony_sign'
      ) {
        spawnX = sp.hideX;
        spawnY = sp.hideY;
        spawnZ = sp.hideZ;
        startState = 'hiding';
      } else if (sp.behavior === 'roof_ridge') {
        spawnX = sp.hideX + (Math.random() - 0.5) * 3;
        spawnY = sp.hideY + 5.2;
        spawnZ = sp.hideZ - 2.5;
        startState = 'entering';
      } else if (sp.behavior === 'alley_peek') {
        const fromRight = Math.random() < 0.55;
        spawnX = fromRight ? 17.5 : 8.5 + Math.random() * 3.5;
        spawnY = 0;
        spawnZ = fromRight ? sp.hideZ + (Math.random() - 0.5) * 2.5 : -20;
        startState = 'entering';
      } else {
        const fromLeft = sp.hideX < 0;
        spawnX = fromLeft ? -16.8 : 16.8;
        spawnY = isWinged ? 7.5 : 0;
        spawnZ = sp.hideZ + (Math.random() - 0.5) * 1.8;
        startState = 'entering';
      }
    } else {
      const edge = Math.floor(Math.random() * 3);
      if (edge === 0) {
        spawnX = -17;
        spawnY = isWinged ? 6.5 : 0;
        spawnZ = -2 - Math.random() * 8;
      } else if (edge === 1) {
        spawnX = 17;
        spawnY = isWinged ? 6.5 : 0;
        spawnZ = -2 - Math.random() * 8;
      } else {
        spawnX = (Math.random() - 0.5) * 14;
        spawnY = 12.5;
        spawnZ = -12 - Math.random() * 5;
      }
    }

    bundle.group.position.set(spawnX, spawnY, spawnZ);
    bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    this.scene.add(bundle.group);

    const peek = assignment
      ? this.pickPeekCoords(assignment.spot)
      : { x: homeX, y: homeY, z: homeZ };

    const isLateWave = this.wavesSpawned >= 4;
    const cooldownScale = isLateWave ? 0.85 : 1;
    const initPeekDelay =
      (isOpeningWave
        ? 0.25 + (variantIndex % 5) * 0.28
        : 0.7 + Math.random() * 1.35) * cooldownScale;

    this.enemies.push({
      id,
      archetype,
      bundle,
      x: spawnX,
      y: spawnY,
      z: spawnZ,
      velY: 0,
      spinZ: 0,
      baseScale: bundle.body.scale.x,
      homeX,
      homeY,
      homeZ,
      hp: this.stageEnemyHp,
      maxHp: this.stageEnemyHp,
      attack: this.stageEnemyAtk,
      isBoss: false,
      isWinged,
      state: startState,
      canHide: assignment !== null,
      coverId: assignment ? assignment.coverId : null,
      slotIndex: assignment ? assignment.slotIndex : -1,
      spot: assignment ? assignment.spot : null,
      peekX: peek.x,
      peekY: peek.y,
      peekZ: peek.z,
      peekTimer: initPeekDelay,
      peekFired: false,
      peekHoldTimer: 0,
      peekElapsed: 0,
      stunTimer: 0,
      windupTimer: 0,
      exposedAttackTimer: (1.35 + Math.random() * 1.45) * cooldownScale,
      dashPauseTimer: 0.9,
      dashTargetX: THREE.MathUtils.clamp(homeX + (Math.random() < 0.5 ? -3.8 : 3.8), -11, 11),
      age: Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      enterSpeed: archetype === 'runner' ? 12.2 + Math.random() * 3.0 : 9.6 + Math.random() * 2.8,
      isLateWave,
    });
  }

  private spawnBoss(): void {
    this.bossSpawned = true;
    const id = this.nextEnemyId++;
    const bundle = createEnemyMesh(
      this.stage,
      99,
      true,
      this.textures,
      false,
    );
    const spawnX = 0;
    const spawnZ = -6.4;
    bundle.group.position.set(spawnX, 11.5, spawnZ);
    bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    this.scene.add(bundle.group);

    this.enemies.push({
      id,
      archetype: 'bomber',
      bundle,
      x: spawnX,
      y: 11.5,
      z: spawnZ,
      velY: 0,
      spinZ: 0,
      baseScale: bundle.body.scale.x,
      homeX: 0,
      homeY: 0,
      homeZ: spawnZ,
      hp: this.stageBossHp,
      maxHp: this.stageBossHp,
      attack: this.stageBossAtk,
      isBoss: true,
      isWinged: false,
      state: 'boss',
      canHide: false,
      coverId: null,
      slotIndex: -1,
      spot: null,
      peekX: 0,
      peekY: 0,
      peekZ: spawnZ,
      peekTimer: 0,
      peekFired: false,
      peekHoldTimer: 0,
      peekElapsed: 0,
      stunTimer: 0,
      windupTimer: 0,
      exposedAttackTimer: 1.6,
      dashPauseTimer: 0,
      dashTargetX: 0,
      age: 0,
      phase: 0,
      flashTimer: 0,
      enterSpeed: 6,
      isLateWave: false,
      bossStrafeTimer: 0.9,
      bossTargetX: Math.random() < 0.5 ? -5.2 : 5.2,
      bossPhase2Barrage: false,
      bossSweepDir: 1,
    });

    _v1.set(spawnX, 3.8, spawnZ);
    this.spawnFireballExplosion(_v1, 1.5);
    this.spawnShockRing(_v1, 8.2, 0xff4e36);
    this.shakeIntensity = 0.58;
    soundEngine.playBossWarning();
    this.callbacks.onBossAppear(this.stage.bossName ?? '九天魔尊');
    this.emitHud();
  }

  private updateCovers(dt: number): void {
    const t = this.elapsed;
    for (const c of this.covers) {
      if (c.removed) continue;

      if (!c.destroyed && c.pendingCollapseDelay >= 0) {
        c.pendingCollapseDelay -= dt;
        if (c.pendingCollapseDelay <= 0) {
          c.pendingCollapseDelay = -1;
          c.hp = 0;
          _v1.set(c.spec.x, c.spec.y + c.spec.height * 0.45, c.spec.z + 0.6);
          const isAuto = Boolean(c.stageClearCollapseMode);
          this.triggerCoverCollapse(c, _v1.clone(), !isAuto, isAuto);
          continue;
        }
      }

      if (c.collapsing) {
        c.collapseTimer -= dt;
        const p = 1 - Math.max(0, c.collapseTimer / COVER_COLLAPSE_DURATION);
        // 沿 -Y 軸加速沉入地基裁切面，保留完整輪廓比例以呈現真實切底沉降感
        const accelSink = p * p * 0.72 + p * 0.28;
        c.bundle.body.position.y = -accelSink * c.collapseSinkDist;
        c.bundle.body.scale.y = 1;
        const tremorAmp =
          c.spec.tier === 'large' ? 0.28 : c.spec.tier === 'medium' ? 0.2 : 0.13;
        c.bundle.body.position.x =
          Math.sin(t * 58 + c.id * 1.7) * tremorAmp * (1 - p);
        c.bundle.body.rotation.z =
          (c.id % 2 === 0 ? 1 : -1) * p * 0.11 +
          Math.sin(t * 42 + c.id) * 0.035 * (1 - p);
        c.bundle.body.rotation.x = 0;

        if (c.bundle.contactShadow && c.bundle.contactShadowMat) {
          c.bundle.contactShadow.scale.setScalar(1 - p * 0.45);
          c.bundle.contactShadowMat.opacity = 0.74 * (1 - p * 0.5);
        }

        if (c.collapseDustRemaining > 0) {
          const rate = c.collapseDustTotal / (COVER_COLLAPSE_DURATION * 0.85);
          c.collapseDustAccum += dt * rate;
          while (c.collapseDustAccum >= 1 && c.collapseDustRemaining > 0) {
            c.collapseDustAccum -= 1;
            c.collapseDustRemaining -= 1;
            this.spawnCoverBaseDust(c);
          }
        }

        c.collapseChipAccum += dt;
        if (c.collapseChipAccum >= 0.11) {
          c.collapseChipAccum = 0;
          const chipY = c.bundle.clipPlane.constant === 0 ? 0.45 : c.spec.y + 0.45;
          _v1.set(
            c.spec.x + (Math.random() - 0.5) * c.spec.width * 0.65,
            chipY,
            c.spec.z + 0.35,
          );
          this.spawnBurst(_v1, 2, c.spec.debrisStyle, 6.4, true);
        }

        if (c.collapseTimer <= 0) {
          while (c.collapseDustRemaining > 0) {
            c.collapseDustRemaining -= 1;
            this.spawnCoverBaseDust(c);
          }
          c.collapsing = false;
          c.bundle.body.visible = false;
          c.bundle.rubbleGroup.visible = true;
          if (c.bundle.contactShadow && c.bundle.contactShadowMat) {
            c.bundle.contactShadow.scale.setScalar(0.55);
            c.bundle.contactShadowMat.opacity = 0.37;
          }
          c.rubbleTimer = 1.6;
        }
        continue;
      }

      // 粉碎雜物停留 1.6 秒後逐步沉降淡出並從場景徹底移除
      if (c.destroyed) {
        if (!c.fadingOut) {
          c.rubbleTimer -= dt;
          if (Math.random() < dt * 2.2) {
            _v1.set(
              c.spec.x + (Math.random() - 0.5) * c.spec.width * 0.5,
              0.25,
              c.spec.z,
            );
            this.spawnBurst(_v1, 1, 'smoke', 1.8);
          }
          if (c.rubbleTimer <= 0) {
            c.fadingOut = true;
            c.fadeTimer = 0.28;
          }
        } else {
          c.fadeTimer -= dt;
          const p = 1 - Math.max(0, c.fadeTimer / 0.28);
          c.bundle.rubbleGroup.position.y = -c.spec.y - p * 0.35;
          c.bundle.rubbleGroup.scale.setScalar(Math.max(0.05, 1 - p * 0.7));
          if (c.bundle.contactShadow && c.bundle.contactShadowMat) {
            c.bundle.contactShadow.scale.setScalar(Math.max(0.02, 0.55 * (1 - p)));
            c.bundle.contactShadowMat.opacity = 0.37 * (1 - p);
          }
          if (c.fadeTimer <= 0) {
            this.scene.remove(c.bundle.group);
            disposeCoverBundle(c.bundle);
            c.removed = true;
          }
        }
        continue;
      }

      flushPendingCoverDamage(c.bundle, t);

      const ratio = c.hp / Math.max(1, c.maxHp);
      const isHeavy = ratio <= 0.5 || c.damageTier >= 2;
      const isCritical =
        ratio <= 0.25 ||
        (this.coverMode === 'hits' && c.maxHp >= 3 && c.hp === 1);

      let sx = 0;
      let sy = 0;
      let sz = 0;
      let tiltZ = 0;
      let tiltX = 0;
      if (isCritical) {
        tiltZ = (c.id % 2 === 0 ? 1 : -1) * 0.045;
        sy = -0.07;
      } else if (isHeavy) {
        tiltZ = (c.id % 2 === 0 ? 1 : -1) * 0.022;
        sy = -0.025;
      }

      if (c.hitShakeTimer > 0) {
        c.hitShakeTimer = Math.max(0, c.hitShakeTimer - dt);
        const p = c.hitShakeTimer / 0.1;
        const tremorAmp =
          c.spec.tier === 'large' ? 0.055 : c.spec.tier === 'medium' ? 0.045 : 0.035;
        sx += Math.sin(t * 95 + c.id * 2.1) * tremorAmp * p;
        sz += Math.cos(t * 82 + c.id * 1.3) * tremorAmp * 0.35 * p;
        tiltX = -0.035 * Math.sin(p * Math.PI);
        if (c.bundle.isSmallBounceProp) {
          sy += Math.sin(p * Math.PI) * 0.045;
        }
      } else if (isCritical) {
        sx += Math.sin(t * 48 + c.id * 1.7) * 0.048;
      }

      c.bundle.body.position.set(sx, sy, sz);
      c.bundle.body.rotation.z = tiltZ;
      c.bundle.body.rotation.x = tiltX;

      // Occasional heavy-damage black smoke & ember spark
      if (isHeavy && Math.random() < dt * (isCritical ? 3.5 : 1.5)) {
        _v1.set(
          c.spec.x + (Math.random() - 0.5) * c.spec.width * 0.45,
          c.spec.y + c.spec.height * 0.65,
          c.spec.z + 0.15,
        );
        this.spawnBurst(_v1, 1, 'smoke', 2.2);
        if (isCritical) {
          this.spawnBurst(_v1, 1, 'flame', 2.8);
        }
      }

      // 藏寶微光：受損出現龜裂後自裂紋閃出淡金／翠玉微光星塵
      if (c.spec.isTreasure && c.damageTier >= 1 && Math.random() < dt * 2.5) {
        _v1.set(
          c.spec.x + (Math.random() - 0.5) * c.spec.width * 0.52,
          c.spec.y + c.spec.height * (0.28 + Math.random() * 0.46),
          c.spec.z + 0.2,
        );
        this.spawnBurst(
          _v1,
          1,
          c.spec.treasureTone === 'jade' ? 'emerald' : 'brightGold',
          2.2,
        );
      }

      // 受擊瞬間 0.08s 暖白閃光（MeshStandardMaterial emissive，不重編 Shader）
      if (c.flashTimer > 0) {
        c.flashTimer = Math.max(0, c.flashTimer - dt);
        const f = c.flashTimer / 0.08;
        for (const mat of c.bundle.flashMaterials) {
          mat.emissive.setHex(0xfff0d4);
          mat.emissiveIntensity = f * 0.92;
        }
      } else {
        for (const mat of c.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) {
            mat.emissive.setHex(0x000000);
            mat.emissiveIntensity = 0;
          }
        }
      }
    }
  }

  private maybeSpawnHalfHpTacticalDrop(
    cover: ActiveCover,
    hitPos: THREE.Vector3,
  ): void {
    if (cover.halfDropTriggered || this.ended) return;
    // 僅限開局帶有「藏寶微光（isTreasure）」標記的 2～3 處建物於半血時噴出戰術法寶
    if (!cover.spec.isTreasure) return;

    cover.halfDropTriggered = true;

    const hpRatio = this.hp / Math.max(1, this.maxHp);
    const kind: PickupKind =
      Math.random() < (hpRatio < 0.65 ? 0.6 : 0.42) ? 'dew_heal' : 'triple_shot';

    this.spawnPickup(
      kind,
      hitPos.x,
      Math.max(0.95, hitPos.y),
      cover.spec.z + 0.28,
    );
    this.spawnBurst(
      hitPos,
      8,
      cover.spec.treasureTone === 'jade' ? 'emerald' : 'brightGold',
      6.2,
    );
    this.emitFloatingTextAtWorld(hitPos, '藏寶現世！', 'fury');
  }

  private damageCover(
    cover: ActiveCover,
    hitPos: THREE.Vector3,
    damage: number,
  ): void {
    if (cover.destroyed) return;
    const loss = this.coverMode === 'hits' ? 1 : damage;
    cover.hp = Math.max(0, cover.hp - loss);
    cover.flashTimer = 0.08;
    cover.hitShakeTimer = 0.1;

    const ratio = Math.max(0, Math.min(1, cover.hp / Math.max(1, cover.maxHp)));
    const nextTier: 0 | 1 | 2 | 3 =
      ratio <= 0.25 || (this.coverMode === 'hits' && cover.maxHp >= 3 && cover.hp === 1)
        ? 3
        : ratio <= 0.5
          ? 2
          : ratio <= 0.75
            ? 1
            : 0;

    // Paint dynamic spiderweb cracks & destination-out transparent holes onto this block's own CanvasTexture
    const s = cover.spec;
    const hitU = THREE.MathUtils.clamp(
      (hitPos.x - (s.x - s.halfWidth)) / Math.max(0.1, s.halfWidth * 2),
      0.14,
      0.86,
    );
    const hitV = THREE.MathUtils.clamp(
      1 - (hitPos.y - s.y) / Math.max(0.1, s.height),
      0.14,
      0.86,
    );

    if (cover.hp > 0) {
      paintCoverDamage(cover.bundle, nextTier, hitU, hitV, this.elapsed);
    }

    const debris = cover.spec.debrisStyle;
    if (nextTier > cover.damageTier && cover.hp > 0) {
      cover.damageTier = nextTier;
      this.spawnBurst(hitPos, 8 + nextTier * 2, debris, 7.2, true);
      if (nextTier >= 2) {
        this.spawnBurst(hitPos, 4, 'smoke', 3.4);
      }
    }

    // 階段一（戰鬥中 ≤ 50% 耐久）：先從裂縫噴出 1 件戰術法寶（甘露果 / 三才散射訣）
    if (cover.hp <= cover.maxHp * 0.5 && !cover.halfDropTriggered) {
      this.maybeSpawnHalfHpTacticalDrop(cover, hitPos);
    }

    if (cover.hp <= 0) {
      this.triggerCoverCollapse(cover, hitPos, false, false);
    } else {
      soundEngine.playCoverHit(false);
      this.spawnBurst(hitPos, 6, debris, 5.8, debris === 'wood' || debris === 'tile');
      this.spawnBurst(hitPos, 3, 'ink', 4.4);
    }
  }

  private maybeSpawnCoverDrop(cover: ActiveCover): void {
    if (this.ended) return;
    // 0% 崩塌時僅按 18% 機率掉落最終「靈石袋 (+10)」或「稀有天雷符卷 (+1)」
    if (Math.random() > 0.18) return;

    const r = Math.random();
    const kind: PickupKind =
      r < 0.1
        ? this.thunderTalismans < BUNKER_THUNDER_MAX
          ? 'thunder_scroll'
          : 'stones'
        : 'stones';

    this.spawnPickup(
      kind,
      cover.spec.x,
      cover.spec.y + Math.min(2.2, cover.spec.height * 0.5),
      cover.spec.z,
    );
  }

  private spawnPickup(
    kind: PickupKind,
    x: number,
    y: number,
    z: number,
  ): void {
    const group = new THREE.Group();
    const colorMap: Record<PickupKind, number> = {
      triple_shot: 0x3bf0ff,
      dew_heal: 0x39e08b,
      thunder_scroll: 0xffd23f,
      stones: 0xffe47a,
    };
    const col = colorMap[kind];

    if (kind === 'thunder_scroll') {
      const scrollBody = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.18, 0.68, 8),
        new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      );
      scrollBody.rotation.z = Math.PI * 0.25;
      const capL = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.1, 0.14),
        new THREE.MeshBasicMaterial({ color: 0xb92c22 }),
      );
      capL.position.y = 0.28;
      group.add(scrollBody, capL);
    } else if (kind === 'triple_shot') {
      for (let i = -1; i <= 1; i++) {
        const blade = new THREE.Mesh(
          new THREE.ConeGeometry(0.13, 0.62, 4),
          new THREE.MeshBasicMaterial({ color: 0x4ee8ff }),
        );
        blade.position.x = i * 0.18;
        blade.rotation.z = -i * 0.26;
        group.add(blade);
      }
    } else if (kind === 'dew_heal') {
      const fruit = new THREE.Mesh(
        new THREE.SphereGeometry(0.32, 10, 8),
        new THREE.MeshBasicMaterial({ color: 0x36db84 }),
      );
      const leaf = new THREE.Mesh(
        new THREE.ConeGeometry(0.12, 0.28, 4),
        new THREE.MeshBasicMaterial({ color: 0x9ef7a8 }),
      );
      leaf.position.y = 0.36;
      group.add(fruit, leaf);
    } else {
      const pouch = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.34, 0),
        new THREE.MeshBasicMaterial({ color: 0xffe26a }),
      );
      group.add(pouch);
    }

    const aura = new THREE.Mesh(
      new THREE.TorusGeometry(0.48, 0.055, 6, 18),
      new THREE.MeshBasicMaterial({
        color: col,
        transparent: true,
        opacity: 0.88,
      }),
    );
    group.add(aura);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.68, 18),
      new THREE.MeshBasicMaterial({
        color: col,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.72,
        depthWrite: false,
      }),
    );
    ring.rotation.x = -Math.PI / 2;
    const landX = THREE.MathUtils.clamp(
      x,
      -BUNKER_PLAYER_HALF_X + 0.6,
      BUNKER_PLAYER_HALF_X - 0.6,
    );
    ring.position.set(landX, 0.04, PLAYER_Z);
    this.scene.add(ring);

    const pos = new THREE.Vector3(x, y, z);
    group.position.copy(pos);
    this.scene.add(group);

    // Compute arc velocity so pickup lands smoothly onto foreground lane z = PLAYER_Z
    const flightT = 0.65;
    const vel = new THREE.Vector3(
      (landX - x) / flightT,
      4.8,
      (PLAYER_Z - z) / flightT,
    );

    this.pickups.push({
      kind,
      mesh: group,
      ring,
      pos,
      vel,
      grounded: false,
      age: 0,
    });
  }

  private updatePickups(dt: number): void {
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pk = this.pickups[i];
      pk.age += dt;
      pk.mesh.rotation.y += dt * 3.4;

      if (!pk.grounded) {
        pk.vel.y -= 15.5 * dt;
        pk.pos.addScaledVector(pk.vel, dt);
        if (pk.pos.y <= 0.58) {
          pk.pos.y = 0.58;
          pk.pos.z = PLAYER_Z;
          pk.grounded = true;
        }
      } else {
        pk.pos.y = 0.58 + Math.sin(this.elapsed * 5.2 + i) * 0.11;
      }

      pk.mesh.position.copy(pk.pos);
      pk.ring.position.set(pk.pos.x, 0.04, PLAYER_Z);
      pk.ring.scale.setScalar(1 + Math.sin(this.elapsed * 6) * 0.14);

      // Horizontal contact auto-collect along player lane
      const dx = Math.abs(pk.pos.x - this.playerX);
      const dz = Math.abs(pk.pos.z - PLAYER_Z);
      if (dx <= 1.35 && dz <= 1.9 && this.playerY <= 1.6) {
        this.collectPickup(pk);
        this.disposePickupAt(i);
        continue;
      }

      if (pk.age > 14) {
        this.disposePickupAt(i);
      }
    }
  }

  private collectPickup(pk: ActivePickup): void {
    soundEngine.playPickupCollect();
    _v1.set(this.playerX, this.playerY + 1.5 * HERO_SCALE, PLAYER_Z);
    this.spawnShockRing(_v1, 2.8, 0xffe47a);
    _v2.set(this.playerX, this.playerY + 3.1 * HERO_SCALE, PLAYER_Z);

    if (pk.kind === 'triple_shot') {
      this.tripleShotTimer = BUNKER_TRIPLE_SHOT_SEC;
      this.emitFloatingTextAtWorld(_v2, '三才散射訣！', 'fury');
      this.emitBunkerMeta();
    } else if (pk.kind === 'dew_heal') {
      const healAmt = Math.max(1, Math.round(this.maxHp * 0.25));
      this.hp = Math.min(this.maxHp, this.hp + healAmt);
      this.heroHpHighlightTimer = 3.0;
      this.emitFloatingTextAtWorld(_v2, `甘露 +${healAmt}`, 'heal');
      this.emitHud();
    } else if (pk.kind === 'thunder_scroll') {
      this.thunderTalismans = Math.min(
        BUNKER_THUNDER_MAX,
        this.thunderTalismans + 1,
      );
      this.callbacks.onThunderTalismanChange?.(this.thunderTalismans);
      this.emitFloatingTextAtWorld(_v2, '天雷符 +1', 'weakpoint');
      this.emitBunkerMeta();
    } else {
      const stoneGain = BUNKER_THUNDER_STONE_BAG;
      this.stonesEarned += stoneGain;
      this.emitFloatingTextAtWorld(_v2, `靈石 +${stoneGain}`, 'fury');
      this.emitHud();
    }
  }

  private disposePickupAt(index: number): void {
    const pk = this.pickups[index];
    this.scene.remove(pk.mesh);
    this.scene.remove(pk.ring);
    pk.mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.geometry.dispose();
        if (!Array.isArray(mesh.material)) mesh.material.dispose();
      }
    });
    pk.ring.geometry.dispose();
    (pk.ring.material as THREE.Material).dispose();
    this.pickups.splice(index, 1);
  }

  private triggerTieredEarthquake(tier: 'large' | 'medium' | 'small'): void {
    const dur = tier === 'large' ? 0.55 : tier === 'medium' ? 0.35 : 0.15;
    const amp = tier === 'large' ? 0.48 : tier === 'medium' ? 0.28 : 0.13;
    if (!this.screenShake) return;
    this.quakeTimer = Math.max(this.quakeTimer, dur);
    this.quakeDuration = Math.max(this.quakeDuration, dur);
    this.quakeAmp = Math.max(this.quakeAmp, amp);
  }

  private spawnCoverBaseDust(cover: ActiveCover): void {
    const cap = this.isSoftwareGl ? 36 : 72;
    if (this.dustClouds.length >= cap) return;

    const baseGroundY = cover.bundle.clipPlane.constant === 0 ? 0 : cover.spec.y;
    const spreadX = Math.max(1.2, cover.spec.width * 0.48);
    const tierScale =
      cover.spec.tier === 'large' ? 1.25 : cover.spec.tier === 'medium' ? 1.0 : 0.74;

    const mat = new THREE.SpriteMaterial({
      map: this.galleryTex.dustCloud,
      color: 0xe6ddd0,
      transparent: true,
      opacity: 0.74,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    const dx = (Math.random() - 0.5) * spreadX * 2;
    sprite.position.set(
      cover.spec.x + dx,
      baseGroundY + 0.32 + Math.random() * 0.52,
      cover.spec.z + 0.36 + (Math.random() - 0.5) * 0.35,
    );
    const startScale = (1.35 + Math.random() * 0.75) * tierScale;
    sprite.scale.set(startScale, startScale * 0.86, 1);
    sprite.renderOrder = 8;
    this.scene.add(sprite);

    const outDir = dx >= 0 ? 1 : -1;
    this.dustClouds.push({
      sprite,
      mat,
      velX: outDir * (0.9 + Math.random() * 1.45),
      velY: 1.15 + Math.random() * 1.35,
      velZ: 0.45 + Math.random() * 0.75,
      age: 0,
      life: 0.72 + Math.random() * 0.36,
      startScale,
      endScale: startScale * (1.85 + Math.random() * 0.55),
      baseOpacity: 0.68 + Math.random() * 0.14,
    });
  }

  private triggerCoverCollapse(
    cover: ActiveCover,
    hitPos: THREE.Vector3,
    isChainCollapse: boolean,
    isStageClearAuto = false,
  ): void {
    if (cover.destroyed) return;
    cover.destroyed = true;
    cover.collapsing = true;
    cover.collapseTimer = COVER_COLLAPSE_DURATION;
    cover.rubbleTimer = 1.6;
    cover.flashTimer = 0;
    cover.hitShakeTimer = 0;
    cover.bundle.body.rotation.x = 0;
    for (const mat of cover.bundle.flashMaterials) {
      mat.emissive.setHex(0x000000);
      mat.emissiveIntensity = 0;
    }
    cover.slots.fill(null);

    // 若上層區塊下方的支撐結構已全毀（或本身落地），水平裁切面貼齊地面 y = 0 並一路墜沉切齊消失
    const hasIntactSupport = Boolean(
      cover.spec.supportIds &&
        cover.spec.supportIds.some((sid) => !this.coverById.get(sid)?.destroyed),
    );
    if (cover.spec.y > 0.1 && hasIntactSupport) {
      cover.bundle.clipPlane.constant = -cover.spec.y;
      cover.collapseSinkDist = cover.spec.height * 1.08;
    } else {
      cover.bundle.clipPlane.constant = 0;
      cover.collapseSinkDist = cover.spec.y + cover.spec.height * 1.08;
    }

    const totalDust = this.isSoftwareGl
      ? cover.spec.tier === 'large'
        ? 10
        : cover.spec.tier === 'medium'
          ? 8
          : 6
      : cover.spec.tier === 'large'
        ? 16
        : cover.spec.tier === 'medium'
          ? 13
          : 10;
    const initialBurst = Math.min(totalDust, cover.spec.tier === 'small' ? 3 : 5);
    cover.collapseDustTotal = totalDust;
    cover.collapseDustRemaining = totalDust - initialBurst;
    cover.collapseDustAccum = 0;
    cover.collapseChipAccum = 0;
    for (let i = 0; i < initialBurst; i++) {
      this.spawnCoverBaseDust(cover);
    }

    if (isStageClearAuto) {
      if (this.elapsed >= this.nextAutoCollapseSfxAt) {
        this.nextAutoCollapseSfxAt = this.elapsed + 0.16;
        soundEngine.playBuildingCollapse(cover.spec.tier);
      }
    } else {
      soundEngine.playBuildingCollapse(cover.spec.tier);
    }
    this.triggerTieredEarthquake(cover.spec.tier);

    const isBig = cover.spec.category === 'building';
    const debris = cover.spec.debrisStyle;
    const center = new THREE.Vector3(
      cover.spec.x,
      cover.spec.y + cover.spec.height * 0.48,
      cover.spec.z + 0.5,
    );
    this.spawnFireballExplosion(isBig ? center : hitPos, isBig ? 1.15 : 0.8);
    this.spawnBurst(center, isBig ? 20 : 12, debris, isBig ? 10.2 : 8.0, true);
    this.spawnBurst(center, isBig ? 12 : 8, 'ink', 7.4);
    this.spawnShockRing(center, isBig ? 5.6 : 3.4, 0xff8a30);

    if (isStageClearAuto) {
      // 階段二（過關瞬間連鎖震垮）：噴出減半獎勵靈石並自動飛入主角體內
      const stoneCount =
        cover.autoClearStones ?? BUNKER_AUTO_CLEAR_STONES_BY_TIER[cover.spec.tier];
      if (stoneCount > 0) {
        this.spawnSpiritStones(
          cover.spec.x,
          cover.spec.z,
          stoneCount,
          false,
          cover.spec.y + cover.spec.height * 0.35,
          true,
        );
      }
      this.emitBunkerMeta();
      return;
    }

    if (isChainCollapse) {
      this.emitFloatingTextAtWorld(center, '樓閣傾塌！', 'fury');
    }

    // 階段一 0% 崩塌掉寶：僅噴出最終靈石袋或稀有天雷符卷
    this.maybeSpawnCoverDrop(cover);

    // 掩體崩塌時，掩護中的伏兵跌落／現形並暈眩；原本躲於建築窗口／屋頂的狙擊怪立即轉為街面衝刺
    for (const e of this.enemies) {
      if (e.coverId === cover.id) {
        e.coverId = null;
        e.slotIndex = -1;
        e.spot = null;
        e.canHide = false;
        e.windupTimer = 0;
        e.bundle.hpBarBg.visible = true;
        if (e.archetype === 'sniper') {
          e.archetype = 'runner';
          e.isWinged = false;
          e.dashTargetX = THREE.MathUtils.clamp(
            e.x + (e.x > 0 ? -4.5 : 4.5),
            -11.0,
            11.0,
          );
          e.dashPauseTimer = 0.45;
        }
        e.homeX = THREE.MathUtils.clamp(
          e.x + (Math.random() - 0.5) * 2.2,
          -10.8,
          11.2,
        );
        e.homeY = 0;
        e.homeZ = THREE.MathUtils.clamp(
          Math.max(e.z, -5.2) + (Math.random() - 0.5) * 2.0,
          -9.5,
          1.2,
        );

        if (e.y > 0.35) {
          e.state = 'falling_stun';
          e.velY = 3.8 + Math.random() * 2.2;
          e.spinZ = (Math.random() < 0.5 ? 1 : -1) * (9.5 + Math.random() * 3.5);
          e.stunTimer = 0.65;
        } else {
          e.state = 'stunned';
          e.stunTimer = 0.65;
        }
        _v3.set(e.x, this.getEnemyCenterY(e) + 0.85, e.z);
        this.emitFloatingTextAtWorld(_v3, '破陣暈眩', 'fury');
      }
    }

    // Check structural supportIds via Map lookup (0.12s 階梯連鎖延遲：二樓 0.12s、飛簷屋頂 0.24s)
    for (const other of this.covers) {
      if (
        !other.destroyed &&
        other.pendingCollapseDelay < 0 &&
        other.spec.supportIds &&
        other.spec.supportIds.length > 0
      ) {
        const allSupportsGone = other.spec.supportIds.every(
          (sid) => this.coverById.get(sid)?.destroyed,
        );
        if (allSupportsGone) {
          other.pendingCollapseDelay = COVER_CHAIN_STAGGER_SEC;
        }
      }
    }

    if (
      !this.allCoversBrokenTriggered &&
      this.covers.length > 0 &&
      this.covers.every((c) => c.destroyed)
    ) {
      this.allCoversBrokenTriggered = true;
      this.breakVulnTimer = BUNKER_BREAK_VULN_SEC;
      this.breakVulnHudAccum = 0;
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.55);
      soundEngine.playAllCoversBroken();
      this.options.onAllCoversBroken?.();
    }

    this.emitBunkerMeta();
  }

  private getMaxConcurrentEnemyOrbs(): number {
    if (this.bossSpawned) return 12;
    if (this.stage.id <= 3) return 5;
    if (this.stage.id <= 6) return 6;
    return 8;
  }

  private updateEnemies(dt: number): void {
    const maxOrbs = this.getMaxConcurrentEnemyOrbs();

    for (const e of this.enemies) {
      e.age += dt;
      let animBob = 0;
      let crouchScaleY = 1;
      let hideHpBar = false;

      if (e.state === 'boss') {
        const isPhase2 = e.hp <= e.maxHp * 0.5;
        e.y = THREE.MathUtils.damp(e.y, 0, 2.8, dt);
        e.bossStrafeTimer = (e.bossStrafeTimer ?? 0) - dt;
        if ((e.bossStrafeTimer ?? 0) <= 0) {
          e.bossStrafeTimer = (isPhase2 ? 0.72 : 1.05) + Math.random() * 0.45;
          const span = (isPhase2 ? 4.8 : 3.8) + Math.random() * 3.8;
          const dir =
            e.x > 3.2 ? -1 : e.x < -3.2 ? 1 : Math.random() < 0.5 ? -1 : 1;
          e.bossTargetX = THREE.MathUtils.clamp(e.x + dir * span, -8.6, 8.6);
        }
        e.x = THREE.MathUtils.damp(
          e.x,
          e.bossTargetX ?? 0,
          isPhase2 ? 4.4 : 3.2,
          dt,
        );
        e.z = e.homeZ + Math.cos(e.age * (isPhase2 ? 0.65 : 0.42)) * 1.45;
        animBob = Math.abs(Math.sin(e.age * 3.8)) * 0.26;

        if (e.y < 0.8) {
          if (e.windupTimer > 0) {
            e.windupTimer -= dt;
            if (e.windupTimer <= 0) {
              e.windupTimer = 0;
              this.fireEnemyProjectile(e);
              e.exposedAttackTimer =
                (isPhase2 ? 1.55 : 1.95) + Math.random() * 0.48;
            }
          } else {
            e.exposedAttackTimer -= dt;
            if (e.exposedAttackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
              e.windupTimer = BOSS_CORE_WINDUP_SEC;
            }
          }
        }
      } else if (e.state === 'entering') {
        const cover =
          e.coverId !== null ? this.coverById.get(e.coverId) ?? null : null;
        if (e.canHide && (!cover || cover.destroyed)) {
          this.releaseEnemySlot(e);
          const next = this.assignCoverSpot(e.id, undefined, e.archetype === 'sniper');
          if (next) {
            e.coverId = next.coverId;
            e.slotIndex = next.slotIndex;
            e.spot = next.spot;
            e.homeX = next.spot.hideX;
            e.homeY = next.spot.hideY;
            e.homeZ = next.spot.hideZ;
          } else {
            e.canHide = false;
            e.homeY = 0;
            if (e.archetype === 'sniper') {
              e.archetype = 'runner';
              e.isWinged = false;
            }
          }
        }

        const dx = e.homeX - e.x;
        const dy = e.homeY - e.y;
        const dz = e.homeZ - e.z;
        const dist = Math.hypot(dx, dy, dz);
        const step = e.enterSpeed * dt;
        if (dist <= step + 0.18) {
          e.x = e.homeX;
          e.y = e.homeY;
          e.z = e.homeZ;
          e.state = e.canHide && e.coverId !== null ? 'hiding' : 'exposed';
          e.peekTimer =
            (0.42 + Math.random() * 1.05) * (e.isLateWave ? 0.85 : 1);
        } else {
          e.x += (dx / dist) * step;
          e.y += (dy / dist) * step;
          e.z += (dz / dist) * step;
          animBob = e.isWinged
            ? Math.sin(e.age * 7) * 0.2
            : Math.abs(Math.sin(e.age * 13)) * 0.2;
        }
      } else if (e.state === 'hiding') {
        const cover =
          e.coverId !== null ? this.coverById.get(e.coverId) ?? null : null;
        if (!cover || cover.destroyed || !e.spot) {
          if (e.archetype === 'sniper') {
            e.archetype = 'runner';
            e.isWinged = false;
          }
          e.state = e.y > 0.35 ? 'falling_stun' : 'stunned';
          e.stunTimer = 0.65;
          e.canHide = false;
        } else {
          e.x = THREE.MathUtils.damp(e.x, e.homeX, 10, dt);
          e.y = THREE.MathUtils.damp(e.y, e.homeY, 10, dt);
          e.z = THREE.MathUtils.damp(e.z, e.homeZ, 10, dt);
          crouchScaleY = 0.64;
          hideHpBar = this.isConcealedInsideStructure(e);

          e.peekTimer -= dt;
          if (e.peekTimer <= 0) {
            const pk = this.pickPeekCoords(e.spot);
            e.peekX = pk.x;
            e.peekY = pk.y;
            e.peekZ = pk.z;
            e.peekFired = false;
            e.peekElapsed = 0;
            e.peekHoldTimer = 0;
            e.windupTimer = 0;
            e.state = 'peek_out';
          }
        }
      } else if (e.state === 'peek_out') {
        e.peekElapsed += dt;
        const speed =
          e.archetype === 'runner' || e.spot?.behavior === 'doorway_rush'
            ? 8.8
            : 12.5;
        e.x = THREE.MathUtils.damp(e.x, e.peekX, speed, dt);
        e.y = THREE.MathUtils.damp(e.y, e.peekY, speed, dt);
        e.z = THREE.MathUtils.damp(e.z, e.peekZ, speed, dt);
        animBob =
          e.spot?.behavior === 'balcony_sign'
            ? Math.sin(e.age * 5.2 + e.phase) * 0.14
            : Math.sin(e.age * 6.8 + e.phase) * 0.08;

        const close =
          Math.hypot(e.x - e.peekX, e.y - e.peekY, e.z - e.peekZ) < 0.42;

        if (!e.peekFired) {
          if (e.windupTimer > 0) {
            e.windupTimer -= dt;
            if (e.windupTimer <= 0) {
              if (this.enemyProjectiles.length < maxOrbs) {
                this.fireEnemyProjectile(e);
              }
              e.peekFired = true;
              e.peekHoldTimer = e.archetype === 'sniper' ? 0.72 : 0.6;
            }
          } else if (close || e.peekElapsed > 0.45) {
            e.windupTimer =
              e.archetype === 'bomber'
                ? 0.38
                : e.archetype === 'sniper' && e.isLateWave
                  ? 0.22
                  : 0.26;
          }
        } else {
          e.peekHoldTimer -= dt;
          if (e.peekHoldTimer <= 0) {
            e.state = 'peek_return';
          }
        }
      } else if (e.state === 'peek_return') {
        const cover =
          e.coverId !== null ? this.coverById.get(e.coverId) ?? null : null;
        if (!cover || cover.destroyed) {
          if (e.archetype === 'sniper') {
            e.archetype = 'runner';
            e.isWinged = false;
          }
          e.state = e.y > 0.35 ? 'falling_stun' : 'exposed';
          e.canHide = false;
        } else {
          e.x = THREE.MathUtils.damp(e.x, e.homeX, 9.5, dt);
          e.y = THREE.MathUtils.damp(e.y, e.homeY, 9.5, dt);
          e.z = THREE.MathUtils.damp(e.z, e.homeZ, 9.5, dt);
          if (Math.hypot(e.x - e.homeX, e.y - e.homeY, e.z - e.homeZ) < 0.36) {
            e.state = 'hiding';
            e.peekTimer =
              (1.15 + Math.random() * 1.5) * (e.isLateWave ? 0.85 : 1);
          }
        }
      } else if (e.state === 'falling_stun') {
        e.velY -= 24.5 * dt;
        e.y += e.velY * dt;
        e.z = THREE.MathUtils.damp(e.z, Math.max(e.z, -2.5), 3.0, dt);
        e.bundle.body.rotation.z += e.spinZ * dt;
        if (e.y <= 0) {
          e.y = 0;
          e.velY = 0;
          e.bundle.body.rotation.z = 0;
          e.state = 'stunned';
          e.stunTimer = 0.65;
          _v1.set(e.x, 0.25, e.z);
          this.spawnBurst(_v1, 7, 'stone', 4.2);
        }
      } else if (e.state === 'stunned') {
        e.stunTimer -= dt;
        e.y = THREE.MathUtils.damp(e.y, 0, 10, dt);
        e.bundle.body.rotation.z = Math.sin(e.age * 34) * 0.24;
        if (e.stunTimer <= 0) {
          e.state = 'exposed';
          e.exposedAttackTimer =
            (1.3 + Math.random() * 1.4) * (e.isLateWave ? 0.85 : 1);
        }
      } else {
        // 'exposed': 街面衝刺怪左右橫衝頓射 vs 一般／轟炸怪游擊走位
        if (e.archetype === 'runner' && !e.isWinged) {
          if (e.dashPauseTimer > 0) {
            e.dashPauseTimer -= dt;
            if (e.dashPauseTimer <= 0) {
              e.dashTargetX = THREE.MathUtils.clamp(
                e.x + (e.x > 0 ? -1 : 1) * (4.2 + Math.random() * 3.8),
                -11.2,
                11.4,
              );
            }
          } else {
            e.x = THREE.MathUtils.damp(e.x, e.dashTargetX, 5.8, dt);
            if (Math.abs(e.x - e.dashTargetX) < 0.35) {
              e.dashPauseTimer = 1.2 + Math.random() * 0.9;
            }
          }
          e.z = THREE.MathUtils.damp(
            e.z,
            THREE.MathUtils.clamp(e.homeZ, -8.5, 1.4),
            3.5,
            dt,
          );
          e.y = THREE.MathUtils.damp(e.y, 0, 6, dt);
          animBob = Math.abs(Math.sin(e.age * 11 + e.phase)) * 0.19;
        } else {
          const targetX = THREE.MathUtils.clamp(
            e.homeX + Math.sin(e.age * 1.45 + e.phase) * 2.8,
            -10.8,
            11.4,
          );
          const targetZ = THREE.MathUtils.clamp(
            e.homeZ + Math.cos(e.age * 1.15 + e.phase) * 1.2,
            -11.5,
            1.4,
          );
          e.x = THREE.MathUtils.damp(e.x, targetX, 4.0, dt);
          e.z = THREE.MathUtils.damp(e.z, targetZ, 4.0, dt);
          const flyHover = e.isWinged
            ? 2.6 + Math.sin(e.age * 2.8 + e.phase) * 0.65
            : 0;
          e.y = THREE.MathUtils.damp(e.y, flyHover, 5.2, dt);
          animBob = e.isWinged
            ? 0
            : Math.abs(Math.sin(e.age * 7.4 + e.phase)) * 0.16;
        }

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            if (this.enemyProjectiles.length < maxOrbs) {
              this.fireEnemyProjectile(e);
            }
            e.exposedAttackTimer =
              (Math.max(1.85, 3.25 - this.stage.id * 0.14) + Math.random() * 1.4) *
              (e.isLateWave ? 0.85 : 1);
          }
        } else {
          e.exposedAttackTimer -= dt;
          if (e.exposedAttackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
            e.windupTimer =
              e.archetype === 'bomber'
                ? 0.36
                : e.archetype === 'sniper' && e.isLateWave
                  ? 0.22
                  : 0.26;
          }
        }
      }

      e.bundle.group.position.set(e.x, 0, e.z);
      e.bundle.body.position.y = e.y + animBob;
      e.bundle.body.scale.y = e.baseScale * crouchScaleY;

      if (e.state !== 'stunned' && e.state !== 'falling_stun') {
        const signLean =
          e.spot?.behavior === 'balcony_sign' && e.state === 'peek_out' ? 0.34 : 0;
        e.bundle.body.rotation.z =
          signLean +
          Math.sin(e.age * (e.isBoss ? 2.1 : 5.4) + e.phase) *
            (e.isBoss ? 0.04 : 0.065);
      }

      if (e.bundle.leftArm && e.bundle.rightArm) {
        const swing =
          Math.sin(e.age * (e.isBoss ? 4.0 : 7.5) + e.phase) * 0.32;
        e.bundle.leftArm.rotation.x = swing;
        e.bundle.rightArm.rotation.x = -swing;
      }
      if (e.bundle.leftWing && e.bundle.rightWing) {
        const speed = e.y > 0.4 ? 12.0 : 5.5;
        const amp = e.y > 0.4 ? 0.56 : 0.22;
        const flap = Math.sin(e.age * speed + e.phase) * amp;
        e.bundle.leftWing.rotation.z = flap;
        e.bundle.rightWing.rotation.z = -flap;
      }
      if (e.bundle.halo) {
        e.bundle.halo.rotation.z += dt * (e.isBoss ? 1.4 : 2.2);
      }

      const isElevated = e.y > 0.35;
      e.bundle.shadow.visible = !hideHpBar && !isElevated;
      if (e.bundle.shadow.visible) {
        const altFactor = THREE.MathUtils.clamp(animBob / 4.0, 0, 1);
        e.bundle.shadow.scale.setScalar(1 - altFactor * 0.35);
        (e.bundle.shadow.material as THREE.MeshBasicMaterial).opacity =
          (e.isBoss ? 0.68 : 0.48) * (1 - altFactor * 0.5);
      }

      // High-contrast silhouette glows for Snipers/Bombers/Windups/Broken Vulnerability
      const windupMax = e.isBoss
        ? BOSS_CORE_WINDUP_SEC
        : e.archetype === 'bomber'
          ? 0.38
          : e.archetype === 'sniper' && e.isLateWave
            ? 0.22
            : 0.26;
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        const f = e.flashTimer / 0.13;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(e.isBoss ? 0xffc86b : 0xfff0c4);
          mat.emissiveIntensity = f * 1.35;
        }
      } else if (e.state === 'stunned' || e.state === 'falling_stun') {
        const pulse = 0.45 + Math.abs(Math.sin(e.age * 24)) * 0.65;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(0xffe07a);
          mat.emissiveIntensity = pulse;
        }
      } else if (e.windupTimer > 0) {
        const w = 1 - e.windupTimer / windupMax;
        const pulseColor =
          e.archetype === 'bomber'
            ? 0xff7718
            : e.archetype === 'sniper'
              ? 0xff2f45
              : getEnemyOrbColor(this.stage.id, e.isBoss);
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(pulseColor);
          mat.emissiveIntensity = 0.42 + w * 1.05;
        }
      } else if (this.breakVulnTimer > 0) {
        const vPulse = 0.24 + Math.abs(Math.sin(this.elapsed * 14)) * 0.28;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(0xffae00);
          mat.emissiveIntensity = vPulse;
        }
      } else if (e.state === 'peek_out' && e.archetype === 'sniper') {
        // High-contrast vermilion peek glint so window snipers stand out vividly!
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(0xff3e2b);
          mat.emissiveIntensity = 0.38;
        }
      } else {
        for (const mat of e.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      if (e.isBoss && e.bundle.bossCore && e.bundle.bossCoreMat) {
        const exposed = e.windupTimer > 0;
        e.bundle.bossCore.rotation.y += dt * (exposed ? 10 : 2.2);
        e.bundle.bossCore.rotation.x += dt * (exposed ? 6 : 1.0);
        if (exposed) {
          const pulse = 1.48 + Math.sin(this.elapsed * 28) * 0.26;
          e.bundle.bossCore.scale.setScalar(pulse);
          e.bundle.bossCoreMat.color.setHex(0xffe84d);
          if (e.bundle.bossCoreRing && e.bundle.bossCoreRingMat) {
            e.bundle.bossCoreRing.scale.setScalar(
              1.35 + Math.sin(this.elapsed * 24) * 0.22,
            );
            e.bundle.bossCoreRing.rotation.z += dt * 7;
            e.bundle.bossCoreRingMat.opacity = 0.95;
            e.bundle.bossCoreRingMat.color.setHex(0xffd000);
          }
        } else {
          e.bundle.bossCore.scale.setScalar(1.0);
          e.bundle.bossCoreMat.color.setHex(0x00f0ff);
          if (e.bundle.bossCoreRing && e.bundle.bossCoreRingMat) {
            e.bundle.bossCoreRing.scale.setScalar(0.92);
            e.bundle.bossCoreRing.rotation.z += dt * 1.5;
            e.bundle.bossCoreRingMat.opacity = 0.28;
            e.bundle.bossCoreRingMat.color.setHex(0x00f0ff);
          }
        }
      }

      e.bundle.hpBarBg.visible = !hideHpBar;
      e.bundle.hpBarBg.position.y = e.y + animBob + e.bundle.hpBarBaseY * e.baseScale;
      e.bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    }

    const bossNowExposed = this.enemies.some(
      (en) => en.isBoss && en.windupTimer > 0,
    );
    if (bossNowExposed !== this.bossCoreWasExposed) {
      this.bossCoreWasExposed = bossNowExposed;
      this.emitHud();
    }
  }

  private fireEnemyProjectile(enemy: ActiveBunkerEnemy): void {
    const sy = this.getEnemyCenterY(enemy);
    const origin = new THREE.Vector3(
      enemy.x,
      sy,
      enemy.z + (enemy.isBoss ? 1.3 : 0.72),
    );

    // 妖火擲彈怪：拋物線高拋「妖火罐」＋地面紅色爆破預警圈！
    if (!enemy.isBoss && enemy.archetype === 'bomber') {
      const targetX = THREE.MathUtils.clamp(
        this.playerX + (Math.random() - 0.5) * 1.4,
        -BUNKER_PLAYER_HALF_X,
        BUNKER_PLAYER_HALF_X,
      );
      const flightTime = 1.6;
      const g = 13.44;
      const targetY = 0.2;
      const vx = (targetX - origin.x) / flightTime;
      const vz = (PLAYER_Z - origin.z) / flightTime;
      const vy = (targetY - origin.y + 0.5 * g * flightTime * flightTime) / flightTime;

      const mesh = new THREE.Group();
      const pot = new THREE.Mesh(
        new THREE.DodecahedronGeometry(0.32, 0),
        new THREE.MeshBasicMaterial({ color: 0xff5a18 }),
      );
      const rim = new THREE.Mesh(
        new THREE.TorusGeometry(0.38, 0.06, 6, 14),
        new THREE.MeshBasicMaterial({ color: 0xffe066 }),
      );
      mesh.add(pot, rim);
      mesh.position.copy(origin);
      this.scene.add(mesh);

      const warningRing = new THREE.Mesh(
        new THREE.RingGeometry(1.15, 1.65, 24),
        new THREE.MeshBasicMaterial({
          color: 0xd92b22,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.78,
          depthWrite: false,
        }),
      );
      warningRing.rotation.x = -Math.PI / 2;
      warningRing.position.set(targetX, 0.045, PLAYER_Z);
      this.scene.add(warningRing);

      this.enemyProjectiles.push({
        mesh,
        pos: origin.clone(),
        prevPos: origin.clone(),
        vel: new THREE.Vector3(vx, vy, vz),
        radius: 0.34,
        attack: enemy.attack,
        age: 0,
        isBoss: false,
        isBomb: true,
        gravity: g,
        targetX,
        warningRing,
      });

      this.spawnBurst(origin, 5, 'flame', 3.4);
      soundEngine.playEnemyShoot(false);
      return;
    }

    const orbColor = getEnemyOrbColor(this.stage.id, enemy.isBoss);
    const speed =
      (enemy.isBoss
        ? 15.8
        : enemy.archetype === 'sniper'
          ? Math.min(19.5, 13.0 + this.stage.id * 0.65)
          : Math.min(17.5, 11.2 + this.stage.id * 0.6)) * 0.75;

    const target = new THREE.Vector3(this.playerX, 1.35 * HERO_SCALE, PLAYER_Z);
    const baseDir = target.sub(origin).normalize();

    if (enemy.isBoss) {
      const isPhase2 = enemy.hp <= enemy.maxHp * 0.5;
      let anglesDeg: number[];
      let isSweepingBarrage = false;
      if (isPhase2 && enemy.bossPhase2Barrage) {
        anglesDeg = [-30, -15, 0, 15, 30];
        isSweepingBarrage = true;
      } else {
        anglesDeg = [-18, 0, 18];
      }
      if (isPhase2) {
        enemy.bossPhase2Barrage = !enemy.bossPhase2Barrage;
        enemy.bossSweepDir = enemy.bossSweepDir === -1 ? 1 : -1;
      }

      const sweepOrder =
        enemy.bossSweepDir === -1 ? [...anglesDeg].reverse() : anglesDeg;

      sweepOrder.forEach((deg, idx) => {
        const dir = baseDir
          .clone()
          .applyAxisAngle(
            THREE.Object3D.DEFAULT_UP,
            THREE.MathUtils.degToRad(deg),
          )
          .normalize();
        const orbSpeed = isSweepingBarrage
          ? speed * (0.86 + idx * 0.055)
          : speed;
        const mesh = createEnemyProjectile(orbColor, true, true);
        mesh.position.copy(origin);
        _v3.copy(origin).add(dir);
        mesh.lookAt(_v3);
        this.scene.add(mesh);

        this.enemyProjectiles.push({
          mesh,
          pos: origin.clone(),
          prevPos: origin.clone(),
          vel: dir.multiplyScalar(orbSpeed),
          radius: 0.28,
          attack: enemy.attack,
          age: 0,
          isBoss: true,
          isBomb: false,
          gravity: 0,
          targetX: this.playerX,
          warningRing: null,
          unblockable: true,
        });
      });
    } else {
      const mesh = createEnemyProjectile(orbColor, false, false);
      mesh.position.copy(origin);
      _v3.copy(origin).add(baseDir);
      mesh.lookAt(_v3);
      this.scene.add(mesh);

      this.enemyProjectiles.push({
        mesh,
        pos: origin.clone(),
        prevPos: origin.clone(),
        vel: baseDir.multiplyScalar(speed),
        radius: 0.18,
        attack: enemy.attack,
        age: 0,
        isBoss: false,
        isBomb: false,
        gravity: 0,
        targetX: this.playerX,
        warningRing: null,
        unblockable: false,
      });
    }

    this.spawnBurst(origin, enemy.isBoss ? 8 : 4, 'boss', 3.4);
    soundEngine.playEnemyShoot(enemy.isBoss);
  }

  private updateEnemyProjectiles(dt: number): void {
    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
      if (this.rollTimer > 0) {
        this.swordsman.body.visible = true;
      } else {
        this.swordsman.body.visible =
          Math.floor(this.playerInvulnTimer * 18) % 2 === 0;
      }
    } else if (!this.swordsman.body.visible) {
      this.swordsman.body.visible = true;
    }

    const playerCenterY = this.playerY + 1.35 * HERO_SCALE;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.age += dt;
      ep.prevPos.copy(ep.pos);

      if (ep.isBomb) {
        ep.vel.y -= ep.gravity * dt;
        ep.pos.addScaledVector(ep.vel, dt);
        ep.mesh.position.copy(ep.pos);
        ep.mesh.rotation.x += dt * 7;
        ep.mesh.rotation.z += dt * 5;
        if (ep.warningRing) {
          const pulse = 0.9 + Math.sin(this.elapsed * 22) * 0.15;
          ep.warningRing.scale.setScalar(pulse);
        }

        if (ep.pos.y <= 0.24) {
          const blastCenter = new THREE.Vector3(ep.targetX, 0.35, PLAYER_Z);
          this.spawnFireballExplosion(blastCenter, 1.05);
          this.spawnShockRing(blastCenter, 3.6, 0xff5a18);
          this.shakeIntensity = Math.max(this.shakeIntensity, 0.24);
          soundEngine.playCoverHit(true);

          const distToHero = Math.abs(this.playerX - ep.targetX);
          const atk = ep.attack;
          this.disposeEnemyProjectileAt(i);

          if (this.playerInvulnTimer <= 0 && distToHero <= 1.65) {
            this.applyPlayerDamage(atk);
            if (this.ended) return;
          }
          continue;
        }
        if (ep.age > 4.6) {
          this.disposeEnemyProjectileAt(i);
        }
        continue;
      }

      ep.pos.addScaledVector(ep.vel, dt);
      ep.mesh.position.copy(ep.pos);
      _v3.copy(ep.pos).add(ep.vel);
      ep.mesh.lookAt(_v3);

      _v4.set(this.playerX, playerCenterY, PLAYER_Z);
      const hitRad = 0.68 * HERO_SCALE + ep.radius;
      const hitPlayer =
        this.playerInvulnTimer <= 0 &&
        pointToSegmentInfo(_v4, ep.prevPos, ep.pos).distSq <= hitRad * hitRad;

      if (hitPlayer) {
        const orbAtk = ep.attack;
        this.spawnBurst(ep.pos, 12, 'boss', 6.2);
        this.spawnShockRing(ep.pos, 2.2, 0xd93829);
        this.disposeEnemyProjectileAt(i);
        this.applyPlayerDamage(orbAtk);
        if (this.ended) return;
        continue;
      }

      if (ep.age > 6.5 || ep.pos.z > PLAYER_Z + 9) {
        this.disposeEnemyProjectileAt(i);
      }
    }
  }

  private disposeEnemyProjectileAt(index: number): void {
    const ep = this.enemyProjectiles[index];
    this.scene.remove(ep.mesh);
    ep.mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (ep.isBomb && mesh.geometry && !mesh.geometry.userData?.shared) {
          mesh.geometry.dispose();
        }
        const m = mesh.material;
        if (!Array.isArray(m) && !m.userData?.shared) {
          m.dispose();
        }
      }
    });
    if (ep.warningRing) {
      this.scene.remove(ep.warningRing);
      ep.warningRing.geometry.dispose();
      (ep.warningRing.material as THREE.Material).dispose();
    }
    this.enemyProjectiles.splice(index, 1);
  }

  private applyPlayerDamage(rawAttack: number): void {
    if (this.playerInvulnTimer > 0) return;
    const taken = computeReducedDamage(rawAttack, this.loadout.damageReduction);
    this.hp = Math.max(0, this.hp - taken);
    this.heroHpHighlightTimer = 3.0;
    this.playerInvulnTimer = 0.72;
    this.shakeIntensity = 0.48;
    soundEngine.playDamage();

    _v2.set(this.playerX, this.playerY + 3.0 * HERO_SCALE, PLAYER_Z);
    this.emitFloatingTextAtWorld(_v2, `-${taken}`, 'playerDmg');

    this.callbacks.onPlayerDamage(this.hp, taken);
    this.emitHud();

    if (this.hp <= 0) {
      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
      this.autoFiring = false;
      this.callbacks.onGameOver(this.killedCount, BUNKER_TOTAL_ENEMIES);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.prevPos.copy(p.pos);

      if (p.targetId !== null) {
        const tgt = this.enemies.find((en) => en.id === p.targetId);
        if (tgt && !this.isConcealedInsideStructure(tgt) && tgt.z < p.pos.z + 2) {
          _v1.set(tgt.x, this.getEnemyCenterY(tgt), tgt.z);
          _v2.subVectors(_v1, p.pos).normalize();
          const speed = p.vel.length();
          p.vel.lerp(_v2.multiplyScalar(speed), Math.min(1, dt * 8.5));
          p.vel.setLength(speed);
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      _v3.copy(p.pos).add(p.vel);
      p.mesh.lookAt(_v3);

      // 劍氣凌空劈散敵方妖氣彈（魔王霸體魔彈不可被普通劍氣劈散，直接穿透）
      for (let j = this.enemyProjectiles.length - 1; j >= 0; j--) {
        const ep = this.enemyProjectiles[j];
        if (ep.isBomb || ep.unblockable) continue;
        const parryRad = ep.radius + 0.56 + p.extraHitRadius * 0.65;
        if (
          pointToSegmentInfo(ep.pos, p.prevPos, p.pos).distSq <=
          parryRad * parryRad
        ) {
          this.spawnBurst(ep.pos, 7, 'brightGold', 6.4);
          this.spawnShockRing(ep.pos, 1.9, 0xffe074);
          soundEngine.playBulletParry();
          this.disposeEnemyProjectileAt(j);
        }
      }

      if (p.hitEnemyIds.size > 0) {
        p.postHitTimer += dt;
      }

      type HitCandidate =
        | { kind: 'cover'; t: number; cover: ActiveCover }
        | {
            kind: 'enemy';
            t: number;
            enemy: ActiveBunkerEnemy;
            hitY: number;
            baseY: number;
            totalH: number;
          };
      const hits: HitCandidate[] = [];

      for (const c of this.covers) {
        if (c.destroyed || p.hitCoverIds.has(c.id)) continue;
        const s = c.spec;
        const pad = 0.08;
        const t = segmentIntersectsAabb(
          p.prevPos,
          p.pos,
          s.x - s.halfWidth - pad,
          s.x + s.halfWidth + pad,
          s.y,
          s.y + s.height + pad,
          s.z - s.halfDepth - pad,
          s.z + s.halfDepth + pad,
        );
        if (t !== null) {
          hits.push({ kind: 'cover', t, cover: c });
        }
      }

      for (const e of this.enemies) {
        if (p.hitEnemyIds.has(e.id) || this.isConcealedInsideStructure(e)) continue;
        const baseY = this.getEnemyBaseY(e);
        const totalH = Math.max(0.8, e.bundle.bodyHeight * e.bundle.body.scale.y);
        const topY = baseY + totalH;
        const rad =
          (e.isBoss ? 1.38 : Math.max(0.84, e.bundle.hitRadius * 0.72)) +
          p.extraHitRadius;
        const cylHit = segmentToVerticalCylinderHit(
          p.prevPos,
          p.pos,
          e.x,
          baseY,
          topY,
          e.z,
          rad,
        );
        if (cylHit) {
          const priorityT =
            e.state === 'peek_out' || e.state === 'peek_return'
              ? Math.max(0, cylHit.t - 0.14)
              : cylHit.t;
          hits.push({
            kind: 'enemy',
            t: priorityT,
            enemy: e,
            hitY: THREE.MathUtils.clamp(cylHit.hitY, baseY, topY),
            baseY,
            totalH,
          });
        }
      }

      hits.sort((a, b) => a.t - b.t);

      let shouldRemove = false;
      for (const h of hits) {
        if (h.kind === 'cover') {
          if (h.cover.destroyed) continue;
          const windowHit = hits.find(
            (x) =>
              x.kind === 'enemy' &&
              !p.hitEnemyIds.has(x.enemy.id) &&
              x.enemy.coverId === h.cover.id &&
              this.isEnemyInsideOpening(x.enemy, h.cover),
          );
          if (windowHit && windowHit.kind === 'enemy') {
            continue;
          }

          p.hitCoverIds.add(h.cover.id);
          p.volley.anyHit = true;
          _hitPt.lerpVectors(p.prevPos, p.pos, h.t);
          this.damageCover(h.cover, _hitPt.clone(), p.damage);

          if (p.canSweepMultiple) {
            for (const extra of hits) {
              if (
                extra.kind === 'enemy' &&
                !p.hitEnemyIds.has(extra.enemy.id) &&
                extra.enemy.state !== 'hiding' &&
                p.hitEnemyIds.size < p.maxSweepHits &&
                Math.abs(extra.enemy.z - h.cover.spec.z) <= 3.2
              ) {
                const idx = this.enemies.findIndex((en) => en.id === extra.enemy.id);
                if (idx !== -1) {
                  p.hitEnemyIds.add(extra.enemy.id);
                  const canAwardCombo = !p.volley.comboEnemyIds.has(extra.enemy.id);
                  if (canAwardCombo) p.volley.comboEnemyIds.add(extra.enemy.id);
                  const extraHead =
                    (extra.hitY - extra.baseY) / extra.totalH >=
                    1 - HEADSHOT_TOP_RATIO;
                  _v4.set(extra.enemy.x, extra.hitY, extra.enemy.z);
                  this.damageEnemy(
                    idx,
                    _v4.clone(),
                    p.damage,
                    p.isFury,
                    false,
                    canAwardCombo,
                    false,
                    extraHead,
                  );
                }
              }
            }
          }
          shouldRemove = true;
          break;
        } else {
          if (h.enemy.state === 'hiding' && h.enemy.coverId !== null) {
            const c = this.coverById.get(h.enemy.coverId);
            if (c && !c.destroyed) {
              _hitPt.lerpVectors(p.prevPos, p.pos, h.t);
              const shieldedX =
                Math.abs(_hitPt.x - c.spec.x) <= c.spec.halfWidth * 0.92;
              const shieldedY =
                _hitPt.y >= c.spec.y &&
                _hitPt.y <= c.spec.y + c.spec.height * 0.96;
              if (shieldedX && shieldedY && !p.canSweepMultiple) {
                continue;
              }
            }
          }

          const idx = this.enemies.findIndex((en) => en.id === h.enemy.id);
          if (idx === -1) continue;
          p.hitEnemyIds.add(h.enemy.id);
          p.volley.anyHit = true;
          const canAwardCombo = !p.volley.comboEnemyIds.has(h.enemy.id);
          if (canAwardCombo) p.volley.comboEnemyIds.add(h.enemy.id);

          let isWeakpoint = false;
          const hitPos = new THREE.Vector3(h.enemy.x, h.hitY, h.enemy.z);
          if (h.enemy.isBoss && h.enemy.windupTimer > 0 && h.enemy.bundle.bossCore) {
            h.enemy.bundle.bossCore.getWorldPosition(_v2);
            const coreRad = 1.55 + p.extraHitRadius * 0.55;
            if (
              pointToSegmentInfo(_v2, p.prevPos, p.pos).distSq <=
              coreRad * coreRad
            ) {
              isWeakpoint = true;
              hitPos.copy(_v2);
            }
          }
          const isHeadshot =
            !isWeakpoint &&
            (h.hitY - h.baseY) / h.totalH >= 1 - HEADSHOT_TOP_RATIO;

          this.damageEnemy(
            idx,
            hitPos,
            p.damage,
            p.isFury,
            isWeakpoint,
            canAwardCombo,
            false,
            isHeadshot,
          );
          if (!p.canSweepMultiple || p.hitEnemyIds.size >= p.maxSweepHits) {
            shouldRemove = true;
            break;
          }
        }
      }

      if (
        shouldRemove ||
        (p.hitEnemyIds.size > 0 && p.postHitTimer >= 0.085) ||
        p.age > 1.35 ||
        p.pos.z < -36
      ) {
        const hasMoreInVolley = this.projectiles.some(
          (other) => other !== p && other.volley === p.volley,
        );
        if (!hasMoreInVolley && !p.volley.anyHit && this.combo > 0) {
          this.combo = 0;
          this.emitHud();
        }
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private emitFloatingTextAtWorld(
    worldPos: THREE.Vector3,
    text: string,
    kind: FloatingDamageEvent['kind'],
  ): void {
    _proj.copy(worldPos).project(this.camera);
    if (_proj.z < -1 || _proj.z > 1) return;
    const isDmgKind =
      kind === 'dmg' ||
      kind === 'crit' ||
      kind === 'comboCrit' ||
      kind === 'headshot' ||
      kind === 'weakpoint';
    const jitterX = isDmgKind ? (Math.random() - 0.5) * 28 : 0;
    const jitterY = isDmgKind ? (Math.random() - 0.5) * 14 : 0;
    const screenX = ((_proj.x + 1) * 0.5) * this.width + jitterX;
    const screenY = ((-_proj.y + 1) * 0.5) * this.height + jitterY;
    this.callbacks.onFloatingText({ screenX, screenY, text, kind });
  }

  private damageEnemy(
    enemyIndex: number,
    hitPos: THREE.Vector3,
    baseDamage: number,
    isFury: boolean,
    isWeakpoint = false,
    awardCombo = true,
    exactFixed = false,
    isHeadshot = false,
  ): void {
    const e = this.enemies[enemyIndex];
    if (!e) return;

    let isComboCrit = false;
    let finalDamage = baseDamage;
    if (exactFixed) {
      finalDamage = Math.max(1, Math.round(baseDamage));
    } else {
      if (awardCombo) {
        this.combo += 1;
      }
      const critChance = computeComboCritChance(this.combo);
      isComboCrit = critChance > 0 && Math.random() < critChance;

      if (this.breakVulnTimer > 0) {
        finalDamage = Math.round(finalDamage * BUNKER_BREAK_VULN_MULT);
      }
      if (isWeakpoint) {
        finalDamage = Math.round(finalDamage * BOSS_CORE_DAMAGE_MULT);
      } else if (isHeadshot) {
        finalDamage = Math.round(finalDamage * HEADSHOT_DAMAGE_MULT);
      }
      if (isComboCrit) {
        finalDamage = Math.round(finalDamage * CRIT_DAMAGE_MULT);
      }
      finalDamage = Math.max(1, finalDamage);
    }

    e.hp = Math.max(0, e.hp - finalDamage);
    e.flashTimer = 0.13;

    _v2.set(hitPos.x, hitPos.y + (e.isBoss ? 2.0 : 0.78), hitPos.z);
    if (exactFixed) {
      this.emitFloatingTextAtWorld(_v2, `天雷 -${finalDamage}`, 'weakpoint');
    } else if (isWeakpoint) {
      this.emitFloatingTextAtWorld(
        _v2,
        isComboCrit ? `破綻暴擊 -${finalDamage}` : `破綻 -${finalDamage}`,
        'weakpoint',
      );
      soundEngine.playCoreBreak();
    } else if (isHeadshot) {
      this.emitFloatingTextAtWorld(
        _v2,
        isComboCrit ? `要害暴擊 -${finalDamage}` : `要害 -${finalDamage}`,
        'headshot',
      );
      soundEngine.playCritHit();
    } else if (isComboCrit) {
      this.emitFloatingTextAtWorld(_v2, `暴擊 -${finalDamage}`, 'comboCrit');
      soundEngine.playCritHit();
    } else {
      this.emitFloatingTextAtWorld(
        _v2,
        `-${finalDamage}`,
        isFury ? 'crit' : 'dmg',
      );
    }

    const killed = e.hp <= 0;
    soundEngine.playHit(killed, e.isBoss);

    if (killed) {
      this.spawnFireballExplosion(hitPos, e.isBoss ? 1.85 : 0.72);
    } else {
      this.spawnBurst(
        hitPos,
        isWeakpoint || isHeadshot ? 14 : 6,
        isWeakpoint || isHeadshot || isComboCrit || exactFixed
          ? 'brightGold'
          : 'qi',
        isWeakpoint ? 8.2 : isHeadshot ? 7.4 : 5.8,
      );
      this.spawnBurst(hitPos, 3, 'ink', 4.6);
    }
    this.spawnShockRing(
      hitPos,
      killed
        ? e.isBoss
          ? 7.8
          : 3.2
        : isWeakpoint || exactFixed
          ? 3.8
          : isHeadshot
            ? 3.0
            : isComboCrit
              ? 2.5
              : 1.7,
      isWeakpoint || isHeadshot || exactFixed
        ? 0xffe44d
        : killed
          ? 0xff9438
          : this.swordQiColor.edgeColor,
    );

    if (killed) {
      const killX = e.x;
      const killY = Math.max(0, e.y);
      const killZ = e.z;
      const wasBoss = e.isBoss;
      this.shakeIntensity = Math.max(this.shakeIntensity, wasBoss ? 0.65 : 0.16);
      this.removeEnemyAt(enemyIndex);
      this.killedCount += 1;

      const expGain = rollEnemyExp(wasBoss);
      this.expEarned += expGain;
      this.callbacks.onExpGain(expGain);

      const drop = rollBunkerEnemyStoneDrop(wasBoss);
      this.stonesEarned += drop.totalStones;
      if (drop.particleCount > 0) {
        this.spawnSpiritStones(
          killX,
          killZ,
          wasBoss ? 12 : Math.min(9, drop.particleCount),
          wasBoss,
          killY,
        );
      }

      this.emitHud();
      this.checkStageClear();
    } else {
      const ratio = Math.max(0, Math.min(1, e.hp / Math.max(1, e.maxHp)));
      const fullW = e.bundle.hpBarInnerWidth;
      e.bundle.hpBarFill.visible = ratio > 0;
      e.bundle.hpBarFill.scale.x = Math.max(0.0001, ratio);
      e.bundle.hpBarFill.position.x = -(1 - ratio) * fullW * 0.5;

      if (e.isBoss) {
        this.shakeIntensity = Math.max(
          this.shakeIntensity,
          isWeakpoint ? 0.28 : 0.06,
        );
      }
      this.emitHud();
    }
  }

  private removeEnemyAt(index: number): void {
    const e = this.enemies[index];
    if (!e) return;
    this.releaseEnemySlot(e);
    this.scene.remove(e.bundle.group);
    e.bundle.flashMaterials.forEach((m) => m.dispose());
    this.enemies.splice(index, 1);
    if (this.lockedEnemyId === e.id) {
      this.lockedEnemyId = null;
    }
  }

  private checkStageClear(): void {
    if (this.ended || this.hp <= 0) return;
    if (this.killedCount >= BUNKER_TOTAL_ENEMIES && this.enemies.length === 0) {
      this.ended = true;
      this.isFiring = false;
      this.autoFiring = false;
      this.swordsman.body.visible = true;

      for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
        this.disposeEnemyProjectileAt(i);
      }

      this.stoneSoundCount = 0;
      this.stoneSoundCooldown = 0;
      for (let i = 0; i < this.spiritStones.length; i++) {
        const s = this.spiritStones[i];
        s.vacuuming = true;
        s.vacuumDelay = 0.08 + (i % 14) * 0.045;
        s.vacuumSpeed = 20;
      }

      // 依擊殺最後一敵時「玩家手動破壞率」判定拆城破陣賞 (≥80%) 與夷為平地賞 (100%)
      const manualDestroyedCount = this.covers.filter((c) => c.destroyed).length;
      const demolitionRate =
        this.covers.length > 0 ? manualDestroyedCount / this.covers.length : 0;
      const demolitionBonus =
        demolitionRate >= BUNKER_DEMOLITION_RATIO
          ? getBunkerDemolitionBonus(this.stage.id)
          : 0;
      const fullClearBonus =
        this.covers.length > 0 && manualDestroyedCount === this.covers.length
          ? getBunkerFullClearBonus(this.stage.id)
          : 0;

      // 階段二（過關瞬間）：未毀建築於 2.0s 結算期間以 0.1s 間隔自下而上依序震垮，噴出減半獎勵靈石自動吸取
      const surviving = this.covers
        .filter((c) => !c.destroyed)
        .sort((a, b) => a.spec.y - b.spec.y || a.spec.x - b.spec.x);
      const stepSec =
        surviving.length <= 12 ? 0.1 : 1.15 / Math.max(1, surviving.length);
      let autoCollapseStonesTotal = 0;
      surviving.forEach((c, idx) => {
        const autoStones = BUNKER_AUTO_CLEAR_STONES_BY_TIER[c.spec.tier];
        c.stageClearCollapseMode = true;
        c.autoClearStones = autoStones;
        c.pendingCollapseDelay = 0.02 + idx * stepSec;
        autoCollapseStonesTotal += autoStones;
      });

      this.stonesEarned +=
        demolitionBonus + fullClearBonus + autoCollapseStonesTotal;
      this.emitHud();

      this.callbacks.onStageClear({
        killed: this.killedCount,
        total: BUNKER_TOTAL_ENEMIES,
        stonesEarned: this.stonesEarned,
        expEarned: this.expEarned,
        demolitionRate,
        demolitionBonus,
        fullClearBonus,
      });
    }
  }

  private spawnSpiritStones(
    x: number,
    z: number,
    count: number,
    isBoss: boolean,
    altitudeOffset = 0,
    autoVacuum = false,
  ): void {
    const cap = this.isSoftwareGl
      ? autoVacuum
        ? 125
        : 85
      : autoVacuum
        ? 250
        : 175;
    const baseY = altitudeOffset + (isBoss ? 2.0 : 1.1);
    const outZ = z < -3.8 ? -3.0 : z;
    for (let i = 0; i < count; i++) {
      if (this.spiritStones.length >= cap) break;
      const mesh = createSpiritStoneMesh(i + this.killedCount);
      const scale = isBoss
        ? 1.2 + Math.random() * 0.42
        : 0.78 + Math.random() * 0.32;
      mesh.scale.setScalar(scale);
      const pos = new THREE.Vector3(
        x + (Math.random() - 0.5) * 0.65,
        baseY,
        outZ + (Math.random() - 0.5) * 0.5,
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.5;
      const spd = (isBoss ? 4.8 : 2.3) + Math.random() * 2.4;
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        4.2 + Math.random() * 2.8,
        Math.abs(Math.sin(ang)) * spd * 0.9 + (z < -3.8 ? 1.8 : 0),
      );
      this.spiritStones.push({
        mesh,
        pos,
        vel,
        grounded: false,
        bounces: 0,
        phase: Math.random() * Math.PI * 2,
        vacuuming: autoVacuum,
        vacuumDelay: autoVacuum ? 0.14 + (i % 6) * 0.04 : 0,
        vacuumSpeed: autoVacuum ? 24 : 20,
      });
    }
  }

  private updateSpiritStones(dt: number): void {
    if (this.stoneSoundCooldown > 0) {
      this.stoneSoundCooldown = Math.max(0, this.stoneSoundCooldown - dt);
    }
    const targetX = this.playerX;
    const targetY = this.playerY + 1.48 * HERO_SCALE;
    const targetZ = PLAYER_Z;

    for (let i = this.spiritStones.length - 1; i >= 0; i--) {
      const s = this.spiritStones[i];
      if (s.vacuuming) {
        if (s.vacuumDelay > 0) {
          s.vacuumDelay -= dt;
          s.mesh.rotation.y += dt * 7;
          continue;
        }
        _v1.set(targetX - s.pos.x, targetY - s.pos.y, targetZ - s.pos.z);
        const dist = _v1.length();
        s.vacuumSpeed = Math.min(86, s.vacuumSpeed + dt * 98);
        const step = s.vacuumSpeed * dt;
        if (dist <= Math.max(0.85, step)) {
          this.scene.remove(s.mesh);
          this.spiritStones.splice(i, 1);
          if (this.stoneSoundCooldown <= 0 && this.stoneSoundCount < 16) {
            soundEngine.playStoneCollect(this.stoneSoundCount);
            this.stoneSoundCount += 1;
            this.stoneSoundCooldown = 0.05;
            _v2.set(targetX, targetY, targetZ - 0.15);
            this.spawnBurst(_v2, 2, 'brightGold', 2.8);
          }
          continue;
        }
        _v1.multiplyScalar(step / dist);
        s.pos.add(_v1);
        s.pos.y += Math.sin(Math.min(1, dist / 24) * Math.PI) * dt * 2.2;
        s.mesh.position.copy(s.pos);
        s.mesh.rotation.y += dt * 14;
        s.mesh.rotation.x += dt * 9;
        continue;
      }

      if (!s.grounded) {
        s.vel.y -= 17.0 * dt;
        s.pos.addScaledVector(s.vel, dt);
        s.pos.x = THREE.MathUtils.clamp(s.pos.x, -13.5, 13.5);
        s.pos.z = THREE.MathUtils.clamp(s.pos.z, -14, PLAYER_Z + 0.5);
        if (s.pos.y <= 0.24) {
          s.pos.y = 0.24;
          if (s.bounces < 2 && Math.abs(s.vel.y) > 1.8) {
            s.vel.y = -s.vel.y * 0.42;
            s.vel.x *= 0.65;
            s.vel.z *= 0.65;
            s.bounces += 1;
          } else {
            s.grounded = true;
            s.vel.set(0, 0, 0);
          }
        }
        s.mesh.position.copy(s.pos);
        s.mesh.rotation.y += dt * 8;
        s.mesh.rotation.x += dt * 5;
      } else {
        s.mesh.position.y =
          0.28 + Math.sin(this.elapsed * 4.2 + s.phase) * 0.08;
        s.mesh.rotation.y += dt * 2.6;
      }
    }
  }

  private spawnFireballExplosion(center: THREE.Vector3, scale: number): void {
    const cap = this.isSoftwareGl ? 120 : 280;
    const count = Math.round((this.isSoftwareGl ? 5 : 9) * scale);
    for (let i = 0; i < count; i++) {
      if (this.particles.length >= cap) break;
      const isCore = i < Math.ceil(count * 0.35);
      const isSmoke = i >= Math.ceil(count * 0.72);
      const mat = isCore
        ? this.particleMats.brightGold
        : isSmoke
          ? this.particleMats.smoke
          : this.particleMats.flame;
      const m = new THREE.Mesh(this.puffGeo, mat);
      m.position.set(
        center.x + (Math.random() - 0.5) * 1.1 * scale,
        center.y + (Math.random() - 0.3) * 1.2 * scale,
        center.z + (Math.random() - 0.5) * 0.6 * scale,
      );
      const startScale = (0.65 + Math.random() * 0.7) * scale;
      m.scale.setScalar(startScale);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel: new THREE.Vector3(
          (Math.random() - 0.5) * 2.8 * scale,
          (2.2 + Math.random() * 3.8) * scale,
          (Math.random() - 0.3) * 1.8 * scale,
        ),
        age: 0,
        life: 0.28 + Math.random() * 0.26,
        startScale,
        growTo: startScale * (isSmoke ? 1.85 : 1.45),
        gravity: -1.8,
      });
    }
  }

  private spawnBurst(
    pos: THREE.Vector3,
    count: number,
    kind: ParticleKind,
    speed: number,
    usePlanks = false,
  ): void {
    const cap = this.isSoftwareGl ? 120 : 280;
    const actual = this.isSoftwareGl
      ? Math.max(2, Math.round(count * 0.58))
      : count;
    const mat = this.particleMats[kind];
    for (let i = 0; i < actual; i++) {
      if (this.particles.length >= cap) break;
      const geo = usePlanks && i % 2 === 0 ? this.plankGeo : this.particleGeo;
      const m = new THREE.Mesh(geo, mat);
      m.position.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.25) * Math.PI;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.abs(Math.sin(phi)) * spd + 1.8,
        Math.sin(theta) * Math.cos(phi) * spd,
      );
      const startScale =
        kind === 'wood' || kind === 'stone' || kind === 'tile'
          ? 0.95 + Math.random() * 1.15
          : 0.72 + Math.random() * 0.72;
      m.scale.setScalar(startScale);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        age: 0,
        life: 0.36 + Math.random() * 0.32,
        startScale,
        gravity:
          kind === 'stone' || kind === 'tile'
            ? 16.0
            : kind === 'wood' || kind === 'foliage'
              ? 12.5
              : kind === 'ink'
                ? 9.0
                : 4.0,
      });
    }
  }

  private spawnShockRing(
    pos: THREE.Vector3,
    maxScale: number,
    color: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.copy(pos);
    m.quaternion.copy(this.camera.quaternion);
    this.scene.add(m);
    this.shockRings.push({
      mesh: m,
      age: 0,
      life: 0.28,
      maxScale,
    });
  }

  private spawnGroundWindRing(
    pos: THREE.Vector3,
    maxScale: number,
    color: number,
  ): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const m = new THREE.Mesh(this.ringGeo, mat);
    m.position.copy(pos);
    m.rotation.x = -Math.PI / 2;
    this.scene.add(m);
    this.shockRings.push({
      mesh: m,
      age: 0,
      life: 0.32,
      maxScale,
    });
  }

  private updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      if (pt.age >= pt.life) {
        this.scene.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += dt * 6;
      pt.mesh.rotation.y += dt * 5;
      const p = pt.age / pt.life;
      if (pt.growTo !== undefined) {
        const s =
          p < 0.35
            ? pt.startScale + (pt.growTo - pt.startScale) * (p / 0.35)
            : pt.growTo * (1 - (p - 0.35) / 0.65);
        pt.mesh.scale.setScalar(Math.max(0.01, s));
      } else {
        pt.mesh.scale.setScalar(pt.startScale * (1 - p));
      }
    }

    for (let i = this.shockRings.length - 1; i >= 0; i--) {
      const r = this.shockRings[i];
      r.age += dt;
      if (r.age >= r.life) {
        this.scene.remove(r.mesh);
        (r.mesh.material as THREE.Material).dispose();
        this.shockRings.splice(i, 1);
        continue;
      }
      const p = r.age / r.life;
      r.mesh.scale.setScalar(0.5 + p * r.maxScale);
      (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.85;
    }

    for (let i = this.dustClouds.length - 1; i >= 0; i--) {
      const d = this.dustClouds[i];
      d.age += dt;
      if (d.age >= d.life) {
        this.scene.remove(d.sprite);
        d.mat.dispose();
        this.dustClouds.splice(i, 1);
        continue;
      }
      const p = d.age / d.life;
      const drag = Math.max(0.18, 1 - p * 0.72);
      d.sprite.position.x += d.velX * drag * dt;
      d.sprite.position.y += d.velY * drag * dt;
      d.sprite.position.z += d.velZ * drag * dt;
      const sc = d.startScale + (d.endScale - d.startScale) * Math.pow(p, 0.7);
      d.sprite.scale.set(sc, sc * 0.84, 1);
      d.mat.opacity =
        p < 0.16
          ? (p / 0.16) * d.baseOpacity
          : (1 - (p - 0.16) / 0.84) * d.baseOpacity;
    }
  }

  private updateStaticCamera(dt: number): void {
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);

    let qx = 0;
    let qy = 0;
    if (this.quakeTimer > 0) {
      this.quakeTimer = Math.max(0, this.quakeTimer - dt);
      if (this.screenShake) {
        const qp = this.quakeTimer / Math.max(0.01, this.quakeDuration);
        const decay = Math.exp(-2.8 * (1 - qp)) * qp;
        const env = this.quakeAmp * decay;
        qx =
          (Math.sin(this.elapsed * 34) * 0.65 + (Math.random() - 0.5) * 0.7) *
          env;
        qy =
          (Math.cos(this.elapsed * 46) * 0.75 + (Math.random() - 0.5) * 0.65) *
          env *
          0.86;
      }
      if (this.quakeTimer <= 0) {
        this.quakeAmp = 0;
      }
    }

    const activeShake = this.screenShake ? this.shakeIntensity : 0;
    const sx =
      qx + (activeShake > 0.002 ? (Math.random() - 0.5) * activeShake : 0);
    const sy =
      qy + (activeShake > 0.002 ? (Math.random() - 0.5) * activeShake * 0.72 : 0);
    this.camera.position.set(
      STATIC_CAM_POS.x + sx,
      STATIC_CAM_POS.y + sy,
      STATIC_CAM_POS.z,
    );
    this.camera.lookAt(STATIC_CAM_LOOK);
  }

  private pushCrosshairTelemetry(dt: number): void {
    this.fireKick = THREE.MathUtils.damp(this.fireKick, 0, 14, dt);

    _proj.set(
      this.playerX - 0.08 * HERO_SCALE,
      this.playerY + 3.22 * HERO_SCALE + 0.16,
      PLAYER_Z,
    );
    _proj.project(this.camera);
    const heroScreenX = ((_proj.x + 1) * 0.5) * this.width;
    const heroScreenY = ((-_proj.y + 1) * 0.5) * this.height;
    const heroHpOpacity =
      this.heroHpHighlightTimer > 0
        ? 1
        : this.hp >= this.maxHp
          ? 0.35
          : 0.55;

    this.callbacks.onCrosshairFrame({
      x: this.pointerClientX,
      y: this.pointerClientY,
      locked: this.lockedEnemyId !== null && !this.ended,
      lockedScreenX: this.lockedScreenX,
      lockedScreenY: this.lockedScreenY,
      fireKick: this.fireKick,
      heroScreenX,
      heroScreenY,
      heroHpOpacity,
    });
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.isBoss);
    const isFury = this.furyTimer > 0;
    this.callbacks.onHudUpdate({
      hp: this.hp,
      maxHp: this.maxHp,
      remaining: Math.max(0, BUNKER_TOTAL_ENEMIES - this.killedCount),
      killed: this.killedCount,
      breached: 0,
      total: BUNKER_TOTAL_ENEMIES,
      bossActive: Boolean(boss),
      bossName: this.stage.bossName ?? '九天魔尊',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: this.stageBossHp,
      bossCoreExposed: Boolean(boss && boss.windupTimer > 0),
      furyTimer: this.furyTimer,
      furyDuration: FURY_BUFF_DURATION,
      stonesEarned: this.stonesEarned,
      expEarned: this.expEarned,
      potions: { ...this.potions },
      selectedHealPotion: this.selectedHealPotion,
      qiWidthLevel: isFury ? 5 : this.loadout.qiWidthLevel,
      effectiveAttack: Math.round(this.loadout.attack * (isFury ? 2 : 1)),
      combo: this.combo,
      critChance: computeComboCritChance(this.combo),
      autoFiring: this.autoFiring,
    });
  }

  private emitBunkerMeta(): void {
    if (!this.options.onBunkerMeta) return;
    const coversAlive = this.covers.filter((c) => !c.destroyed).length;
    const destroyedCount = this.covers.length - coversAlive;
    this.options.onBunkerMeta({
      waveCurrent: this.wavesSpawned,
      waveTotal: BUNKER_TOTAL_WAVES,
      nextWaveSec:
        this.spawnedCount < this.normalTotal
          ? Math.max(0, Math.ceil(this.nextWaveTimer))
          : 0,
      coversAlive,
      coversTotal: this.covers.length,
      enemyHp: this.stageEnemyHp,
      enemyAtk: this.stageEnemyAtk,
      coverHp: this.stageCoverHp,
      coverMode: this.coverMode,
      coverHits: this.stageCoverHits,
      breakVulnTimer: this.breakVulnTimer,
      thunderTalismans: this.thunderTalismans,
      thunderMax: BUNKER_THUNDER_MAX,
      tripleShotTimer: this.tripleShotTimer,
      rollCooldown: this.rollCooldownTimer,
      rollMaxCooldown: BUNKER_ROLL_COOLDOWN_SEC,
      demolitionRatio:
        this.covers.length > 0 ? destroyedCount / this.covers.length : 0,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.handleResizeBound);
    window.removeEventListener('keydown', this.handleKeyDownBound);
    window.removeEventListener('keyup', this.handleKeyUpBound);
    window.removeEventListener('mousemove', this.handleMouseMoveBound);
    window.removeEventListener('mouseup', this.handleMouseUpBound);
    window.removeEventListener('blur', this.handleBlurBound);
    this.renderer.domElement.removeEventListener(
      'mousedown',
      this.handleMouseDownBound,
    );
    this.renderer.domElement.removeEventListener(
      'contextmenu',
      this.handleContextMenuBound,
    );
    this.renderer.domElement.removeEventListener(
      'webglcontextlost',
      this.handleContextLostBound,
    );

    for (const c of this.covers) {
      if (!c.removed) {
        disposeCoverBundle(c.bundle);
      }
    }
    this.covers = [];
    this.coverById.clear();

    for (const e of this.enemies) {
      e.bundle.flashMaterials.forEach((m) => m.dispose());
    }
    this.enemies = [];

    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      this.disposeEnemyProjectileAt(i);
    }
    for (let i = this.pickups.length - 1; i >= 0; i--) {
      this.disposePickupAt(i);
    }
    for (const a of this.rollAfterimages) {
      a.mat.dispose();
    }
    this.rollAfterimages = [];
    for (const b of this.lightningBolts) {
      b.mesh.geometry.dispose();
      b.mat.dispose();
    }
    this.lightningBolts = [];

    for (const r of this.shockRings) {
      (r.mesh.material as THREE.Material).dispose();
    }
    this.shockRings = [];

    for (const d of this.dustClouds) {
      this.scene.remove(d.sprite);
      d.mat.dispose();
    }
    this.dustClouds = [];

    this.particleGeo.dispose();
    this.plankGeo.dispose();
    this.puffGeo.dispose();
    this.ringGeo.dispose();
    this.afterimageGeo.dispose();
    Object.values(this.particleMats).forEach((m) => m.dispose());

    this.swordsman.disposeTextures();
    this.textures.dispose();
    this.galleryTex.dispose();
    this.envTex?.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
