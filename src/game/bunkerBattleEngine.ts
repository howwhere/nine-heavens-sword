import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { StageConfig } from '../data/stages';
import {
  BUNKER_COVER_DEFAULT_HITS,
  BUNKER_TOTAL_ENEMIES,
  BUNKER_TOTAL_WAVES,
  BUNKER_WAVE_INTERVAL,
  BUNKER_WAVE_SIZE,
  FURY_BUFF_DURATION,
  QI_WIDTH_SPECS,
  clampBunkerCoverHits,
  computeReducedDamage,
  getBunkerBossAttack,
  getBunkerBossHp,
  getBunkerCoverHp,
  getBunkerEnemyAttack,
  getBunkerEnemyHp,
  getPotionDef,
  rollEnemyExp,
  rollEnemyStoneDrop,
  type BunkerCoverMode,
  type HealPotionId,
  type PotionId,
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
  createCoverMesh,
  type CoverMeshBundle,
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

const BUNKER_PLAYER_HALF_X = 8.4;
const STATIC_CAM_POS = new THREE.Vector3(0, 11.4, 21.8);
const STATIC_CAM_LOOK = new THREE.Vector3(0, 1.35, -8.8);

/** 6 座遮蔽物於靜止全景戰場的雙排錯位配置（前排 3 座、後排 3 座） */
const COVER_LAYOUT: ReadonlyArray<{ x: number; z: number }> = [
  // 前中排
  { x: -6.7, z: -5.4 },
  { x: 0.0, z: -4.8 },
  { x: 6.7, z: -5.4 },
  // 後排
  { x: -7.5, z: -14.2 },
  { x: 0.0, z: -13.6 },
  { x: 7.5, z: -14.2 },
];

/** 每座掩體後方 5 個錯位潛伏點（6 × 5 = 30，可讓最多 30 隻妖魔整齊躲藏不重疊） */
const COVER_SLOT_OFFSETS: ReadonlyArray<{ dx: number; dz: number }> = [
  { dx: 0.0, dz: -2.05 },
  { dx: -1.18, dz: -2.55 },
  { dx: 1.18, dz: -2.55 },
  { dx: -0.64, dz: -3.45 },
  { dx: 0.64, dz: -3.45 },
];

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
}

export interface BunkerBattleOptions {
  hpPoints: number;
  spiritPoints: number;
  coverMode?: BunkerCoverMode;
  coverHits?: number;
  onBunkerMeta?: (meta: BunkerHudMeta) => void;
}

interface ActiveCover {
  id: number;
  x: number;
  z: number;
  hp: number;
  maxHp: number;
  destroyed: boolean;
  flashTimer: number;
  hitShakeTimer: number;
  bundle: CoverMeshBundle;
  slots: Array<number | null>; // enemy id occupying each of the 5 slots
}

type BunkerEnemyState =
  | 'entering'
  | 'hiding'
  | 'peek_out'
  | 'peek_return'
  | 'stunned'
  | 'exposed'
  | 'boss';

type PeekDir = 'top' | 'left' | 'right';

interface ActiveBunkerEnemy {
  id: number;
  bundle: EnemyMeshBundle;
  x: number;
  z: number;
  altitude: number;
  homeX: number;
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
  peekDir: PeekDir;
  peekX: number;
  peekZ: number;
  peekAlt: number;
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

interface ActiveParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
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

/** Closest parametric t in [0,1] and squared distance from point P to segment AB. */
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

/** Fast 3D segment vs AABB slab intersection; returns parametric t in [0,1] or null. */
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

/** Ray vs AABB intersection distance (> 0) for checking whether a cover blocks aim. */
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
 * Dedicated independent 3D engine for the second game mode:
 * 「秘境伏魔（靜止戰場・掩體破陣模式）」.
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
  private worldHandles: WorldAnimatedHandles;
  private swordsman: SwordsmanRig;
  private raycaster = new THREE.Raycaster();

  // Shared lightweight particle geometries & materials
  private particleGeo = new THREE.DodecahedronGeometry(0.16, 0);
  private ringGeo = new THREE.RingGeometry(0.32, 0.54, 24);
  private inkMat = new THREE.MeshBasicMaterial({ color: 0x1b1815, transparent: true });
  private stoneMat = new THREE.MeshBasicMaterial({ color: 0x9e9a90, transparent: true });
  private goldSparkMat = new THREE.MeshBasicMaterial({ color: 0xd8b86a, transparent: true });
  private brightGoldMat = new THREE.MeshBasicMaterial({ color: 0xf6cf65, transparent: true });
  private emeraldSparkMat = new THREE.MeshBasicMaterial({ color: 0x39c08b, transparent: true });
  private bossSparkMat = new THREE.MeshBasicMaterial({ color: 0xff4e36, transparent: true });

  // Gameplay state
  private disposed = false;
  private paused = false;
  private ended = false;
  private frameId = 0;
  private lastTime = 0;
  private elapsed = 0;

  private playerX = 0;
  private playerVelX = 0;
  private moveLeft = false;
  private moveRight = false;
  private touchLeft = false;
  private touchRight = false;

  private pointerClientX = 0;
  private pointerClientY = 0;
  private isFiring = false;
  private spaceFiring = false;
  private fireTimer = 0;
  private slashIndex = 0;
  private swordRecoil = 0;
  private fireKick = 0;
  private shakeIntensity = 0;

  private aimPoint = new THREE.Vector3(0, 1.5, -10);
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

  // 30-enemy 6-wave spawning state (5 immediately at t=0s, then 5 every 5.0s)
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

    // Compute strict dynamic unarmored formulas at battle launch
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
      ? BUNKER_TOTAL_ENEMIES - 1 // Stage 9: 29 normal + 1 Boss「九天魔尊」= 30
      : BUNKER_TOTAL_ENEMIES;

    this.maxHp = Math.max(1, Math.round(loadout.maxHp));
    this.hp = this.maxHp;
    this.potions = { ...loadout.potions };
    this.selectedHealPotion = loadout.selectedHealPotion;

    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight);
    this.pointerClientX = this.width * 0.5;
    this.pointerClientY = this.height * 0.45;

    // 1. WebGLRenderer
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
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

    // 2. Scene, gentle atmospheric fog & RoomEnvironment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(stage.fogColor);
    this.scene.fog = new THREE.FogExp2(stage.fogColor, stage.fogDensity * 0.72);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch {
      this.envTex = null;
    }

    // 3. COMPLETELY STATIC panoramic overhead-angled camera (never tracks playerX!)
    const aspect = this.width / this.height;
    this.camera = new THREE.PerspectiveCamera(
      this.computeStaticFov(aspect),
      aspect,
      0.2,
      240,
    );
    this.camera.position.copy(STATIC_CAM_POS);
    this.camera.lookAt(STATIC_CAM_LOOK);

    // 4. Balanced 3-point lighting rig
    const hemi = new THREE.HemisphereLight(
      stage.ambientSky,
      stage.ambientGround,
      stage.isDarkSky ? 1.18 : 1.35,
    );
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      stage.keyLightColor,
      stage.keyLightIntensity,
    );
    keyLight.position.set(16, 32, 16);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 6;
      keyLight.shadow.camera.far = 90;
      keyLight.shadow.camera.left = -20;
      keyLight.shadow.camera.right = 20;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -22;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(stage.rimLightColor, 0.75);
    rimLight.position.set(-14, 16, -28);
    this.scene.add(rimLight);

    // 5. Textures, flat ink-wash courtyard arena, 6 destructible covers & hero swordsman
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createBattleTextures(stage, maxAniso);
    this.worldHandles = buildBunkerArena(this.scene, stage, this.textures);
    this.initCovers();

    this.swordsman = createSwordsman(this.textures.shadow, maxAniso);
    applySwordsmanEquipment(this.swordsman, loadout.weapon, loadout.armor);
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

    // Immediately spawn Wave 1 (5 enemies at t = 0s)
    this.spawnNextWave();
    this.emitHud();
    this.emitBunkerMeta();

    this.lastTime = performance.now();
    this.scheduleNextTick();
  }

  private computeStaticFov(aspect: number): number {
    if (aspect >= 1.5) return 47;
    if (aspect >= 1.2) return 54;
    if (aspect >= 0.9) return 62;
    return 70;
  }

  private initCovers(): void {
    const barSegments = this.coverMode === 'hits' ? this.stageCoverHits : 4;
    this.covers = COVER_LAYOUT.map((pos, idx) => {
      const bundle = createCoverMesh(this.stage, idx, this.textures, barSegments);
      bundle.group.position.set(pos.x, 0, pos.z);
      bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
      this.scene.add(bundle.group);
      return {
        id: idx,
        x: pos.x,
        z: pos.z,
        hp: this.stageCoverHp,
        maxHp: this.stageCoverHp,
        destroyed: false,
        flashTimer: 0,
        hitShakeTimer: 0,
        bundle,
        slots: new Array<number | null>(COVER_SLOT_OFFSETS.length).fill(null),
      };
    });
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

    _v1.set(this.playerX, 1.6 * HERO_SCALE, PLAYER_Z);
    this.spawnBurst(_v1, 14, 'emerald', 5.2);
    this.spawnShockRing(_v1, 2.4, 0x39c08b);
    soundEngine.playPotionUse('heal');

    _v2.set(this.playerX, 3.05 * HERO_SCALE, PLAYER_Z);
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

    _v1.set(this.playerX, 1.7 * HERO_SCALE, PLAYER_Z);
    this.spawnBurst(_v1, 20, 'brightGold', 7.2);
    this.spawnShockRing(_v1, 3.8, 0xffe07a);
    soundEngine.playPotionUse('fury');

    _v2.set(this.playerX, 3.3 * HERO_SCALE, PLAYER_Z);
    this.emitFloatingTextAtWorld(_v2, '狂靈暴氣！', 'fury');

    this.callbacks.onPotionConsumed('fury_powder');
    this.emitHud();
    return true;
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      this.moveLeft = true;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      this.moveRight = true;
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.spaceFiring = true;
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
    } else if (e.code === 'Space') {
      this.spaceFiring = false;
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
    this.isFiring = true;
    if (this.fireTimer <= 0) {
      this.updateAim();
      this.fireSwordQi();
    }
  }

  private onMouseUp(): void {
    this.isFiring = false;
  }

  private onBlur(): void {
    this.moveLeft = false;
    this.moveRight = false;
    this.isFiring = false;
    this.spaceFiring = false;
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
      ring.rotation.z += dt * (i % 2 === 0 ? 0.08 : -0.06);
    });
    for (const c of this.worldHandles.clouds) {
      c.mesh.position.x = c.baseX + Math.sin(t * c.speed + c.phase) * 3.0;
    }
    for (const w of this.worldHandles.wisps) {
      w.mesh.position.y = w.baseY + Math.sin(t * 2.1 + w.phase) * 0.35;
      w.mesh.rotation.y += dt * 1.4;
    }
    if (this.worldHandles.groundArray) {
      this.worldHandles.groundArray.rotation.z += dt * 0.12;
    }
  }

  private updatePlayer(dt: number): void {
    const input =
      (this.moveRight || this.touchRight ? 1 : 0) -
      (this.moveLeft || this.touchLeft ? 1 : 0);
    const maxSpeed = 12.2; // crisp lateral speed across slightly wider courtyard track
    const targetVel = input * maxSpeed;
    this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVel, 12, dt);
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

    this.swordsman.root.position.set(this.playerX, 0, PLAYER_Z);

    const lean = -this.playerVelX * 0.02;
    this.swordsman.body.rotation.z = THREE.MathUtils.damp(
      this.swordsman.body.rotation.z,
      lean,
      10,
      dt,
    );
    this.swordsman.body.position.y =
      Math.abs(this.playerVelX) * 0.011 * Math.abs(Math.sin(this.elapsed * 13));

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
    return e.bundle.body.position.y + e.bundle.centerHeight;
  }

  private updateAim(): void {
    _ndc.set(
      (this.pointerClientX / this.width) * 2 - 1,
      -(this.pointerClientY / this.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(_ndc, this.camera);
    const ray = this.raycaster.ray;

    // 1. Check nearest intact cover along the pointer ray
    let nearestCoverDist = Infinity;
    let aimedCover: ActiveCover | null = null;
    for (const c of this.covers) {
      if (c.destroyed) continue;
      const d = rayIntersectsAabbDist(
        ray,
        c.x - c.bundle.halfWidth,
        c.x + c.bundle.halfWidth,
        0,
        c.bundle.height,
        c.z - c.bundle.halfDepth,
        c.z + c.bundle.halfDepth,
      );
      if (d !== null && d < nearestCoverDist) {
        nearestCoverDist = d;
        aimedCover = c;
      }
    }

    // 2. Magnetic lock-on toward visible (non-shielded) enemies near the ray
    let bestEnemy: ActiveBunkerEnemy | null = null;
    let bestScore = Infinity;

    for (const e of this.enemies) {
      const ey = this.getEnemyCenterY(e);
      _v4.set(e.x, ey, e.z);
      _v2.subVectors(_v4, ray.origin);
      const along = _v2.dot(ray.direction);
      if (along <= 1.0) continue;

      // Do not snap behind an intact cover if player is aiming directly at that cover
      if (e.state === 'hiding' && aimedCover && aimedCover.id === e.coverId && nearestCoverDist < along) {
        continue;
      }

      ray.closestPointToPoint(_v4, _closest);
      const perpDist = _closest.distanceTo(_v4);
      const magnetRadius = e.isBoss
        ? 2.4
        : e.state === 'hiding'
          ? 0.55
          : Math.max(e.bundle.hitRadius * 0.84, 0.9);

      if (perpDist <= magnetRadius) {
        const score = perpDist + along * 0.012;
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
      // Aim directly onto the struck front face of the intact cover
      this.lockedEnemyId = null;
      _v1.copy(ray.origin).addScaledVector(ray.direction, nearestCoverDist);
      this.aimPoint.set(_v1.x, Math.max(0.8, _v1.y), _v1.z);
    } else {
      this.lockedEnemyId = null;
      // Intersect ray with horizontal chest-height plane y = 1.45 across flat courtyard
      let t = 34;
      if (ray.direction.y < -0.02) {
        const hitT = (1.45 - ray.origin.y) / ray.direction.y;
        if (hitT > 3 && hitT < 75) t = hitT;
      }
      _v1.copy(ray.origin).addScaledVector(ray.direction, t);
      _v1.x = THREE.MathUtils.clamp(_v1.x, -15, 15);
      _v1.z = THREE.MathUtils.clamp(_v1.z, -28, PLAYER_Z - 3.5);
      _v1.y = THREE.MathUtils.clamp(_v1.y, 0.9, 11);
      this.aimPoint.copy(_v1);
    }
  }

  private updateFiring(dt: number): void {
    if (this.fireTimer > 0) this.fireTimer -= dt;
    if ((this.isFiring || this.spaceFiring) && this.fireTimer <= 0) {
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
      wDef.qiCoreColor,
      isFury ? 0xffe07a : wDef.qiEdgeColor,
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

    const speed = 64;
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

    // Clean sword-qi launch (no blue bubble particles near sword)
    soundEngine.playSwordSlash();
  }

  private updateWaveSpawning(dt: number): void {
    // 6 waves of 5 normal enemies every 5.0s (Wave 6 on Stage 9 spawns 4 -> total 29 normal)
    if (this.spawnedCount < this.normalTotal) {
      this.nextWaveTimer -= dt;
      this.metaHudAccum += dt;
      if (this.nextWaveTimer <= 0) {
        this.spawnNextWave();
        this.metaHudAccum = 0;
        this.emitBunkerMeta();
      } else if (this.metaHudAccum >= 0.25) {
        this.metaHudAccum = 0;
        this.emitBunkerMeta();
      }
      return;
    }

    // Stage 9 final 30th enemy: Boss「九天魔尊」descends at center after all 29 guards are slain
    if (this.stage.hasBoss && !this.bossSpawned && this.enemies.length === 0) {
      this.bossDelayTimer -= dt;
      if (this.bossDelayTimer <= 0) {
        this.spawnBoss();
      }
    }
  }

  private spawnNextWave(): void {
    const remainingNormal = this.normalTotal - this.spawnedCount;
    if (remainingNormal <= 0) return;

    const batch = Math.min(BUNKER_WAVE_SIZE, remainingNormal);
    this.wavesSpawned = Math.min(BUNKER_TOTAL_WAVES, this.wavesSpawned + 1);
    this.nextWaveTimer =
      this.spawnedCount + batch < this.normalTotal ? BUNKER_WAVE_INTERVAL : 0;

    for (let i = 0; i < batch; i++) {
      this.spawnNormalEnemy(this.spawnedCount);
    }
    this.emitHud();
  }

  private assignLeastCrowdedCoverSlot(
    enemyId: number,
  ): { coverId: number; slotIndex: number; x: number; z: number } | null {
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

    // Sort by least occupied, break ties randomly so demons spread evenly across all 6 covers
    const minOcc = Math.min(...candidates.map((c) => c.occupied));
    const tied = candidates.filter((c) => c.occupied === minOcc);
    const pick = tied[Math.floor(Math.random() * tied.length)];
    pick.cover.slots[pick.freeIdx] = enemyId;
    const off = COVER_SLOT_OFFSETS[pick.freeIdx];
    return {
      coverId: pick.cover.id,
      slotIndex: pick.freeIdx,
      x: pick.cover.x + off.dx,
      z: pick.cover.z + off.dz,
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
  }

  private spawnNormalEnemy(variantIdx: number): void {
    this.spawnedCount += 1;
    const id = this.nextEnemyId++;

    // Random entry from TOP sky, LEFT edge, or RIGHT edge
    const entryRoll = Math.random();
    let spawnX = 0;
    let spawnZ = -26;
    let startAlt = 0;
    let isWinged = false;

    if (entryRoll < 0.36) {
      // Top high-altitude dive-in
      spawnX = (Math.random() * 2 - 1) * 11.5;
      spawnZ = -25.5 - Math.random() * 3.5;
      startAlt = 8.5 + Math.random() * 3.8;
      isWinged = true;
    } else if (entryRoll < 0.68) {
      // Left boundary dash-in
      spawnX = -15.4 - Math.random() * 1.8;
      spawnZ = -19.5 + Math.random() * 14.5;
      isWinged = Math.random() < 0.28;
      startAlt = isWinged ? 2.4 : 0;
    } else {
      // Right boundary dash-in
      spawnX = 15.4 + Math.random() * 1.8;
      spawnZ = -19.5 + Math.random() * 14.5;
      isWinged = Math.random() < 0.28;
      startAlt = isWinged ? 2.4 : 0;
    }

    const assigned = this.assignLeastCrowdedCoverSlot(id);
    const homeX = assigned ? assigned.x : (Math.random() * 2 - 1) * 9.5;
    const homeZ = assigned ? assigned.z : -17.5 + Math.random() * 12.5;

    const bundle = createEnemyMesh(
      this.stage,
      variantIdx,
      false,
      this.textures,
      isWinged,
    );
    bundle.group.position.set(spawnX, 0, spawnZ);
    bundle.body.position.y = startAlt;
    bundle.hpBarBg.position.y = bundle.hpBarBaseY + startAlt;
    bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    this.scene.add(bundle.group);

    this.enemies.push({
      id,
      bundle,
      x: spawnX,
      z: spawnZ,
      altitude: startAlt,
      homeX,
      homeZ,
      hp: this.stageEnemyHp,
      maxHp: this.stageEnemyHp,
      attack: this.stageEnemyAtk,
      isBoss: false,
      isWinged,
      state: 'entering',
      canHide: Boolean(assigned),
      coverId: assigned ? assigned.coverId : null,
      slotIndex: assigned ? assigned.slotIndex : -1,
      peekDir: 'top',
      peekX: homeX,
      peekZ: homeZ,
      peekAlt: 0,
      peekTimer: 1.1 + Math.random() * 1.6,
      peekFired: false,
      peekHoldTimer: 0,
      peekElapsed: 0,
      stunTimer: 0,
      windupTimer: 0,
      exposedAttackTimer: 1.8 + Math.random() * 1.6,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      enterSpeed: 11.2 + Math.random() * 3.4,
    });

    _v1.set(spawnX, startAlt + 1.4, spawnZ);
    this.spawnBurst(_v1, 5, 'ink', 4.5);
  }

  private spawnBoss(): void {
    this.bossSpawned = true;
    this.spawnedCount += 1;
    const id = this.nextEnemyId++;
    const spawnX = 0;
    const spawnZ = -12.8;

    const bundle = createEnemyMesh(this.stage, 9, true, this.textures, false);
    bundle.group.position.set(spawnX, 0, spawnZ);
    bundle.body.position.y = 8.0;
    bundle.hpBarBg.position.y = bundle.hpBarBaseY + 8.0;
    bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    this.scene.add(bundle.group);

    this.enemies.push({
      id,
      bundle,
      x: spawnX,
      z: spawnZ,
      altitude: 8.0,
      homeX: 0,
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
      peekDir: 'top',
      peekX: 0,
      peekZ: spawnZ,
      peekAlt: 0,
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
    this.spawnBurst(_v1, 28, 'boss', 11.5);
    this.spawnShockRing(_v1, 8.5, 0xff4e36);
    this.shakeIntensity = 0.55;
    soundEngine.playBossWarning();
    this.callbacks.onBossAppear(this.stage.bossName ?? '九天魔尊');
    this.emitHud();
  }

  private updateCovers(dt: number): void {
    for (const c of this.covers) {
      if (c.destroyed) continue;
      const ratio = c.hp / Math.max(1, c.maxHp);
      const isCritical =
        ratio <= 0.25 ||
        (this.coverMode === 'hits' && c.maxHp >= 3 && c.hp === 1);

      // Update crack overlays (50% charred ink cracks -> 25% / final-hit severe fractures)
      c.bundle.crackStage1.visible = ratio <= 0.5 || isCritical;
      c.bundle.crackStage2.visible = isCritical;

      // Hit recoil shake + continuous micro-tremor when critical
      let sx = 0;
      let sz = 0;
      if (c.hitShakeTimer > 0) {
        c.hitShakeTimer = Math.max(0, c.hitShakeTimer - dt);
        const amp = (c.hitShakeTimer / 0.14) * 0.16;
        sx += (Math.random() - 0.5) * amp;
        sz += (Math.random() - 0.5) * amp;
      } else if (isCritical) {
        sx += Math.sin(this.elapsed * 46 + c.id * 1.7) * 0.045;
      }
      c.bundle.body.position.set(sx, 0, sz);

      // Brief stone flash when hit
      if (c.flashTimer > 0) {
        c.flashTimer = Math.max(0, c.flashTimer - dt);
        const f = c.flashTimer / 0.11;
        for (const mat of c.bundle.flashMaterials) {
          mat.emissive.setHex(0xe8d5a8);
          mat.emissiveIntensity = f * 0.65;
        }
      } else {
        for (const mat of c.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      // Keep durability bar facing static camera
      c.bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    }
  }

  private damageCover(cover: ActiveCover, hitPos: THREE.Vector3, damage: number): void {
    if (cover.destroyed) return;
    const loss = this.coverMode === 'hits' ? 1 : damage;
    cover.hp = Math.max(0, cover.hp - loss);
    cover.flashTimer = 0.11;
    cover.hitShakeTimer = 0.14;

    // Floating red feedback over the cover (hit count in 'hits' mode, damage in 'hp' mode)
    _v2.set(hitPos.x, Math.max(hitPos.y + 0.55, cover.bundle.height * 0.72), hitPos.z);
    const label =
      this.coverMode === 'hits'
        ? cover.hp <= 0
          ? '碎裂！'
          : `-1 (${cover.hp}/${cover.maxHp})`
        : `-${damage}`;
    this.emitFloatingTextAtWorld(_v2, label, 'dmg');

    const ratio = Math.max(0, Math.min(1, cover.hp / Math.max(1, cover.maxHp)));
    const fullW = cover.bundle.hpBarInnerWidth;
    cover.bundle.hpBarFill.visible = ratio > 0;
    cover.bundle.hpBarFill.scale.x = Math.max(0.0001, ratio);
    cover.bundle.hpBarFill.position.x = -(1 - ratio) * fullW * 0.5;

    const shattered = cover.hp <= 0;
    soundEngine.playCoverHit(shattered);

    // Stone-gray + ink chip particles
    this.spawnBurst(hitPos, shattered ? 22 : 6, 'stone', shattered ? 9.5 : 5.4);
    this.spawnBurst(hitPos, shattered ? 16 : 4, 'ink', shattered ? 8.2 : 4.4);
    if (shattered) {
      this.spawnBurst(hitPos, 10, 'gold', 7.8);
      this.spawnShockRing(hitPos, 4.4, 0xd8b86a);
      this.shakeIntensity = Math.max(this.shakeIntensity, 0.28);

      cover.destroyed = true;
      this.scene.remove(cover.bundle.group);
      cover.bundle.flashMaterials.forEach((m) => m.dispose());
      cover.slots.fill(null);

      // Stun EVERY demon assigned to this cover for 0.6s and prevent re-hiding!
      for (const e of this.enemies) {
        if (e.coverId === cover.id) {
          e.coverId = null;
          e.slotIndex = -1;
          e.canHide = false;
          e.windupTimer = 0;
          e.state = 'stunned';
          e.stunTimer = 0.6;
          e.homeX = THREE.MathUtils.clamp(e.x, -10.5, 10.5);
          e.homeZ = THREE.MathUtils.clamp(e.z, -21, -3.8);
          _v3.set(e.x, this.getEnemyCenterY(e) + 0.9, e.z);
          this.emitFloatingTextAtWorld(_v3, '破陣暈眩', 'fury');
        }
      }
      this.emitBunkerMeta();
    }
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

      if (e.state === 'boss') {
        // Boss descends dramatically then weaves steadily across mid-back courtyard
        e.altitude = THREE.MathUtils.damp(e.altitude, 0, 2.8, dt);
        e.x = Math.sin(e.age * 0.56) * 6.0;
        e.z = e.homeZ + Math.cos(e.age * 0.38) * 1.4;
        animBob = e.altitude + Math.abs(Math.sin(e.age * 3.6)) * 0.26;

        if (e.altitude < 0.8) {
          if (e.windupTimer > 0) {
            e.windupTimer -= dt;
            if (e.windupTimer <= 0) {
              this.fireEnemyProjectile(e);
              e.exposedAttackTimer = 2.1 + Math.random() * 0.55;
            }
          } else {
            e.exposedAttackTimer -= dt;
            if (e.exposedAttackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
              e.windupTimer = 0.28;
            }
          }
        }
      } else if (e.state === 'entering') {
        // Re-check cover if destroyed during entry
        if (e.coverId !== null && this.covers[e.coverId]?.destroyed) {
          e.coverId = null;
          e.slotIndex = -1;
          if (e.canHide) {
            const alt = this.assignLeastCrowdedCoverSlot(e.id);
            if (alt) {
              e.coverId = alt.coverId;
              e.slotIndex = alt.slotIndex;
              e.homeX = alt.x;
              e.homeZ = alt.z;
            } else {
              e.canHide = false;
            }
          }
        }

        const dx = e.homeX - e.x;
        const dz = e.homeZ - e.z;
        const dist = Math.hypot(dx, dz);
        const step = e.enterSpeed * dt;
        if (dist <= Math.max(0.32, step)) {
          e.x = e.homeX;
          e.z = e.homeZ;
          e.altitude = THREE.MathUtils.damp(e.altitude, 0, 10, dt);
          if (e.altitude < 0.25) {
            e.altitude = 0;
            if (e.canHide && e.coverId !== null && !this.covers[e.coverId].destroyed) {
              e.state = 'hiding';
              e.peekTimer = 1.2 + Math.random() * 1.6;
            } else {
              e.state = 'exposed';
              e.exposedAttackTimer = 1.6 + Math.random() * 1.6;
            }
          }
        } else {
          e.x += (dx / dist) * step;
          e.z += (dz / dist) * step;
          e.altitude = THREE.MathUtils.damp(e.altitude, 0, 2.3, dt);
        }
        animBob = e.altitude + Math.abs(Math.sin(e.age * 11 + e.phase)) * 0.2;
      } else if (e.state === 'hiding') {
        const cover = e.coverId !== null ? this.covers[e.coverId] : null;
        if (!cover || cover.destroyed) {
          e.state = 'exposed';
          e.canHide = false;
        } else {
          e.x = THREE.MathUtils.damp(e.x, e.homeX, 10, dt);
          e.z = THREE.MathUtils.damp(e.z, e.homeZ, 10, dt);
          e.altitude = THREE.MathUtils.damp(e.altitude, 0, 10, dt);
          crouchScaleY = 0.86;
          animBob = Math.sin(e.age * 3.5 + e.phase) * 0.05;

          e.peekTimer -= dt;
          if (e.peekTimer <= 0) {
            // Randomly pop out ABOVE, LEFT, or RIGHT of the cover
            const dirs: PeekDir[] = ['top', 'left', 'right'];
            const dir = dirs[Math.floor(Math.random() * dirs.length)];
            e.peekDir = dir;
            if (dir === 'top') {
              e.peekX = cover.x + (Math.random() - 0.5) * 1.5;
              e.peekZ = cover.z - 1.55;
              e.peekAlt = cover.bundle.height + 0.55;
            } else if (dir === 'left') {
              e.peekX = cover.x - cover.bundle.halfWidth - 1.18;
              e.peekZ = cover.z - 0.65;
              e.peekAlt = e.isWinged ? 0.55 : 0;
            } else {
              e.peekX = cover.x + cover.bundle.halfWidth + 1.18;
              e.peekZ = cover.z - 0.65;
              e.peekAlt = e.isWinged ? 0.55 : 0;
            }
            e.peekFired = false;
            e.peekHoldTimer = 0;
            e.peekElapsed = 0;
            e.windupTimer = 0;
            e.state = 'peek_out';
          }
        }
      } else if (e.state === 'peek_out') {
        e.peekElapsed += dt;
        e.x = THREE.MathUtils.damp(e.x, e.peekX, 12.5, dt);
        e.z = THREE.MathUtils.damp(e.z, e.peekZ, 12.5, dt);
        e.altitude = THREE.MathUtils.damp(e.altitude, e.peekAlt, 12.5, dt);
        animBob = e.altitude + Math.sin(e.age * 6.5 + e.phase) * 0.08;

        const close =
          Math.hypot(e.x - e.peekX, e.z - e.peekZ) < 0.35 &&
          Math.abs(e.altitude - e.peekAlt) < 0.35;

        if (!e.peekFired) {
          if (e.windupTimer > 0) {
            e.windupTimer -= dt;
            if (e.windupTimer <= 0) {
              if (this.enemyProjectiles.length < maxOrbs) {
                this.fireEnemyProjectile(e);
              }
              e.peekFired = true;
              e.peekHoldTimer = 0.48; // clear counter-attack window
            }
          } else if (close || e.peekElapsed > 0.34) {
            e.windupTimer = 0.28; // glowing telegraph warning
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
          e.state = 'exposed';
          e.canHide = false;
        } else {
          e.x = THREE.MathUtils.damp(e.x, e.homeX, 11.5, dt);
          e.z = THREE.MathUtils.damp(e.z, e.homeZ, 11.5, dt);
          e.altitude = THREE.MathUtils.damp(e.altitude, 0, 11.5, dt);
          animBob = e.altitude;
          if (
            Math.hypot(e.x - e.homeX, e.z - e.homeZ) < 0.28 &&
            e.altitude < 0.22
          ) {
            e.state = 'hiding';
            e.peekTimer = 1.2 + Math.random() * 1.6;
          }
        }
      } else if (e.state === 'stunned') {
        // 0.6s stagger right after its cover shatters!
        e.stunTimer -= dt;
        e.altitude = THREE.MathUtils.damp(e.altitude, 0, 10, dt);
        animBob = e.altitude;
        e.bundle.body.rotation.z = Math.sin(e.age * 34) * 0.24;
        if (e.stunTimer <= 0) {
          e.state = 'exposed';
          e.exposedAttackTimer = 1.6 + Math.random() * 1.6;
        }
      } else {
        // 'exposed': permanently unable to hide; weaves around open zone (NEVER reaches bottom line!)
        const targetX = THREE.MathUtils.clamp(
          e.homeX + Math.sin(e.age * 1.45 + e.phase) * 2.15,
          -11.2,
          11.2,
        );
        const targetZ = THREE.MathUtils.clamp(
          e.homeZ + Math.cos(e.age * 1.1 + e.phase) * 0.9,
          -22,
          -3.2,
        );
        e.x = THREE.MathUtils.damp(e.x, targetX, 3.8, dt);
        e.z = THREE.MathUtils.damp(e.z, targetZ, 3.8, dt);
        const flyHover = e.isWinged ? 1.4 + Math.sin(e.age * 2.6 + e.phase) * 0.42 : 0;
        e.altitude = THREE.MathUtils.damp(e.altitude, flyHover, 5, dt);
        animBob =
          e.altitude +
          (e.isWinged ? 0 : Math.abs(Math.sin(e.age * 6.8 + e.phase)) * 0.14);

        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            if (this.enemyProjectiles.length < maxOrbs) {
              this.fireEnemyProjectile(e);
            }
            e.exposedAttackTimer =
              Math.max(1.9, 3.5 - this.stage.id * 0.14) + Math.random() * 1.5;
          }
        } else {
          e.exposedAttackTimer -= dt;
          if (e.exposedAttackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
            e.windupTimer = 0.28;
          }
        }
      }

      // Apply world position, body hover/crouch, wings, arms, halo & shadow
      e.bundle.group.position.set(e.x, 0, e.z);
      e.bundle.body.position.y = animBob;
      const baseScale = e.bundle.body.scale.x;
      e.bundle.body.scale.y = baseScale * crouchScaleY;

      if (e.state !== 'stunned') {
        e.bundle.body.rotation.z =
          Math.sin(e.age * (e.isBoss ? 2.1 : 5.4) + e.phase) *
          (e.isBoss ? 0.04 : 0.065);
      }

      if (e.bundle.leftArm && e.bundle.rightArm) {
        const swing = Math.sin(e.age * (e.isBoss ? 4.0 : 7.2) + e.phase) * 0.3;
        e.bundle.leftArm.rotation.x = swing;
        e.bundle.rightArm.rotation.x = -swing;
      }
      if (e.bundle.leftWing && e.bundle.rightWing) {
        const speed = animBob > 0.4 ? 11.5 : 5.2;
        const amp = animBob > 0.4 ? 0.54 : 0.22;
        const flap = Math.sin(e.age * speed + e.phase) * amp;
        e.bundle.leftWing.rotation.z = flap;
        e.bundle.rightWing.rotation.z = -flap;
      }
      if (e.bundle.halo) {
        e.bundle.halo.rotation.z += dt * (e.isBoss ? 1.4 : 2.2);
      }

      // Soften contact shadow when elevated
      const altFactor = THREE.MathUtils.clamp(animBob / 7.5, 0, 1);
      e.bundle.shadow.scale.setScalar(1 - altFactor * 0.42);
      (e.bundle.shadow.material as THREE.MeshBasicMaterial).opacity =
        (e.isBoss ? 0.72 : 0.5) * (1 - altFactor * 0.65);

      // Update emissive state (hit flash / stun flash / 0.28s telegraph windup)
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        const f = e.flashTimer / 0.13;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(e.isBoss ? 0xffc86b : 0xfff0c4);
          mat.emissiveIntensity = f * 1.35;
        }
      } else if (e.state === 'stunned') {
        const pulse = 0.45 + Math.abs(Math.sin(e.age * 24)) * 0.65;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(0xffe07a);
          mat.emissiveIntensity = pulse;
        }
      } else if (e.windupTimer > 0) {
        const w = 1 - e.windupTimer / 0.28;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(
            this.stage.themeId === 'ghost_ferry' ? 0x4ef7b7 : 0xff442b,
          );
          mat.emissiveIntensity = 0.3 + w * 0.9;
        }
      } else {
        for (const mat of e.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      // Always-visible vivid crimson/black enemy HP bar synced to live height
      e.bundle.hpBarBg.position.y = e.bundle.hpBarBaseY + animBob;
      e.bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
    }
  }

  private fireEnemyProjectile(enemy: ActiveBunkerEnemy): void {
    const sy = this.getEnemyCenterY(enemy);
    const origin = new THREE.Vector3(enemy.x, sy, enemy.z + (enemy.isBoss ? 1.3 : 0.6));
    const orbColor =
      this.stage.themeId === 'ghost_ferry'
        ? 0x3ef7b5
        : this.stage.themeId === 'penglai_island'
          ? 0xe8bc52
          : enemy.isBoss
            ? 0xff3b29
            : 0xc93424;

    const speed = enemy.isBoss
      ? 15.8
      : Math.min(18.5, 11.8 + this.stage.id * 0.68);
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

    this.spawnBurst(origin, enemy.isBoss ? 8 : 4, 'boss', 3.6);
    soundEngine.playEnemyShoot(enemy.isBoss);
  }

  private updateEnemyProjectiles(dt: number): void {
    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
      this.swordsman.body.visible = Math.floor(this.playerInvulnTimer * 18) % 2 === 0;
    } else if (!this.swordsman.body.visible) {
      this.swordsman.body.visible = true;
    }

    const playerCenterY = 1.35 * HERO_SCALE;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.age += dt;
      ep.prevPos.copy(ep.pos);
      ep.pos.addScaledVector(ep.vel, dt);
      ep.mesh.position.copy(ep.pos);
      ep.mesh.rotation.x += dt * 6;
      ep.mesh.rotation.y += dt * 5;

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

    _v2.set(this.playerX, 3.0 * HERO_SCALE, PLAYER_Z);
    this.emitFloatingTextAtWorld(_v2, `-${taken}`, 'playerDmg');

    this.callbacks.onPlayerDamage(this.hp, taken);
    this.emitHud();

    if (this.hp <= 0) {
      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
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
        if (tgt && tgt.state !== 'hiding' && tgt.z < p.pos.z + 2) {
          _v1.set(tgt.x, this.getEnemyCenterY(tgt), tgt.z);
          _v2.subVectors(_v1, p.pos).normalize();
          const speed = p.vel.length();
          p.vel.lerp(_v2.multiplyScalar(speed), Math.min(1, dt * 8.0));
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

      // Gather segment hits against both intact covers and enemies sorted front-to-back
      type HitCandidate =
        | { kind: 'cover'; t: number; cover: ActiveCover }
        | { kind: 'enemy'; t: number; enemy: ActiveBunkerEnemy };
      const hits: HitCandidate[] = [];

      for (const c of this.covers) {
        if (c.destroyed || p.hitCoverIds.has(c.id)) continue;
        const pad = 0.14;
        const t = segmentIntersectsAabb(
          p.prevPos,
          p.pos,
          c.x - c.bundle.halfWidth - pad,
          c.x + c.bundle.halfWidth + pad,
          0,
          c.bundle.height + pad,
          c.z - c.bundle.halfDepth - pad,
          c.z + c.bundle.halfDepth + pad,
        );
        if (t !== null) {
          hits.push({ kind: 'cover', t, cover: c });
        }
      }

      for (const e of this.enemies) {
        if (p.hitEnemyIds.has(e.id)) continue;
        const ey = this.getEnemyCenterY(e);
        _v4.set(e.x, ey, e.z);
        const rad = e.bundle.hitRadius * 0.78 + p.extraHitRadius;
        const info = pointToSegmentInfo(_v4, p.prevPos, p.pos);
        if (info.distSq <= rad * rad) {
          hits.push({ kind: 'enemy', t: info.t, enemy: e });
        }
      }

      hits.sort((a, b) => a.t - b.t);

      let shouldRemove = false;
      for (const h of hits) {
        if (h.kind === 'cover') {
          if (h.cover.destroyed) continue;
          p.hitCoverIds.add(h.cover.id);
          _hitPt.lerpVectors(p.prevPos, p.pos, h.t);
          this.damageCover(h.cover, _hitPt.clone(), p.damage);
          // Straight cover absorbs the bolt; wide Lv.3–5 blades can still graze peeking enemies around the edge
          if (p.canSweepMultiple) {
            for (const extra of hits) {
              if (
                extra.kind === 'enemy' &&
                !p.hitEnemyIds.has(extra.enemy.id) &&
                extra.enemy.state !== 'hiding' &&
                p.hitEnemyIds.size < p.maxSweepHits &&
                Math.abs(extra.enemy.z - h.cover.z) <= 3.2
              ) {
                const idx = this.enemies.findIndex((en) => en.id === extra.enemy.id);
                if (idx !== -1) {
                  p.hitEnemyIds.add(extra.enemy.id);
                  _v4.set(extra.enemy.x, this.getEnemyCenterY(extra.enemy), extra.enemy.z);
                  this.damageEnemy(idx, _v4.clone(), p.damage, p.isFury);
                }
              }
            }
          }
          shouldRemove = true;
          break;
        } else {
          // If enemy is hiding right behind an intact cover, verify shot isn't passing straight through that cover
          if (h.enemy.state === 'hiding' && h.enemy.coverId !== null) {
            const c = this.covers[h.enemy.coverId];
            if (c && !c.destroyed) {
              _hitPt.lerpVectors(p.prevPos, p.pos, h.t);
              const shieldedX = Math.abs(_hitPt.x - c.x) <= c.bundle.halfWidth * 0.92;
              const shieldedY = _hitPt.y <= c.bundle.height * 0.96;
              if (shieldedX && shieldedY && !p.canSweepMultiple) {
                continue;
              }
            }
          }

          const idx = this.enemies.findIndex((en) => en.id === h.enemy.id);
          if (idx === -1) continue;
          p.hitEnemyIds.add(h.enemy.id);
          _v4.set(h.enemy.x, this.getEnemyCenterY(h.enemy), h.enemy.z);
          this.damageEnemy(idx, _v4.clone(), p.damage, p.isFury);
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
        p.pos.z < -42
      ) {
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
    const jitterX =
      kind === 'dmg' || kind === 'crit' ? (Math.random() - 0.5) * 30 : 0;
    const jitterY =
      kind === 'dmg' || kind === 'crit' ? (Math.random() - 0.5) * 14 : 0;
    const screenX = ((_proj.x + 1) * 0.5) * this.width + jitterX;
    const screenY = ((-_proj.y + 1) * 0.5) * this.height + jitterY;
    this.callbacks.onFloatingText({ screenX, screenY, text, kind });
  }

  private damageEnemy(
    enemyIndex: number,
    hitPos: THREE.Vector3,
    damage: number,
    isFury: boolean,
  ): void {
    const e = this.enemies[enemyIndex];
    if (!e) return;
    e.hp = Math.max(0, e.hp - damage);
    e.flashTimer = 0.13;

    _v2.set(hitPos.x, hitPos.y + (e.isBoss ? 2.0 : 0.8), hitPos.z);
    this.emitFloatingTextAtWorld(_v2, `-${damage}`, isFury ? 'crit' : 'dmg');

    const killed = e.hp <= 0;
    soundEngine.playHit(killed, e.isBoss);

    this.spawnBurst(
      hitPos,
      killed ? (e.isBoss ? 34 : 12) : 6,
      'brightGold',
      killed ? 9.2 : 5.8,
    );
    this.spawnBurst(
      hitPos,
      killed ? (e.isBoss ? 26 : 10) : 3,
      'ink',
      killed ? 8.0 : 4.8,
    );
    this.spawnShockRing(
      hitPos,
      killed ? (e.isBoss ? 7.8 : 3.0) : 1.7,
      killed ? 0xe8bc52 : isFury ? 0xffe07a : this.loadout.weapon.qiEdgeColor,
    );

    if (killed) {
      const killX = e.x;
      const killZ = e.z;
      const killAlt = Math.max(0, e.bundle.body.position.y);
      const wasBoss = e.isBoss;
      this.shakeIntensity = Math.max(this.shakeIntensity, wasBoss ? 0.65 : 0.14);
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
        wasBoss ? 20 : Math.min(10, drop.particleCount),
        wasBoss,
        killAlt,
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
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.06);
        this.emitHud();
      }
    }
  }

  private spawnSpiritStones(
    x: number,
    z: number,
    count: number,
    isBoss: boolean,
    altitudeOffset = 0,
  ): void {
    const cap = this.isSoftwareGl ? 90 : 185;
    const baseY = altitudeOffset + (isBoss ? 2.0 : 1.0);
    for (let i = 0; i < count; i++) {
      if (this.spiritStones.length >= cap) break;
      const mesh = createSpiritStoneMesh(i + this.killedCount);
      const scale = isBoss ? 1.2 + Math.random() * 0.45 : 0.78 + Math.random() * 0.34;
      mesh.scale.setScalar(scale);
      const pos = new THREE.Vector3(
        x + (Math.random() - 0.5) * 0.6,
        baseY,
        z + (Math.random() - 0.5) * 0.6,
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.55;
      const spd = (isBoss ? 5.2 : 2.6) + Math.random() * (isBoss ? 4.2 : 2.5);
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        4.4 + Math.random() * (isBoss ? 4.8 : 2.9),
        Math.sin(ang) * spd * 0.85,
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
    const targetY = 1.48 * HERO_SCALE;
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
        s.vel.y -= 16.5 * dt;
        s.pos.addScaledVector(s.vel, dt);
        s.pos.x = THREE.MathUtils.clamp(s.pos.x, -14.2, 14.2);
        s.pos.z = THREE.MathUtils.clamp(s.pos.z, -28, PLAYER_Z + 1);
        const floorY = 0.24;
        if (s.pos.y <= floorY) {
          s.pos.y = floorY;
          if (s.bounces < 1 && Math.abs(s.vel.y) > 2.2) {
            s.vel.y = Math.abs(s.vel.y) * 0.36;
            s.vel.x *= 0.48;
            s.vel.z *= 0.48;
            s.bounces += 1;
          } else {
            s.grounded = true;
            s.vel.set(0, 0, 0);
          }
        }
        s.mesh.position.copy(s.pos);
        s.mesh.rotation.y += dt * 5.2;
      } else {
        s.mesh.position.set(
          s.pos.x,
          0.28 + Math.sin(this.elapsed * 3.6 + s.phase) * 0.09,
          s.pos.z,
        );
        s.mesh.rotation.y += dt * 2.8;
      }
    }
  }

  private removeEnemyAt(index: number): void {
    const e = this.enemies[index];
    this.releaseEnemySlot(e);
    this.scene.remove(e.bundle.group);
    e.bundle.flashMaterials.forEach((m) => m.dispose());
    this.enemies.splice(index, 1);
    if (this.lockedEnemyId === e.id) {
      this.lockedEnemyId = null;
    }
  }

  private checkStageClear(): void {
    if (this.ended) return;
    if (this.killedCount >= BUNKER_TOTAL_ENEMIES && this.enemies.length === 0 && this.hp > 0) {
      for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
        this.spawnBurst(this.enemyProjectiles[i].pos, 4, 'brightGold', 3.5);
        this.disposeEnemyProjectileAt(i);
      }

      // Vacuum all dropped spirit stones into hero during 2.0s「斬妖成功」seal hold
      this.stoneSoundCount = 0;
      this.stoneSoundCooldown = 0.06;
      this.spiritStones.forEach((s, idx) => {
        s.vacuuming = true;
        s.vacuumDelay = (idx % 12) * 0.025 + Math.random() * 0.14;
        s.vacuumSpeed = 22 + Math.random() * 12;
      });

      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
      this.callbacks.onStageClear({
        killed: this.killedCount,
        total: BUNKER_TOTAL_ENEMIES,
        stonesEarned: this.stonesEarned,
        expEarned: this.expEarned,
      });
    }
  }

  private spawnBurst(
    pos: THREE.Vector3,
    count: number,
    kind: 'ink' | 'stone' | 'gold' | 'brightGold' | 'emerald' | 'boss',
    speed: number,
  ): void {
    const actualCount = this.isSoftwareGl ? Math.max(3, Math.ceil(count * 0.55)) : count;
    const mat =
      kind === 'ink'
        ? this.inkMat
        : kind === 'stone'
          ? this.stoneMat
          : kind === 'gold'
            ? this.goldSparkMat
            : kind === 'emerald'
              ? this.emeraldSparkMat
              : kind === 'boss'
                ? this.bossSparkMat
                : this.brightGoldMat;

    for (let i = 0; i < actualCount; i++) {
      if (this.particles.length > 210) break;
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.3) * Math.PI;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.abs(Math.sin(phi)) * spd + 1.4,
        Math.sin(theta) * Math.cos(phi) * spd,
      );
      const startScale =
        kind === 'stone' || kind === 'ink'
          ? 1.1 + Math.random() * 1.15
          : 0.72 + Math.random() * 0.75;
      m.scale.setScalar(startScale);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        age: 0,
        life: 0.34 + Math.random() * 0.28,
        startScale,
        gravity: kind === 'stone' ? 14.0 : kind === 'ink' ? 9.5 : 4.2,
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
      pt.mesh.rotation.x += dt * 5;
      pt.mesh.rotation.y += dt * 4;
      const rem = 1 - pt.age / pt.life;
      pt.mesh.scale.setScalar(pt.startScale * rem);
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

  /** Strictly static panoramic camera (zero horizontal follow on playerX). */
  private updateStaticCamera(dt: number): void {
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 12, dt);
    const sx =
      this.shakeIntensity > 0.002 ? (Math.random() - 0.5) * this.shakeIntensity : 0;
    const sy =
      this.shakeIntensity > 0.002
        ? (Math.random() - 0.5) * this.shakeIntensity * 0.7
        : 0;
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
      3.22 * HERO_SCALE + 0.16,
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
      furyTimer: this.furyTimer,
      furyDuration: FURY_BUFF_DURATION,
      stonesEarned: this.stonesEarned,
      expEarned: this.expEarned,
      potions: { ...this.potions },
      selectedHealPotion: this.selectedHealPotion,
      qiWidthLevel: isFury ? 5 : this.loadout.qiWidthLevel,
      effectiveAttack: Math.round(this.loadout.attack * (isFury ? 2 : 1)),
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

    this.scene.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry && !mesh.geometry.userData?.shared) {
          mesh.geometry.dispose();
        }
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach((m) => {
            if (!m.userData?.shared) m.dispose();
          });
        } else if (mesh.material && !mesh.material.userData?.shared) {
          mesh.material.dispose();
        }
      }
    });

    this.particleGeo.dispose();
    this.ringGeo.dispose();
    this.inkMat.dispose();
    this.stoneMat.dispose();
    this.goldSparkMat.dispose();
    this.brightGoldMat.dispose();
    this.emeraldSparkMat.dispose();
    this.bossSparkMat.dispose();
    this.swordsman.disposeTextures();
    this.textures.dispose();
    this.envTex?.dispose();
    this.renderer.dispose();

    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
