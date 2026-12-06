import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { StageConfig } from '../data/stages';
import { createBattleTextures, type BattleTextureSet } from './textures';
import {
  buildStageWorld,
  createCrescentSwordQi,
  createEnemyMesh,
  createEnemyProjectile,
  createSwordsman,
  groundHeightAt,
  type EnemyMeshBundle,
  type SwordsmanRig,
  type WorldAnimatedHandles,
} from './models';
import { soundEngine } from './audio';

export const PLAYER_Z = 8.0;
export const ROAD_HALF_X = 5.5;
export const FIRE_COOLDOWN = 0.25;
export const MAX_HP = 3;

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
}

export interface CrosshairTelemetry {
  x: number;
  y: number;
  locked: boolean;
  lockedScreenX: number;
  lockedScreenY: number;
  fireKick: number; // 0..1 visual pulse on shot
}

export interface BattleEngineCallbacks {
  onHudUpdate: (snapshot: BattleHudSnapshot) => void;
  onPlayerDamage: (remainingHp: number) => void;
  onBossAppear: (bossName: string) => void;
  onStageClear: (killed: number, total: number) => void;
  onGameOver: (killed: number, total: number) => void;
  onContextLost: () => void;
  onCrosshairFrame: (telemetry: CrosshairTelemetry) => void;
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
  isBoss: boolean;
  age: number;
  phase: number;
  flashTimer: number;
  staggerZ: number;
  dodgeTimer: number;
  dodgeTargetX: number;
  sprintPhase: number;
  attackTimer: number;
  windupTimer: number;
}

interface ActiveProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  age: number;
  targetId: number | null;
  trailTimer: number;
}

interface ActiveEnemyProjectile {
  mesh: THREE.Group;
  pos: THREE.Vector3;
  prevPos: THREE.Vector3;
  vel: THREE.Vector3;
  radius: number;
  age: number;
  isBoss: boolean;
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
const _ndc = new THREE.Vector2();
const _closest = new THREE.Vector3();
const _aimGround = new THREE.Vector3();

/** Detect software WebGL (SwiftShader, llvmpipe, WARP) from the GPU renderer string. */
function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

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

export class BattleEngine {
  private container: HTMLElement;
  private stage: StageConfig;
  private callbacks: BattleEngineCallbacks;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private envTex: THREE.Texture | null = null;
  private textures: BattleTextureSet;
  private worldHandles: WorldAnimatedHandles;
  private swordsman: SwordsmanRig;
  private raycaster = new THREE.Raycaster();

  // Shared lightweight particle geometries
  private particleGeo = new THREE.DodecahedronGeometry(0.14, 0);
  private trailGeo = new THREE.OctahedronGeometry(0.11, 0);
  private ringGeo = new THREE.RingGeometry(0.32, 0.54, 24);
  private inkMat = new THREE.MeshBasicMaterial({ color: 0x1b1815, transparent: true });
  private goldSparkMat = new THREE.MeshBasicMaterial({ color: 0xf6cf65, transparent: true });
  private cyanSparkMat = new THREE.MeshBasicMaterial({ color: 0x4ee2ec, transparent: true });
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

  private aimPoint = new THREE.Vector3(0, 2.2, -16);
  private lockedEnemyId: number | null = null;
  private lockedScreenX = 0;
  private lockedScreenY = 0;

  private hp = MAX_HP;
  private playerInvulnTimer = 0;
  private spawnedCount = 0;
  private killedCount = 0;
  private breachedCount = 0;
  private spawnTimer = 0.35;
  private nextEnemyId = 1;
  private bossSpawned = false;

  private enemies: ActiveEnemy[] = [];
  private projectiles: ActiveProjectile[] = [];
  private enemyProjectiles: ActiveEnemyProjectile[] = [];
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
    callbacks: BattleEngineCallbacks,
  ) {
    this.container = container;
    this.stage = stage;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareWebGL();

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

    // 5. Procedural textures, outdoor world, and hero swordsman
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.textures = createBattleTextures(stage, maxAniso);
    this.worldHandles = buildStageWorld(this.scene, stage, this.textures);
    this.swordsman = createSwordsman(this.textures.shadow, maxAniso);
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
    this.camera.aspect = this.width / this.height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(this.width, this.height, false);
  }

  private onKeyDown(e: KeyboardEvent): void {
    if (e.code === 'KeyA' || e.code === 'ArrowLeft') {
      this.moveLeft = true;
    } else if (e.code === 'KeyD' || e.code === 'ArrowRight') {
      this.moveRight = true;
    } else if (e.code === 'Space') {
      e.preventDefault();
      this.spaceFiring = true;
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
    // Allow snappy instant first shot on click when cooldown is ready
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

      if (!this.ended) {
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

  private updatePlayer(dt: number): void {
    const input =
      (this.moveRight || this.touchRight ? 1 : 0) -
      (this.moveLeft || this.touchLeft ? 1 : 0);
    const maxSpeed = 10.6;
    const targetVel = input * maxSpeed;
    this.playerVelX = THREE.MathUtils.damp(this.playerVelX, targetVel, 12, dt);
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

    const baseY = groundHeightAt(PLAYER_Z);
    this.swordsman.root.position.set(this.playerX, baseY, PLAYER_Z);

    // Subtle body lean & robe/ponytail dynamics responding to strafing
    const lean = -this.playerVelX * 0.022;
    this.swordsman.body.rotation.z = THREE.MathUtils.damp(
      this.swordsman.body.rotation.z,
      lean,
      10,
      dt,
    );
    this.swordsman.body.position.y =
      Math.abs(this.playerVelX) * 0.012 * Math.abs(Math.sin(this.elapsed * 13));

    this.updatePlayerIdleVisuals(dt);
  }

  private updatePlayerIdleVisuals(dt: number): void {
    const t = this.elapsed;
    const moveFactor = this.playerVelX * 0.032;
    const wind = Math.sin(t * 3.1) * 0.065;

    // Gentle fluttering of the articulated hand-inked coattails & left-sweeping ponytail
    this.swordsman.robeLeft.rotation.z =
      wind * 1.15 + moveFactor * 0.85 + Math.sin(t * 4.4) * 0.03;
    this.swordsman.robeRight.rotation.z =
      -wind * 0.95 + moveFactor * 0.75 + Math.cos(t * 3.9) * 0.025;
    this.swordsman.ponytail.rotation.z =
      Math.sin(t * 3.8) * 0.11 + moveFactor * 1.15;

    // Spirit Jian sword gripped in extended right hand, tracking 3D aim point + subtle thrust recoil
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
    this.swordsman.swordAura.rotation.z += dt * 3.2;

    // Golden hilt starburst flare (blazes brightly when launching a sharp needle sword qi!)
    const starScale = 0.72 + Math.sin(t * 4.5) * 0.06 + this.swordRecoil * 0.95;
    this.swordsman.hiltStar.position.set(handX + 0.04, handY, handZ + 0.14);
    this.swordsman.hiltStar.scale.setScalar(starScale);
    this.swordsman.hiltStar.rotation.z = t * 0.45 + this.swordRecoil * 0.6;
    (this.swordsman.hiltStar.material as THREE.MeshBasicMaterial).opacity =
      Math.min(1, 0.58 + this.swordRecoil * 0.42);
  }

  private updateAim(): void {
    _ndc.set(
      (this.pointerClientX / this.width) * 2 - 1,
      -(this.pointerClientY / this.height) * 2 + 1,
    );
    this.raycaster.setFromCamera(_ndc, this.camera);

    // 1. Gentle magnetic lock-on toward any active enemy near the pointer ray
    let bestEnemy: ActiveEnemy | null = null;
    let bestScore = Infinity;
    const ray = this.raycaster.ray;

    for (const enemy of this.enemies) {
      const ey = groundHeightAt(enemy.z) + enemy.bundle.centerHeight;
      _v4.set(enemy.x, ey, enemy.z);

      // Ignore enemies behind camera
      _v2.subVectors(_v4, ray.origin);
      const along = _v2.dot(ray.direction);
      if (along <= 1.0) continue;

      ray.closestPointToPoint(_v4, _closest);
      const perpDist = _closest.distanceTo(_v4);
      const magnetRadius = enemy.isBoss
        ? 2.2
        : Math.max(enemy.bundle.hitRadius * 0.72, 0.75);

      if (perpDist <= magnetRadius) {
        // Prefer closer perpendicular match, slight bias toward nearer enemies
        const score = perpDist + along * 0.015;
        if (score < bestScore) {
          bestScore = score;
          bestEnemy = enemy;
        }
      }
    }

    if (bestEnemy) {
      const ey = groundHeightAt(bestEnemy.z) + bestEnemy.bundle.centerHeight;
      this.aimPoint.set(bestEnemy.x, ey, bestEnemy.z);
      this.lockedEnemyId = bestEnemy.id;

      // Project locked chest point to screen space for subtle HUD lock indicator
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
        groundHeightAt(_aimGround.z) + 12,
      );
      this.aimPoint.copy(_aimGround);
    }
  }

  private updateFiring(dt: number): void {
    if (this.fireTimer > 0) {
      this.fireTimer -= dt;
    }
    if ((this.isFiring || this.spaceFiring) && this.fireTimer <= 0) {
      this.fireSwordQi();
    }
  }

  private fireSwordQi(): void {
    this.fireTimer = FIRE_COOLDOWN;
    this.swordRecoil = 1.0;
    this.fireKick = 1.0;
    this.slashIndex += 1;

    // World origin at tip of floating spirit sword
    const origin = new THREE.Vector3();
    this.swordsman.swordPivot.getWorldPosition(origin);
    _v1.subVectors(this.aimPoint, origin).normalize();
    origin.addScaledVector(_v1, 1.05);

    const mesh = createCrescentSwordQi();
    mesh.position.copy(origin);
    mesh.lookAt(this.aimPoint);
    // Alternating dynamic calligraphy slash tilt
    const tiltAngles = [0.22, -0.26, 0.04, -0.35, 0.32];
    mesh.rotateZ(tiltAngles[this.slashIndex % tiltAngles.length]);
    this.scene.add(mesh);

    const speed = 62;
    const vel = _v1.clone().multiplyScalar(speed);

    this.projectiles.push({
      mesh,
      pos: origin.clone(),
      prevPos: origin.clone(),
      vel,
      age: 0,
      targetId: this.lockedEnemyId,
      trailTimer: 0,
    });

    // Tiny launch spark at sword tip matching focused sword-qi point
    this.spawnBurst(origin, 2, 'cyan', 3.2);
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
    if (isBoss) {
      spawnX = 0;
      this.bossSpawned = true;
    } else if (this.stage.behavior === 'formation') {
      // Disciplined 3-lane celestial formation
      const lanes = [-3.9, 0, 3.9, -2.1, 2.1];
      spawnX = lanes[idx % lanes.length];
    } else {
      // Spread nicely across playable width while avoiding immediate overlap
      const laneBucket = ((idx * 3 + Math.floor(Math.random() * 2)) % 5) - 2;
      spawnX = THREE.MathUtils.clamp(
        laneBucket * 2.15 + (Math.random() - 0.5) * 1.1,
        -ROAD_HALF_X + 0.7,
        ROAD_HALF_X - 0.7,
      );
    }

    const spawnZ = isBoss ? -36.5 : -35.5 - Math.random() * 2.5;
    const bundle = createEnemyMesh(this.stage, idx, isBoss, this.textures);
    const sy = groundHeightAt(spawnZ);
    bundle.group.position.set(spawnX, sy, spawnZ);
    this.scene.add(bundle.group);

    const maxHp = isBoss ? this.stage.bossHp ?? 15 : this.stage.enemyHp;
    const speed = isBoss
      ? 2.45
      : this.stage.enemySpeed * (0.9 + Math.random() * 0.2);

    this.enemies.push({
      id: this.nextEnemyId++,
      bundle,
      x: spawnX,
      z: spawnZ,
      baseX: spawnX,
      speed,
      hp: maxHp,
      maxHp,
      isBoss,
      age: 0,
      phase: Math.random() * Math.PI * 2,
      flashTimer: 0,
      staggerZ: 0,
      dodgeTimer: 1.4 + Math.random() * 1.1,
      dodgeTargetX: spawnX,
      sprintPhase: Math.random() * Math.PI * 2,
      attackTimer: isBoss
        ? 1.5
        : Math.max(1.4, 3.3 - this.stage.id * 0.16) + Math.random() * 1.8,
      windupTimer: 0,
    });

    // Dramatic ink spawn mist puff
    _v1.set(spawnX, sy + (isBoss ? 3.2 : 1.5), spawnZ);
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
        // Boss weaves majestically across the stairway
        e.z += currentSpeed * dt;
        e.x = Math.sin(e.age * 0.72) * 3.1;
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

      // Lively walk bob / floating hover animation
      const isHover =
        this.stage.themeId === 'ghost_ferry' || this.stage.themeId === 'jade_pond';
      const bob = isHover
        ? 0.25 + Math.sin(e.age * 4.2 + e.phase) * 0.2
        : Math.abs(Math.sin(e.age * (e.isBoss ? 4.2 : 8.2) + e.phase)) *
          (e.isBoss ? 0.22 : 0.16);
      e.bundle.body.position.y = bob;
      e.bundle.body.rotation.z =
        Math.sin(e.age * (e.isBoss ? 2.1 : 6.2) + e.phase) * (e.isBoss ? 0.04 : 0.07);

      if (e.bundle.leftArm && e.bundle.rightArm) {
        const swing = Math.sin(e.age * (e.isBoss ? 4.0 : 8.0) + e.phase) * 0.35;
        e.bundle.leftArm.rotation.x = swing;
        e.bundle.rightArm.rotation.x = -swing;
      }
      if (e.bundle.halo) {
        e.bundle.halo.rotation.z += dt * (e.isBoss ? 1.4 : 2.2);
      }

      // Hit-flash emissive recovery (or brief crimson wind-up telegraph before firing)
      if (e.flashTimer > 0) {
        e.flashTimer = Math.max(0, e.flashTimer - dt);
        const f = e.flashTimer / 0.13;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(e.isBoss ? 0xffc86b : 0xfff0c4);
          mat.emissiveIntensity = f * 1.35;
        }
      } else if (e.windupTimer > 0) {
        const w = 1 - e.windupTimer / 0.28;
        for (const mat of e.bundle.flashMaterials) {
          mat.emissive.setHex(this.stage.themeId === 'ghost_ferry' ? 0x4ef7b7 : 0xff442b);
          mat.emissiveIntensity = 0.25 + w * 0.85;
        }
      } else {
        for (const mat of e.bundle.flashMaterials) {
          if (mat.emissiveIntensity !== 0) mat.emissiveIntensity = 0;
        }
      }

      // Enemy ranged attack scheduling (only when in clear dodgeable front range)
      if (e.z >= -32 && e.z <= -2.5) {
        if (e.windupTimer > 0) {
          e.windupTimer -= dt;
          if (e.windupTimer <= 0) {
            this.fireEnemyProjectile(e);
            const baseCd = e.isBoss
              ? 2.15
              : Math.max(2.1, 4.1 - this.stage.id * 0.18);
            e.attackTimer = baseCd + Math.random() * (e.isBoss ? 0.5 : 1.5);
          }
        } else {
          e.attackTimer -= dt;
          const maxOrbs = e.isBoss
            ? 6
            : this.stage.id <= 3
              ? 2
              : this.stage.id <= 6
                ? 3
                : 4;
          if (e.attackTimer <= 0 && this.enemyProjectiles.length < maxOrbs) {
            e.windupTimer = 0.28;
          }
        }
      }

      // Billboarding floating HP bar on damaged multi-HP non-boss enemies
      if (e.bundle.hpBarBg.visible) {
        e.bundle.hpBarBg.quaternion.copy(this.camera.quaternion);
      }

      // Check defense-line breach (Z >= PLAYER_Z): deduct 1 jade HP & disperse demon so never deadlocks
      if (e.z >= PLAYER_Z) {
        _v1.set(e.x, gy + e.bundle.centerHeight, e.z);
        this.spawnBurst(_v1, 14, 'ink', 7.5);
        this.removeEnemyAt(i);

        this.breachedCount += 1;
        this.applyPlayerDamage(true);
        if (this.ended) return;
        this.checkStageClear();
      }
    }
  }

  private fireEnemyProjectile(enemy: ActiveEnemy): void {
    const sy = groundHeightAt(enemy.z) + enemy.bundle.centerHeight;
    const origin = new THREE.Vector3(enemy.x, sy, enemy.z + (enemy.isBoss ? 1.2 : 0.5));
    const orbColor =
      this.stage.themeId === 'ghost_ferry'
        ? 0x3ef7b5
        : this.stage.themeId === 'penglai_island'
          ? 0xe8bc52
          : enemy.isBoss
            ? 0xff3b29
            : 0xc93424;

    const speed = enemy.isBoss
      ? 16.5
      : Math.min(20, 12.8 + this.stage.id * 0.72);
    const targetOffsets = enemy.isBoss ? [-3.0, 0, 3.0] : [0];

    for (const offsetX of targetOffsets) {
      const tx = THREE.MathUtils.clamp(
        this.playerX + offsetX,
        -ROAD_HALF_X - 0.8,
        ROAD_HALF_X + 0.8,
      );
      const target = new THREE.Vector3(tx, groundHeightAt(PLAYER_Z) + 1.35, PLAYER_Z);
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
        age: 0,
        isBoss: enemy.isBoss,
      });
    }

    this.spawnBurst(origin, enemy.isBoss ? 8 : 4, 'boss', 3.8);
    soundEngine.playEnemyShoot(enemy.isBoss);
  }

  private updateEnemyProjectiles(dt: number): void {
    if (this.playerInvulnTimer > 0) {
      this.playerInvulnTimer = Math.max(0, this.playerInvulnTimer - dt);
      // Crisp brief blink feedback during post-hit grace window
      this.swordsman.body.visible = Math.floor(this.playerInvulnTimer * 18) % 2 === 0;
    } else if (!this.swordsman.body.visible) {
      this.swordsman.body.visible = true;
    }

    const playerCenterY = groundHeightAt(PLAYER_Z) + 1.35;
    for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
      const ep = this.enemyProjectiles[i];
      ep.age += dt;
      ep.prevPos.copy(ep.pos);
      ep.pos.addScaledVector(ep.vel, dt);
      ep.mesh.position.copy(ep.pos);
      ep.mesh.rotation.x += dt * 6;
      ep.mesh.rotation.y += dt * 5;

      // Check collision against player dodge hitbox (fair slender core so A/D strafe feels responsive)
      _v4.set(this.playerX, playerCenterY, PLAYER_Z);
      const hitRad = 0.68 + ep.radius;
      const hitPlayer =
        this.playerInvulnTimer <= 0 &&
        pointToSegmentDistSq(_v4, ep.prevPos, ep.pos) <= hitRad * hitRad;

      if (hitPlayer) {
        this.spawnBurst(ep.pos, 12, 'boss', 6.2);
        this.spawnShockRing(ep.pos, 2.2, 0xd93829);
        this.disposeEnemyProjectileAt(i);
        this.applyPlayerDamage(false);
        if (this.ended) return;
        continue;
      }

      if (ep.age > 5.0 || ep.pos.z > PLAYER_Z + 8) {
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

  private applyPlayerDamage(ignoreInvuln: boolean): void {
    if (!ignoreInvuln && this.playerInvulnTimer > 0) return;
    this.hp = Math.max(0, this.hp - 1);
    this.playerInvulnTimer = 0.9;
    this.shakeIntensity = 0.55;
    soundEngine.playDamage();
    this.callbacks.onPlayerDamage(this.hp);
    this.emitHud();

    if (this.hp <= 0) {
      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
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
          _v1.set(
            tgt.x,
            groundHeightAt(tgt.z) + tgt.bundle.centerHeight,
            tgt.z,
          );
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

      // Trail cyan-gold sparkles
      p.trailTimer -= dt;
      if (p.trailTimer <= 0 && this.particles.length < 180) {
        p.trailTimer = this.isSoftwareGl ? 0.045 : 0.022;
        this.spawnTrailSpark(p.pos);
      }

      // Segment-sphere collision against all active enemies (zero tunneling!)
      let hit = false;
      for (let j = this.enemies.length - 1; j >= 0; j--) {
        const e = this.enemies[j];
        const ey = groundHeightAt(e.z) + e.bundle.centerHeight;
        _v4.set(e.x, ey, e.z);
        const rad = e.bundle.hitRadius * 0.72 + 0.14;
        if (pointToSegmentDistSq(_v4, p.prevPos, p.pos) <= rad * rad) {
          this.damageEnemy(j, p.pos);
          hit = true;
          break;
        }
      }

      if (hit || p.age > 1.45 || p.pos.z < -58) {
        this.scene.remove(p.mesh);
        this.projectiles.splice(i, 1);
      }
    }
  }

  private damageEnemy(enemyIndex: number, hitPos: THREE.Vector3): void {
    const e = this.enemies[enemyIndex];
    e.hp -= 1;
    e.flashTimer = 0.13;
    e.staggerZ = e.isBoss ? 0.12 : 0.45;
    if (!e.isBoss) {
      e.z = Math.max(-37, e.z - 0.55);
    }

    const killed = e.hp <= 0;
    soundEngine.playHit(killed, e.isBoss);

    // Hit ink + gold splash explosion
    this.spawnBurst(hitPos, killed ? (e.isBoss ? 34 : 16) : 8, 'gold', killed ? 9.5 : 6.5);
    this.spawnBurst(hitPos, killed ? (e.isBoss ? 28 : 14) : 5, 'ink', killed ? 8.5 : 5.5);
    this.spawnShockRing(hitPos, killed ? (e.isBoss ? 7.5 : 3.2) : 1.9, killed ? 0xe8bc52 : 0x4ee2ec);

    if (killed) {
      this.shakeIntensity = Math.max(this.shakeIntensity, e.isBoss ? 0.65 : 0.16);
      this.removeEnemyAt(enemyIndex);
      this.killedCount += 1;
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
        this.shakeIntensity = Math.max(this.shakeIntensity, 0.08);
        this.emitHud();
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
      this.swordsman.body.visible = true;
      this.ended = true;
      this.isFiring = false;
      this.callbacks.onStageClear(this.killedCount, this.stage.totalEnemies);
    }
  }

  private spawnTrailSpark(pos: THREE.Vector3): void {
    const mat = Math.random() > 0.35 ? this.cyanSparkMat : this.goldSparkMat;
    const m = new THREE.Mesh(this.trailGeo, mat);
    m.position.set(
      pos.x + (Math.random() - 0.5) * 0.08,
      pos.y + (Math.random() - 0.5) * 0.08,
      pos.z,
    );
    this.scene.add(m);
    this.particles.push({
      mesh: m,
      vel: new THREE.Vector3(
        (Math.random() - 0.5) * 0.35,
        0.15 + Math.random() * 0.25,
        0.6,
      ),
      age: 0,
      life: 0.14 + Math.random() * 0.08,
      startScale: 0.32,
      gravity: 0,
    });
  }

  private spawnBurst(
    pos: THREE.Vector3,
    count: number,
    kind: 'ink' | 'gold' | 'cyan' | 'boss',
    speed: number,
  ): void {
    const actualCount = this.isSoftwareGl ? Math.max(3, Math.ceil(count * 0.6)) : count;
    const mat =
      kind === 'ink'
        ? this.inkMat
        : kind === 'cyan'
          ? this.cyanSparkMat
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
    const sx = (Math.random() - 0.5) * this.shakeIntensity;
    const sy = (Math.random() - 0.5) * this.shakeIntensity * 0.7;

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
    this.callbacks.onCrosshairFrame({
      x: this.pointerClientX,
      y: this.pointerClientY,
      locked: this.lockedEnemyId !== null && !this.ended,
      lockedScreenX: this.lockedScreenX,
      lockedScreenY: this.lockedScreenY,
      fireKick: this.fireKick,
    });
  }

  private emitHud(): void {
    const boss = this.enemies.find((e) => e.isBoss);
    const resolved = this.killedCount + this.breachedCount;
    this.callbacks.onHudUpdate({
      hp: this.hp,
      maxHp: MAX_HP,
      remaining: Math.max(0, this.stage.totalEnemies - resolved),
      killed: this.killedCount,
      breached: this.breachedCount,
      total: this.stage.totalEnemies,
      bossActive: Boolean(boss) || (this.bossSpawned && this.killedCount < this.stage.totalEnemies && !this.ended && Boolean(boss)),
      bossName: this.stage.bossName ?? '九天魔尊',
      bossHp: boss ? boss.hp : 0,
      bossMaxHp: this.stage.bossHp ?? 15,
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
    this.trailGeo.dispose();
    this.ringGeo.dispose();
    this.inkMat.dispose();
    this.goldSparkMat.dispose();
    this.cyanSparkMat.dispose();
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
