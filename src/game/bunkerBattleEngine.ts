import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { StageConfig } from '../data/stages';
import {
  BOSS_CORE_DAMAGE_MULT,
  BOSS_CORE_WINDUP_SEC,
  BUNKER_BREAK_VULN_MULT,
  BUNKER_BREAK_VULN_SEC,
  BUNKER_COVER_DEFAULT_HITS,
  BUNKER_TOTAL_ENEMIES,
  BUNKER_TOTAL_WAVES,
  BUNKER_WAVE_INTERVAL,
  BUNKER_WAVE_SIZE,
  CRIT_DAMAGE_MULT,
  FURY_BUFF_DURATION,
  JUMP_APEX_DURATION,
  JUMP_APEX_VEL_THRESHOLD,
  JUMP_BUFFER_SEC,
  JUMP_GRAVITY,
  JUMP_VEL_Y,
  QI_WIDTH_SPECS,
  clampBunkerCoverHits,
  computeComboCritChance,
  computeReducedDamage,
  getBunkerBossAttack,
  getBunkerBossHp,
  getBunkerCoverHp,
  getBunkerEnemyAttack,
  getBunkerEnemyHp,
  getEnemyOrbColor,
  getPotionDef,
  getSwordQiColorDef,
  rollEnemyExp,
  rollEnemyStoneDrop,
  type BattleRuntimeSettings,
  type BunkerCoverMode,
  type HealPotionId,
  type PotionId,
  type SwordQiColorDef,
} from '../data/rpg';
import { createBattleTextures, type BattleTextureSet } from './textures';
import {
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

const BUNKER_PLAYER_HALF_X = 9.2;
/**
 * Low, behind-the-back static arcade gallery camera (Cabal / Blood Bros framing):
 * hero stands right at bottom foreground facing the towering 2-story destructible
 * tavern/shrine/palace facade, foreground wine barrels, and sunlit right street alley.
 */
const STATIC_CAM_POS = new THREE.Vector3(0, 3.65, 17.5);
const STATIC_CAM_LOOK = new THREE.Vector3(0, 3.15, -7.8);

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
  breakVulnTimer: number; // >0 when all 9 covers are destroyed (+20% dmg taken)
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
  damageTier: 0 | 1 | 2 | 3; // 0: intact, 1: <=75%, 2: <=50%, 3: <=25%/last hit
  destroyed: boolean;
  collapsing: boolean;
  collapseTimer: number;
  pendingCollapseDelay: number; // delayed chain-collapse when 1F supports are blasted out
  flashTimer: number;
  hitShakeTimer: number;
  hpBarBoostTimer: number;
  bundle: CoverMeshBundle;
  slots: Array<number | null>;
}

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
  age: number;
  phase: number;
  flashTimer: number;
  enterSpeed: number;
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

// Pre-allocated scratch vectors for zero-GC render loop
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
 * Independent 3D engine for 「秘境伏魔（靜止戰場・掩體破陣模式）」:
 * Classic Cabal / Blood Bros arcade gallery shooter in ancient Chinese ink-wash style!
 * - Low static behind-the-back camera framing foreground hero, destructible barrels & 2-story building
 * - Demons pop out of 1F/2F windows, doorways, balcony signboards, roof ridges, behind barrels & alleys
 * - Every barrel, crate, wall section, upper floor, roof & side house can be chipped apart & collapsed
 * Leaves original Tower mode (`BattleEngine`) 100% untouched.
 */
export class BunkerBattleEngine {
  private container: HTMLElement;
  private stage: StageConfig;
  private loadout: BattlePlayerLoadout;
  private callbacks: BattleEngineCallbacks;
  private options: BunkerBattleOptions;

  // Dynamic unarmored baseline scaling computed at battle start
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

  // Shared lightweight particle geometries & materials
  private particleGeo = new THREE.DodecahedronGeometry(0.18, 0);
  private plankGeo = new THREE.BoxGeometry(0.42, 0.12, 0.18);
  private puffGeo = new THREE.SphereGeometry(0.36, 7, 6);
  private ringGeo = new THREE.RingGeometry(0.34, 0.56, 24);
  private particleMats: Record<ParticleKind, THREE.MeshBasicMaterial>;

  // Runtime player settings (updatable live via ESC Settings modal)
  private screenShake = true;
  private autoFireToggle = false;
  private swordQiColor: SwordQiColorDef = getSwordQiColorDef('cyan_gold');

  // Gameplay state
  private disposed = false;
  private paused = false;
  private ended = false;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;

  private playerX = 0;
  private playerVelX = 0;
  private airborneVelX = 0;
  private playerY = 0;
  private playerVelY = 0;
  private apexHangTimer = 0;
  private jumpBufferTimer = 0;
  private moveLeft = false;
  private moveRight = false;
  private touchLeft = false;
  private touchRight = false;

  private pointerClientX = 0;
  private pointerClientY = 0;
  private isFiring = false;
  private autoFiring = false;
  private mouseDownAt = 0;
  private suppressHoldUntilUp = false;
  private fireTimer = 0;
  private slashIndex = 0;
  private swordRecoil = 0;
  private fireKick = 0;
  private shakeIntensity = 0;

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

  // 30-enemy 6-wave spawning state (5 at t=0s, then 5 every 5.0s)
  private readonly normalTotal: number;
  private wavesSpawned = 0;
  private nextWaveTimer = 0;
  private spawnedCount = 0;
  private killedCount = 0;
  private nextEnemyId = 1;
  private bossSpawned = false;
  private bossDelayTimer = 0.85;

  private covers: ActiveCover[] = [];
  private enemies: ActiveBunkerEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private enemyProjectiles: ActiveEnemyProjectile[] = [];
  private spiritStones: ActiveSpiritStone[] = [];
  private particles: ActiveParticle[] = [];
  private shockRings: ActiveShockRing[] = [];

  private width = 1;
  private height = 1;

  // Bound event listeners
  private handleResizeBound: () => void;
  private handleKeyDownBound: (e: KeyboardEvent) => void;
  private handleKeyUpBound: (e: KeyboardEvent) => void;
  private handleMouseMoveBound: (e: MouseEvent) => void;
  private handleMouseDownBound: (e: MouseEvent) => void;
  private handleMouseUpBound: () => void;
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

    // Strict dynamic unarmored formulas at battle launch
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

    // 1. WebGLRenderer (alpha: true so the crisp per-stage hand-painted ink-wash backdrop shines behind!)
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
    this.renderer.setSize(this.width, this.height, false);
    this.container.appendChild(this.renderer.domElement);

    // 2. Transparent Scene (no opaque background/fog wash over the stage painting) & RoomEnvironment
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

    // 3. Static low eye-level behind-the-back arcade gallery camera
    const aspect = this.width / this.height;
    this.camera = new THREE.PerspectiveCamera(
      this.computeStaticFov(aspect),
      aspect,
      0.2,
      240,
    );
    this.camera.position.copy(STATIC_CAM_POS);
    this.camera.lookAt(STATIC_CAM_LOOK);

    // 4. Warm/cool 3-point outdoor lighting rig
    const hemi = new THREE.HemisphereLight(
      stage.ambientSky,
      stage.ambientGround,
      stage.isDarkSky ? 1.25 : 1.42,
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

    // 5. Procedural textures, gallery street arena, 9 destructible structures & hero swordsman
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createBattleTextures(stage, maxAniso);
    this.galleryTex = createBunkerGalleryTextures(stage, maxAniso);
    this.worldHandles = buildBunkerArena(
      this.scene,
      stage,
      this.textures,
      this.galleryTex,
    );
    this.initCovers();

    if (loadout.runtimeSettings) {
      this.screenShake = loadout.runtimeSettings.screenShake;
      this.autoFireToggle = loadout.runtimeSettings.autoFireToggle;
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

    // 6. Bind input & context loss handlers
    this.handleResizeBound = this.onResize.bind(this);
    this.handleKeyDownBound = this.onKeyDown.bind(this);
    this.handleKeyUpBound = this.onKeyUp.bind(this);
    this.handleMouseMoveBound = this.onMouseMove.bind(this);
    this.handleMouseDownBound = this.onMouseDown.bind(this);
    this.handleMouseUpBound = this.onMouseUp.bind(this);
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
      'webglcontextlost',
      this.handleContextLostBound,
    );

    // Spawn Wave 1 immediately (5 demons fanned across windows, doorway, balcony, barrel & alley!)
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

  private initCovers(): void {
    const specs = buildDestructibleLayout(this.stage);
    const barSegments = this.coverMode === 'hits' ? this.stageCoverHits : 4;
    this.covers = specs.map((spec) => {
      const bundle = createDestructibleMesh(
        this.stage,
        spec,
        this.textures,
        this.galleryTex,
        barSegments,
      );
      bundle.group.position.set(spec.x, spec.y, spec.z);
      bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
      this.scene.add(bundle.group);
      return {
        id: spec.id,
        spec,
        hp: this.stageCoverHp,
        maxHp: this.stageCoverHp,
        damageTier: 0,
        destroyed: false,
        collapsing: false,
        collapseTimer: 0,
        pendingCollapseDelay: -1,
        flashTimer: 0,
        hitShakeTimer: 0,
        hpBarBoostTimer: 0,
        bundle,
        slots: new Array<number | null>(spec.spots.length).fill(null),
      };
    });
  }

  public setPaused(paused: boolean): void {
    if (this.paused === paused) return;
    this.paused = paused;
    if (paused) {
      this.moveLeft = false;
      this.moveRight = false;
      this.touchLeft = false;
      this.touchRight = false;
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
    }
    const prevAuto = this.autoFireToggle;
    this.autoFireToggle = settings.autoFireToggle;
    if (prevAuto && !this.autoFireToggle && this.autoFiring) {
      this.autoFiring = false;
      this.emitHud();
    }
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
    if (this.ended || this.paused) return;
    this.jumpBufferTimer = JUMP_BUFFER_SEC;
  }

  public setTouchMove(dir: 'left' | 'right', active: boolean): void {
    if (dir === 'left') this.touchLeft = active;
    else this.touchRight = active;
  }

  public setTouchAimAndFire(clientX: number, clientY: number, firing: boolean): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerClientX = clientX - rect.left;
    this.pointerClientY = clientY - rect.top;
    this.isFiring = firing;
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
    this.hp = Math.min(this.maxHp, this.hp + Math.max(1, Math.round(this.maxHp * ratio)));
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
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      this.moveLeft = true;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      this.moveRight = true;
    } else if (e.code === 'Space') {
      e.preventDefault();
      if (!e.repeat) {
        this.triggerJump();
      }
    } else if (!e.repeat && (e.code === 'KeyQ' || e.code === 'Digit1')) {
      this.useHealPotion();
    } else if (!e.repeat && (e.code === 'KeyE' || e.code === 'Digit2')) {
      this.useFuryPotion();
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
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerClientX = e.clientX - rect.left;
    this.pointerClientY = e.clientY - rect.top;
  }

  private onMouseDown(e: MouseEvent): void {
    if (e.button !== 0 || this.ended || this.paused) return;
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
        if (this.furyTimer > 0) {
          this.furyTimer = Math.max(0, this.furyTimer - dt);
          this.furyHudAccum += dt;
          if (this.furyTimer === 0 || this.furyHudAccum >= 0.16) {
            this.furyHudAccum = 0;
            this.emitHud();
          }
        }
        if (this.breakVulnTimer > 0) {
          this.breakVulnTimer = Math.max(0, this.breakVulnTimer - dt);
          this.breakVulnHudAccum += dt;
          if (this.breakVulnTimer === 0 || this.breakVulnHudAccum >= 0.12) {
            this.breakVulnHudAccum = 0;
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
      } else {
        this.updatePlayerIdleVisuals(dt);
        this.updateCovers(dt);
      }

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

  private updatePlayer(dt: number): void {
    // Ground-only aerial jump with 0.1s pre-input buffer & 0.12s apex half-gravity hang-time.
    // Horizontal velocity is locked at takeoff (parabolic inertia); left/right inputs are ignored while airborne.
    const wasGrounded = this.playerY === 0 && this.playerVelY === 0;

    if (this.jumpBufferTimer > 0) {
      this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - dt);
    }

    if (wasGrounded) {
      const input =
        (this.moveRight || this.touchRight ? 1 : 0) -
        (this.moveLeft || this.touchLeft ? 1 : 0);
      const maxSpeed = 12.6;
      const targetVel = input * maxSpeed;
      this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVel, 12.5, dt);
      if (input === 0 && Math.abs(this.playerVelX) < 0.12) {
        this.playerVelX = 0;
      }

      if (this.jumpBufferTimer > 0) {
        this.jumpBufferTimer = 0;
        this.playerY = 0;
        this.playerVelY = JUMP_VEL_Y;
        this.apexHangTimer = 0;
        this.airborneVelX = this.playerVelX;
        soundEngine.playJump();
        _v1.set(this.playerX, 0.08, PLAYER_Z);
        this.spawnGroundWindRing(_v1, 3.2, 0xa8f0f6);
      }
    }

    if (this.playerY > 0 || this.playerVelY > 0) {
      // Strictly follow locked takeoff inertia; ignore A/D, Arrow, and touch strafe controls in midair
      this.playerVelX = this.airborneVelX;
      this.playerX = THREE.MathUtils.clamp(
        this.playerX + this.airborneVelX * dt,
        -BUNKER_PLAYER_HALF_X,
        BUNKER_PLAYER_HALF_X,
      );
      if (
        (this.playerX <= -BUNKER_PLAYER_HALF_X && this.airborneVelX < 0) ||
        (this.playerX >= BUNKER_PLAYER_HALF_X && this.airborneVelX > 0)
      ) {
        this.airborneVelX = 0;
        this.playerVelX = 0;
      }

      let g = JUMP_GRAVITY;
      if (
        Math.abs(this.playerVelY) < JUMP_APEX_VEL_THRESHOLD &&
        this.apexHangTimer < JUMP_APEX_DURATION
      ) {
        g = JUMP_GRAVITY * 0.5;
        this.apexHangTimer += dt;
      }
      this.playerVelY -= g * dt;
      this.playerY += this.playerVelY * dt;
      if (this.playerY <= 0) {
        this.playerY = 0;
        this.playerVelY = 0;
        this.apexHangTimer = 0;
        this.airborneVelX = 0;
      }
    } else {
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

    this.swordsman.root.position.set(this.playerX, this.playerY, PLAYER_Z);

    // Keep ground shadow glued on y = 0.03 and shrink/soften naturally with jump height
    this.swordsman.shadow.position.y = (0.03 - this.playerY) / HERO_SCALE;
    const shadowScale = Math.max(0.58, 1 - this.playerY * 0.22);
    this.swordsman.shadow.scale.setScalar(shadowScale);
    this.swordsman.shadowMat.opacity = Math.max(0.24, 0.56 - this.playerY * 0.16);

    const lean = -this.playerVelX * 0.02;
    this.swordsman.body.rotation.z = THREE.MathUtils.damp(
      this.swordsman.body.rotation.z,
      lean,
      10,
      dt,
    );
    this.swordsman.body.position.y =
      this.playerY > 0.01
        ? 0
        : Math.abs(this.playerVelX) * 0.011 * Math.abs(Math.sin(this.elapsed * 13));

    this.updatePlayerIdleVisuals(dt);
  }

  private updatePlayerIdleVisuals(dt: number): void {
    const t = this.elapsed;
    const moveFactor = this.playerVelX * 0.03;
    const wind = Math.sin(t * 3.1) * 0.065;

    this.swordsman.robeLeft.rotation.z =
      wind * 1.15 + moveFactor * 0.85 + Math.sin(t * 4.4) * 0.03;
    this.swordsman.robeRight.rotation.z =
      -wind * 0.95 + moveFactor * 0.75 + Math.cos(t * 3.9) * 0.025;
    this.swordsman.ponytail.rotation.z =
      Math.sin(t * 3.8) * 0.11 + moveFactor * 1.15;

    this.swordRecoil = THREE.MathUtils.damp(this.swordRecoil, 0, 14, dt);
    const leanOffset = this.swordsman.body.rotation.z;
    const handX = 0.92 - leanOffset * 0.25;
    const handY =
      1.58 +
      this.swordsman.body.position.y +
      Math.sin(t * 2.6) * 0.025;
    const handZ = -0.06 - this.swordRecoil * 0.28;

    this.swordsman.swordPivot.position.set(handX, handY, handZ);
    this.swordsman.swordPivot.lookAt(this.aimPoint);
    this.swordsman.swordAura.rotation.z += dt * (this.furyTimer > 0 ? 7.5 : 3.2);
    if (this.swordsman.taijiRibbon.visible) {
      this.swordsman.taijiRibbon.rotation.z += dt * 3.8;
    }

    if (this.swordsman.backHaloOuter) {
      this.swordsman.backHaloOuter.rotation.z += dt * (this.furyTimer > 0 ? 1.65 : 0.52);
    }
    if (this.swordsman.backHaloInner) {
      this.swordsman.backHaloInner.rotation.z -= dt * (this.furyTimer > 0 ? 2.25 : 0.78);
    }

    const furyBoost = this.furyTimer > 0 ? 0.35 + Math.sin(t * 14) * 0.1 : 0;
    const starScale =
      0.72 + Math.sin(t * 4.5) * 0.06 + this.swordRecoil * 0.95 + furyBoost;
    this.swordsman.hiltStar.position.set(handX + 0.04, handY, handZ + 0.14);
    this.swordsman.hiltStar.scale.setScalar(starScale);
    this.swordsman.hiltStar.rotation.z = t * 0.45 + this.swordRecoil * 0.6;
    this.swordsman.hiltStarMat.opacity = Math.min(
      1,
      0.58 + this.swordRecoil * 0.42 + (this.furyTimer > 0 ? 0.25 : 0),
    );
  }

  private getEnemyCenterY(e: ActiveBunkerEnemy): number {
    return e.y + e.bundle.body.position.y + e.bundle.centerHeight * e.baseScale;
  }

  private isEnemyInsideOpening(e: ActiveBunkerEnemy, c: ActiveCover): boolean {
    if (e.state === 'hiding' || c.spec.openings.length === 0) return false;
    const ey = this.getEnemyCenterY(e);
    for (const op of c.spec.openings) {
      if (
        e.x >= op.minX - 0.35 &&
        e.x <= op.maxX + 0.35 &&
        ey >= op.minY - 0.2 &&
        ey <= op.maxY + 0.55
      ) {
        return true;
      }
    }
    return false;
  }

  private isConcealedInsideStructure(e: ActiveBunkerEnemy): boolean {
    if (e.state !== 'hiding' || !e.spot || e.coverId === null) return false;
    const c = this.covers[e.coverId];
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

    // 1. Check nearest intact destructible prop / building section along the ray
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

    // 2. Magnetic lock-on to visible enemies (prioritizing enemies peeking from windows/barrels!)
    let bestEnemy: ActiveBunkerEnemy | null = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      if (this.isConcealedInsideStructure(e)) continue;
      const ey = this.getEnemyCenterY(e);
      _v4.set(e.x, ey, e.z);
      _v2.subVectors(_v4, ray.origin);
      const along = _v2.dot(ray.direction);
      if (along <= 1.0) continue;

      // Skip enemies strictly shielded behind an intact foreground prop/wall
      // High-ground jump advantage: leaping above low barrels/fences lets hero snipe enemies behind them!
      if (aimedCover && nearestCoverDist + 0.6 < along) {
        const inWindow =
          aimedCover.id === e.coverId && this.isEnemyInsideOpening(e, aimedCover);
        const peekingOverOwn =
          aimedCover.id === e.coverId &&
          (e.state === 'peek_out' || e.state === 'peek_return');
        const shootingOverLowCover =
          this.playerY > 0.55 &&
          aimedCover.spec.y <= 0.1 &&
          aimedCover.spec.height <= 2.65;
        if (!inWindow && !peekingOverOwn && !shootingOverLowCover) {
          continue;
        }
      }

      ray.closestPointToPoint(_v4, _closest);
      const perpDist = _closest.distanceTo(_v4);
      const magnetRadius = e.isBoss
        ? 2.4
        : e.state === 'hiding'
          ? 0.48
          : Math.max(e.bundle.hitRadius * e.baseScale * 0.92, 0.98);

      if (perpDist <= magnetRadius) {
        const score = perpDist + along * 0.01;
        if (score < bestScore) {
          bestScore = score;
          bestEnemy = e;
        }
      }
    }

    if (bestEnemy) {
      const ey = this.getEnemyCenterY(bestEnemy);
      this.aimPoint.set(bestEnemy.x, ey, bestEnemy.z);
      this.lockedEnemyId = bestEnemy.id;

      _v1.copy(this.aimPoint).project(this.camera);
      this.lockedScreenX = ((_v1.x + 1) * 0.5) * this.width;
      this.lockedScreenY = ((-_v1.y + 1) * 0.5) * this.height;
    } else if (aimedCover) {
      // Aim directly onto the struck facade / barrel surface
      this.lockedEnemyId = null;
      _v1.copy(ray.origin).addScaledVector(ray.direction, nearestCoverDist);
      this.aimPoint.set(_v1.x, Math.max(0.5, _v1.y), _v1.z);
    } else {
      this.lockedEnemyId = null;
      // Intersect ray with gallery facade plane z = -5.5 for snappy sky/alley aiming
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

  private fireSwordQi(): void {
    this.fireTimer = FIRE_COOLDOWN;
    this.swordRecoil = 1.0;
    this.fireKick = 1.0;
    this.slashIndex += 1;

    const origin = new THREE.Vector3();
    this.swordsman.swordPivot.getWorldPosition(origin);
    _v1.subVectors(this.aimPoint, origin).normalize();
    origin.addScaledVector(_v1, 1.05 * HERO_SCALE);

    const isFury = this.furyTimer > 0;
    const activeWidth: 1 | 2 | 3 | 4 | 5 = isFury ? 5 : this.loadout.qiWidthLevel;
    const spec = QI_WIDTH_SPECS[activeWidth];
    const effectiveDamage = Math.max(
      1,
      Math.round(this.loadout.attack * (isFury ? 2 : 1)),
    );
    const wDef = this.loadout.weapon;
    const isDualGlow = Boolean(wDef.isTaiji || isFury);

    const mesh = createCrescentSwordQi(
      activeWidth,
      this.swordQiColor.coreColor,
      this.swordQiColor.edgeColor,
      isDualGlow,
    );
    mesh.position.copy(origin);
    mesh.lookAt(this.aimPoint);
    const tiltAngles =
      activeWidth >= 4
        ? [0.05, -0.05, 0.02, -0.07, 0.07]
        : [0.2, -0.22, 0.04, -0.3, 0.28];
    mesh.rotateZ(tiltAngles[this.slashIndex % tiltAngles.length]);
    this.scene.add(mesh);

    const speed = 68;
    const vel = _v1.clone().multiplyScalar(speed);
    const maxSweepHits =
      activeWidth >= 5 ? 4 : activeWidth === 4 ? 3 : activeWidth === 3 ? 2 : 1;

    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      prevPos: origin.clone(),
      vel,
      age: 0,
      targetId: this.lockedEnemyId,
      damage: effectiveDamage,
      isFury,
      extraHitRadius: spec.extraHitRadius,
      canSweepMultiple: spec.canSweepMultiple,
      maxSweepHits,
      hitEnemyIds: new Set<number>(),
      hitCoverIds: new Set<number>(),
      postHitTimer: 0,
    });

    // Clean sword-qi launch (no blue bubble particles)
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

    // Stage 9 final 30th enemy: Boss「九天魔尊」descends after all 29 demons fall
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

    // On opening wave, spread the first 5 demons across elevated structures + left/right covers
    const openingPreferred: number[] = [];
    if (isOpeningWave) {
      const buildingIds = this.covers
        .filter((c) => c.spec.category === 'building')
        .map((c) => c.id);
      const tallIds = this.covers
        .filter((c) => c.spec.category === 'prop' && c.spec.height >= 2.8)
        .map((c) => c.id);
      const lowIds = this.covers
        .filter((c) => c.spec.category === 'prop' && c.spec.height < 2.8)
        .map((c) => c.id);
      for (const id of [...buildingIds.slice(0, 2), ...tallIds.slice(0, 2), ...lowIds]) {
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
  ): { coverId: number; slotIndex: number; spot: AmbushSpotSpec } | null {
    if (preferredCoverId !== undefined) {
      const pref = this.covers[preferredCoverId];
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

    const candidates: Array<{ cover: ActiveCover; occupied: number; freeIdx: number }> = [];
    for (const c of this.covers) {
      if (c.destroyed) continue;
      let occupied = 0;
      let freeIdx = -1;
      for (let s = 0; s < c.slots.length; s++) {
        if (c.slots[s] !== null) occupied += 1;
        else if (freeIdx === -1) freeIdx = s;
      }
      if (freeIdx !== -1) {
        candidates.push({ cover: c, occupied, freeIdx });
      }
    }
    if (candidates.length === 0) return null;

    const minOcc = Math.min(...candidates.map((c) => c.occupied));
    const tied = candidates.filter((c) => c.occupied === minOcc);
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
    const cover = this.covers[e.coverId];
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

    const assignment = this.assignCoverSpot(id, preferredCoverId);
    const spotBehavior = assignment?.spot.behavior;
    const isWinged =
      spotBehavior === 'roof_ridge'
        ? Math.random() < 0.72
        : spotBehavior === 'window_1f' || spotBehavior === 'window_2f'
          ? false
          : Math.random() < 0.25;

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
        // Appear straight inside the dark building interior so they pop out of windows/doors!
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
        // Sprint in from far-right open road or down the receding alley!
        const fromRight = Math.random() < 0.55;
        spawnX = fromRight ? 17.5 : 8.5 + Math.random() * 3.5;
        spawnY = 0;
        spawnZ = fromRight ? sp.hideZ + (Math.random() - 0.5) * 2.5 : -20;
        startState = 'entering';
      } else {
        // Foreground barrels / crates: dash in quickly from nearest side margin or doorway!
        const fromLeft = sp.hideX < 0;
        spawnX = fromLeft ? -16.8 : 16.8;
        spawnY = isWinged ? 7.5 : 0;
        spawnZ = sp.hideZ + (Math.random() - 0.5) * 1.8;
        startState = 'entering';
      }
    } else {
      // All structures already demolished — rush in from left / right / top sky!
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

    // Opening wave peeks out almost immediately so the gallery bursts alive right away!
    const initPeekDelay = isOpeningWave
      ? 0.25 + (variantIndex % 5) * 0.28
      : 0.75 + Math.random() * 1.45;

    this.enemies.push({
      id,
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
      exposedAttackTimer: 1.5 + Math.random() * 1.6,
      age: Math.random() * 2,
      phase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      enterSpeed: 9.8 + Math.random() * 3.4,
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
      age: 0,
      phase: 0,
      flashTimer: 0,
      enterSpeed: 6,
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
      // Handle delayed structural chain-collapse (when supporting 1F walls were blasted away!)
      if (!c.destroyed && c.pendingCollapseDelay >= 0) {
        c.pendingCollapseDelay -= dt;
        if (c.pendingCollapseDelay <= 0) {
          c.pendingCollapseDelay = -1;
          c.hp = 0;
          _v1.set(c.spec.x, c.spec.y + c.spec.height * 0.45, c.spec.z + 0.6);
          this.triggerCoverCollapse(c, _v1.clone(), true);
          continue;
        }
      }

      // Animate active collapsing structure sinking & tilting into smoke/rubble
      if (c.collapsing) {
        c.collapseTimer -= dt;
        const p = 1 - Math.max(0, c.collapseTimer / 0.44);
        c.bundle.body.position.y = -p * (c.spec.height * 0.72);
        c.bundle.body.rotation.z = (c.id % 2 === 0 ? 1 : -1) * p * 0.16;
        c.bundle.body.scale.y = Math.max(0.12, 1 - p * 0.84);
        c.bundle.body.position.x = Math.sin(t * 62 + c.id) * 0.14 * (1 - p);
        if (c.collapseTimer <= 0) {
          c.collapsing = false;
          c.bundle.body.visible = false;
          c.bundle.rubbleGroup.visible = true;
        }
        continue;
      }

      if (c.destroyed) continue;

      // Subtle breeze sway on hanging calligraphy signboards & lanterns
      for (const sp of c.bundle.swayParts) {
        sp.obj.rotation.z = Math.sin(t * 2.1 + sp.phase) * sp.amp;
      }

      const ratio = c.hp / Math.max(1, c.maxHp);
      const isCritical =
        ratio <= 0.25 ||
        (this.coverMode === 'hits' && c.maxHp >= 3 && c.hp === 1);

      // Update progressive ink cracks & burn decals
      c.bundle.crackStage1.visible = ratio <= 0.75 || isCritical;
      c.bundle.crackStage2.visible = ratio <= 0.5 || isCritical;
      c.bundle.crackStage3.visible = isCritical;

      // Subtle structural tilt & continuous micro-tremor when critically damaged
      let sx = 0;
      let sy = 0;
      let sz = 0;
      let tilt = 0;
      if (isCritical) {
        tilt = (c.id % 2 === 0 ? 1 : -1) * 0.025;
        sy = -0.06;
      } else if (ratio <= 0.5) {
        sy = -0.02;
      }

      if (c.hitShakeTimer > 0) {
        c.hitShakeTimer = Math.max(0, c.hitShakeTimer - dt);
        const amp = (c.hitShakeTimer / 0.14) * 0.18;
        sx += (Math.random() - 0.5) * amp;
        sz += (Math.random() - 0.5) * amp;
      } else if (isCritical) {
        sx += Math.sin(t * 48 + c.id * 1.7) * 0.048;
      }
      c.bundle.body.position.set(sx, sy, sz);
      c.bundle.body.rotation.z = tilt;

      // Hit flash
      if (c.flashTimer > 0) {
        c.flashTimer = Math.max(0, c.flashTimer - dt);
        const f = c.flashTimer / 0.11;
        for (const mat of c.bundle.flashMaterials) {
          mat.emissive.setHex(0xffe0a8);
          mat.emissiveIntensity = f * 0.72;
        }
      } else {
        for (const mat of c.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      // Gently boost durability bar contrast when damaged or freshly hit
      if (c.hpBarBoostTimer > 0) {
        c.hpBarBoostTimer = Math.max(0, c.hpBarBoostTimer - dt);
      }
      const barAlpha = c.hp < c.maxHp || c.hpBarBoostTimer > 0 ? 0.96 : 0.44;
      (c.bundle.hpBarBg.material as THREE.MeshBasicMaterial).opacity = barAlpha * 0.9;
      (c.bundle.hpBarFill.material as THREE.MeshBasicMaterial).opacity = barAlpha;
      c.bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    }
  }

  private damageCover(cover: ActiveCover, hitPos: THREE.Vector3, damage: number): void {
    if (cover.destroyed) return;
    const loss = this.coverMode === 'hits' ? 1 : damage;
    cover.hp = Math.max(0, cover.hp - loss);
    cover.flashTimer = 0.11;
    cover.hitShakeTimer = 0.14;
    cover.hpBarBoostTimer = 2.6;

    // Floating red feedback
    _v2.set(
      hitPos.x,
      Math.max(hitPos.y + 0.45, cover.spec.y + cover.spec.height * 0.52),
      hitPos.z + 0.3,
    );
    const label =
      this.coverMode === 'hits'
        ? cover.hp <= 0
          ? '崩碎！'
          : `-1 (${cover.hp}/${cover.maxHp})`
        : `-${damage}`;
    this.emitFloatingTextAtWorld(_v2, label, 'dmg');

    // Update stone-gray / dark-gold durability bar
    const ratio = Math.max(0, Math.min(1, cover.hp / Math.max(1, cover.maxHp)));
    const fullW = cover.bundle.hpBarInnerWidth;
    cover.bundle.hpBarFill.visible = ratio > 0;
    cover.bundle.hpBarFill.scale.x = Math.max(0.0001, ratio);
    cover.bundle.hpBarFill.position.x = -(1 - ratio) * fullW * 0.5;

    // Progressive chip-off milestones (pieces fly off at <=75%, <=50%, <=25%!)
    const nextTier: 0 | 1 | 2 | 3 =
      ratio <= 0.25 || (this.coverMode === 'hits' && cover.maxHp >= 3 && cover.hp === 1)
        ? 3
        : ratio <= 0.5
          ? 2
          : ratio <= 0.75
            ? 1
            : 0;

    const debris = cover.spec.debrisStyle;
    if (nextTier > cover.damageTier && cover.hp > 0) {
      if (nextTier >= 1 && cover.bundle.chipStage1.visible) {
        cover.bundle.chipStage1.visible = false;
        this.spawnBurst(hitPos, 7, debris, 6.8, true);
      }
      if (nextTier >= 2 && cover.bundle.chipStage2.visible) {
        cover.bundle.chipStage2.visible = false;
        this.spawnBurst(hitPos, 9, debris, 7.6, true);
        this.spawnBurst(hitPos, 4, 'smoke', 3.4);
      }
      if (nextTier >= 3 && cover.bundle.chipStage3.visible) {
        cover.bundle.chipStage3.visible = false;
        this.spawnBurst(hitPos, 10, debris, 8.2, true);
        this.spawnBurst(hitPos, 5, 'flame', 4.6);
      }
      cover.damageTier = nextTier;
    }

    const shattered = cover.hp <= 0;
    if (shattered) {
      this.triggerCoverCollapse(cover, hitPos, false);
    } else {
      soundEngine.playCoverHit(false);
      this.spawnBurst(hitPos, 6, debris, 5.8, debris === 'wood' || debris === 'tile');
      this.spawnBurst(hitPos, 3, 'ink', 4.4);
    }
  }

  private triggerCoverCollapse(
    cover: ActiveCover,
    hitPos: THREE.Vector3,
    isChainCollapse: boolean,
  ): void {
    if (cover.destroyed) return;
    cover.destroyed = true;
    cover.collapsing = true;
    cover.collapseTimer = 0.44;
    cover.bundle.hpBarBg.visible = false;
    cover.bundle.chipStage1.visible = false;
    cover.bundle.chipStage2.visible = false;
    cover.bundle.chipStage3.visible = false;
    cover.slots.fill(null);

    soundEngine.playCoverHit(true);

    // Classic arcade fiery-ink blossom explosion + heavy debris chunks!
    const isBig = cover.spec.category === 'building';
    const debris = cover.spec.debrisStyle;
    const center = new THREE.Vector3(
      cover.spec.x,
      cover.spec.y + cover.spec.height * 0.48,
      cover.spec.z + 0.5,
    );
    this.spawnFireballExplosion(isBig ? center : hitPos, isBig ? 1.25 : 0.85);
    this.spawnBurst(center, isBig ? 22 : 14, debris, isBig ? 10.5 : 8.2, true);
    this.spawnBurst(center, isBig ? 14 : 9, 'ink', 7.8);
    this.spawnShockRing(center, isBig ? 5.8 : 3.6, 0xff8a30);
    this.shakeIntensity = Math.max(this.shakeIntensity, isBig ? 0.44 : 0.24);

    if (isChainCollapse) {
      this.emitFloatingTextAtWorld(center, '樓閣傾塌！', 'fury');
    }

    // Spill & tumble ALL demons hiding/perched at this cover!
    for (const e of this.enemies) {
      if (e.coverId === cover.id) {
        e.coverId = null;
        e.slotIndex = -1;
        e.spot = null;
        e.canHide = false;
        e.windupTimer = 0;
        e.bundle.hpBarBg.visible = true;
        e.homeX = THREE.MathUtils.clamp(e.x + (Math.random() - 0.5) * 2.2, -10.8, 11.2);
        e.homeY = 0;
        e.homeZ = THREE.MathUtils.clamp(
          Math.max(e.z, -5.2) + (Math.random() - 0.5) * 2.0,
          -9.5,
          1.2,
        );

        if (e.y > 0.35) {
          // Dramatic arcade somersault tumble off the collapsed window/balcony/roof!
          e.state = 'falling_stun';
          e.velY = 3.8 + Math.random() * 2.2;
          e.spinZ = (Math.random() < 0.5 ? 1 : -1) * (9.5 + Math.random() * 3.5);
          e.stunTimer = 0.6;
        } else {
          e.state = 'stunned';
          e.stunTimer = 0.6;
        }
        _v3.set(e.x, this.getEnemyCenterY(e) + 0.85, e.z);
        this.emitFloatingTextAtWorld(_v3, '破陣暈眩', 'fury');
      }
    }

    // Check structural support: if BOTH 1F sections fall, chain-collapse 2F & roof!
    for (const other of this.covers) {
      if (
        !other.destroyed &&
        other.pendingCollapseDelay < 0 &&
        other.spec.supportIds &&
        other.spec.supportIds.length > 0
      ) {
        const allSupportsGone = other.spec.supportIds.every(
          (sid) => this.covers[sid]?.destroyed,
        );
        if (allSupportsGone) {
          other.pendingCollapseDelay = 0.22;
        }
      }
    }

    // Trigger「陣破・全敵暴露！」3s +20% vulnerability once all 9 destructibles collapse!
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
    if (this.bossSpawned) return 9;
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
        e.y = THREE.MathUtils.damp(e.y, 0, 2.8, dt);
        e.x = Math.sin(e.age * 0.56) * 6.2;
        e.z = e.homeZ + Math.cos(e.age * 0.38) * 1.4;
        animBob = Math.abs(Math.sin(e.age * 3.6)) * 0.26;

        if (e.y < 0.8) {
          if (e.windupTimer > 0) {
            e.windupTimer -= dt;
            if (e.windupTimer <= 0) {
              e.windupTimer = 0;
              this.fireEnemyProjectile(e);
              e.exposedAttackTimer = 2.0 + Math.random() * 0.55;
            }
          } else {
            e.exposedAttackTimer -= dt;
            if (e.exposedAttackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
              e.windupTimer = BOSS_CORE_WINDUP_SEC;
            }
          }
        }
      } else if (e.state === 'entering') {
        const cover = e.coverId !== null ? this.covers[e.coverId] : null;
        if (e.canHide && (!cover || cover.destroyed)) {
          this.releaseEnemySlot(e);
          const next = this.assignCoverSpot(e.id);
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
          e.peekTimer = 0.45 + Math.random() * 1.1;
        } else {
          e.x += (dx / dist) * step;
          e.y += (dy / dist) * step;
          e.z += (dz / dist) * step;
          animBob = e.isWinged ? Math.sin(e.age * 7) * 0.2 : Math.abs(Math.sin(e.age * 13)) * 0.2;
        }
      } else if (e.state === 'hiding') {
        const cover = e.coverId !== null ? this.covers[e.coverId] : null;
        if (!cover || cover.destroyed || !e.spot) {
          e.state = e.y > 0.35 ? 'falling_stun' : 'stunned';
          e.stunTimer = 0.6;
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
        const speed = e.spot?.behavior === 'doorway_rush' ? 7.2 : 12.5;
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
              e.peekHoldTimer = 0.62; // satisfying readable arcade counter-shot window!
            }
          } else if (close || e.peekElapsed > 0.45) {
            e.windupTimer = 0.28;
          }
        } else {
          e.peekHoldTimer -= dt;
          if (e.peekHoldTimer <= 0) {
            e.state = 'peek_return';
          }
        }
      } else if (e.state === 'peek_return') {
        const cover = e.coverId !== null ? this.covers[e.coverId] : null;
        if (!cover || cover.destroyed) {
          e.state = e.y > 0.35 ? 'falling_stun' : 'exposed';
          e.canHide = false;
        } else {
          e.x = THREE.MathUtils.damp(e.x, e.homeX, 9.5, dt);
          e.y = THREE.MathUtils.damp(e.y, e.homeY, 9.5, dt);
          e.z = THREE.MathUtils.damp(e.z, e.homeZ, 9.5, dt);
          if (Math.hypot(e.x - e.homeX, e.y - e.homeY, e.z - e.homeZ) < 0.36) {
            e.state = 'hiding';
            e.peekTimer = 1.2 + Math.random() * 1.6;
          }
        }
      } else if (e.state === 'falling_stun') {
        // Tumbling flip from shattered 2F window / balcony / roof down to courtyard earth!
        e.velY -= 24.5 * dt;
        e.y += e.velY * dt;
        e.z = THREE.MathUtils.damp(e.z, Math.max(e.z, -2.5), 3.0, dt);
        e.bundle.body.rotation.z += e.spinZ * dt;
        if (e.y <= 0) {
          e.y = 0;
          e.velY = 0;
          e.bundle.body.rotation.z = 0;
          e.state = 'stunned';
          e.stunTimer = 0.6;
          _v1.set(e.x, 0.25, e.z);
          this.spawnBurst(_v1, 7, 'stone', 4.2);
        }
      } else if (e.state === 'stunned') {
        e.stunTimer -= dt;
        e.y = THREE.MathUtils.damp(e.y, 0, 10, dt);
        e.bundle.body.rotation.z = Math.sin(e.age * 34) * 0.24;
        if (e.stunTimer <= 0) {
          e.state = 'exposed';
          e.exposedAttackTimer = 1.4 + Math.random() * 1.6;
        }
      } else {
        // 'exposed': permanently out in the open courtyard/alley (never crosses hero rail!)
        const targetX = THREE.MathUtils.clamp(
          e.homeX + Math.sin(e.age * 1.5 + e.phase) * 2.8,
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
        const flyHover = e.isWinged ? 2.6 + Math.sin(e.age * 2.8 + e.phase) * 0.65 : 0;
        e.y = THREE.MathUtils.damp(e.y, flyHover, 5.2, dt);
        animBob = e.isWinged ? 0 : Math.abs(Math.sin(e.age * 7.4 + e.phase)) * 0.16;

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            if (this.enemyProjectiles.length < maxOrbs) {
              this.fireEnemyProjectile(e);
            }
            e.exposedAttackTimer =
              Math.max(1.85, 3.35 - this.stage.id * 0.14) + Math.random() * 1.5;
          }
        } else {
          e.exposedAttackTimer -= dt;
          if (e.exposedAttackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
            e.windupTimer = 0.28;
          }
        }
      }

      // Apply transform, limb animation & subtle shadow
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
        const swing = Math.sin(e.age * (e.isBoss ? 4.0 : 7.5) + e.phase) * 0.32;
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

      // Soften/hide contact shadow when elevated inside upper building windows
      const isElevated = e.y > 0.35;
      e.bundle.shadow.visible = !hideHpBar && !isElevated;
      if (e.bundle.shadow.visible) {
        const altFactor = THREE.MathUtils.clamp(animBob / 4.0, 0, 1);
        e.bundle.shadow.scale.setScalar(1 - altFactor * 0.35);
        (e.bundle.shadow.material as THREE.MeshBasicMaterial).opacity =
          (e.isBoss ? 0.68 : 0.48) * (1 - altFactor * 0.5);
      }

      // Emissive state: hit flash / stun gold / high-contrast firing windup / all-covers-broken shimmer
      const windupMax = e.isBoss ? BOSS_CORE_WINDUP_SEC : 0.28;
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
        const pulseColor = getEnemyOrbColor(this.stage.id, e.isBoss);
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(pulseColor);
          mat.emissiveIntensity = 0.32 + w * 0.95;
        }
      } else if (this.breakVulnTimer > 0) {
        const vPulse = 0.24 + Math.abs(Math.sin(this.elapsed * 14)) * 0.28;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(0xffae00);
          mat.emissiveIntensity = vPulse;
        }
      } else {
        for (const mat of e.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      // Stage 9 Boss「魔核破綻」glowing chest core during windup charge
      if (e.isBoss && e.bundle.bossCore && e.bundle.bossCoreMat) {
        const exposed = e.windupTimer > 0;
        e.bundle.bossCore.rotation.y += dt * (exposed ? 10 : 2.2);
        e.bundle.bossCore.rotation.x += dt * (exposed ? 6 : 1.0);
        if (exposed) {
          const pulse = 1.48 + Math.sin(this.elapsed * 28) * 0.26;
          e.bundle.bossCore.scale.setScalar(pulse);
          e.bundle.bossCoreMat.color.setHex(0xffe84d);
          if (e.bundle.bossCoreRing && e.bundle.bossCoreRingMat) {
            e.bundle.bossCoreRing.scale.setScalar(1.35 + Math.sin(this.elapsed * 24) * 0.22);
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

      // Always-visible vivid crimson/black enemy HP bar whenever visible!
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
    const orbColor = getEnemyOrbColor(this.stage.id, enemy.isBoss);

    const speed = enemy.isBoss
      ? 15.8
      : Math.min(18.0, 11.4 + this.stage.id * 0.62);
    const targetOffsets = enemy.isBoss ? [-3.4, 0, 3.4] : [0];

    for (const offsetX of targetOffsets) {
      const tx = THREE.MathUtils.clamp(
        this.playerX + offsetX,
        -BUNKER_PLAYER_HALF_X - 1.0,
        BUNKER_PLAYER_HALF_X + 1.0,
      );
      const target = new THREE.Vector3(tx, 1.35 * HERO_SCALE, PLAYER_Z);
      const dir = target.sub(origin).normalize();

      const mesh = createEnemyProjectile(orbColor, enemy.isBoss);
      mesh.position.copy(origin);
      _v3.copy(origin).add(dir);
      mesh.lookAt(_v3);
      this.scene.add(mesh);

      this.enemyProjectiles.push({
        mesh,
        pos: origin.clone(),
        prevPos: origin.clone(),
        vel: dir.multiplyScalar(speed),
        radius: enemy.isBoss ? 0.28 : 0.18,
        attack: enemy.attack,
        age: 0,
        isBoss: enemy.isBoss,
      });
    }

    this.spawnBurst(origin, enemy.isBoss ? 8 : 4, 'boss', 3.4);
    soundEngine.playEnemyShoot(enemy.isBoss);
  }

  private updateEnemyProjectiles(dt: number): void {
    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
      this.swordsman.body.visible = Math.floor(this.playerInvulnTimer * 18) % 2 === 0;
    } else if (!this.swordsman.body.visible) {
      this.swordsman.body.visible = true;
    }

    // Player hitbox rises during Space jump so hero can vault over low incoming orbs!
    const playerCenterY = this.playerY + 1.35 * HERO_SCALE;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.age += dt;
      ep.prevPos.copy(ep.pos);
      ep.pos.addScaledVector(ep.vel, dt);
      ep.mesh.position.copy(ep.pos);
      // Orient +Z along flight vector so the 1.4-unit tapered gradient trail streams backward along -Z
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

      if (ep.age > 5.5 || ep.pos.z > PLAYER_Z + 9) {
        this.disposeEnemyProjectileAt(i);
      }
    }
  }

  private disposeEnemyProjectileAt(index: number): void {
    const ep = this.enemyProjectiles[index];
    this.scene.remove(ep.mesh);
    ep.mesh.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const m = (child as THREE.Mesh).material;
        if (!Array.isArray(m) && !m.userData?.shared) {
          m.dispose();
        }
      }
    });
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

      // Gentle magnetic homing only toward visible locked targets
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

      if (p.hitEnemyIds.size > 0) {
        p.postHitTimer += dt;
      }

      type HitCandidate =
        | { kind: 'cover'; t: number; cover: ActiveCover }
        | { kind: 'enemy'; t: number; enemy: ActiveBunkerEnemy };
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
        const ey = this.getEnemyCenterY(e);
        _v4.set(e.x, ey, e.z);
        const rad = e.bundle.hitRadius * e.baseScale * 0.82 + p.extraHitRadius;
        const info = pointToSegmentInfo(_v4, p.prevPos, p.pos);
        if (info.distSq <= rad * rad) {
          // Slight priority boost so peeking window/balcony demons are cleanly shootable!
          const priorityT =
            e.state === 'peek_out' || e.state === 'peek_return'
              ? Math.max(0, info.t - 0.14)
              : info.t;
          hits.push({ kind: 'enemy', t: priorityT, enemy: e });
        }
      }

      hits.sort((a, b) => a.t - b.t);

      let shouldRemove = false;
      for (const h of hits) {
        if (h.kind === 'cover') {
          if (h.cover.destroyed) continue;
          // If this projectile also hits a peeking enemy framed inside this exact cover's window, hit the enemy instead!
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

          // Aerial jump high-ground shot passing over top quarter of a low barrel/fence
          if (
            this.playerY > 0.55 &&
            h.cover.spec.y <= 0.1 &&
            h.cover.spec.height <= 2.65 &&
            p.targetId !== null &&
            p.prevPos.y > h.cover.spec.y + h.cover.spec.height * 0.72
          ) {
            continue;
          }

          p.hitCoverIds.add(h.cover.id);
          _hitPt.lerpVectors(p.prevPos, p.pos, h.t);
          this.damageCover(h.cover, _hitPt.clone(), p.damage);

          // Wide Lv.3–5 sword qi blades can graze exposed/peeking enemies near the cover edge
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
                  _v4.set(
                    extra.enemy.x,
                    this.getEnemyCenterY(extra.enemy),
                    extra.enemy.z,
                  );
                  this.damageEnemy(idx, _v4.clone(), p.damage, p.isFury);
                }
              }
            }
          }
          shouldRemove = true;
          break;
        } else {
          // If enemy is hiding right behind an intact foreground prop, block narrow ground shots
          // (jumping overhead clears low covers so player can snipe hiding enemies!)
          if (h.enemy.state === 'hiding' && h.enemy.coverId !== null) {
            const c = this.covers[h.enemy.coverId];
            if (c && !c.destroyed) {
              const jumpedOverLow =
                this.playerY > 0.55 && c.spec.y <= 0.1 && c.spec.height <= 2.65;
              if (!jumpedOverLow) {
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
          }

          const idx = this.enemies.findIndex((en) => en.id === h.enemy.id);
          if (idx === -1) continue;
          p.hitEnemyIds.add(h.enemy.id);

          // Check Stage 9 Boss exposed chest core weakpoint (魔核破綻 — 3× damage during windup!)
          let isWeakpoint = false;
          const hitPos = new THREE.Vector3(
            h.enemy.x,
            this.getEnemyCenterY(h.enemy),
            h.enemy.z,
          );
          if (h.enemy.isBoss && h.enemy.windupTimer > 0 && h.enemy.bundle.bossCore) {
            h.enemy.bundle.bossCore.getWorldPosition(_v2);
            const coreRad = 1.55 + p.extraHitRadius * 0.55;
            if (pointToSegmentInfo(_v2, p.prevPos, p.pos).distSq <= coreRad * coreRad) {
              isWeakpoint = true;
              hitPos.copy(_v2);
            }
          }

          this.damageEnemy(idx, hitPos, p.damage, p.isFury, isWeakpoint);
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
        // Missed shot (neither hit enemy nor destructible cover) resets combo to 0
        if (
          p.hitEnemyIds.size === 0 &&
          p.hitCoverIds.size === 0 &&
          this.combo > 0
        ) {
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
  ): void {
    const e = this.enemies[enemyIndex];
    if (!e) return;

    // Increment combo & evaluate combo crit (+15% per 10 combo -> 1.8× damage)
    this.combo += 1;
    const critChance = computeComboCritChance(this.combo);
    const isComboCrit = critChance > 0 && Math.random() < critChance;

    let finalDamage = baseDamage;
    if (this.breakVulnTimer > 0) {
      finalDamage = Math.round(finalDamage * BUNKER_BREAK_VULN_MULT);
    }
    if (isWeakpoint) {
      finalDamage = Math.round(finalDamage * BOSS_CORE_DAMAGE_MULT);
    }
    if (isComboCrit) {
      finalDamage = Math.round(finalDamage * CRIT_DAMAGE_MULT);
    }
    finalDamage = Math.max(1, finalDamage);

    e.hp = Math.max(0, e.hp - finalDamage);
    e.flashTimer = 0.13;

    _v2.set(hitPos.x, hitPos.y + (e.isBoss ? 2.0 : 0.78), hitPos.z);
    if (isWeakpoint) {
      this.emitFloatingTextAtWorld(
        _v2,
        isComboCrit ? `破綻暴擊 -${finalDamage}` : `破綻 -${finalDamage}`,
        'weakpoint',
      );
      soundEngine.playCoreBreak();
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
        isWeakpoint ? 14 : 6,
        isWeakpoint || isComboCrit ? 'brightGold' : 'qi',
        isWeakpoint ? 8.2 : 5.8,
      );
      this.spawnBurst(hitPos, 3, 'ink', 4.6);
    }
    this.spawnShockRing(
      hitPos,
      killed ? (e.isBoss ? 7.8 : 3.2) : isWeakpoint ? 3.8 : isComboCrit ? 2.5 : 1.7,
      isWeakpoint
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

      const drop = rollEnemyStoneDrop(this.stage.id, wasBoss);
      this.stonesEarned += drop.totalStones;
      this.spawnSpiritStones(
        killX,
        killZ,
        wasBoss ? 20 : Math.min(9, drop.particleCount),
        wasBoss,
        killY,
      );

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

      this.callbacks.onStageClear({
        killed: this.killedCount,
        total: BUNKER_TOTAL_ENEMIES,
        stonesEarned: this.stonesEarned,
        expEarned: this.expEarned,
      });
    }
  }

  private spawnSpiritStones(
    x: number,
    z: number,
    count: number,
    isBoss: boolean,
    altitudeOffset = 0,
  ): void {
    const cap = this.isSoftwareGl ? 85 : 175;
    const baseY = altitudeOffset + (isBoss ? 2.0 : 1.1);
    const outZ = z < -3.8 ? -3.0 : z; // arc drops out in front of windows onto courtyard street!
    for (let i = 0; i < count; i++) {
      if (this.spiritStones.length >= cap) break;
      const mesh = createSpiritStoneMesh(i + this.killedCount);
      const scale = isBoss ? 1.2 + Math.random() * 0.42 : 0.78 + Math.random() * 0.32;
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
        vacuuming: false,
        vacuumDelay: 0,
        vacuumSpeed: 20,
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
        s.mesh.position.y = 0.28 + Math.sin(this.elapsed * 4.2 + s.phase) * 0.08;
        s.mesh.rotation.y += dt * 2.6;
      }
    }
  }

  /** Punchy retro-arcade ink-and-flame explosion puff (evokes reference doorway fireball!). */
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
        gravity: -1.8, // warm rising plume!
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
    const actual = this.isSoftwareGl ? Math.max(2, Math.round(count * 0.58)) : count;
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

  private spawnShockRing(pos: THREE.Vector3, maxScale: number, color: number): void {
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

  /** Pale-cyan flat ink wind wave ring under the hero's feet on aerial takeoff */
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
  }

  /** Strictly static low eye-level gallery camera (zero horizontal tracking on playerX!). */
  private updateStaticCamera(dt: number): void {
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    const activeShake = this.screenShake ? this.shakeIntensity : 0;
    const sx = activeShake > 0.002 ? (Math.random() - 0.5) * activeShake : 0;
    const sy =
      activeShake > 0.002 ? (Math.random() - 0.5) * activeShake * 0.72 : 0;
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
      'webglcontextlost',
      this.handleContextLostBound,
    );

    for (const c of this.covers) {
      disposeCoverBundle(c.bundle);
    }
    this.covers = [];

    for (const e of this.enemies) {
      e.bundle.flashMaterials.forEach((m) => m.dispose());
    }
    this.enemies = [];

    for (const r of this.shockRings) {
      (r.mesh.material as THREE.Material).dispose();
    }
    this.shockRings = [];

    this.particleGeo.dispose();
    this.plankGeo.dispose();
    this.puffGeo.dispose();
    this.ringGeo.dispose();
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
