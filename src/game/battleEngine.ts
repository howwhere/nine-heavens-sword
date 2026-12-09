import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { StageConfig } from '../data/stages';
import {
  BOSS_CORE_DAMAGE_MULT,
  BOSS_CORE_WINDUP_SEC,
  BUNKER_DOUBLE_TAP_MS,
  CRIT_DAMAGE_MULT,
  FURY_BUFF_DURATION,
  HEADSHOT_DAMAGE_MULT,
  HEADSHOT_TOP_RATIO,
  HERO_ROLL_COOLDOWN_SEC,
  HERO_ROLL_DURATION_SEC,
  HERO_ROLL_INVULN_SEC,
  HERO_ROLL_SPEED,
  QI_WIDTH_SPECS,
  buildStageFlyingFlags,
  buildStageSpeedMultipliers,
  computeComboCritChance,
  computeReducedDamage,
  getEnemyOrbColor,
  getPotionDef,
  getStageBaseEnemySpeed,
  getStageBossAttack,
  getStageBossHp,
  getStageBossSpeed,
  getStageEnemyAttack,
  getStageEnemyHp,
  getSwordQiColorDef,
  rollEnemyExp,
  rollEnemyStoneDrop,
  type ArmorDef,
  type BattleRuntimeSettings,
  type HealPotionId,
  type PotionId,
  type SwordQiColorDef,
  type WeaponDef,
} from '../data/rpg';
import { createBattleTextures, type BattleTextureSet } from './textures';
import {
  animateSwordsmanRig,
  applySwordsmanEquipment,
  buildStageWorld,
  createCrescentSwordQi,
  createEnemyMesh,
  createEnemyProjectile,
  createSpiritStoneMesh,
  createSwordsman,
  detectSoftwareWebGL,
  groundHeightAt,
  mountStageBackdropPlane,
  type EnemyMeshBundle,
  type SwordsmanRig,
  type WorldAnimatedHandles,
} from './models';
import { soundEngine } from './audio';

export const PLAYER_Z = 8.0;
export const ROAD_HALF_X = 5.5;
export const FIRE_COOLDOWN = 0.25;
/** 戰鬥中主角體積縮小 1/3（保留 2/3 比例與受擊判定半徑） */
export const HERO_SCALE = 2 / 3;

export interface BattlePlayerLoadout {
  maxHp: number;
  attack: number;
  damageReduction: number;
  weapon: WeaponDef;
  armor: ArmorDef;
  qiWidthLevel: 1 | 2 | 3 | 4 | 5;
  potions: Record<PotionId, number>;
  selectedHealPotion: HealPotionId;
  thunderTalismans: number;
  runtimeSettings?: BattleRuntimeSettings;
}

export interface FloatingDamageEvent {
  screenX: number;
  screenY: number;
  text: string;
  kind:
    | 'dmg'
    | 'crit'
    | 'comboCrit'
    | 'headshot'
    | 'weakpoint'
    | 'heal'
    | 'playerDmg'
    | 'fury';
}

export interface StageClearResult {
  killed: number;
  total: number;
  stonesEarned: number;
  expEarned: number;
  demolitionRate?: number;
  demolitionBonus?: number;
  fullClearBonus?: number;
}

export interface BattleHudSnapshot {
  hp: number;
  maxHp: number;
  remaining: number; // X / 10 (decrements on kill OR breach so never deadlocks)
  killed: number;
  breached: number;
  total: number;
  bossActive: boolean;
  bossName: string;
  bossHp: number;
  bossMaxHp: number;
  bossCoreExposed: boolean;
  furyTimer: number;
  furyDuration: number;
  stonesEarned: number;
  expEarned: number;
  potions: Record<PotionId, number>;
  selectedHealPotion: HealPotionId;
  qiWidthLevel: 1 | 2 | 3 | 4 | 5;
  effectiveAttack: number;
  combo: number;
  critChance: number;
  autoFiring: boolean;
  rollCooldown?: number;
  rollMaxCooldown?: number;
}

export interface CrosshairTelemetry {
  x: number;
  y: number;
  locked: boolean;
  lockedScreenX: number;
  lockedScreenY: number;
  fireKick: number; // 0..1 visual pulse on shot
  heroScreenX: number;
  heroScreenY: number;
  heroHpOpacity: number; // 0.35 idle full -> 1.0 for 3s after dmg/heal
}

export interface BattleEngineCallbacks {
  onHudUpdate: (snapshot: BattleHudSnapshot) => void;
  onPlayerDamage: (remainingHp: number, damageTaken: number) => void;
  onBossAppear: (bossName: string) => void;
  onStageClear: (result: StageClearResult) => void;
  onGameOver: (killed: number, total: number) => void;
  onContextLost: () => void;
  onCrosshairFrame: (telemetry: CrosshairTelemetry) => void;
  onFloatingText: (ev: FloatingDamageEvent) => void;
  onExpGain: (amount: number) => void;
  onPotionConsumed: (potionId: PotionId) => void;
  onThunderTalismanChange?: (remaining: number) => void;
}

interface ActiveEnemy {
  id: number;
  bundle: EnemyMeshBundle;
  x: number;
  z: number;
  baseX: number;
  speed: number;
  hp: number;
  maxHp: number;
  attack: number;
  isBoss: boolean;
  isFlying: boolean;
  altitude: number;
  targetAltitude: number;
  age: number;
  phase: number;
  flashTimer: number;
  staggerZ: number;
  dodgeTimer: number;
  dodgeTargetX: number;
  sprintPhase: number;
  attackTimer: number;
  windupTimer: number;
  bossStrafeTimer?: number;
  bossTargetX?: number;
  bossPhase2Barrage?: boolean;
  bossSweepDir?: -1 | 1;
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
  hitIds: Set<number>;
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
  unblockable?: boolean;
}

interface ActiveRollAfterimage {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  age: number;
  life: number;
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
const _aimGround = new THREE.Vector3();

/** Shortest distance from point P to line segment AB (zero allocation). */
function pointToSegmentDistSq(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3,
): number {
  _v1.subVectors(b, a);
  _v2.subVectors(p, a);
  const lenSq = _v1.lengthSq();
  if (lenSq < 1e-6) return p.distanceToSquared(a);
  const t = Math.max(0, Math.min(1, _v2.dot(_v1) / lenSq));
  _v3.copy(a).addScaledVector(_v1, t);
  return p.distanceToSquared(_v3);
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

export class BattleEngine {
  private container: HTMLElement;
  private stage: StageConfig;
  private loadout: BattlePlayerLoadout;
  private callbacks: BattleEngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex: THREE.Texture | null = null;
  private textures: BattleTextureSet;
  private worldHandles: WorldAnimatedHandles;
  private disposeBackdrop: (() => void) | null = null;
  private swordsman: SwordsmanRig;
  private raycaster = new THREE.Raycaster();

  // Shared lightweight particle geometries
  private particleGeo = new THREE.DodecahedronGeometry(0.14, 0);
  private ringGeo = new THREE.RingGeometry(0.32, 0.54, 24);
  private afterimageGeo = new THREE.PlaneGeometry(1.45, 2.35);
  private inkMat = new THREE.MeshBasicMaterial({ color: 0x1b1815, transparent: true });
  private goldSparkMat = new THREE.MeshBasicMaterial({ color: 0xf6cf65, transparent: true });
  private cyanSparkMat = new THREE.MeshBasicMaterial({ color: 0x4ee2ec, transparent: true });
  private emeraldSparkMat = new THREE.MeshBasicMaterial({ color: 0x39c08b, transparent: true });
  private bossSparkMat = new THREE.MeshBasicMaterial({ color: 0xff4e36, transparent: true });

  // Runtime player settings (updatable live via ESC Settings modal)
  private screenShake = true;
  private autoFireToggle = false;
  private doubleTapRoll = true;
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
  private readonly playerY = 0;
  private moveLeft = false;
  private moveRight = false;
  private touchLeft = false;
  private touchRight = false;
  private touchMoveAxis = 0;

  // 禦風翻滾狀態（雙模式統一無跳躍）
  private lastFacingDir: -1 | 1 = 1;
  private lastTapLeftMs = -9999;
  private lastTapRightMs = -9999;
  private rollTimer = 0;
  private rollDir: -1 | 1 = 1;
  private rollCooldownTimer = 0;
  private rollAfterimageAccum = 0;
  private rollHudAccum = 0;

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
  private runDustAccum = 0;

  private combo = 0;
  private bossCoreWasExposed = false;

  private aimPoint = new THREE.Vector3(0, 2.2, -16);
  private lockedEnemyId: number | null = null;
  private lockedScreenX = 0;
  private lockedScreenY = 0;

  private hp = 100;
  private maxHp = 100;
  private heroHpHighlightTimer = 0;
  private playerInvulnTimer = 0;
  private furyTimer = 0;
  private furyHudAccum = 0;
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

  private spawnedCount = 0;
  private killedCount = 0;
  private breachedCount = 0;
  private spawnTimer = 0.35;
  private nextEnemyId = 1;
  private bossSpawned = false;
  private stageSpeedMults: number[] = [];
  private stageFlyingFlags: boolean[] = [];

  private enemies: ActiveEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private enemyProjectiles: ActiveEnemyProjectile[] = [];
  private spiritStones: ActiveSpiritStone[] = [];
  private rollAfterimages: ActiveRollAfterimage[] = [];
  private particles: ActiveParticle[] = [];
  private shockRings: ActiveShockRing[] = [];

  private width = 1;
  private height = 1;

  // Bound event listeners for clean disposal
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
  ) {
    this.container = container;
    this.stage = stage;
    this.loadout = loadout;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

    this.maxHp = Math.max(1, Math.round(loadout.maxHp));
    this.hp = this.maxHp;
    this.potions = { ...loadout.potions };
    this.selectedHealPotion = loadout.selectedHealPotion;

    const normalCount = stage.hasBoss
      ? Math.max(0, stage.totalEnemies - 1)
      : stage.totalEnemies;
    this.stageSpeedMults = buildStageSpeedMultipliers(normalCount);
    this.stageFlyingFlags = buildStageFlyingFlags(normalCount, stage.themeId);

    this.width = Math.max(1, container.clientWidth);
    this.height = Math.max(1, container.clientHeight);
    this.pointerClientX = this.width * 0.5;
    this.pointerClientY = this.height * 0.42;

    // 1. WebGLRenderer adhering strictly to r160+ modern color pipeline & software guard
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

    // 2. Scene, horizon-matched exponential fog & studio RoomEnvironment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(stage.fogColor);
    this.scene.fog = new THREE.FogExp2(stage.fogColor, stage.fogDensity);

    try {
      const pmrem = new THREE.PMREMGenerator(this.renderer);
      this.envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
      this.scene.environment = this.envTex;
      pmrem.dispose();
    } catch {
      this.envTex = null;
    }

    // 3. Third-person behind-the-back slightly elevated follow camera
    this.camera = new THREE.PerspectiveCamera(
      52,
      this.width / this.height,
      0.2,
      220,
    );
    this.camera.position.set(0, 4.45, PLAYER_Z + 8.6);
    this.camera.lookAt(0, 2.25, -18);

    // 4. Balanced 3-point warm/cool lighting rig
    const hemi = new THREE.HemisphereLight(
      stage.ambientSky,
      stage.ambientGround,
      stage.isDarkSky ? 1.15 : 1.32,
    );
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(
      stage.keyLightColor,
      stage.keyLightIntensity,
    );
    keyLight.position.set(14, 28, 12);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 4;
      keyLight.shadow.camera.far = 80;
      keyLight.shadow.camera.left = -16;
      keyLight.shadow.camera.right = 16;
      keyLight.shadow.camera.top = 24;
      keyLight.shadow.camera.bottom = -20;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.02;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(stage.rimLightColor, 0.72);
    rimLight.position.set(-12, 14, -26);
    this.scene.add(rimLight);

    // 5. Procedural textures, outdoor world, 9-stage hand-painted backdrop plane, and hero swordsman
    if (loadout.runtimeSettings) {
      this.screenShake = loadout.runtimeSettings.screenShake;
      this.autoFireToggle = loadout.runtimeSettings.autoFireToggle;
      this.doubleTapRoll = loadout.runtimeSettings.doubleTapRoll ?? true;
      this.swordQiColor = getSwordQiColorDef(
        loadout.runtimeSettings.swordQiColorId,
      );
      this.cyanSparkMat.color.setHex(this.swordQiColor.edgeColor);
    }

    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createBattleTextures(stage, maxAniso);
    this.worldHandles = buildStageWorld(this.scene, stage, this.textures);
    this.disposeBackdrop = mountStageBackdropPlane(this.scene, stage.id);
    this.swordsman = createSwordsman(this.textures.shadow, maxAniso);
    applySwordsmanEquipment(
      this.swordsman,
      loadout.weapon,
      loadout.armor,
      this.swordQiColor,
    );
    this.swordsman.root.scale.setScalar(HERO_SCALE);
    this.swordsman.root.position.set(0, groundHeightAt(PLAYER_Z), PLAYER_Z);
    this.scene.add(this.swordsman.root);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    // 6. Bind keyboard, mouse, resize & WebGL context loss handlers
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

    // Push initial HUD snapshot & start loop
    this.emitHud();
    this.lastTime = performance.now();
    this.scheduleNextTick();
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
    }
    const prevAuto = this.autoFireToggle;
    this.autoFireToggle = settings.autoFireToggle;
    if (prevAuto && !this.autoFireToggle && this.autoFiring) {
      this.autoFiring = false;
      this.emitHud();
    }
    this.doubleTapRoll = settings.doubleTapRoll ?? true;
    this.swordQiColor = getSwordQiColorDef(settings.swordQiColorId);
    this.cyanSparkMat.color.setHex(this.swordQiColor.edgeColor);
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
    this.rollTimer = HERO_ROLL_DURATION_SEC;
    this.rollCooldownTimer = HERO_ROLL_COOLDOWN_SEC;
    this.rollAfterimageAccum = 0.09;
    this.playerInvulnTimer = Math.max(
      this.playerInvulnTimer,
      HERO_ROLL_INVULN_SEC,
    );
    this.playerVelX = dir * HERO_ROLL_SPEED;

    soundEngine.playDodgeRoll();
    _v1.set(this.playerX, groundHeightAt(PLAYER_Z) + 0.12, PLAYER_Z);
    this.spawnBurst(_v1, 5, 'ink', 3.4);
    this.emitHud();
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

  public setTouchAimAndFire(clientX: number, clientY: number, firing: boolean): void {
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
    this.camera.aspect = this.width / this.height;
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

    _v1.set(this.playerX, groundHeightAt(PLAYER_Z) + 1.6 * HERO_SCALE, PLAYER_Z);
    this.spawnBurst(_v1, 14, 'emerald', 5.2);
    this.spawnShockRing(_v1, 2.4, 0x39c08b);
    soundEngine.playPotionUse('heal');

    _v2.set(this.playerX, groundHeightAt(PLAYER_Z) + 3.05 * HERO_SCALE, PLAYER_Z);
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

    _v1.set(this.playerX, groundHeightAt(PLAYER_Z) + 1.7 * HERO_SCALE, PLAYER_Z);
    this.spawnBurst(_v1, 18, 'gold', 7.2);
    this.spawnBurst(_v1, 12, 'cyan', 6.4);
    this.spawnShockRing(_v1, 3.6, 0xffe07a);
    soundEngine.playPotionUse('fury');

    _v2.set(this.playerX, groundHeightAt(PLAYER_Z) + 3.3 * HERO_SCALE, PLAYER_Z);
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
    // Allow snappy instant first shot on click when cooldown is ready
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
        if (this.furyTimer > 0) {
          this.furyTimer = Math.max(0, this.furyTimer - dt);
          this.furyHudAccum += dt;
          if (this.furyTimer === 0 || this.furyHudAccum >= 0.16) {
            this.furyHudAccum = 0;
            this.emitHud();
          }
        }
        if (this.rollCooldownTimer > 0) {
          this.rollCooldownTimer = Math.max(0, this.rollCooldownTimer - dt);
          this.rollHudAccum += dt;
          if (this.rollCooldownTimer === 0 || this.rollHudAccum >= 0.14) {
            this.rollHudAccum = 0;
            this.emitHud();
          }
        }
        this.updatePlayer(dt);
        this.updateAim();
        this.updateSpawning(dt);
        this.updateFiring(dt);
        this.updateEnemies(dt);
        this.updateProjectiles(dt);
        this.updateEnemyProjectiles(dt);
      } else {
        // Gentle idle sword/robe sway after stage clear/game over
        this.updatePlayerIdleVisuals(dt);
      }

      this.updateRollAfterimages(dt);
      this.updateSpiritStones(dt);
      this.updateParticles(dt);
      this.updateCamera(dt);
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
      c.mesh.position.x = c.baseX + Math.sin(t * c.speed + c.phase) * 3.2;
    }
    for (const w of this.worldHandles.wisps) {
      w.mesh.position.y = w.baseY + Math.sin(t * 2.1 + w.phase) * 0.45;
      w.mesh.rotation.y += dt * 1.4;
    }
    if (this.worldHandles.groundArray) {
      this.worldHandles.groundArray.rotation.z += dt * 0.14;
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
      groundHeightAt(PLAYER_Z) + 1.05 * HERO_SCALE,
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

  private updatePlayer(dt: number): void {
    const baseY = groundHeightAt(PLAYER_Z);

    if (this.rollTimer > 0) {
      this.rollTimer = Math.max(0, this.rollTimer - dt);
      this.rollAfterimageAccum += dt;
      if (this.rollAfterimageAccum >= 0.085) {
        this.rollAfterimageAccum = 0;
        if (this.rollAfterimages.length < 10) {
          this.spawnRollAfterimage();
        }
      }
      this.playerVelX = this.rollDir * HERO_ROLL_SPEED;
      this.playerX = THREE.MathUtils.clamp(
        this.playerX + this.playerVelX * dt,
        -ROAD_HALF_X,
        ROAD_HALF_X,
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
      const maxSpeed = 10.6;
      const targetVel = input * maxSpeed;
      this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVel, 12, dt);
      if (input === 0 && Math.abs(this.playerVelX) < 0.12) {
        this.playerVelX = 0;
      }

      this.playerX = THREE.MathUtils.clamp(
        this.playerX + this.playerVelX * dt,
        -ROAD_HALF_X,
        ROAD_HALF_X,
      );
      if (
        (this.playerX <= -ROAD_HALF_X && this.playerVelX < 0) ||
        (this.playerX >= ROAD_HALF_X && this.playerVelX > 0)
      ) {
        this.playerVelX = 0;
      }
    }

    this.swordsman.root.position.set(this.playerX, baseY, PLAYER_Z);
    this.swordsman.shadow.position.y = 0.03 / HERO_SCALE;
    this.swordsman.shadow.scale.setScalar(1);
    this.swordsman.shadowMat.opacity = 0.7;

    if (this.rollTimer <= 0 && Math.abs(this.playerVelX) > 3.2) {
      this.runDustAccum += dt;
      if (this.runDustAccum >= 0.085) {
        this.runDustAccum = 0;
        _v1.set(
          this.playerX - Math.sign(this.playerVelX) * 0.28,
          baseY + 0.08,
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
        rollDuration: HERO_ROLL_DURATION_SEC,
        rollDir: this.rollDir,
      },
      dt,
    );
  }

  private getEnemyBaseY(enemy: ActiveEnemy): number {
    return groundHeightAt(enemy.z) + enemy.bundle.body.position.y;
  }

  private getEnemyCenterY(enemy: ActiveEnemy): number {
    return this.getEnemyBaseY(enemy) + enemy.bundle.centerHeight;
  }

  private updateAim(): void {
    _ndc.set(
      (this.pointerClientX / this.width) * 2 - 1,
      -(this.pointerClientY / this.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(_ndc, this.camera);

    // 1. 全身垂直軸線磁吸鎖定（準星瞄準頭部會鎖定頭部區域，瞄準胸腹則鎖定胸腹）
    let bestEnemy: ActiveEnemy | null = null;
    let bestAimY = 0;
    let bestScore = Infinity;
    const ray = this.raycaster.ray;

    for (const enemy of this.enemies) {
      const baseY = this.getEnemyBaseY(enemy);
      const totalH = enemy.bundle.bodyHeight * enemy.bundle.body.scale.y;
      const topY = baseY + totalH;
      const centerY = baseY + totalH * 0.5;
      _v4.set(enemy.x, centerY, enemy.z);

      // Ignore enemies behind camera
      _v2.subVectors(_v4, ray.origin);
      const along = _v2.dot(ray.direction);
      if (along <= 1.0) continue;

      // 依射線抵達敵人深度 z 的交點高度進行垂直鎖定，保留瞄頭精準度
      const tPlane =
        Math.abs(ray.direction.z) > 1e-4
          ? (enemy.z - ray.origin.z) / ray.direction.z
          : along;
      const probeDist = tPlane > 1 ? tPlane : along;
      _closest.copy(ray.origin).addScaledVector(ray.direction, probeDist);
      const dx = _closest.x - enemy.x;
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
      const magnetRadius = enemy.isBoss
        ? 2.25
        : Math.max(
            enemy.bundle.hitRadius * (enemy.isFlying ? 0.88 : 0.76),
            enemy.isFlying ? 0.88 : 0.78,
          );

      if (perpDist <= magnetRadius) {
        const score = perpDist + along * 0.015;
        if (score < bestScore) {
          bestScore = score;
          bestEnemy = enemy;
          bestAimY = clampedY;
        }
      }
    }

    if (bestEnemy) {
      this.aimPoint.set(bestEnemy.x, bestAimY, bestEnemy.z);
      this.lockedEnemyId = bestEnemy.id;

      // Project locked aim point to screen space for subtle HUD lock indicator
      _v1.copy(this.aimPoint).project(this.camera);
      this.lockedScreenX = ((_v1.x + 1) * 0.5) * this.width;
      this.lockedScreenY = ((-_v1.y + 1) * 0.5) * this.height;
    } else {
      this.lockedEnemyId = null;
      // Intersect ray with approximate chest-height ascending plane over stairway
      let hitDist = 34;
      const denom = ray.direction.y + ray.direction.z * 0.125;
      if (Math.abs(denom) > 0.001) {
        const num = 1.9 - ray.origin.y + (5.5 - ray.origin.z) * 0.125;
        const t = num / denom;
        if (t > 4 && t < 68) {
          hitDist = t;
        }
      }
      _aimGround.copy(ray.origin).addScaledVector(ray.direction, hitDist);
      // Clamp aim point forward of player
      if (_aimGround.z > PLAYER_Z - 4) {
        _aimGround.z = PLAYER_Z - 14;
      }
      _aimGround.x = THREE.MathUtils.clamp(_aimGround.x, -11, 11);
      _aimGround.y = THREE.MathUtils.clamp(
        _aimGround.y,
        groundHeightAt(_aimGround.z) + 0.8,
        groundHeightAt(_aimGround.z) + 13,
      );
      this.aimPoint.copy(_aimGround);
    }
  }

  private updateFiring(dt: number): void {
    if (this.fireTimer > 0) {
      this.fireTimer -= dt;
    }
    if ((this.isFiring || this.autoFiring) && this.fireTimer <= 0) {
      this.fireSwordQi();
    }
  }

  private fireSwordQi(): void {
    this.fireTimer = FIRE_COOLDOWN;
    this.swordRecoil = 1.0;
    this.fireKick = 1.0;
    this.slashIndex += 1;

    // World origin at tip of floating spirit sword (scaled to hero rig)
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
    // Alternating subtle calligraphy slash tilt (flatter on wide blades for horizontal cleave)
    const tiltAngles =
      activeWidth >= 4
        ? [0.06, -0.06, 0.02, -0.08, 0.08]
        : [0.22, -0.26, 0.04, -0.35, 0.32];
    mesh.rotateZ(tiltAngles[this.slashIndex % tiltAngles.length]);
    this.scene.add(mesh);

    const speed = 62;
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
      hitIds: new Set<number>(),
      postHitTimer: 0,
    });

    // Clean sword-qi launch (no blue bubble particles beside the sword)
    soundEngine.playSwordSlash();
  }

  private updateSpawning(dt: number): void {
    if (this.spawnedCount >= this.stage.totalEnemies) return;

    // Stage 9 final 10th enemy is the Boss「九天魔尊」— wait until the 9 guards are cleared/nearly cleared
    const isNextBoss =
      this.stage.hasBoss && this.spawnedCount === this.stage.totalEnemies - 1;
    if (isNextBoss) {
      if (this.enemies.length > 0) return;
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnEnemy(true);
      }
      return;
    }

    if (this.enemies.length >= this.stage.maxConcurrent) return;

    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnEnemy(false);
      // Slight natural jitter except Stage 7 disciplined formation march
      const jitter =
        this.stage.behavior === 'formation' ? 0 : (Math.random() - 0.5) * 0.38;
      this.spawnTimer = Math.max(0.7, this.stage.spawnInterval + jitter);
    }
  }

  private spawnEnemy(isBoss: boolean): void {
    const idx = this.spawnedCount;
    this.spawnedCount += 1;

    let spawnX = 0;
    let spawnZ = -36.5;
    if (isBoss) {
      spawnX = 0;
      spawnZ = -36.5;
      this.bossSpawned = true;
    } else {
      // Wide random far-range spawn area: X in [-5.2, +5.2], Z in [-42, -34]
      let bestX = (Math.random() * 2 - 1) * 5.2;
      let bestZ = -42 + Math.random() * 8;
      let bestMinDist = -1;
      for (let attempt = 0; attempt < 5; attempt++) {
        const cx = (Math.random() * 2 - 1) * 5.2;
        const cz = -42 + Math.random() * 8;
        let minDist = Infinity;
        for (const existing of this.enemies) {
          const d = Math.hypot(existing.x - cx, existing.z - cz);
          if (d < minDist) minDist = d;
        }
        if (minDist > bestMinDist) {
          bestMinDist = minDist;
          bestX = cx;
          bestZ = cz;
        }
        if (minDist >= 2.8) break;
      }
      spawnX = bestX;
      spawnZ = bestZ;
    }

    const isFlying = !isBoss && Boolean(this.stageFlyingFlags[idx]);
    const targetAltitude = isFlying ? 2.25 + Math.random() * 2.55 : 0;
    const startAltitude = isFlying ? targetAltitude + 2.8 : 0;

    const bundle = createEnemyMesh(
      this.stage,
      idx,
      isBoss,
      this.textures,
      isFlying,
    );
    const sy = groundHeightAt(spawnZ);
    bundle.group.position.set(spawnX, sy, spawnZ);
    if (isFlying) {
      bundle.body.position.y = startAltitude;
      bundle.hpBarBg.position.y = bundle.hpBarBaseY + startAltitude;
    }
    this.scene.add(bundle.group);

    // 1.5x exponential HP/ATK scaling per stage (Boss = 3x HP & 1.5x ATK of Stage 9)
    const maxHp = isBoss
      ? getStageBossHp(this.stage.id)
      : getStageEnemyHp(this.stage.id);
    const attack = isBoss
      ? getStageBossAttack(this.stage.id)
      : getStageEnemyAttack(this.stage.id);
    // 2x slower baseline + 10% faster per stage + 10%~50% per-enemy speed tier variation
    const speedMult = this.stageSpeedMults[idx] ?? 1;
    const speed = isBoss
      ? getStageBossSpeed()
      : getStageBaseEnemySpeed(this.stage.id) * speedMult;

    this.enemies.push({
      id: this.nextEnemyId++,
      bundle,
      x: spawnX,
      z: spawnZ,
      baseX: spawnX,
      speed,
      hp: maxHp,
      maxHp,
      attack,
      isBoss,
      isFlying,
      altitude: startAltitude,
      targetAltitude,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      staggerZ: 0,
      dodgeTimer: 1.4 + Math.random() * 1.1,
      dodgeTargetX: spawnX,
      sprintPhase: Math.random() * Math.PI * 2,
      attackTimer: isBoss
        ? 1.4
        : Math.max(1.4, 3.3 - this.stage.id * 0.16) + Math.random() * 1.8,
      windupTimer: 0,
      bossStrafeTimer: isBoss ? 0.9 : 0,
      bossTargetX: isBoss ? (Math.random() < 0.5 ? -3.4 : 3.4) : spawnX,
      bossPhase2Barrage: false,
      bossSweepDir: 1,
    });

    // Dramatic ink spawn mist puff (elevated for airborne swoop-in demons)
    _v1.set(spawnX, sy + startAltitude + (isBoss ? 3.2 : 1.5), spawnZ);
    this.spawnBurst(_v1, isBoss ? 24 : 8, isBoss ? 'boss' : 'ink', isBoss ? 11 : 5);

    if (isBoss) {
      this.shakeIntensity = 0.45;
      soundEngine.playBossWarning();
      this.callbacks.onBossAppear(this.stage.bossName ?? '九天魔尊');
      this.emitHud();
    }
  }

  private updateEnemies(dt: number): void {
    for (let i = this.enemies.length - 1; i >= 0; i--) {
      const e = this.enemies[i];
      e.age += dt;

      // Forward movement (with brief knockback stagger recovery)
      let currentSpeed = e.speed;
      if (e.staggerZ > 0) {
        e.staggerZ = Math.max(0, e.staggerZ - dt * 5.2);
        currentSpeed *= 0.25;
      }

      if (e.isBoss) {
        // 第 9 關大魔王「九天魔尊」：主動中高頻橫向游擊與急閃走位，杜絕玩家站樁無腦命中
        const isPhase2 = e.hp <= e.maxHp * 0.5;
        e.z += currentSpeed * dt;
        e.bossStrafeTimer = (e.bossStrafeTimer ?? 0) - dt;
        const limitX = ROAD_HALF_X - 0.95;
        if ((e.bossStrafeTimer ?? 0) <= 0) {
          e.bossStrafeTimer = (isPhase2 ? 0.72 : 1.05) + Math.random() * 0.48;
          const jumpSpan = (isPhase2 ? 3.6 : 2.8) + Math.random() * 2.8;
          const dir =
            e.x > 1.8 ? -1 : e.x < -1.8 ? 1 : Math.random() < 0.5 ? -1 : 1;
          e.bossTargetX = THREE.MathUtils.clamp(
            e.x + dir * jumpSpan,
            -limitX,
            limitX,
          );
        }
        e.x = THREE.MathUtils.damp(
          e.x,
          e.bossTargetX ?? 0,
          isPhase2 ? 4.3 : 3.2,
          dt,
        );
      } else {
        switch (this.stage.behavior) {
          case 'sine': {
            e.z += currentSpeed * dt;
            e.x = THREE.MathUtils.clamp(
              e.baseX + Math.sin(e.age * 2.55 + e.phase) * 2.45,
              -ROAD_HALF_X + 0.5,
              ROAD_HALF_X - 0.5,
            );
            break;
          }
          case 'sprint': {
            const burst = Math.sin(e.age * 2.9 + e.sprintPhase) > 0.35 ? 1.52 : 0.76;
            e.z += currentSpeed * burst * dt;
            break;
          }
          case 'dodge': {
            e.z += currentSpeed * dt;
            e.dodgeTimer -= dt;
            if (e.dodgeTimer <= 0 && e.z < PLAYER_Z - 6) {
              e.dodgeTimer = 1.15 + Math.random() * 0.9;
              const jump = (Math.random() > 0.5 ? 1 : -1) * (2.2 + Math.random() * 1.4);
              e.dodgeTargetX = THREE.MathUtils.clamp(
                e.x + jump,
                -ROAD_HALF_X + 0.6,
                ROAD_HALF_X - 0.6,
              );
            }
            e.x = THREE.MathUtils.damp(e.x, e.dodgeTargetX, 7.5, dt);
            break;
          }
          case 'guard': {
            e.z += currentSpeed * dt;
            e.x = THREE.MathUtils.clamp(
              e.baseX + Math.sin(e.age * 1.65 + e.phase) * 1.35,
              -ROAD_HALF_X + 0.6,
              ROAD_HALF_X - 0.6,
            );
            break;
          }
          default: {
            e.z += currentSpeed * dt;
            break;
          }
        }
      }

      const gy = groundHeightAt(e.z);
      e.bundle.group.position.set(e.x, gy, e.z);

      // Lively walk bob / genuine airborne swoop & flapping wings animation
      if (e.isFlying) {
        e.altitude = THREE.MathUtils.damp(e.altitude, e.targetAltitude, 1.85, dt);
        const hoverY = e.altitude + Math.sin(e.age * 2.4 + e.phase) * 0.58;
        e.bundle.body.position.y = hoverY;
        e.bundle.body.rotation.z = Math.sin(e.age * 2.8 + e.phase) * 0.11;
        e.bundle.hpBarBg.position.y = e.bundle.hpBarBaseY + hoverY;

        // Soften & shrink ground contact shadow as demon flies higher
        const altFactor = THREE.MathUtils.clamp(hoverY / 6.5, 0, 1);
        e.bundle.shadow.scale.setScalar(1 - altFactor * 0.36);
        (e.bundle.shadow.material as THREE.MeshBasicMaterial).opacity =
          0.5 * (1 - altFactor * 0.62);

        if (e.bundle.leftWing && e.bundle.rightWing) {
          const flap = Math.sin(e.age * 10.5 + e.phase) * 0.52;
          const sweep = Math.cos(e.age * 10.5 + e.phase) * 0.18;
          e.bundle.leftWing.rotation.z = flap;
          e.bundle.rightWing.rotation.z = -flap;
          e.bundle.leftWing.rotation.y = sweep;
          e.bundle.rightWing.rotation.y = -sweep;
        }
      } else {
        const isHover =
          this.stage.themeId === 'ghost_ferry' || this.stage.themeId === 'jade_pond';
        const bob = isHover
          ? 0.25 + Math.sin(e.age * 4.2 + e.phase) * 0.2
          : Math.abs(Math.sin(e.age * (e.isBoss ? 4.2 : 8.2) + e.phase)) *
            (e.isBoss ? 0.22 : 0.16);
        e.bundle.body.position.y = bob;
        e.bundle.body.rotation.z =
          Math.sin(e.age * (e.isBoss ? 2.1 : 6.2) + e.phase) * (e.isBoss ? 0.04 : 0.07);
        e.bundle.hpBarBg.position.y = e.bundle.hpBarBaseY;
      }

      if (e.bundle.leftArm && e.bundle.rightArm) {
        const swing = Math.sin(e.age * (e.isBoss ? 4.0 : 8.0) + e.phase) * 0.35;
        e.bundle.leftArm.rotation.x = swing;
        e.bundle.rightArm.rotation.x = -swing;
      }
      if (e.bundle.halo) {
        e.bundle.halo.rotation.z += dt * (e.isBoss ? 1.4 : 2.2);
      }

      // Hit-flash emissive recovery (or brief crimson wind-up telegraph before firing)
      const windupMax = e.isBoss ? BOSS_CORE_WINDUP_SEC : 0.28;
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        const f = e.flashTimer / 0.13;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(e.isBoss ? 0xffc86b : 0xfff0c4);
          mat.emissiveIntensity = f * 1.35;
        }
      } else if (e.windupTimer > 0) {
        const w = 1 - e.windupTimer / windupMax;
        const pulseColor = getEnemyOrbColor(this.stage.id, e.isBoss);
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(pulseColor);
          mat.emissiveIntensity = 0.28 + w * 0.92;
        }
      } else {
        for (const mat of e.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      // Stage 9 Boss「魔核破綻」visual telegraph on chest core during windup window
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

      // Enemy ranged attack scheduling (only when in clear dodgeable front range)
      if (e.z >= -32 && e.z <= -2.5) {
        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            e.windupTimer = 0;
            this.fireEnemyProjectile(e);
            const isBossPhase2 = e.isBoss && e.hp <= e.maxHp * 0.5;
            const baseCd = e.isBoss
              ? isBossPhase2
                ? 1.65
                : 2.05
              : Math.max(2.1, 4.1 - this.stage.id * 0.18);
            e.attackTimer = baseCd + Math.random() * (e.isBoss ? 0.45 : 1.5);
          }
        } else {
          e.attackTimer -= dt;
          const maxOrbs = e.isBoss
            ? 12
            : this.stage.id <= 3
              ? 2
              : this.stage.id <= 6
                ? 3
                : 4;
          if (e.attackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
            e.windupTimer = windupMax;
          }
        }
      }

      // Billboarding floating HP bar on damaged multi-HP non-boss enemies
      if (e.bundle.hpBarBg.visible) {
        e.bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
      }

      // Check defense-line breach (Z >= PLAYER_Z): deduct demon's ATK (with armor reduction) & disperse
      if (e.z >= PLAYER_Z) {
        const breachAtk = e.attack;
        _v1.set(e.x, this.getEnemyCenterY(e), e.z);
        this.spawnBurst(_v1, 14, 'ink', 7.5);
        this.removeEnemyAt(i);

        this.breachedCount += 1;
        this.applyPlayerDamage(breachAtk, true);
        if (this.ended) return;
        this.checkStageClear();
      }
    }

    const bossNowExposed = this.enemies.some(
      (en) => en.isBoss && en.windupTimer > 0,
    );
    if (bossNowExposed !== this.bossCoreWasExposed) {
      this.bossCoreWasExposed = bossNowExposed;
      this.emitHud();
    }
  }

  private fireEnemyProjectile(enemy: ActiveEnemy): void {
    const sy = this.getEnemyCenterY(enemy);
    const origin = new THREE.Vector3(enemy.x, sy, enemy.z + (enemy.isBoss ? 1.2 : 0.5));
    const orbColor = getEnemyOrbColor(this.stage.id, enemy.isBoss);

    const speed =
      (enemy.isBoss ? 16.5 : Math.min(20, 12.8 + this.stage.id * 0.72)) * 0.75;

    const target = new THREE.Vector3(
      this.playerX,
      groundHeightAt(PLAYER_Z) + 1.35 * HERO_SCALE,
      PLAYER_Z,
    );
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
        enemy.bossSweepDir === -1
          ? [...anglesDeg].reverse()
          : anglesDeg;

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
        unblockable: false,
      });
    }

    this.spawnBurst(origin, enemy.isBoss ? 8 : 4, 'boss', 3.8);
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

    // Player hitbox lifts vertically during Space aerial jump so low orbs can be leaped over!
    const playerCenterY =
      groundHeightAt(PLAYER_Z) + this.playerY + 1.35 * HERO_SCALE;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.age += dt;
      ep.prevPos.copy(ep.pos);
      ep.pos.addScaledVector(ep.vel, dt);
      ep.mesh.position.copy(ep.pos);
      // Orient +Z along flight vector so the 1.4-unit tapered gradient trail streams backward along -Z
      _v3.copy(ep.pos).add(ep.vel);
      ep.mesh.lookAt(_v3);

      // Check collision against player dodge hitbox (shrunk by 1/3 alongside HERO_SCALE; orb radius preserved)
      _v4.set(this.playerX, playerCenterY, PLAYER_Z);
      const hitRad = 0.68 * HERO_SCALE + ep.radius;
      const hitPlayer =
        this.playerInvulnTimer <= 0 &&
        pointToSegmentDistSq(_v4, ep.prevPos, ep.pos) <= hitRad * hitRad;

      if (hitPlayer) {
        const orbAtk = ep.attack;
        this.spawnBurst(ep.pos, 12, 'boss', 6.2);
        this.spawnShockRing(ep.pos, 2.2, 0xd93829);
        this.disposeEnemyProjectileAt(i);
        this.applyPlayerDamage(orbAtk, false);
        if (this.ended) return;
        continue;
      }

      if (ep.age > 6.5 || ep.pos.z > PLAYER_Z + 8) {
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

  private applyPlayerDamage(rawAttack: number, ignoreInvuln: boolean): void {
    if (!ignoreInvuln && this.playerInvulnTimer > 0) return;
    const taken = computeReducedDamage(rawAttack, this.loadout.damageReduction);
    this.hp = Math.max(0, this.hp - taken);
    this.heroHpHighlightTimer = 3.0;
    this.playerInvulnTimer = 0.72;
    this.shakeIntensity = 0.55;
    soundEngine.playDamage();

    _v2.set(
      this.playerX,
      groundHeightAt(PLAYER_Z) + this.playerY + 3.0 * HERO_SCALE,
      PLAYER_Z,
    );
    this.emitFloatingTextAtWorld(_v2, `-${taken}`, 'playerDmg');

    this.callbacks.onPlayerDamage(this.hp, taken);
    this.emitHud();

    if (this.hp <= 0) {
      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
      this.autoFiring = false;
      this.callbacks.onGameOver(this.killedCount, this.stage.totalEnemies);
    }
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      p.age += dt;
      p.prevPos.copy(p.pos);

      // Gentle magnetic homing toward the enemy that was locked when fired
      if (p.targetId !== null) {
        const tgt = this.enemies.find((en) => en.id === p.targetId);
        if (tgt && tgt.z < p.pos.z + 2) {
          _v1.set(tgt.x, this.getEnemyCenterY(tgt), tgt.z);
          _v2.subVectors(_v1, p.pos).normalize();
          const speed = p.vel.length();
          p.vel.lerp(_v2.multiplyScalar(speed), Math.min(1, dt * 8.5));
          p.vel.setLength(speed);
        }
      }

      p.pos.addScaledVector(p.vel, dt);
      p.mesh.position.copy(p.pos);
      // Keep elongated sharp needle sword qi pointing directly along its flight direction
      _v3.copy(p.pos).add(p.vel);
      p.mesh.lookAt(_v3);

      // Full-body vertical cylinder collision + top 28% headshot 1.5x critical!
      if (p.hitIds.size > 0) {
        p.postHitTimer += dt;
      }
      let shouldRemove = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        if (p.hitIds.has(e.id)) continue;

        // Check Boss exposed chest core weakpoint (魔核破綻 — 3× damage during windup takes priority)
        if (e.isBoss && e.windupTimer > 0 && e.bundle.bossCore) {
          e.bundle.bossCore.getWorldPosition(_v2);
          const coreRad = 1.45 + p.extraHitRadius * 0.55;
          if (pointToSegmentDistSq(_v2, p.prevPos, p.pos) <= coreRad * coreRad) {
            p.hitIds.add(e.id);
            this.damageEnemy(j, _v2.clone(), p.damage, p.isFury, true, false);
            if (!p.canSweepMultiple || p.hitIds.size >= p.maxSweepHits) {
              shouldRemove = true;
              break;
            }
            continue;
          }
        }

        const baseY = this.getEnemyBaseY(e);
        const totalH = Math.max(0.8, e.bundle.bodyHeight * e.bundle.body.scale.y);
        const topY = baseY + totalH;
        const rad =
          (e.isBoss ? 1.35 : Math.max(0.82, e.bundle.hitRadius * 0.68)) +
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
          const clampedY = THREE.MathUtils.clamp(cylHit.hitY, baseY, topY);
          const heightRatio = (clampedY - baseY) / totalH;
          const isHeadshot = heightRatio >= 1 - HEADSHOT_TOP_RATIO;
          _v4.set(e.x, clampedY, e.z);
          p.hitIds.add(e.id);
          this.damageEnemy(j, _v4.clone(), p.damage, p.isFury, false, isHeadshot);
          if (!p.canSweepMultiple || p.hitIds.size >= p.maxSweepHits) {
            shouldRemove = true;
            break;
          }
        }
      }

      if (
        shouldRemove ||
        (p.hitIds.size > 0 && p.postHitTimer >= 0.085) ||
        p.age > 1.45 ||
        p.pos.z < -58
      ) {
        // Missed shot (expired / left screen without hitting any enemy) resets combo
        if (p.hitIds.size === 0 && this.combo > 0) {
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
    const jitterX = isDmgKind ? (Math.random() - 0.5) * 32 : 0;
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
    isHeadshot = false,
  ): void {
    const e = this.enemies[enemyIndex];
    if (!e) return;

    // Increment combo & evaluate combo crit (+15% per 10 combo -> 1.8× damage)
    this.combo += 1;
    const critChance = computeComboCritChance(this.combo);
    const isComboCrit = critChance > 0 && Math.random() < critChance;

    let finalDamage = baseDamage;
    if (isWeakpoint) {
      finalDamage = Math.round(finalDamage * BOSS_CORE_DAMAGE_MULT);
    } else if (isHeadshot) {
      finalDamage = Math.round(finalDamage * HEADSHOT_DAMAGE_MULT);
    }
    if (isComboCrit) {
      finalDamage = Math.round(finalDamage * CRIT_DAMAGE_MULT);
    }
    finalDamage = Math.max(1, finalDamage);

    e.hp = Math.max(0, e.hp - finalDamage);
    e.flashTimer = 0.13;
    e.staggerZ = e.isBoss ? 0.1 : 0.42;
    if (!e.isBoss) {
      e.z = Math.max(-42, e.z - 0.48);
    }

    // Floating vivid damage number projected to 2D HUD canvas
    _v2.set(hitPos.x, hitPos.y + (e.isBoss ? 1.8 : 0.75), hitPos.z);
    if (isWeakpoint) {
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

    // Hit sparks tinted with player's chosen sword-qi color (+ gold on kill/weakpoint/headshot)
    this.spawnBurst(
      hitPos,
      killed ? (e.isBoss ? 34 : 16) : isWeakpoint || isHeadshot ? 14 : 7,
      isWeakpoint || isHeadshot || isComboCrit || killed ? 'gold' : 'cyan',
      killed ? 9.5 : isWeakpoint ? 8.4 : isHeadshot ? 7.6 : 6.2,
    );
    this.spawnBurst(
      hitPos,
      killed ? (e.isBoss ? 28 : 14) : 4,
      'ink',
      killed ? 8.5 : 5.2,
    );
    this.spawnShockRing(
      hitPos,
      killed
        ? e.isBoss
          ? 7.5
          : 3.2
        : isWeakpoint
          ? 3.8
          : isHeadshot
            ? 3.0
            : isComboCrit
              ? 2.6
              : 1.85,
      isWeakpoint || isHeadshot
        ? 0xffe44d
        : killed
          ? 0xe8bc52
          : this.swordQiColor.edgeColor,
    );

    if (killed) {
      const killX = e.x;
      const killZ = e.z;
      const killAltitude = e.isFlying ? Math.max(0, e.bundle.body.position.y) : 0;
      const wasBoss = e.isBoss;
      this.shakeIntensity = Math.max(this.shakeIntensity, wasBoss ? 0.65 : 0.16);
      this.removeEnemyAt(enemyIndex);
      this.killedCount += 1;

      // Grant EXP immediately & allow live mid-battle level-up
      const expGain = rollEnemyExp(wasBoss);
      this.expEarned += expGain;
      this.callbacks.onExpGain(expGain);

      // Scatter glowing spirit stones (8~18 crystals) onto the stone stairway (raining down if airborne)
      const drop = rollEnemyStoneDrop(this.stage.id, wasBoss);
      this.stonesEarned += drop.totalStones;
      this.spawnSpiritStones(killX, killZ, drop.particleCount, wasBoss, killAltitude);

      this.emitHud();
      this.checkStageClear();
    } else {
      // Drain full red HP bar into solid black strictly proportional to damage taken
      const ratio = Math.max(0, Math.min(1, e.hp / e.maxHp));
      const fullW = e.bundle.hpBarInnerWidth;
      e.bundle.hpBarFill.visible = ratio > 0;
      e.bundle.hpBarFill.scale.x = Math.max(0.0001, ratio);
      e.bundle.hpBarFill.position.x = -(1 - ratio) * fullW * 0.5;

      if (e.isBoss) {
        this.shakeIntensity = Math.max(
          this.shakeIntensity,
          isWeakpoint ? 0.28 : 0.08,
        );
      }
      this.emitHud();
    }
  }

  private spawnSpiritStones(
    x: number,
    z: number,
    count: number,
    isBoss: boolean,
    altitudeOffset = 0,
  ): void {
    const cap = this.isSoftwareGl ? 90 : 170;
    const baseY = groundHeightAt(z) + altitudeOffset + (isBoss ? 1.8 : 1.0);
    for (let i = 0; i < count; i++) {
      if (this.spiritStones.length >= cap) break;
      const mesh = createSpiritStoneMesh(i + this.killedCount);
      const scale = isBoss ? 1.15 + Math.random() * 0.45 : 0.78 + Math.random() * 0.36;
      mesh.scale.setScalar(scale);
      const pos = new THREE.Vector3(
        x + (Math.random() - 0.5) * 0.5,
        baseY,
        z + (Math.random() - 0.5) * 0.5,
      );
      mesh.position.copy(pos);
      this.scene.add(mesh);

      const ang = (i / count) * Math.PI * 2 + Math.random() * 0.55;
      const spd = (isBoss ? 4.8 : 2.6) + Math.random() * (isBoss ? 4.2 : 2.8);
      const vel = new THREE.Vector3(
        Math.cos(ang) * spd,
        4.6 + Math.random() * (isBoss ? 4.8 : 3.1),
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
        vacuumSpeed: 18,
      });
    }
  }

  private updateSpiritStones(dt: number): void {
    if (this.stoneSoundCooldown > 0) {
      this.stoneSoundCooldown = Math.max(0, this.stoneSoundCooldown - dt);
    }
    const targetX = this.playerX;
    const targetY =
      groundHeightAt(PLAYER_Z) + this.playerY + 1.48 * HERO_SCALE;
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
        s.vacuumSpeed = Math.min(82, s.vacuumSpeed + dt * 95);
        const step = s.vacuumSpeed * dt;
        if (dist <= Math.max(0.85, step)) {
          this.scene.remove(s.mesh);
          this.spiritStones.splice(i, 1);
          if (this.stoneSoundCooldown <= 0 && this.stoneSoundCount < 14) {
            soundEngine.playStoneCollect(this.stoneSoundCount);
            this.stoneSoundCount += 1;
            this.stoneSoundCooldown = 0.055;
            _v2.set(targetX, targetY, targetZ - 0.15);
            this.spawnBurst(_v2, 2, 'gold', 2.8);
          }
          continue;
        }
        _v1.multiplyScalar(step / dist);
        // Gentle vertical arc while flying into hero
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
        s.pos.x = THREE.MathUtils.clamp(s.pos.x, -ROAD_HALF_X - 0.35, ROAD_HALF_X + 0.35);
        const floorY = groundHeightAt(s.pos.z) + 0.24;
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
        const floorY = groundHeightAt(s.pos.z) + 0.28;
        s.mesh.position.set(
          s.pos.x,
          floorY + Math.sin(this.elapsed * 3.6 + s.phase) * 0.09,
          s.pos.z,
        );
        s.mesh.rotation.y += dt * 2.8;
      }
    }
  }

  private removeEnemyAt(index: number): void {
    const e = this.enemies[index];
    this.scene.remove(e.bundle.group);
    e.bundle.flashMaterials.forEach((m) => m.dispose());
    this.enemies.splice(index, 1);
    if (this.lockedEnemyId === e.id) {
      this.lockedEnemyId = null;
    }
  }

  private checkStageClear(): void {
    if (this.ended) return;
    const resolved = this.killedCount + this.breachedCount;
    if (resolved >= this.stage.totalEnemies && this.enemies.length === 0 && this.hp > 0) {
      for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
        this.spawnBurst(this.enemyProjectiles[i].pos, 4, 'gold', 3.5);
        this.disposeEnemyProjectileAt(i);
      }

      // Trigger golden spirit stone vacuum stream into hero during the 2.0s seal hold!
      this.stoneSoundCount = 0;
      this.stoneSoundCooldown = 0.08;
      this.spiritStones.forEach((s, idx) => {
        s.vacuuming = true;
        s.vacuumDelay = (idx % 10) * 0.03 + Math.random() * 0.14;
        s.vacuumSpeed = 20 + Math.random() * 10;
      });

      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
      this.autoFiring = false;
      this.callbacks.onStageClear({
        killed: this.killedCount,
        total: this.stage.totalEnemies,
        stonesEarned: this.stonesEarned,
        expEarned: this.expEarned,
      });
    }
  }

  private spawnBurst(
    pos: THREE.Vector3,
    count: number,
    kind: 'ink' | 'gold' | 'cyan' | 'emerald' | 'boss',
    speed: number,
  ): void {
    const actualCount = this.isSoftwareGl ? Math.max(3, Math.ceil(count * 0.6)) : count;
    const mat =
      kind === 'ink'
        ? this.inkMat
        : kind === 'cyan'
          ? this.cyanSparkMat
          : kind === 'emerald'
            ? this.emeraldSparkMat
            : kind === 'boss'
              ? this.bossSparkMat
              : this.goldSparkMat;

    for (let i = 0; i < actualCount; i++) {
      if (this.particles.length > 210) break;
      const m = new THREE.Mesh(this.particleGeo, mat);
      m.position.copy(pos);
      const theta = Math.random() * Math.PI * 2;
      const phi = (Math.random() - 0.3) * Math.PI;
      const spd = speed * (0.45 + Math.random() * 0.85);
      const vel = new THREE.Vector3(
        Math.cos(theta) * Math.cos(phi) * spd,
        Math.abs(Math.sin(phi)) * spd + 1.2,
        Math.sin(theta) * Math.cos(phi) * spd,
      );
      const startScale = kind === 'ink' ? 1.15 + Math.random() * 1.1 : 0.7 + Math.random() * 0.75;
      m.scale.setScalar(startScale);
      this.scene.add(m);
      this.particles.push({
        mesh: m,
        vel,
        age: 0,
        life: 0.32 + Math.random() * 0.28,
        startScale,
        gravity: kind === 'ink' ? 9.5 : 4.2,
      });
    }
  }

  private spawnShockRing(pos: THREE.Vector3, maxScale: number, color: number): void {
    const mat = new THREE.MeshBasicMaterial({
      color,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.88,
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

  private updateCamera(dt: number): void {
    const targetCamX = this.playerX * 0.68;
    this.shakeIntensity = THREE.MathUtils.damp(this.shakeIntensity, 0, 11, dt);
    const activeShake = this.screenShake ? this.shakeIntensity : 0;
    const sx = (Math.random() - 0.5) * activeShake;
    const sy = (Math.random() - 0.5) * activeShake * 0.7;

    this.camera.position.x = THREE.MathUtils.damp(
      this.camera.position.x,
      targetCamX,
      7.5,
      dt,
    ) + sx;
    this.camera.position.y = 4.45 + sy;
    this.camera.position.z = PLAYER_Z + 8.6;

    _v1.set(this.playerX * 0.34, 2.25, -18);
    this.camera.lookAt(_v1);

    // Subtle dynamic roll while strafing
    this.camera.rotation.z += -this.playerVelX * 0.0022;
  }

  private pushCrosshairTelemetry(dt: number): void {
    this.fireKick = THREE.MathUtils.damp(this.fireKick, 0, 14, dt);

    // Project scaled hero head anchor directly to 2D screen coordinates (rises smoothly with jump!)
    _proj.set(
      this.playerX - 0.08 * HERO_SCALE,
      groundHeightAt(PLAYER_Z) + this.playerY + 3.22 * HERO_SCALE + 0.14,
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
    const resolved = this.killedCount + this.breachedCount;
    const isFury = this.furyTimer > 0;
    const bossMaxHp = getStageBossHp(this.stage.id);
    this.callbacks.onHudUpdate({
      hp: this.hp,
      maxHp: this.maxHp,
      remaining: Math.max(0, this.stage.totalEnemies - resolved),
      killed: this.killedCount,
      breached: this.breachedCount,
      total: this.stage.totalEnemies,
      bossActive:
        Boolean(boss) ||
        (this.bossSpawned &&
          this.killedCount < this.stage.totalEnemies &&
          !this.ended &&
          Boolean(boss)),
      bossName: this.stage.bossName ?? '九天魔尊',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp,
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
      rollCooldown: this.rollCooldownTimer,
      rollMaxCooldown: HERO_ROLL_COOLDOWN_SEC,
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

    for (const a of this.rollAfterimages) {
      a.mat.dispose();
    }
    this.rollAfterimages = [];

    this.disposeBackdrop?.();
    this.disposeBackdrop = null;
    this.particleGeo.dispose();
    this.ringGeo.dispose();
    this.afterimageGeo.dispose();
    this.inkMat.dispose();
    this.goldSparkMat.dispose();
    this.cyanSparkMat.dispose();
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
