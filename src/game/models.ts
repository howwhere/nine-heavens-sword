import * as THREE from 'three';
import type { StageConfig } from '../data/stages';
import {
  QI_WIDTH_SPECS,
  getStageEnemyPalette,
  type ArmorDef,
  type SwordQiColorDef,
  type WeaponDef,
} from '../data/rpg';
import {
  STAGE_BACKDROP_BRIGHTNESS,
  getStageBackdropConfig,
  getStageBackgroundUrl,
} from '../data/bunkerBackdrops';
import type { BattleTextureSet } from './textures';
import { createHeroSpriteTextures } from './heroSprite';

/**
 * Shared stairway elevation profile:
 * - Foreground player landing (`z >= 5.5`): flat `y = 0`
 * - Ascending grand stone stairway (`5.5 > z > -38`): smooth slope rising toward the distant pagoda
 * - Pagoda terrace (`z <= -38`): flat raised platform
 */
export function groundHeightAt(z: number): number {
  if (z >= 5.5) return 0;
  if (z <= -38) return (5.5 - -38) * 0.125;
  return (5.5 - z) * 0.125;
}

/** Shared ink outline materials (cached by color hex for bidirectional light/dark outlines). */
const INK_OUTLINE_MAT = new THREE.MeshBasicMaterial({
  color: 0x1a1714,
  side: THREE.BackSide,
});
INK_OUTLINE_MAT.userData.shared = true;

const outlineMatCache = new Map<number, THREE.MeshBasicMaterial>([
  [0x1a1714, INK_OUTLINE_MAT],
]);

function getCachedOutlineMat(colorHex: number): THREE.MeshBasicMaterial {
  const existing = outlineMatCache.get(colorHex);
  if (existing) return existing;
  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.BackSide,
    fog: false,
  });
  mat.userData.shared = true;
  outlineMatCache.set(colorHex, mat);
  return mat;
}

function addInkOutline(
  mesh: THREE.Mesh,
  thickness = 1.055,
  mat: THREE.MeshBasicMaterial = INK_OUTLINE_MAT,
): THREE.Mesh {
  const outline = new THREE.Mesh(mesh.geometry, mat);
  outline.scale.setScalar(thickness);
  mesh.add(outline);
  return outline;
}

export interface SpringNodeState {
  angle: number;
  vel: number;
}

export interface SwordsmanAnimState {
  elapsed: number;
  velX: number;
  isAirborne: boolean;
  velY: number;
  furyActive: boolean;
  recoil: number;
  aimPoint: THREE.Vector3 | null;
  /** 秘境禦風翻滾剩餘秒數（0 表示未翻滾） */
  rollTimer?: number;
  rollDuration?: number;
  rollDir?: -1 | 1;
  /** 預覽模式（洞府 3D 展示台英挺待機姿態） */
  isPreview?: boolean;
}

export interface SwordsmanRig {
  root: THREE.Group;
  shadow: THREE.Mesh;
  shadowMat: THREE.MeshBasicMaterial;
  body: THREE.Group;
  torsoPivot: THREE.Group;
  headPivot: THREE.Group;
  ponytail: THREE.Group;
  leftArmPivot: THREE.Group;
  rightArmPivot: THREE.Group;
  rightFistAnchor: THREE.Object3D;
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  frontSkirtPivot: THREE.Group;
  backSkirtPivot: THREE.Group;
  waistRibbonsPivot: THREE.Group;
  rimAura: THREE.Mesh;
  rimAuraMat: THREE.MeshBasicMaterial;
  // Color-tinted part materials updated by armor changes
  torsoMat: THREE.MeshBasicMaterial;
  headMat: THREE.MeshBasicMaterial;
  leftArmMat: THREE.MeshBasicMaterial;
  rightArmMat: THREE.MeshBasicMaterial;
  frontSkirtMat: THREE.MeshBasicMaterial;
  backSkirtMat: THREE.MeshBasicMaterial;
  // Backward-compatible legacy property aliases
  bodyMat: THREE.MeshBasicMaterial;
  robeLeft: THREE.Mesh;
  robeLeftMat: THREE.MeshBasicMaterial;
  robeRight: THREE.Mesh;
  robeRightMat: THREE.MeshBasicMaterial;
  robeBack: THREE.Mesh;
  rightArm: THREE.Group;
  swordPivot: THREE.Group;
  swordBlade: THREE.Mesh;
  bladeTip: THREE.Mesh;
  bladeMat: THREE.MeshStandardMaterial;
  edgeGlow: THREE.Mesh;
  edgeGlowMat: THREE.MeshBasicMaterial;
  taijiRibbon: THREE.Mesh;
  guardMat: THREE.MeshStandardMaterial;
  swordAura: THREE.Mesh;
  swordAuraMat: THREE.MeshBasicMaterial;
  hiltStar: THREE.Mesh;
  hiltStarMat: THREE.MeshBasicMaterial;
  shoulderLeftSocket: THREE.Group;
  shoulderRightSocket: THREE.Group;
  backSocket: THREE.Group;
  backHaloOuter: THREE.Object3D | null;
  backHaloInner: THREE.Object3D | null;
  // Internal animation state for 60 FPS spring physics & squash-landing
  animInternal: {
    prevVelX: number;
    wasAirborne: boolean;
    landSquashTimer: number;
    stridePhase: number;
    facingDir: number;
    ponytailSpring: SpringNodeState;
    ribbonSpring: SpringNodeState;
    frontSkirtSpring: SpringNodeState;
    backSkirtSpring: SpringNodeState;
  };
  disposeTextures: () => void;
}

/** Detect software WebGL (SwiftShader, llvmpipe, WARP) from the GPU renderer string. */
export function detectSoftwareWebGL(): boolean {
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

function makePartMat(tex: THREE.CanvasTexture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: tex,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
  });
}

function stepSpring(
  spring: SpringNodeState,
  target: number,
  impulse: number,
  stiffness: number,
  damping: number,
  dt: number,
): number {
  spring.vel += impulse;
  const force = (target - spring.angle) * stiffness;
  spring.vel = (spring.vel + force * dt) * Math.exp(-damping * dt);
  spring.angle = THREE.MathUtils.clamp(spring.angle + spring.vel * dt, -1.05, 1.05);
  return spring.angle;
}

const _fistWorld = new THREE.Vector3();
const _fistLocal = new THREE.Vector3();

/**
 * 雙模式共用 8 關節水墨骨架・玄白勁裝主角的 60 FPS 動態演算（奔跑轉向、彈簧飄擺、登雲縱三段跳與翻滾）。
 */
export function animateSwordsmanRig(
  rig: SwordsmanRig,
  state: SwordsmanAnimState,
  dt: number,
): void {
  const t = state.elapsed;
  const internal = rig.animInternal;
  const rollDur = state.rollDuration ?? 0.36;
  const rollRem = state.rollTimer ?? 0;
  const isRolling = rollRem > 0;

  // Detect airborne -> ground landing for 0.12s elastic squash cushion (0.88x)
  if (internal.wasAirborne && !state.isAirborne && !isRolling) {
    internal.landSquashTimer = 0.12;
  }
  internal.wasAirborne = state.isAirborne;
  if (internal.landSquashTimer > 0) {
    internal.landSquashTimer = Math.max(0, internal.landSquashTimer - dt);
  }

  const speedX = Math.abs(state.velX);
  const isRunning = !state.isAirborne && !isRolling && speedX > 0.55;
  const accelX = (state.velX - internal.prevVelX) / Math.max(0.008, dt);
  internal.prevVelX = state.velX;

  if (Math.abs(state.velX) > 0.4) {
    internal.facingDir = THREE.MathUtils.damp(
      internal.facingDir,
      Math.sign(state.velX),
      16,
      dt,
    );
  } else {
    internal.facingDir = THREE.MathUtils.damp(internal.facingDir, 0, 8, dt);
  }

  // Advance leg stride phase proportional to run speed
  if (isRunning) {
    internal.stridePhase += dt * (7.2 + speedX * 0.68);
  }

  // Landing squash scale (0.12s -> 0.88x height bounce)
  let bodyScaleY = 1;
  let bodyScaleX = 1;
  if (internal.landSquashTimer > 0) {
    const p = Math.sin((internal.landSquashTimer / 0.12) * Math.PI);
    bodyScaleY = 1 - 0.12 * p;
    bodyScaleX = 1 + 0.08 * p;
  }

  if (isRolling) {
    const rollProgress = 1 - Math.min(1, rollRem / Math.max(0.05, rollDur));
    const dir = state.rollDir ?? 1;
    rig.body.scale.set(0.95, 0.72, 0.95);
    rig.body.position.set(0, 0.72, 0);
    rig.body.rotation.set(0, dir * 0.35, -dir * rollProgress * Math.PI * 2);
    rig.torsoPivot.rotation.set(0.28, 0, 0);
    rig.leftLegPivot.rotation.set(-0.7, 0, 0.25);
    rig.rightLegPivot.rotation.set(0.7, 0, -0.25);
    rig.headPivot.rotation.set(0.25, 0, 0);
  } else {
    // 1. Torso & full body lean (12° = 0.21 rad forward toward sprint direction)
    const speedRatio = Math.min(1, speedX / 10.5);
    const leanZ = !state.isAirborne ? -Math.sign(state.velX) * 0.21 * speedRatio : -state.velX * 0.014;
    const stepBob = isRunning
      ? Math.abs(Math.sin(internal.stridePhase)) * 0.095
      : Math.sin(t * 2.4) * 0.02;

    rig.body.scale.set(bodyScaleX, bodyScaleY, 1);
    rig.body.position.set(0, stepBob, 0);
    rig.body.rotation.z = THREE.MathUtils.damp(rig.body.rotation.z, leanZ, 13, dt);
    rig.body.rotation.x = THREE.MathUtils.damp(
      rig.body.rotation.x,
      isRunning ? 0.08 * speedRatio : 0,
      12,
      dt,
    );
    rig.body.rotation.y = THREE.MathUtils.damp(
      rig.body.rotation.y,
      isRunning ? internal.facingDir * 0.26 : 0,
      12,
      dt,
    );

    // Subtle chest breath & combat ready twist
    const breathScale = 1 + Math.sin(t * 2.5) * 0.014;
    rig.torsoPivot.scale.set(1, breathScale, 1);
    rig.torsoPivot.rotation.set(0, isRunning ? internal.facingDir * 0.1 : 0, 0);

    // 2. Left & Right Legs (Run Cycle vs 登雲縱 3-Phase Jump vs Martial Idle)
    if (state.isAirborne) {
      // Three-phase aerial posture: rising single-knee lift, apex float, descent ready
      if (state.velY > 1.2) {
        // 登雲縱起跳拔起：一膝高抬、另一腿微曲後伸
        rig.leftLegPivot.position.y = THREE.MathUtils.damp(rig.leftLegPivot.position.y, 1.32, 16, dt);
        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, -0.68, 16, dt);
        rig.leftLegPivot.rotation.z = THREE.MathUtils.damp(rig.leftLegPivot.rotation.z, 0.22, 14, dt);
        rig.rightLegPivot.position.y = THREE.MathUtils.damp(rig.rightLegPivot.position.y, 1.15, 16, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0.45, 16, dt);
        rig.rightLegPivot.rotation.z = THREE.MathUtils.damp(rig.rightLegPivot.rotation.z, -0.18, 14, dt);
      } else if (Math.abs(state.velY) <= 1.2) {
        // 最高點舒展浮空
        rig.leftLegPivot.position.y = THREE.MathUtils.damp(rig.leftLegPivot.position.y, 1.26, 12, dt);
        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, -0.34, 12, dt);
        rig.leftLegPivot.rotation.z = THREE.MathUtils.damp(rig.leftLegPivot.rotation.z, 0.28, 12, dt);
        rig.rightLegPivot.position.y = THREE.MathUtils.damp(rig.rightLegPivot.position.y, 1.19, 12, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0.26, 12, dt);
        rig.rightLegPivot.rotation.z = THREE.MathUtils.damp(rig.rightLegPivot.rotation.z, -0.24, 12, dt);
      } else {
        // 落地預備緩衝
        rig.leftLegPivot.position.y = THREE.MathUtils.damp(rig.leftLegPivot.position.y, 1.18, 14, dt);
        rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, -0.15, 14, dt);
        rig.leftLegPivot.rotation.z = THREE.MathUtils.damp(rig.leftLegPivot.rotation.z, 0.14, 14, dt);
        rig.rightLegPivot.position.y = THREE.MathUtils.damp(rig.rightLegPivot.position.y, 1.18, 14, dt);
        rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, 0.14, 14, dt);
        rig.rightLegPivot.rotation.z = THREE.MathUtils.damp(rig.rightLegPivot.rotation.z, -0.14, 14, dt);
      }
    } else if (isRunning) {
      const stride = Math.sin(internal.stridePhase);
      const liftL = Math.max(0, stride) * 0.13;
      const liftR = Math.max(0, -stride) * 0.13;
      rig.leftLegPivot.position.y = 1.18 + liftL;
      rig.rightLegPivot.position.y = 1.18 + liftR;
      rig.leftLegPivot.rotation.x = stride * 0.56 * speedRatio;
      rig.rightLegPivot.rotation.x = -stride * 0.56 * speedRatio;
      rig.leftLegPivot.rotation.z = 0.08 + stride * 0.34 * speedRatio;
      rig.rightLegPivot.rotation.z = -0.08 - stride * 0.34 * speedRatio;
    } else {
      // Heroic wuxia ready stance
      rig.leftLegPivot.position.y = THREE.MathUtils.damp(rig.leftLegPivot.position.y, 1.18, 14, dt);
      rig.rightLegPivot.position.y = THREE.MathUtils.damp(rig.rightLegPivot.position.y, 1.18, 14, dt);
      rig.leftLegPivot.rotation.x = THREE.MathUtils.damp(rig.leftLegPivot.rotation.x, 0.06, 12, dt);
      rig.rightLegPivot.rotation.x = THREE.MathUtils.damp(rig.rightLegPivot.rotation.x, -0.08, 12, dt);
      rig.leftLegPivot.rotation.z = THREE.MathUtils.damp(rig.leftLegPivot.rotation.z, 0.14, 12, dt);
      rig.rightLegPivot.rotation.z = THREE.MathUtils.damp(rig.rightLegPivot.rotation.z, -0.14, 12, dt);
    }

    // 3. Left Sword-Seal Arm (counter-swing when running, poised balance otherwise)
    const lSwing = isRunning ? -Math.sin(internal.stridePhase) * 0.42 * speedRatio : 0;
    const lTargetZ = isRunning
      ? -0.24 - lSwing * 0.35
      : state.isAirborne
        ? -0.44
        : -0.26 + Math.sin(t * 2.4) * 0.04;
    rig.leftArmPivot.rotation.z = THREE.MathUtils.damp(rig.leftArmPivot.rotation.z, lTargetZ, 12, dt);
    rig.leftArmPivot.rotation.x = THREE.MathUtils.damp(rig.leftArmPivot.rotation.x, lSwing * 0.45, 12, dt);

    // 4. Head & Right Sword Arm subtly track aim direction even while body sprints
    let aimYawBias = 0;
    let aimPitchBias = 0;
    if (state.aimPoint) {
      const dx = state.aimPoint.x - rig.root.position.x;
      const dy = state.aimPoint.y - (rig.root.position.y + 1.5);
      aimYawBias = THREE.MathUtils.clamp(dx * 0.045, -0.35, 0.35);
      aimPitchBias = THREE.MathUtils.clamp(dy * 0.04, -0.25, 0.25);
    }
    rig.headPivot.rotation.y = THREE.MathUtils.damp(
      rig.headPivot.rotation.y,
      -rig.body.rotation.y * 0.72 + aimYawBias * 0.55,
      14,
      dt,
    );
    rig.headPivot.rotation.z = THREE.MathUtils.damp(
      rig.headPivot.rotation.z,
      -rig.body.rotation.z * 0.42 - aimYawBias * 0.22,
      14,
      dt,
    );

    const rArmTargetZ = state.isPreview
      ? 0.42 + Math.sin(t * 2.2) * 0.03
      : 0.26 + aimYawBias * 0.42 + state.recoil * 0.28;
    const rArmTargetX = state.isPreview
      ? -0.35
      : -0.24 - aimPitchBias * 0.55 - state.recoil * 0.35;
    rig.rightArmPivot.rotation.z = THREE.MathUtils.damp(rig.rightArmPivot.rotation.z, rArmTargetZ, 15, dt);
    rig.rightArmPivot.rotation.x = THREE.MathUtils.damp(rig.rightArmPivot.rotation.x, rArmTargetX, 15, dt);

    // 5. Spring-Physics Inertia for Ponytail, Waist Ribbons & Front/Back Gauze Skirts
    const dragBias = -state.velX * 0.048;
    const whipImpulse = accelX * 0.00055;
    const breeze = Math.sin(t * 3.1) * 0.085;
    const airLift = state.isAirborne ? Math.max(-0.22, -state.velY * 0.032) : 0;

    const ponyAngle = stepSpring(
      internal.ponytailSpring,
      breeze * 1.15 + dragBias * 1.35 + airLift * 0.65,
      whipImpulse * 1.4,
      58,
      7.2,
      dt,
    );
    rig.ponytail.rotation.z = ponyAngle;
    rig.ponytail.rotation.y = Math.sin(t * 2.7) * 0.08;

    const ribAngle = stepSpring(
      internal.ribbonSpring,
      breeze * 1.25 + dragBias * 1.5 + airLift * 0.85,
      whipImpulse * 1.65,
      48,
      6.4,
      dt,
    );
    rig.waistRibbonsPivot.rotation.z = ribAngle;
    rig.waistRibbonsPivot.rotation.x = isRunning ? 0.24 * speedRatio : 0.08 + Math.cos(t * 2.9) * 0.04;

    const fSkirtAngle = stepSpring(
      internal.frontSkirtSpring,
      breeze * 0.6 + dragBias * 0.9,
      whipImpulse * 1.0,
      64,
      8.0,
      dt,
    );
    rig.frontSkirtPivot.rotation.z = fSkirtAngle;
    rig.frontSkirtPivot.rotation.x = state.isAirborne
      ? 0.28 + airLift * 0.4
      : isRunning
        ? 0.22 * speedRatio + Math.abs(Math.sin(internal.stridePhase)) * 0.12
        : 0.04;

    const bSkirtAngle = stepSpring(
      internal.backSkirtSpring,
      -breeze * 0.85 + dragBias * 1.15,
      whipImpulse * 1.25,
      56,
      7.4,
      dt,
    );
    rig.backSkirtPivot.rotation.z = bSkirtAngle;
    rig.backSkirtPivot.rotation.x = state.isAirborne
      ? -0.24 + airLift * 0.5
      : isRunning
        ? 0.3 * speedRatio
        : -0.05 + Math.sin(t * 2.5) * 0.04;
  }

  // Update matrix world of rig.body so right-hand 3D Jian sword locks flush inside fist
  rig.root.updateMatrixWorld(true);
  rig.rightFistAnchor.getWorldPosition(_fistWorld);
  _fistLocal.copy(_fistWorld);
  rig.root.worldToLocal(_fistLocal);
  rig.swordPivot.position.copy(_fistLocal);
  if (state.aimPoint) {
    rig.swordPivot.lookAt(state.aimPoint);
  } else if (state.isPreview) {
    rig.swordPivot.rotation.set(-0.62, 0.58, 0.18 + Math.sin(t * 2.2) * 0.03);
  }

  // Sword aura, starburst glint & back halo rotations
  rig.swordAura.rotation.z += dt * (state.furyActive ? 7.5 : 3.1);
  if (rig.taijiRibbon.visible) {
    rig.taijiRibbon.rotation.z += dt * 3.6;
  }
  if (rig.backHaloOuter) {
    rig.backHaloOuter.rotation.z += dt * (state.furyActive ? 1.65 : 0.55);
  }
  if (rig.backHaloInner) {
    rig.backHaloInner.rotation.z -= dt * (state.furyActive ? 2.25 : 0.82);
  }

  const furyBoost = state.furyActive ? 0.35 + Math.sin(t * 14) * 0.1 : 0;
  const starScale = 0.72 + Math.sin(t * 4.5) * 0.06 + state.recoil * 0.95 + furyBoost;
  rig.hiltStar.position.set(_fistLocal.x + 0.03, _fistLocal.y, _fistLocal.z + 0.14);
  rig.hiltStar.scale.setScalar(starScale);
  rig.hiltStar.rotation.z = t * 0.45 + state.recoil * 0.6;
  rig.hiltStarMat.opacity = isRolling
    ? 0.25
    : Math.min(1, 0.58 + state.recoil * 0.42 + (state.furyActive ? 0.25 : 0));
  rig.rimAuraMat.opacity = isRolling ? 0.12 : 0.26 + Math.sin(t * 2.4) * 0.04;
}

/**
 * 雙模式共用 8 關節水墨骨架主角（「玄白交錯・勁裝劍修」）：
 * ① 頭部＋硃砂紅抹額＋左飄高馬尾 ② 玄白勁裝軀幹＋硃砂束腰 ③ 左手劍訣臂 ④ 右手＋實握 3D 發光仙劍
 * ⑤ 左腿黑靴 ⑥ 右腿黑靴 ⑦ 前片飄逸白紗下襬 ⑧ 後片白紗下襬＋雙垂墨金飄帶
 */
export function createSwordsman(
  shadowTex: THREE.CanvasTexture,
  maxAnisotropy = 4,
): SwordsmanRig {
  const root = new THREE.Group();
  const heroTex = createHeroSpriteTextures(maxAnisotropy);

  // 濃墨接地影（暗夜與明亮留白背景下皆穩定落地感）
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
    opacity: 0.7,
  });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.35, 1.35), shadowMat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.set(0, 0.03, 0.04);
  root.add(shadow);

  const body = new THREE.Group();
  root.add(body);

  // 極淡暖金護體邊光（確保暗夜與亮白留白背景皆輪廓清晰）
  const rimAuraMat = new THREE.MeshBasicMaterial({
    map: heroTex.rimAura,
    color: 0xffe494,
    transparent: true,
    opacity: 0.26,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const rimAura = new THREE.Mesh(new THREE.PlaneGeometry(1.75, 2.55), rimAuraMat);
  rimAura.position.set(0, 1.56, -0.15);
  body.add(rimAura);

  // ⑤ ⑥ 左右大腿／小腿深墨束腳長褲＋黑靴（關節原點於髖部 y = 1.18）
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.18, 1.18, -0.02);
  const leftLegGeo = new THREE.PlaneGeometry(0.62, 1.24);
  leftLegGeo.translate(0, -0.58, 0);
  const leftLegMesh = new THREE.Mesh(leftLegGeo, makePartMat(heroTex.leftLeg));
  leftLegPivot.add(leftLegMesh);
  body.add(leftLegPivot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.18, 1.18, 0.02);
  const rightLegGeo = new THREE.PlaneGeometry(0.62, 1.24);
  rightLegGeo.translate(0, -0.58, 0);
  const rightLegMesh = new THREE.Mesh(rightLegGeo, makePartMat(heroTex.rightLeg));
  rightLegPivot.add(rightLegMesh);
  body.add(rightLegPivot);

  // ⑧ 後片白紗下襬＋硃砂腰帶雙垂墨金飄帶
  const backSkirtPivot = new THREE.Group();
  backSkirtPivot.position.set(0, 1.24, -0.06);
  const backSkirtGeo = new THREE.PlaneGeometry(1.22, 1.28);
  backSkirtGeo.translate(0, -0.56, 0);
  const backSkirtMat = makePartMat(heroTex.backSkirt);
  const backSkirtMesh = new THREE.Mesh(backSkirtGeo, backSkirtMat);
  backSkirtPivot.add(backSkirtMesh);
  body.add(backSkirtPivot);

  const waistRibbonsPivot = new THREE.Group();
  waistRibbonsPivot.position.set(0, 1.24, -0.09);
  const waistRibGeo = new THREE.PlaneGeometry(0.84, 1.26);
  waistRibGeo.translate(0, -0.56, 0);
  const waistRibMesh = new THREE.Mesh(waistRibGeo, makePartMat(heroTex.waistRibbons));
  waistRibbonsPivot.add(waistRibMesh);
  body.add(waistRibbonsPivot);

  // ⑦ 前片開衩飄逸白紗下襬
  const frontSkirtPivot = new THREE.Group();
  frontSkirtPivot.position.set(0, 1.24, 0.06);
  const frontSkirtGeo = new THREE.PlaneGeometry(1.04, 1.18);
  frontSkirtGeo.translate(0, -0.52, 0);
  const frontSkirtMat = makePartMat(heroTex.frontSkirt);
  const frontSkirtMesh = new THREE.Mesh(frontSkirtGeo, frontSkirtMat);
  frontSkirtPivot.add(frontSkirtMesh);
  body.add(frontSkirtPivot);

  // ② 上身玄白勁裝軀幹（原點於腰際 y = 1.12）
  const torsoPivot = new THREE.Group();
  torsoPivot.position.set(0, 1.12, 0.01);
  const torsoGeo = new THREE.PlaneGeometry(1.44, 1.44);
  torsoGeo.translate(0, 0.56, 0);
  const torsoMat = makePartMat(heroTex.torso);
  const torsoMesh = new THREE.Mesh(torsoGeo, torsoMat);
  torsoPivot.add(torsoMesh);
  body.add(torsoPivot);

  // ③ 左手劍訣臂（肩關節於軀幹左上）
  const leftArmPivot = new THREE.Group();
  leftArmPivot.position.set(-0.34, 0.96, 0.02);
  const leftArmGeo = new THREE.PlaneGeometry(0.72, 1.08);
  leftArmGeo.translate(-0.16, -0.44, 0);
  const leftArmMat = makePartMat(heroTex.leftArm);
  const leftArmMesh = new THREE.Mesh(leftArmGeo, leftArmMat);
  leftArmPivot.add(leftArmMesh);
  torsoPivot.add(leftArmPivot);

  // ④ 右手＋握劍錨點（肩關節於軀幹右上）
  const rightArmPivot = new THREE.Group();
  rightArmPivot.position.set(0.34, 0.96, 0.04);
  const rightArmGeo = new THREE.PlaneGeometry(0.72, 1.08);
  rightArmGeo.translate(0.16, -0.44, 0);
  const rightArmMat = makePartMat(heroTex.rightArm);
  const rightArmMesh = new THREE.Mesh(rightArmGeo, rightArmMat);
  rightArmPivot.add(rightArmMesh);

  const rightFistAnchor = new THREE.Object3D();
  rightFistAnchor.position.set(0.34, -0.68, 0.04);
  rightArmPivot.add(rightFistAnchor);
  torsoPivot.add(rightArmPivot);

  // ① 頭部＋硃砂抹額＋獨立左飄高馬尾
  const headPivot = new THREE.Group();
  headPivot.position.set(0, 1.08, 0.02);
  const headGeo = new THREE.PlaneGeometry(0.76, 0.76);
  headGeo.translate(0, 0.25, 0);
  const headMat = makePartMat(heroTex.head);
  const headMesh = new THREE.Mesh(headGeo, headMat);
  headPivot.add(headMesh);

  const ponytail = new THREE.Group();
  ponytail.position.set(-0.08, 0.44, -0.03);
  const ponyGeo = new THREE.PlaneGeometry(1.22, 0.72);
  ponyGeo.translate(-0.48, -0.05, 0);
  const ponyMesh = new THREE.Mesh(ponyGeo, makePartMat(heroTex.ponytail));
  ponytail.add(ponyMesh);
  headPivot.add(ponytail);
  torsoPivot.add(headPivot);

  // Modular armor sockets attached to torsoPivot
  const shoulderLeftSocket = new THREE.Group();
  shoulderLeftSocket.position.set(-0.38, 1.0, 0.04);
  torsoPivot.add(shoulderLeftSocket);

  const shoulderRightSocket = new THREE.Group();
  shoulderRightSocket.position.set(0.38, 1.0, 0.04);
  torsoPivot.add(shoulderRightSocket);

  const backSocket = new THREE.Group();
  backSocket.position.set(0, 0.88, -0.18);
  torsoPivot.add(backSocket);

  // Dummy compatibility nodes
  const robeBack = new THREE.Mesh();
  robeBack.visible = false;
  body.add(robeBack);

  // Gleaming 3D Spirit Jian Sword gripped inside the right fist
  const guardMat = new THREE.MeshStandardMaterial({
    color: 0xf0c95c,
    emissive: 0x705212,
    emissiveIntensity: 0.38,
    roughness: 0.24,
    metalness: 0.88,
  });

  const swordPivot = new THREE.Group();
  swordPivot.position.set(0.78, 1.48, -0.02);
  root.add(swordPivot);

  const bladeMat = new THREE.MeshStandardMaterial({
    color: 0xf2fdff,
    emissive: 0x4ee2ec,
    emissiveIntensity: 1.05,
    roughness: 0.1,
    metalness: 0.85,
  });
  const bladeGeo = new THREE.BoxGeometry(0.11, 0.032, 2.05);
  const swordBlade = new THREE.Mesh(bladeGeo, bladeMat);
  swordBlade.position.z = 1.08;
  swordPivot.add(swordBlade);

  const tipGeo = new THREE.ConeGeometry(0.08, 0.52, 4);
  tipGeo.rotateX(Math.PI / 2);
  tipGeo.rotateZ(Math.PI / 4);
  const bladeTip = new THREE.Mesh(tipGeo, bladeMat);
  bladeTip.position.z = 2.34;
  bladeTip.scale.set(1, 0.4, 1);
  swordPivot.add(bladeTip);

  const edgeGlowMat = new THREE.MeshBasicMaterial({
    color: 0x4ee2ec,
    transparent: true,
    opacity: 0.45,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const edgeGlow = new THREE.Mesh(
    new THREE.BoxGeometry(0.18, 0.018, 2.15),
    edgeGlowMat,
  );
  edgeGlow.position.z = 1.15;
  swordPivot.add(edgeGlow);

  const taijiRibbon = new THREE.Mesh(
    new THREE.BoxGeometry(0.24, 0.014, 2.2),
    new THREE.MeshBasicMaterial({
      color: 0xffe07a,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    }),
  );
  taijiRibbon.position.z = 1.18;
  taijiRibbon.rotation.z = Math.PI * 0.25;
  taijiRibbon.visible = false;
  swordPivot.add(taijiRibbon);

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.12), guardMat);
  guard.position.z = 0.08;
  swordPivot.add(guard);

  const hilt = new THREE.Mesh(
    new THREE.CylinderGeometry(0.038, 0.034, 0.42, 8),
    new THREE.MeshStandardMaterial({ color: 0x241d16, roughness: 0.58 }),
  );
  hilt.rotation.x = Math.PI / 2;
  hilt.position.z = -0.15;
  swordPivot.add(hilt);

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.075), guardMat);
  pommel.position.z = -0.38;
  swordPivot.add(pommel);

  const swordAuraMat = new THREE.MeshBasicMaterial({
    color: 0xf7dc82,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
  });
  const swordAura = new THREE.Mesh(
    new THREE.RingGeometry(0.22, 0.28, 24),
    swordAuraMat,
  );
  swordAura.position.z = 0.1;
  swordPivot.add(swordAura);

  const hiltStarMat = new THREE.MeshBasicMaterial({
    map: heroTex.starburst,
    color: 0xfff0b0,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    opacity: 0.72,
  });
  const hiltStar = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    hiltStarMat,
  );
  hiltStar.position.set(0.78, 1.48, 0.12);
  root.add(hiltStar);

  return {
    root,
    shadow,
    shadowMat,
    body,
    torsoPivot,
    headPivot,
    ponytail,
    leftArmPivot,
    rightArmPivot,
    rightFistAnchor,
    leftLegPivot,
    rightLegPivot,
    frontSkirtPivot,
    backSkirtPivot,
    waistRibbonsPivot,
    rimAura,
    rimAuraMat,
    torsoMat,
    headMat,
    leftArmMat,
    rightArmMat,
    frontSkirtMat,
    backSkirtMat,
    bodyMat: torsoMat,
    robeLeft: frontSkirtMesh,
    robeLeftMat: frontSkirtMat,
    robeRight: backSkirtMesh,
    robeRightMat: backSkirtMat,
    robeBack,
    rightArm: rightArmPivot,
    swordPivot,
    swordBlade,
    bladeTip,
    bladeMat,
    edgeGlow,
    edgeGlowMat,
    taijiRibbon,
    guardMat,
    swordAura,
    swordAuraMat,
    hiltStar,
    hiltStarMat,
    shoulderLeftSocket,
    shoulderRightSocket,
    backSocket,
    backHaloOuter: null,
    backHaloInner: null,
    animInternal: {
      prevVelX: 0,
      wasAirborne: false,
      landSquashTimer: 0,
      stridePhase: 0,
      facingDir: 0,
      ponytailSpring: { angle: 0, vel: 0 },
      ribbonSpring: { angle: 0, vel: 0 },
      frontSkirtSpring: { angle: 0, vel: 0 },
      backSkirtSpring: { angle: 0, vel: 0 },
    },
    disposeTextures: () => heroTex.dispose(),
  };
}

function clearAndDisposeSocket(socket: THREE.Group): void {
  const toRemove = [...socket.children];
  for (const child of toRemove) {
    socket.remove(child);
    child.traverse((obj) => {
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
  }
}

function buildPauldron(
  side: -1 | 1,
  armor: ArmorDef,
): THREE.Group {
  const g = new THREE.Group();
  const plateMat = new THREE.MeshStandardMaterial({
    color: armor.shoulderColor,
    roughness: 0.28,
    metalness: armor.shoulderMetalness,
    emissive: armor.backHalo === 'taiji' ? 0x3b2c0a : 0x000000,
    emissiveIntensity: armor.backHalo === 'taiji' ? 0.35 : 0,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: armor.shoulderTrimColor,
    roughness: 0.22,
    metalness: 0.85,
    emissive: armor.backHalo === 'taiji' ? 0x165e68 : 0x261408,
    emissiveIntensity: armor.backHalo === 'taiji' ? 0.55 : 0.2,
  });

  const mainPlate = new THREE.Mesh(
    new THREE.SphereGeometry(0.24, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.52),
    plateMat,
  );
  mainPlate.scale.set(1.22, 0.72, 0.92);
  mainPlate.rotation.z = -side * 0.42;
  addInkOutline(mainPlate, 1.07);
  g.add(mainPlate);

  const lowerPlate = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.26, 0.14, 10, 1, false),
    plateMat,
  );
  lowerPlate.scale.set(1.08, 1, 0.65);
  lowerPlate.position.set(side * 0.1, -0.09, 0);
  lowerPlate.rotation.z = -side * 0.5;
  addInkOutline(lowerPlate, 1.06);
  g.add(lowerPlate);

  const crest = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 4), trimMat);
  crest.position.set(side * 0.18, 0.12, 0);
  crest.rotation.z = -side * 0.78;
  crest.rotation.y = Math.PI / 4;
  g.add(crest);

  const ridge = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.045, 0.075), trimMat);
  ridge.position.set(side * 0.05, 0.05, 0.05);
  ridge.rotation.z = -side * 0.42;
  g.add(ridge);

  return g;
}

/**
 * Dynamically applies weapon & armor Socket visuals onto the 8-joint SwordsmanRig
 * (works seamlessly in 3D BattleEngine, BunkerBattleEngine, and CharacterHub live preview).
 */
export function applySwordsmanEquipment(
  rig: SwordsmanRig,
  weapon: WeaponDef,
  armor: ArmorDef,
  qiColor?: SwordQiColorDef,
): void {
  const edgeTint = qiColor ? qiColor.edgeColor : weapon.bladeEmissive;
  const coreTint = qiColor ? qiColor.coreColor : weapon.bladeColor;
  const auraTint = qiColor ? qiColor.edgeColor : weapon.auraColor;
  const starTint = qiColor ? qiColor.coreColor : weapon.starTint;

  const lenScale = weapon.bladeLength / 2.05;
  const widthScale = 1 + (lenScale - 1) * 0.55;
  rig.swordBlade.scale.set(widthScale, 1, lenScale);
  rig.swordBlade.position.z = 0.08 + weapon.bladeLength * 0.5;
  rig.bladeTip.scale.set(widthScale, 0.42, 1 + (lenScale - 1) * 0.35);
  rig.bladeTip.position.z = 0.08 + weapon.bladeLength + 0.24;

  rig.edgeGlow.scale.set(1 + (lenScale - 1) * 0.85, 1, lenScale * 1.04);
  rig.edgeGlow.position.z = 0.08 + weapon.bladeLength * 0.52;
  rig.edgeGlowMat.color.setHex(edgeTint);
  rig.edgeGlowMat.opacity = weapon.isTaiji
    ? 0.72
    : weapon.id === 'qingfeng'
      ? 0.54
      : 0.64;

  rig.taijiRibbon.visible = Boolean(weapon.isTaiji);
  if (weapon.isTaiji) {
    rig.taijiRibbon.scale.set(1.28, 1, lenScale * 1.07);
    rig.taijiRibbon.position.z = 0.08 + weapon.bladeLength * 0.54;
    if (qiColor && (rig.taijiRibbon.material as THREE.MeshBasicMaterial).color) {
      (rig.taijiRibbon.material as THREE.MeshBasicMaterial).color.setHex(
        qiColor.coreColor,
      );
    }
  }

  rig.bladeMat.color.setHex(coreTint);
  rig.bladeMat.emissive.setHex(edgeTint);
  rig.bladeMat.emissiveIntensity = Math.max(weapon.bladeEmissiveIntensity, 1.15);
  rig.guardMat.color.setHex(weapon.guardColor);
  rig.swordAuraMat.color.setHex(auraTint);
  rig.hiltStarMat.color.setHex(starTint);

  // Armor Socket: dynamic torso, sleeves & white-gauze skirt tone + rim aura evolution
  rig.torsoMat.color.setHex(armor.robeTint);
  rig.leftArmMat.color.setHex(armor.robeTint);
  rig.rightArmMat.color.setHex(armor.robeTint);
  rig.frontSkirtMat.color.setHex(armor.robeTint);
  rig.backSkirtMat.color.setHex(armor.robeTint);
  rig.rimAuraMat.color.setHex(
    armor.id === 'jiutian'
      ? 0x7df3fc
      : armor.id === 'jinsi'
        ? 0xffd778
        : armor.id === 'xuantie'
          ? 0xb8d4f0
          : 0xffe494,
  );

  // Shoulder Pauldron Sockets
  clearAndDisposeSocket(rig.shoulderLeftSocket);
  clearAndDisposeSocket(rig.shoulderRightSocket);
  if (armor.hasShoulders) {
    rig.shoulderLeftSocket.add(buildPauldron(-1, armor));
    rig.shoulderRightSocket.add(buildPauldron(1, armor));
  }

  // Back Socket Rotating Spiritual Halo
  clearAndDisposeSocket(rig.backSocket);
  rig.backHaloOuter = null;
  rig.backHaloInner = null;

  if (armor.backHalo === 'gold') {
    const outer = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf4c856,
      transparent: true,
      opacity: 0.86,
      depthWrite: false,
    });
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(0.96, 0.04, 10, 48),
      ringMat,
    );
    outer.add(ring);

    const fineRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.84, 0.015, 6, 42),
      new THREE.MeshBasicMaterial({
        color: 0xffe8a3,
        transparent: true,
        opacity: 0.65,
        depthWrite: false,
      }),
    );
    outer.add(fineRing);

    const nodeMat = new THREE.MeshBasicMaterial({ color: 0xffe494 });
    const nodeGeo = new THREE.OctahedronGeometry(0.068, 0);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const bead = new THREE.Mesh(nodeGeo.clone(), nodeMat);
      bead.position.set(Math.cos(ang) * 0.96, Math.sin(ang) * 0.96, 0);
      outer.add(bead);
    }
    nodeGeo.dispose();

    rig.backSocket.add(outer);
    rig.backHaloOuter = outer;
  } else if (armor.backHalo === 'taiji') {
    const outer = new THREE.Group();
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.16, 0.046, 10, 56),
      new THREE.MeshBasicMaterial({
        color: 0xf6cf65,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    outer.add(outerRing);

    const runeMat = new THREE.MeshBasicMaterial({ color: 0xfff0b8 });
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2;
      const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.16, 0.03), runeMat);
      spoke.position.set(Math.cos(ang) * 1.16, Math.sin(ang) * 1.16, 0);
      spoke.rotation.z = ang + Math.PI * 0.5;
      outer.add(spoke);
    }

    const inner = new THREE.Group();
    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.86, 0.034, 10, 44),
      new THREE.MeshBasicMaterial({
        color: 0x4ee2ec,
        transparent: true,
        opacity: 0.86,
        depthWrite: false,
      }),
    );
    inner.add(innerRing);

    const yangPearl = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0xffe484 }),
    );
    yangPearl.position.set(0.86, 0, 0.02);
    inner.add(yangPearl);

    const yinPearl = new THREE.Mesh(
      new THREE.SphereGeometry(0.11, 10, 8),
      new THREE.MeshBasicMaterial({ color: 0x4ee2ec }),
    );
    yinPearl.position.set(-0.86, 0, 0.02);
    inner.add(yinPearl);

    rig.backSocket.add(outer, inner);
    rig.backHaloOuter = outer;
    rig.backHaloInner = inner;
  }
}

interface SharedSwordNeedleGeos {
  coreFrontGeo: THREE.ConeGeometry;
  coreBackGeo: THREE.ConeGeometry;
  edgeFrontGeo: THREE.ConeGeometry;
  edgeBackGeo: THREE.ConeGeometry;
}

let cachedSwordNeedleGeos: SharedSwordNeedleGeos | null = null;
const cachedQiMaterialMap = new Map<string, THREE.MeshBasicMaterial>();

function getSharedSwordNeedleGeos(): SharedSwordNeedleGeos {
  if (cachedSwordNeedleGeos) return cachedSwordNeedleGeos;

  // Razor-sharp elongated 4-sided diamond needle aligned along local +Z (forward)
  const coreFrontGeo = new THREE.ConeGeometry(0.055, 1.18, 4);
  coreFrontGeo.rotateX(Math.PI / 2);
  coreFrontGeo.rotateZ(Math.PI / 4);
  coreFrontGeo.translate(0, 0, 0.59);
  coreFrontGeo.userData.shared = true;

  const coreBackGeo = new THREE.ConeGeometry(0.055, 0.68, 4);
  coreBackGeo.rotateX(-Math.PI / 2);
  coreBackGeo.rotateZ(Math.PI / 4);
  coreBackGeo.translate(0, 0, -0.34);
  coreBackGeo.userData.shared = true;

  const edgeFrontGeo = new THREE.ConeGeometry(0.105, 1.48, 4);
  edgeFrontGeo.rotateX(Math.PI / 2);
  edgeFrontGeo.rotateZ(Math.PI / 4);
  edgeFrontGeo.scale(1.15, 0.52, 1);
  edgeFrontGeo.translate(0, 0, 0.7);
  edgeFrontGeo.userData.shared = true;

  const edgeBackGeo = new THREE.ConeGeometry(0.105, 0.92, 4);
  edgeBackGeo.rotateX(-Math.PI / 2);
  edgeBackGeo.rotateZ(Math.PI / 4);
  edgeBackGeo.scale(1.15, 0.52, 1);
  edgeBackGeo.translate(0, 0, -0.44);
  edgeBackGeo.userData.shared = true;

  cachedSwordNeedleGeos = {
    coreFrontGeo,
    coreBackGeo,
    edgeFrontGeo,
    edgeBackGeo,
  };
  return cachedSwordNeedleGeos;
}

function getCachedQiMaterial(
  colorHex: number,
  opacity: number,
  additive = false,
): THREE.MeshBasicMaterial {
  const key = `${colorHex}_${opacity.toFixed(2)}_${additive ? 'a' : 'n'}`;
  const hit = cachedQiMaterialMap.get(key);
  if (hit) return hit;

  const mat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: opacity < 1 || additive,
    opacity,
    depthWrite: opacity >= 1 && !additive,
    blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
  });
  mat.userData.shared = true;
  cachedQiMaterialMap.set(key, mat);
  return mat;
}

/**
 * Builds an elongated 4-sided diamond needle sword qi (長尖菱形劍氣) pointing forward
 * along local +Z, scaled across 5 width tiers (Lv.1–Lv.5) & weapon elemental tints.
 */
export function createCrescentSwordQi(
  widthLevel: 1 | 2 | 3 | 4 | 5 = 1,
  coreColor = 0xfffde8,
  edgeColor = 0x4ee2ec,
  isDualGlow = false,
): THREE.Group {
  const { coreFrontGeo, coreBackGeo, edgeFrontGeo, edgeBackGeo } =
    getSharedSwordNeedleGeos();
  const coreMat = getCachedQiMaterial(coreColor, 1, false);
  const edgeMat = getCachedQiMaterial(edgeColor, 0.88, false);

  const g = new THREE.Group();
  g.add(new THREE.Mesh(coreFrontGeo, coreMat));
  g.add(new THREE.Mesh(coreBackGeo, coreMat));
  g.add(new THREE.Mesh(edgeFrontGeo, edgeMat));
  g.add(new THREE.Mesh(edgeBackGeo, edgeMat));

  if (isDualGlow) {
    const goldMat = getCachedQiMaterial(0xffe07a, 0.56, true);
    const outerF = new THREE.Mesh(edgeFrontGeo, goldMat);
    outerF.scale.set(1.26, 0.78, 1.06);
    const outerB = new THREE.Mesh(edgeBackGeo, goldMat);
    outerB.scale.set(1.26, 0.78, 1.06);
    g.add(outerF, outerB);
  }

  const spec = QI_WIDTH_SPECS[widthLevel];
  g.scale.set(spec.scaleX, spec.scaleY, spec.scaleZ);
  return g;
}

let cachedStoneGeo: THREE.OctahedronGeometry | null = null;
let cachedStoneMatGold: THREE.MeshBasicMaterial | null = null;
let cachedStoneMatJade: THREE.MeshBasicMaterial | null = null;

/**
 * Builds a lightweight glowing dropped Spirit Stone crystal (靈石晶體) using shared geometry/materials.
 */
export function createSpiritStoneMesh(variant = 0): THREE.Mesh {
  if (!cachedStoneGeo) {
    cachedStoneGeo = new THREE.OctahedronGeometry(0.17, 0);
    cachedStoneGeo.scale(0.82, 1.48, 0.82);
    cachedStoneGeo.userData.shared = true;
  }
  if (!cachedStoneMatGold) {
    cachedStoneMatGold = new THREE.MeshBasicMaterial({
      color: 0xffdf70,
    });
    cachedStoneMatGold.userData.shared = true;
  }
  if (!cachedStoneMatJade) {
    cachedStoneMatJade = new THREE.MeshBasicMaterial({
      color: 0x6ef0df,
    });
    cachedStoneMatJade.userData.shared = true;
  }
  return new THREE.Mesh(
    cachedStoneGeo,
    variant % 4 === 0 ? cachedStoneMatJade : cachedStoneMatGold,
  );
}

interface SharedEnemyOrbGeos {
  core: THREE.SphereGeometry;
  shell: THREE.SphereGeometry;
  halo: THREE.SphereGeometry;
  ring: THREE.TorusGeometry;
  armorRingOuter: THREE.TorusGeometry;
  armorRingInner: THREE.TorusGeometry;
  trailH: THREE.PlaneGeometry;
  trailV: THREE.PlaneGeometry;
  trailTex: THREE.CanvasTexture;
  inkRingMat: THREE.MeshBasicMaterial;
  goldArmorMat: THREE.MeshBasicMaterial;
  crimsonArmorMat: THREE.MeshBasicMaterial;
  coreMat: THREE.MeshBasicMaterial;
}

let cachedEnemyOrbGeos: SharedEnemyOrbGeos | null = null;
const cachedOrbColorMats = new Map<
  number,
  {
    shell: THREE.MeshBasicMaterial;
    halo: THREE.MeshBasicMaterial;
    trail: THREE.MeshBasicMaterial;
  }
>();

function createOrbTrailTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, 64, 128);
    // Top (y=0) is head touching orb, bottom (y=128) fades to transparent point
    const lenGrad = ctx.createLinearGradient(0, 0, 0, 128);
    lenGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    lenGrad.addColorStop(0.28, 'rgba(255, 255, 255, 0.62)');
    lenGrad.addColorStop(0.7, 'rgba(255, 255, 255, 0.18)');
    lenGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');

    ctx.beginPath();
    ctx.moveTo(4, 0);
    ctx.lineTo(60, 0);
    ctx.lineTo(35, 128);
    ctx.lineTo(29, 128);
    ctx.closePath();
    ctx.fillStyle = lenGrad;
    ctx.fill();

    // Hot white inner streak down center
    const coreGrad = ctx.createLinearGradient(0, 0, 0, 100);
    coreGrad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    coreGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.beginPath();
    ctx.moveTo(22, 0);
    ctx.lineTo(42, 0);
    ctx.lineTo(33, 100);
    ctx.lineTo(31, 100);
    ctx.closePath();
    ctx.fillStyle = coreGrad;
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function getSharedEnemyOrbGeos(): SharedEnemyOrbGeos {
  if (cachedEnemyOrbGeos) return cachedEnemyOrbGeos;
  // Compact orb body (collision radius remains exact: normal 0.18, boss 0.28)
  const core = new THREE.SphereGeometry(0.115, 10, 8);
  core.userData.shared = true;
  const shell = new THREE.SphereGeometry(0.185, 12, 10);
  shell.userData.shared = true;
  // Purely visual additive luminous halo around the orb
  const halo = new THREE.SphereGeometry(0.36, 10, 8);
  halo.userData.shared = true;
  // Thickened dark ink outer ring (#0A080C) for sharp pop over pale ink backgrounds
  const ring = new THREE.TorusGeometry(0.225, 0.055, 6, 18);
  ring.userData.shared = true;

  // 1.4-unit tapered gradient flight trail extending backward along local -Z
  const trailLen = 1.4;
  const trailH = new THREE.PlaneGeometry(0.4, trailLen);
  trailH.rotateX(-Math.PI / 2); // +Y(top) -> -Z? check: rotateX(+PI/2) puts top(v=1) at +Z=0
  trailH.rotateX(Math.PI); // top (v=1, wide) at +Z = +0.7, tip (v=0) at -Z = -0.7
  trailH.translate(0, 0, -trailLen * 0.5 - 0.04);
  trailH.userData.shared = true;

  const trailV = trailH.clone();
  trailV.rotateZ(Math.PI / 2);
  trailV.userData.shared = true;

  const trailTex = createOrbTrailTexture();
  const inkRingMat = new THREE.MeshBasicMaterial({
    color: 0x0a080c,
    fog: false,
  });
  inkRingMat.userData.shared = true;
  const armorRingOuter = new THREE.TorusGeometry(0.275, 0.045, 6, 20);
  armorRingOuter.userData.shared = true;
  const armorRingInner = new THREE.TorusGeometry(0.24, 0.04, 6, 18);
  armorRingInner.userData.shared = true;
  const goldArmorMat = new THREE.MeshBasicMaterial({
    color: 0xd4a020,
    fog: false,
  });
  goldArmorMat.userData.shared = true;
  const crimsonArmorMat = new THREE.MeshBasicMaterial({
    color: 0x8e1948,
    fog: false,
  });
  crimsonArmorMat.userData.shared = true;
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xffffff,
    fog: false,
  });
  coreMat.userData.shared = true;

  cachedEnemyOrbGeos = {
    core,
    shell,
    halo,
    ring,
    armorRingOuter,
    armorRingInner,
    trailH,
    trailV,
    trailTex,
    inkRingMat,
    goldArmorMat,
    crimsonArmorMat,
    coreMat,
  };
  return cachedEnemyOrbGeos;
}

function getCachedOrbColorMats(colorHex: number, trailTex: THREE.CanvasTexture) {
  const existing = cachedOrbColorMats.get(colorHex);
  if (existing) return existing;
  const shell = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.94,
    fog: false,
  });
  shell.userData.shared = true;
  const halo = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  halo.userData.shared = true;
  const trail = new THREE.MeshBasicMaterial({
    color: colorHex,
    map: trailTex,
    transparent: true,
    opacity: 0.78,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    fog: false,
  });
  trail.userData.shared = true;
  const bundle = { shell, halo, trail };
  cachedOrbColorMats.set(colorHex, bundle);
  return bundle;
}

/**
 * Builds a high-contrast neon demonic ranged attack orb (妖氣彈):
 * - Pure white #FFFFFF hot core + neon outer shell + thick #0A080C ink ring
 * - Purely visual translucent additive glow halo
 * - 1.4-unit tapered gradient flight trail streaming along local -Z
 * (Callers keep exact collision radius: normal 0.18, Boss 0.28.)
 */
export function createEnemyProjectile(
  colorHex: number,
  isBoss: boolean,
  isUnblockable = false,
): THREE.Group {
  const {
    core,
    shell,
    halo,
    ring,
    armorRingOuter,
    armorRingInner,
    trailH,
    trailV,
    trailTex,
    inkRingMat,
    goldArmorMat,
    crimsonArmorMat,
    coreMat,
  } = getSharedEnemyOrbGeos();
  const mats = getCachedOrbColorMats(colorHex, trailTex);
  const g = new THREE.Group();

  g.add(new THREE.Mesh(core, coreMat));
  g.add(new THREE.Mesh(shell, mats.shell));
  g.add(new THREE.Mesh(ring, inkRingMat));
  const ringCross = new THREE.Mesh(ring, inkRingMat);
  ringCross.rotation.y = Math.PI * 0.5;
  g.add(ringCross);
  if (isUnblockable) {
    // 魔王霸體魔彈：外層暗金與深緋紫交叉護甲雙環，辨識為不可被劍氣劈散
    const goldRing = new THREE.Mesh(armorRingOuter, goldArmorMat);
    goldRing.rotation.x = Math.PI * 0.25;
    goldRing.rotation.y = Math.PI * 0.18;
    g.add(goldRing);
    const crimsonRing = new THREE.Mesh(armorRingInner, crimsonArmorMat);
    crimsonRing.rotation.x = -Math.PI * 0.28;
    crimsonRing.rotation.z = Math.PI * 0.35;
    g.add(crimsonRing);
  }
  g.add(new THREE.Mesh(halo, mats.halo));
  g.add(new THREE.Mesh(trailH, mats.trail));
  g.add(new THREE.Mesh(trailV, mats.trail));

  if (isBoss) {
    g.scale.setScalar(1.38);
  }
  return g;
}

/**
 * Loads the stage-specific hand-painted backdrop onto a large distant Three.js plane
 * behind the ascending stairway (九天登仙 mode), with sRGB color space, LinearFilter,
 * automatic parchment border UV crop, and 0.85 brightness dimming so foreground enemies
 * and projectiles stand out sharply. Falls back silently to procedural sky on error.
 */
export function mountStageBackdropPlane(
  scene: THREE.Scene,
  stageId: number,
): () => void {
  let disposed = false;
  let loadedTex: THREE.Texture | null = null;
  let plane: THREE.Mesh | null = null;
  let geo: THREE.PlaneGeometry | null = null;
  let mat: THREE.MeshBasicMaterial | null = null;

  const url = getStageBackgroundUrl(stageId);
  const cfg = getStageBackdropConfig(stageId);
  const loader = new THREE.TextureLoader();

  loader.load(
    url,
    (tex) => {
      if (disposed) {
        tex.dispose();
        return;
      }
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.magFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;

      // Crop out any antique scroll roller / parchment frame via UV repeat & offset
      const crop = cfg.crop;
      const repX = Math.max(0.5, 1 - crop.left - crop.right);
      const repY = Math.max(0.5, 1 - crop.top - crop.bottom);
      tex.repeat.set(repX, repY);
      tex.offset.set(crop.left, crop.bottom);
      tex.needsUpdate = true;
      loadedTex = tex;

      const aspect =
        tex.image && tex.image.width && tex.image.height
          ? (tex.image.width * repX) / (tex.image.height * repY)
          : 16 / 9;
      const height = 98;
      const width = Math.max(150, height * aspect);

      geo = new THREE.PlaneGeometry(width, height);
      mat = new THREE.MeshBasicMaterial({
        map: tex,
        color: new THREE.Color(
          STAGE_BACKDROP_BRIGHTNESS,
          STAGE_BACKDROP_BRIGHTNESS,
          STAGE_BACKDROP_BRIGHTNESS,
        ),
        fog: false,
        depthWrite: false,
      });
      plane = new THREE.Mesh(geo, mat);
      plane.position.set(0, 26, -78);
      plane.renderOrder = -10;
      scene.add(plane);
    },
    undefined,
    () => {
      // Missing/failed image: silently keep procedural distant scenery
    },
  );

  return () => {
    disposed = true;
    if (plane) {
      scene.remove(plane);
      plane = null;
    }
    if (geo) {
      geo.dispose();
      geo = null;
    }
    if (mat) {
      mat.dispose();
      mat = null;
    }
    if (loadedTex) {
      loadedTex.dispose();
      loadedTex = null;
    }
  };
}

/**
 * Builds the grand multi-tiered vermilion pagoda / celestial gate towering at the
 * far end of the ascending stairway (`z ≈ -42`).
 */
export function createDistantPagoda(stage: StageConfig): THREE.Group {
  const group = new THREE.Group();

  const wallMat = new THREE.MeshStandardMaterial({
    color: stage.pagodaWall,
    roughness: 0.68,
    metalness: 0.08,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    color: stage.pagodaRoof,
    roughness: 0.56,
    metalness: stage.id >= 7 ? 0.55 : 0.14,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: stage.pagodaAccent,
    roughness: 0.28,
    metalness: 0.78,
    emissive: stage.id >= 7 ? 0x6b4d12 : 0x000000,
    emissiveIntensity: stage.id >= 7 ? 0.4 : 0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: stage.isDarkSky ? 0x404448 : 0xafa38d,
    roughness: 0.88,
    metalness: 0.04,
  });
  const portalMat = new THREE.MeshBasicMaterial({
    color:
      stage.themeId === 'ghost_ferry'
        ? 0x3ef0b4
        : stage.themeId === 'nine_heavens_apex'
          ? 0xff5a3a
          : stage.id >= 7
            ? 0xffe49e
            : 0x1a1511,
  });

  // Elevated grand two-step stone podium
  const base1 = new THREE.Mesh(new THREE.BoxGeometry(20, 1.6, 13), stoneMat);
  base1.position.y = 0.8;
  group.add(base1);
  const base2 = new THREE.Mesh(new THREE.BoxGeometry(16.5, 1.2, 10.5), stoneMat);
  base2.position.y = 2.2;
  group.add(base2);

  // Stacked 4 or 5 traditional curved-eave tiers
  const tiers = stage.id >= 7 ? 5 : 4;
  let currentY = 2.8;
  for (let i = 0; i < tiers; i++) {
    const scale = 1 - i * 0.16;
    const bodyW = 11.4 * scale;
    const bodyD = 7.4 * scale;
    const bodyH = (i === 0 ? 4.2 : 2.85) * (1 - i * 0.06);

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW, bodyH, bodyD),
      wallMat,
    );
    body.position.y = currentY + bodyH / 2;
    addInkOutline(body, 1.022);
    group.add(body);

    // Front wooden colonnade pillars
    const colCount = i === 0 ? 6 : 4;
    for (let c = 0; c < colCount; c++) {
      const cx = -bodyW * 0.44 + (c / (colCount - 1)) * (bodyW * 0.88);
      const col = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18 * scale, 0.2 * scale, bodyH, 6),
        i === 0 ? goldMat : wallMat,
      );
      col.position.set(cx, currentY + bodyH / 2, bodyD / 2 + 0.16);
      group.add(col);
    }

    // Main dark/glowing portal archway on ground floor
    if (i === 0) {
      const door = new THREE.Mesh(
        new THREE.PlaneGeometry(3.2, 3.1),
        portalMat,
      );
      door.position.set(0, currentY + 1.55, bodyD / 2 + 0.08);
      group.add(door);

      // Gold plaque above door
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 0.9, 0.22),
        goldMat,
      );
      plaque.position.set(0, currentY + bodyH - 0.55, bodyD / 2 + 0.22);
      group.add(plaque);
    }

    // Sweeping flared roof canopy (4-sided tapered pyramid with upturned corner eaves)
    const roofW = bodyW * 1.48;
    const roofD = bodyD * 1.48;
    const roofH = 1.95 * scale;
    const roofGeo = new THREE.ConeGeometry(1, roofH, 4);
    roofGeo.rotateY(Math.PI / 4);
    const roof = new THREE.Mesh(roofGeo, roofMat);
    roof.scale.set(roofW * 0.72, 1, roofD * 0.72);
    roof.position.y = currentY + bodyH + roofH * 0.42;
    addInkOutline(roof, 1.025);
    group.add(roof);

    // Golden eave fascia trim bar
    const trim = new THREE.Mesh(
      new THREE.BoxGeometry(bodyW * 1.04, 0.26, bodyD * 1.04),
      goldMat,
    );
    trim.position.y = currentY + bodyH - 0.08;
    group.add(trim);

    currentY += bodyH + roofH * 0.64;
  }

  // Ornate golden spire finial (寶頂)
  const spire = new THREE.Mesh(
    new THREE.ConeGeometry(0.42, 3.4, 8),
    goldMat,
  );
  spire.position.y = currentY + 1.9;
  group.add(spire);
  const orb = new THREE.Mesh(new THREE.SphereGeometry(0.46, 10, 8), goldMat);
  orb.position.y = currentY + 0.75;
  group.add(orb);

  return group;
}

/**
 * Builds composite ink-wash ancient pine tree (`水墨古松`).
 */
function createPineTree(isDark: boolean, seed: number): THREE.Group {
  const g = new THREE.Group();
  const trunkMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x1e1c1a : 0x3b3126,
    roughness: 0.94,
  });
  const needleMat = new THREE.MeshStandardMaterial({
    color: isDark ? 0x1f302b : 0x262e24,
    roughness: 0.88,
  });

  const curveDir = seed % 2 === 0 ? 1 : -1;
  const trunk1 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.24, 0.38, 2.8, 7),
    trunkMat,
  );
  trunk1.position.set(0, 1.4, 0);
  trunk1.rotation.z = curveDir * 0.18;
  g.add(trunk1);

  const trunk2 = new THREE.Mesh(
    new THREE.CylinderGeometry(0.16, 0.24, 2.5, 7),
    trunkMat,
  );
  trunk2.position.set(-curveDir * 0.35, 3.6, 0);
  trunk2.rotation.z = -curveDir * 0.24;
  g.add(trunk2);

  // Layered flattened ink pine canopies (like classical Chinese landscape paintings)
  const pads = [
    [-curveDir * 1.1, 3.2, 0.2, 2.0, 0.45],
    [curveDir * 0.9, 4.1, -0.2, 1.7, 0.42],
    [-curveDir * 0.1, 4.9, 0, 2.3, 0.52],
    [curveDir * 0.4, 5.6, 0.1, 1.35, 0.38],
  ];
  for (const [px, py, pz, r, h] of pads) {
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.72, r, h, 9), needleMat);
    pad.position.set(px, py, pz);
    g.add(pad);
  }
  return g;
}

/**
 * Builds composite bamboo stalk cluster (`淡墨竹海`).
 */
function createBambooCluster(seed: number): THREE.Group {
  const g = new THREE.Group();
  const stalkMat = new THREE.MeshStandardMaterial({ color: 0x3a4d3a, roughness: 0.72 });
  const leafMat = new THREE.MeshStandardMaterial({ color: 0x293b2a, roughness: 0.84 });

  for (let i = 0; i < 4; i++) {
    const h = 5.5 + ((seed + i * 3) % 4) * 1.1;
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.08, 0.11, h, 6),
      stalkMat,
    );
    const ox = (i - 1.5) * 0.55;
    const oz = ((i % 2) - 0.5) * 0.5;
    stalk.position.set(ox, h / 2, oz);
    stalk.rotation.z = (i - 1.5) * 0.05;
    g.add(stalk);

    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.55, 6), leafMat);
    tuft.position.set(ox, h * 0.82, oz);
    g.add(tuft);
  }
  return g;
}

/**
 * Builds a traditional stone lantern (`石燈籠`) with warm/spectral inner glow.
 */
function createStoneLantern(glowColor: number): THREE.Group {
  const g = new THREE.Group();
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f685c, roughness: 0.9 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 1.6, 6), stoneMat);
  post.position.y = 0.8;
  g.add(post);
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.46, 0.48, 0.46),
    new THREE.MeshBasicMaterial({ color: glowColor }),
  );
  box.position.y = 1.82;
  g.add(box);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(0.62, 0.45, 4), stoneMat);
  cap.rotation.y = Math.PI / 4;
  cap.position.y = 2.26;
  g.add(cap);
  return g;
}

/**
 * Builds an ancient celestial/crane/totem pillar flanking the walkway.
 */
function createRealmPillar(
  bodyColor: number,
  trimColor: number,
  glowColor: number,
  height = 5.6,
): THREE.Group {
  const g = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({ color: bodyColor, roughness: 0.72, metalness: 0.15 });
  const trimMat = new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.32, metalness: 0.75 });
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 1.3), baseMat);
  plinth.position.y = 0.325;
  g.add(plinth);
  const col = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.44, height, 10), baseMat);
  col.position.y = 0.65 + height / 2;
  addInkOutline(col, 1.04);
  g.add(col);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.48, 0.08, 6, 12), trimMat);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.65 + height * 0.8;
  g.add(ring);
  const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.46), new THREE.MeshBasicMaterial({ color: glowColor }));
  cap.position.y = 0.65 + height + 0.55;
  g.add(cap);
  return g;
}

export interface WorldAnimatedHandles {
  haloRings: THREE.Mesh[];
  clouds: { mesh: THREE.Mesh; baseX: number; speed: number; phase: number }[];
  wisps: { mesh: THREE.Mesh; baseY: number; phase: number }[];
  groundArray: THREE.Mesh | null;
}

/**
 * Populates the entire outdoor 3D ink-wash world for a given stage:
 * grand ascending stone stairway, stone balustrades, outer terrace walls,
 * sculpted distant mountain ranges, golden sky halo rings, drifting ink clouds,
 * distant vermilion landmark pagoda, and realm-specific flanking scenery.
 */
export function buildStageWorld(
  scene: THREE.Scene,
  stage: StageConfig,
  textures: BattleTextureSet,
): WorldAnimatedHandles {
  const handles: WorldAnimatedHandles = {
    haloRings: [],
    clouds: [],
    wisps: [],
    groundArray: null,
  };

  // Large backdrop sky plane curved behind horizon
  const skyGeo = new THREE.SphereGeometry(140, 24, 16);
  const skyMat = new THREE.MeshBasicMaterial({
    map: textures.sky,
    side: THREE.BackSide,
    fog: false,
  });
  scene.add(new THREE.Mesh(skyGeo, skyMat));

  // Broad ground horizon sea below the elevated stairway so there is never an empty void
  const abyssColor =
    stage.themeId === 'jade_pond'
      ? 0x798f8c
      : stage.themeId === 'ghost_ferry'
        ? 0x162426
        : stage.themeId === 'nine_heavens_apex'
          ? 0x13141f
          : stage.fogColor;
  const abyssFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(260, 260),
    new THREE.MeshStandardMaterial({
      color: abyssColor,
      roughness: stage.themeId === 'jade_pond' ? 0.14 : 0.94,
      metalness: stage.themeId === 'jade_pond' ? 0.62 : 0.04,
    }),
  );
  abyssFloor.rotation.x = -Math.PI / 2;
  abyssFloor.position.set(0, -1.2, -30);
  scene.add(abyssFloor);

  const roadMat = new THREE.MeshStandardMaterial({
    map: textures.road,
    roughness: 0.84,
    metalness: 0.05,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.wall,
    roughness: 0.88,
    metalness: 0.04,
  });
  const railMat = new THREE.MeshStandardMaterial({
    color: stage.isDarkSky ? 0x52595b : 0xa59984,
    roughness: 0.82,
    metalness: 0.08,
  });

  // 1. Flat foreground player landing platform (z: 5.5 -> 20)
  const landing = new THREE.Mesh(
    new THREE.BoxGeometry(14.8, 1.6, 15.5),
    roadMat,
  );
  landing.position.set(0, -0.8, 13.0);
  landing.receiveShadow = true;
  scene.add(landing);

  // 2. Main ascending grand stone stairway (z: 5.5 -> -38)
  const stairLen = 43.5;
  const stairRise = stairLen * 0.125;
  const stairSlopeAngle = Math.atan2(stairRise, stairLen);
  const hypLen = Math.hypot(stairLen, stairRise);

  const stairSlab = new THREE.Mesh(
    new THREE.BoxGeometry(13.6, 1.8, hypLen),
    roadMat,
  );
  stairSlab.position.set(0, stairRise / 2 - 0.88, 5.5 - stairLen / 2);
  stairSlab.rotation.x = stairSlopeAngle;
  stairSlab.receiveShadow = true;
  scene.add(stairSlab);

  // Extended terraced stone side-walls flanking the stairway (just like game___3b4fe6ac.jfif!)
  for (const side of [-1, 1]) {
    const curb = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 2.3, hypLen + 14),
      wallMat,
    );
    curb.position.set(side * 7.2, stairRise / 2 - 0.4, -10.5);
    curb.rotation.x = stairSlopeAngle;
    scene.add(curb);

    // Wide mid-distance horizontal stone terrace retaining wall
    const terrace = new THREE.Mesh(
      new THREE.BoxGeometry(26, 6.2, 16),
      wallMat,
    );
    terrace.position.set(side * 20.5, 0.2, -14);
    scene.add(terrace);

    const terraceFar = new THREE.Mesh(
      new THREE.BoxGeometry(34, 8.8, 18),
      wallMat,
    );
    terraceFar.position.set(side * 24, 1.8, -32);
    scene.add(terraceFar);

    // Carved ink stone balustrade posts along both edges of the road
    for (let z = 11; z >= -36; z -= 4.7) {
      const py = groundHeightAt(z);
      const post = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 1.18, 0.46),
        railMat,
      );
      post.position.set(side * 7.05, py + 0.59, z);
      addInkOutline(post, 1.07);
      scene.add(post);

      const finial = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 6),
        stage.id >= 7
          ? new THREE.MeshStandardMaterial({
              color: 0xe8bc52,
              roughness: 0.3,
              metalness: 0.8,
            })
          : railMat,
      );
      finial.position.set(side * 7.05, py + 1.28, z);
      scene.add(finial);
    }

    // Continuous sloped handrail bar
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(0.28, 0.24, hypLen),
      railMat,
    );
    rail.position.set(side * 7.05, stairRise / 2 + 0.85, 5.5 - stairLen / 2);
    rail.rotation.x = stairSlopeAngle;
    scene.add(rail);
  }

  // Flat upper pagoda terrace (z: -38 -> -58)
  const upperY = groundHeightAt(-38);
  const upperTerrace = new THREE.Mesh(
    new THREE.BoxGeometry(28, 6.4, 22),
    wallMat,
  );
  upperTerrace.position.set(0, upperY - 3.2, -48);
  scene.add(upperTerrace);

  // Subtle golden defense line glyph across player's walkway (visual cue for z = 8)
  const lineGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(12.2, 0.18),
    new THREE.MeshBasicMaterial({
      color: stage.themeId === 'ghost_ferry' ? 0x5ce0b8 : 0xe8bc52,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
  );
  lineGlow.rotation.x = -Math.PI / 2;
  lineGlow.position.set(0, 0.04, 8.2);
  scene.add(lineGlow);

  // Optional glowing Taiji / Golden Bagua array embedded in road (Stages 6, 7, 8, 9)
  if (stage.id >= 6) {
    const arraySize = stage.id === 9 ? 11.5 : 8.5;
    const arr = new THREE.Mesh(
      new THREE.PlaneGeometry(arraySize, arraySize),
      new THREE.MeshBasicMaterial({
        map: textures.arrayGlyph,
        transparent: true,
        opacity: stage.id === 9 ? 0.62 : 0.34,
        depthWrite: false,
      }),
    );
    const midZ = -10;
    arr.position.set(0, groundHeightAt(midZ) + 0.06, midZ);
    arr.rotation.x = -Math.PI / 2 + stairSlopeAngle;
    scene.add(arr);
    handles.groundArray = arr;
  }

  // 3. Distant landmark vermilion pagoda at the crest of the stairway
  const pagoda = createDistantPagoda(stage);
  pagoda.position.set(0, upperY, -44);
  scene.add(pagoda);

  // 4. Concentric golden halo rings suspended in the sky above the pagoda (from game___3b4fe6ac.jfif!)
  const haloRadii = [11, 15.5, 20.5, 26, 32];
  haloRadii.forEach((r, idx) => {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(r, r + 0.22, 64),
      new THREE.MeshBasicMaterial({
        color: stage.haloColor,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: Math.max(0.14, 0.46 - idx * 0.06),
        depthWrite: false,
      }),
    );
    ring.position.set(0, upperY + 19.5, -52);
    ring.rotation.x = 0.52;
    ring.rotation.z = idx * 0.4;
    scene.add(ring);
    handles.haloRings.push(ring);
  });

  // 5. Layered distant ink-wash mountain peaks encircling the horizon
  const mtnMatFar = new THREE.MeshStandardMaterial({
    color: stage.mountainColor,
    roughness: 0.96,
    metalness: 0,
  });
  const mtnMatNear = new THREE.MeshStandardMaterial({
    color: new THREE.Color(stage.mountainColor).multiplyScalar(0.76),
    roughness: 0.96,
    metalness: 0,
  });

  const peaks: [number, number, number, number, boolean][] = [
    [-38, -54, 15, 36, false],
    [-20, -68, 17, 46, true],
    [19, -66, 16, 44, true],
    [40, -52, 16, 38, false],
    [-44, -26, 13, 28, false],
    [44, -24, 14, 30, false],
    [-26, -36, 9.5, 22, false],
    [27, -38, 10, 23, false],
    [-16, -22, 5.5, 11, false],
    [16.5, -20, 5.2, 10.5, false],
  ];
  peaks.forEach(([px, pz, rad, h, far], i) => {
    const cone = new THREE.Mesh(
      new THREE.ConeGeometry(rad, h, 7),
      far ? mtnMatFar : mtnMatNear,
    );
    cone.scale.set(1.25, 1, 0.72);
    cone.rotation.y = i * 0.7;
    cone.position.set(px, h * 0.36 - 2, pz);
    scene.add(cone);
  });

  // 6. Stage-specific flanking scenery props along both outer curbs
  for (let i = 0; i < 6; i++) {
    const z = 4 - i * 7.2;
    const py = groundHeightAt(z);
    for (const side of [-1, 1]) {
      const x = side * (9.2 + (i % 2) * 2.2);
      if (stage.themeId === 'pine_mountain') {
        const pine = createPineTree(false, i + (side > 0 ? 1 : 0));
        pine.position.set(x, py - 0.1, z);
        pine.scale.setScalar(0.88 + (i % 3) * 0.18);
        scene.add(pine);
      } else if (stage.themeId === 'mist_bamboo') {
        const bam = createBambooCluster(i * 2 + (side > 0 ? 1 : 0));
        bam.position.set(x + side * 0.6, py - 0.1, z);
        scene.add(bam);
        if (i % 2 === 0) {
          const lantern = createStoneLantern(0xffe096);
          lantern.position.set(side * 8.1, py, z + 1.5);
          scene.add(lantern);
        }
      } else if (stage.themeId === 'ancient_temple') {
        if (i % 2 === 0) {
          const pillar = createRealmPillar(0x6b5c49, 0x8f2c21, 0xd49a42, 4.2);
          pillar.position.set(side * 8.5, py, z);
          pillar.rotation.z = side * (i === 2 ? 0.08 : -0.04);
          scene.add(pillar);
        } else {
          const pine = createPineTree(false, i + 3);
          pine.position.set(x + side * 1.2, py - 0.1, z);
          pine.scale.setScalar(0.85);
          scene.add(pine);
        }
      } else if (stage.themeId === 'ghost_ferry') {
        const lantern = createStoneLantern(0x4ef7b7);
        lantern.position.set(side * 8.3, py, z);
        scene.add(lantern);
        // Floating spectral will-o'-the-wisp orbs
        const wisp = new THREE.Mesh(
          new THREE.SphereGeometry(0.32, 10, 8),
          new THREE.MeshBasicMaterial({
            color: 0x54ffbe,
            transparent: true,
            opacity: 0.88,
          }),
        );
        const wy = py + 2.6 + (i % 3) * 0.7;
        wisp.position.set(side * (9.2 + (i % 2) * 1.6), wy, z - 1.2);
        scene.add(wisp);
        handles.wisps.push({ mesh: wisp, baseY: wy, phase: i * 1.1 + side });
      } else if (stage.themeId === 'demon_wasteland') {
        const totem = createRealmPillar(0x5e4128, 0xb83823, 0xff9233, 4.8 + (i % 2));
        totem.position.set(side * (8.8 + (i % 2)), py, z);
        scene.add(totem);
      } else if (stage.themeId === 'penglai_island') {
        const cranePillar = createRealmPillar(0xc8cfc4, 0xe8bc52, 0x4ee2ec, 5.4);
        cranePillar.position.set(side * 8.6, py, z);
        scene.add(cranePillar);
      } else if (stage.themeId === 'south_heaven_gate') {
        const heavenPillar = createRealmPillar(0xaa2f24, 0xf5d06b, 0xffe89e, 6.8);
        heavenPillar.position.set(side * 8.8, py, z);
        scene.add(heavenPillar);
      } else if (stage.themeId === 'jade_pond') {
        const lotusPad = new THREE.Mesh(
          new THREE.CylinderGeometry(1.5, 1.5, 0.14, 12),
          new THREE.MeshStandardMaterial({ color: 0x3b6352, roughness: 0.7 }),
        );
        lotusPad.position.set(side * 10.6, py - 0.5, z);
        scene.add(lotusPad);
        const blossom = new THREE.Mesh(
          new THREE.ConeGeometry(0.68, 0.75, 7),
          new THREE.MeshBasicMaterial({ color: 0xf7b8be }),
        );
        blossom.rotation.x = Math.PI;
        blossom.position.set(side * 10.6, py + 0.15, z);
        scene.add(blossom);
        const wisp = new THREE.Mesh(
          new THREE.SphereGeometry(0.22, 8, 6),
          new THREE.MeshBasicMaterial({ color: 0xf6d87a }),
        );
        wisp.position.set(side * 10.6, py + 1.2, z);
        scene.add(wisp);
        handles.wisps.push({ mesh: wisp, baseY: py + 1.2, phase: i * 0.9 + side });
      } else if (stage.themeId === 'nine_heavens_apex') {
        const thunderCol = createRealmPillar(0x211b29, 0xf4c856, 0x4ee2ec, 7.2);
        thunderCol.position.set(side * 8.9, py, z);
        scene.add(thunderCol);
        const orb = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.36),
          new THREE.MeshBasicMaterial({ color: i % 2 === 0 ? 0xf4c856 : 0x4ee2ec }),
        );
        const wy = py + 5.8;
        orb.position.set(side * 11.4, wy, z);
        scene.add(orb);
        handles.wisps.push({ mesh: orb, baseY: wy, phase: i * 1.4 + side });
      }
    }
  }

  // 7. Drifting layered ink-wash clouds floating past both sides & horizon
  const cloudMat = new THREE.MeshBasicMaterial({
    map: textures.cloud,
    transparent: true,
    depthWrite: false,
    opacity: stage.id >= 6 ? 0.72 : 0.55,
  });
  for (let i = 0; i < 14; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const cm = new THREE.Mesh(new THREE.PlaneGeometry(18, 9), cloudMat);
    const bx = side * (14 + (i % 4) * 7.5);
    const bz = 2 - i * 4.2;
    const by = groundHeightAt(bz) + 1.2 + (i % 3) * 3.8;
    cm.position.set(bx, by, bz);
    scene.add(cm);
    handles.clouds.push({
      mesh: cm,
      baseX: bx,
      speed: 0.35 + (i % 3) * 0.16,
      phase: i * 1.3,
    });
  }

  return handles;
}

export interface EnemyMeshBundle {
  group: THREE.Group;
  body: THREE.Group;
  shadow: THREE.Mesh;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarInnerWidth: number;
  hpBarBaseY: number;
  flashMaterials: THREE.MeshStandardMaterial[];
  halo?: THREE.Mesh;
  demonRing?: THREE.Mesh;
  bossCore?: THREE.Mesh;
  bossCoreMat?: THREE.MeshBasicMaterial;
  bossCoreRing?: THREE.Mesh;
  bossCoreRingMat?: THREE.MeshBasicMaterial;
  leftArm?: THREE.Object3D;
  rightArm?: THREE.Object3D;
  leftWing?: THREE.Object3D;
  rightWing?: THREE.Object3D;
  hitRadius: number;
  centerHeight: number;
  /** 未乘上 body.scale 前的模型基準高度（搭配 body.scale.y 可取得世界空間全身高度） */
  bodyHeight: number;
}

/**
 * Builds composite 5–13 part procedural 3D demon/enemy models unique to each stage,
 * plus the towering final boss「九天魔尊」on Stage 9, with optional airborne ink wings.
 */
export function createEnemyMesh(
  stage: StageConfig,
  variant: number,
  isBoss: boolean,
  textures: BattleTextureSet,
  isFlying = false,
): EnemyMeshBundle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const scale = isBoss ? 2.65 : stage.enemyScale * (0.94 + (variant % 3) * 0.06);
  const flashMaterials: THREE.MeshStandardMaterial[] = [];

  const regMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(m);
    return m;
  };

  const palette = getStageEnemyPalette(stage.id);
  const enemyOutlineMat = getCachedOutlineMat(
    isBoss ? 0xffd54f : palette.outlineColor,
  );
  const addEnemyOutline = (mesh: THREE.Mesh, baseThickness = 1.06) =>
    addInkOutline(mesh, baseThickness + palette.outlineBoost, enemyOutlineMat);

  const primaryMat = regMat({
    color: isBoss ? 0xb81414 : palette.primary,
    roughness: isBoss ? 0.38 : 0.62,
    metalness: isBoss ? 0.48 : stage.id >= 6 ? 0.36 : 0.14,
  });
  const secondaryMat = regMat({
    color: isBoss ? 0x1a0e18 : palette.secondary,
    roughness: 0.46,
    metalness: stage.id >= 6 || isBoss ? 0.52 : 0.2,
  });
  const accentMat = regMat({
    color: isBoss ? 0xffd54f : palette.secondary,
    roughness: 0.28,
    metalness: 0.68,
  });
  const eyeMat = new THREE.MeshBasicMaterial({
    color: isBoss ? 0x00f0ff : palette.eyeGlow,
    fog: false,
  });

  // Ground contact shadow
  const shSize = isBoss ? 5.6 : 2.2 * scale;
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(shSize, shSize),
    new THREE.MeshBasicMaterial({
      map: textures.shadow,
      transparent: true,
      depthWrite: false,
      opacity: isBoss ? 0.72 : 0.5,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.04;
  group.add(shadow);

  let leftArm: THREE.Object3D | undefined;
  let rightArm: THREE.Object3D | undefined;
  let leftWing: THREE.Object3D | undefined;
  let rightWing: THREE.Object3D | undefined;
  let halo: THREE.Mesh | undefined;
  let bossCore: THREE.Mesh | undefined;
  let bossCoreMat: THREE.MeshBasicMaterial | undefined;
  let bossCoreRing: THREE.Mesh | undefined;
  let bossCoreRingMat: THREE.MeshBasicMaterial | undefined;

  if (isBoss) {
    // === FINAL BOSS: 九天魔尊 ===
    const lowerCloak = new THREE.Mesh(
      new THREE.ConeGeometry(0.92, 1.55, 8),
      secondaryMat,
    );
    lowerCloak.position.y = 0.78;
    addEnemyOutline(lowerCloak, 1.055);
    body.add(lowerCloak);

    const torso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.72, 0.46, 1.28, 8),
      primaryMat,
    );
    torso.position.y = 1.75;
    torso.scale.set(1.22, 1, 0.78);
    addEnemyOutline(torso, 1.055);
    body.add(torso);

    // Exposable glowing demonic chest core (魔核破綻 — blazes bright gold during Boss windup for 3× damage)
    bossCoreMat = new THREE.MeshBasicMaterial({
      color: 0x00f0ff,
      fog: false,
    });
    bossCore = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.34),
      bossCoreMat,
    );
    bossCore.position.set(0, 1.85, 0.56);
    body.add(bossCore);

    bossCoreRingMat = new THREE.MeshBasicMaterial({
      color: 0xffe45c,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      fog: false,
    });
    bossCoreRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.5, 0.068, 8, 24),
      bossCoreRingMat,
    );
    bossCoreRing.position.set(0, 1.85, 0.58);
    body.add(bossCoreRing);

    for (const s of [-1, 1]) {
      const pauldron = new THREE.Mesh(
        new THREE.ConeGeometry(0.46, 0.62, 5),
        accentMat,
      );
      pauldron.position.set(s * 0.92, 2.28, 0);
      pauldron.rotation.z = -s * 0.55;
      addEnemyOutline(pauldron, 1.06);
      body.add(pauldron);

      const arm = new THREE.Group();
      arm.position.set(s * 0.96, 2.02, 0);
      const limb = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.14, 0.95, 7),
        primaryMat,
      );
      limb.position.y = -0.38;
      limb.rotation.x = 0.55;
      arm.add(limb);

      // Flaming demonic broadsword
      const blade = new THREE.Mesh(
        new THREE.BoxGeometry(0.16, 1.55, 0.08),
        new THREE.MeshBasicMaterial({ color: s === 1 ? 0xff4c33 : 0xf4c856 }),
      );
      blade.position.set(0, -0.58, 0.82);
      blade.rotation.x = 1.25;
      arm.add(blade);
      body.add(arm);
      if (s === -1) leftArm = arm;
      else rightArm = arm;
    }

    // Demonic horned head & imperial crown
    const head = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42), primaryMat);
    head.position.set(0, 2.74, 0.08);
    addEnemyOutline(head, 1.06);
    body.add(head);

    for (const s of [-1, 1]) {
      const horn = new THREE.Mesh(
        new THREE.ConeGeometry(0.13, 0.92, 6),
        accentMat,
      );
      horn.position.set(s * 0.42, 3.22, 0.02);
      horn.rotation.z = -s * 0.48;
      body.add(horn);

      const eye = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.07, 0.06), eyeMat);
      eye.position.set(s * 0.16, 2.78, 0.44);
      eye.rotation.z = s * 0.25;
      body.add(eye);
    }

    // Corrupted spinning celestial halo behind Boss
    halo = new THREE.Mesh(
      new THREE.TorusGeometry(1.55, 0.08, 8, 32),
      new THREE.MeshBasicMaterial({ color: 0xff5a36 }),
    );
    halo.position.set(0, 2.35, -0.58);
    const innerHalo = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.05, 6, 24),
      new THREE.MeshBasicMaterial({ color: 0xf4c856 }),
    );
    halo.add(innerHalo);
    body.add(halo);
  } else {
    // === REGULAR COMPOSITE DEMONS (tailored silhouette per stage!) ===
    const isQuadruped = stage.themeId === 'demon_wasteland' && variant % 2 === 0;
    const isFox = stage.themeId === 'mist_bamboo' && variant % 2 === 1;
    const isGhost = stage.themeId === 'ghost_ferry' || stage.themeId === 'jade_pond';
    const isHatCultivator = stage.themeId === 'ancient_temple' && variant % 2 === 1;
    const isPuppet = stage.themeId === 'ancient_temple' && variant % 2 === 0;
    const isConstruct = stage.themeId === 'penglai_island' && variant % 2 === 1;

    if (isQuadruped || isFox) {
      // Fierce demon wolf / spirit fox silhouette
      const mat = isFox ? secondaryMat : primaryMat;
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.56, 1.35), mat);
      torso.position.set(0, 0.82, 0);
      addEnemyOutline(torso, 1.07);
      body.add(torso);

      const head = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.72, 6), mat);
      head.rotation.x = Math.PI / 2;
      head.position.set(0, 1.06, 0.86);
      addEnemyOutline(head, 1.07);
      body.add(head);

      for (const s of [-1, 1]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 4), accentMat);
        ear.position.set(s * 0.2, 1.38, 0.62);
        body.add(ear);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06, 6, 6), eyeMat);
        eye.position.set(s * 0.14, 1.12, 1.02);
        body.add(eye);
        for (const fz of [-0.46, 0.46]) {
          const leg = new THREE.Mesh(
            new THREE.CylinderGeometry(0.09, 0.07, 0.68, 6),
            primaryMat,
          );
          leg.position.set(s * 0.24, 0.34, fz);
          body.add(leg);
        }
      }
      // Tail(s)
      const tailCount = isFox ? 3 : 1;
      for (let t = 0; t < tailCount; t++) {
        const tail = new THREE.Mesh(
          new THREE.ConeGeometry(0.14, 0.85, 6),
          isFox ? accentMat : secondaryMat,
        );
        tail.position.set((t - (tailCount - 1) / 2) * 0.28, 1.08, -0.82);
        tail.rotation.x = -0.85;
        body.add(tail);
      }
    } else {
      // Bipedal / hovering demon warrior, imp, bamboo spirit, talisman puppet, fallen soldier
      const lower = new THREE.Mesh(
        isGhost
          ? new THREE.ConeGeometry(0.54, 1.22, 8)
          : new THREE.CylinderGeometry(0.32, 0.44, 0.96, 8),
        isGhost ? primaryMat : secondaryMat,
      );
      lower.position.y = isGhost ? 0.76 : 0.48;
      addEnemyOutline(lower, 1.06);
      body.add(lower);

      const torso = new THREE.Mesh(
        isConstruct
          ? new THREE.BoxGeometry(1.06, 1.0, 0.78)
          : new THREE.CylinderGeometry(0.5, 0.34, 0.98, 8),
        primaryMat,
      );
      torso.position.y = 1.42;
      torso.scale.set(1.12, 1, 0.78);
      addEnemyOutline(torso, 1.06);
      body.add(torso);

      // Loincloth / vermilion sash accent (matching demons in game___3b4fe6ac.jfif!)
      const belt = new THREE.Mesh(
        new THREE.BoxGeometry(0.76, 0.24, 0.56),
        accentMat,
      );
      belt.position.y = 0.96;
      body.add(belt);

      // Head
      const head = new THREE.Mesh(
        isConstruct
          ? new THREE.OctahedronGeometry(0.36)
          : new THREE.SphereGeometry(0.34, 10, 8),
        isPuppet ? secondaryMat : primaryMat,
      );
      head.position.set(0, 2.2, 0.06);
      addEnemyOutline(head, 1.07);
      body.add(head);

      // Glowing fierce eyes facing player (+Z)
      for (const s of [-1, 1]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.068, 6, 6), eyeMat);
        eye.position.set(s * 0.13, 2.24, 0.34);
        body.add(eye);
      }

      // Stage-specific iconic headgear
      if (isHatCultivator) {
        const hat = new THREE.Mesh(
          new THREE.ConeGeometry(0.88, 0.36, 12),
          new THREE.MeshStandardMaterial({ color: 0x26211c, roughness: 0.9 }),
        );
        hat.position.set(0, 2.52, 0.04);
        addEnemyOutline(hat, 1.05);
        body.add(hat);
      } else if (isPuppet) {
        // Yellow-vermilion Taoist forehead talisman!
        const tal = new THREE.Mesh(
          new THREE.PlaneGeometry(0.24, 0.48),
          new THREE.MeshBasicMaterial({ map: textures.talisman, side: THREE.DoubleSide }),
        );
        tal.position.set(0, 2.24, 0.42);
        body.add(tal);
      } else if (stage.id >= 7) {
        // Celestial fallen soldier plumed helm / guard horns
        const crest = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.7, 5), accentMat);
        crest.position.set(0, 2.75, 0);
        body.add(crest);
        for (const s of [-1, 1]) {
          const fin = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.42, 0.18), secondaryMat);
          fin.position.set(s * 0.36, 2.48, 0);
          fin.rotation.z = -s * 0.38;
          body.add(fin);
        }
      } else {
        // Curved demon horns
        for (const s of [-1, 1]) {
          const horn = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.48, 5), accentMat);
          horn.position.set(s * 0.26, 2.58, 0.04);
          horn.rotation.z = -s * 0.42;
          body.add(horn);
        }
      }

      // Arms + club / spear / claws
      for (const s of [-1, 1]) {
        const arm = new THREE.Group();
        arm.position.set(s * 0.64, 1.66, 0);
        const limb = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.1, 0.78, 6),
          primaryMat,
        );
        limb.position.y = -0.28;
        limb.rotation.x = isPuppet ? 1.45 : 0.4;
        addEnemyOutline(limb, 1.07);
        arm.add(limb);

        if (s === 1 && !isPuppet && !isGhost) {
          const weapon = new THREE.Mesh(
            new THREE.CylinderGeometry(0.05, 0.08, 1.45, 6),
            accentMat,
          );
          weapon.position.set(0, -0.35, 0.56);
          weapon.rotation.x = 1.1;
          arm.add(weapon);
        }
        body.add(arm);
        if (s === -1) leftArm = arm;
        else rightArm = arm;
      }

      // Spinning floating ring on Penglai construct or Jade Pond phantom
      if (isConstruct || stage.themeId === 'jade_pond') {
        halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.85, 0.055, 6, 20),
          new THREE.MeshBasicMaterial({ color: stage.enemyAccent }),
        );
        halo.position.set(0, 1.6, -0.45);
        body.add(halo);
      }
    }

    // Stylized eastern ink-wash pointed wings & mist ring for airborne/flying enemies
    if (isFlying) {
      const wingY = isQuadruped || isFox ? 1.04 : 1.48;
      const wingZ = isQuadruped || isFox ? 0.02 : -0.26;
      const wingX = isQuadruped || isFox ? 0.32 : 0.36;

      for (const s of [-1, 1] as const) {
        const wingPivot = new THREE.Group();
        wingPivot.position.set(s * wingX, wingY, wingZ);

        // Swept upper bone ridge
        const ridge = new THREE.Mesh(
          new THREE.BoxGeometry(1.18, 0.095, 0.075),
          accentMat,
        );
        ridge.position.set(s * 0.56, 0.24, -0.14);
        ridge.rotation.z = s * 0.38;
        ridge.rotation.y = -s * 0.26;
        wingPivot.add(ridge);

        // Primary pointed wing membrane
        const mainBlade = new THREE.Mesh(
          new THREE.ConeGeometry(0.36, 1.42, 4),
          primaryMat,
        );
        mainBlade.scale.set(0.18, 1.0, 0.95);
        mainBlade.rotation.z = -s * 1.18;
        mainBlade.rotation.y = -s * 0.28;
        mainBlade.position.set(s * 0.68, 0.16, -0.2);
        addEnemyOutline(mainBlade, 1.07);
        wingPivot.add(mainBlade);

        // Secondary lower pinion feather
        const subBlade = new THREE.Mesh(
          new THREE.ConeGeometry(0.24, 1.02, 4),
          secondaryMat,
        );
        subBlade.scale.set(0.16, 1.0, 0.85);
        subBlade.rotation.z = -s * 1.52;
        subBlade.rotation.y = -s * 0.18;
        subBlade.position.set(s * 0.52, -0.1, -0.22);
        wingPivot.add(subBlade);

        body.add(wingPivot);
        if (s === -1) leftWing = wingPivot;
        else rightWing = wingPivot;
      }

      // Subtle swirling mist halo beneath hovering feet so airborne state reads instantly
      const cloudRing = new THREE.Mesh(
        new THREE.TorusGeometry(0.56, 0.085, 6, 16),
        new THREE.MeshBasicMaterial({
          color: stage.isDarkSky ? 0x5c7580 : 0x3b3832,
          transparent: true,
          opacity: 0.42,
          depthWrite: false,
        }),
      );
      cloudRing.rotation.x = Math.PI / 2;
      cloudRing.position.set(0, 0.04, 0);
      body.add(cloudRing);
    }
  }

  // High-contrast glowing demon array ring at feet / hover base for instant silhouette separation
  const demonRingOuter = isBoss ? 1.55 : isFlying ? 0.92 : 0.86;
  const demonRingInner = isBoss ? 1.24 : isFlying ? 0.72 : 0.66;
  const demonRing = new THREE.Mesh(
    new THREE.RingGeometry(demonRingInner, demonRingOuter, 24),
    new THREE.MeshBasicMaterial({
      color: isBoss ? 0xffae00 : palette.ringColor,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: isBoss ? 0.9 : palette.ringOpacity,
      depthWrite: false,
      fog: false,
    }),
  );
  demonRing.rotation.x = -Math.PI / 2;
  demonRing.position.set(0, isFlying ? 0.02 : 0.05, 0);
  body.add(demonRing);

  const demonRingInk = new THREE.Mesh(
    new THREE.RingGeometry(demonRingOuter, demonRingOuter + (isBoss ? 0.14 : 0.1), 24),
    new THREE.MeshBasicMaterial({
      color: palette.isDarkStage ? 0xffffff : 0x0a0808,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: palette.isDarkStage ? 0.55 : 0.68,
      depthWrite: false,
      fog: false,
    }),
  );
  demonRingInk.position.z = -0.002;
  demonRing.add(demonRingInk);

  body.scale.setScalar(scale);

  // Always-visible floating HP bar: full vivid red draining directly into pure black
  const barY = isBoss ? 9.8 : 2.95 * scale;
  const barW = isBoss ? 4.2 : 1.72;
  const barH = isBoss ? 0.34 : 0.21;
  const pad = 0.06;
  const innerW = barW - pad * 2;
  const innerH = barH - pad * 2;

  // Outer fine gold/parchment rim framing the solid pitch-black depleted track
  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, barH),
    new THREE.MeshBasicMaterial({
      color: 0xd8b86a,
      depthTest: false,
    }),
  );
  hpBarBg.position.set(0, barY, 0);
  hpBarBg.visible = true;
  hpBarBg.renderOrder = 20;
  group.add(hpBarBg);

  // Pure solid black track representing lost HP (扣多少就黑多少)
  const blackTrack = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW, innerH),
    new THREE.MeshBasicMaterial({
      color: 0x050505,
      depthTest: false,
    }),
  );
  blackTrack.position.z = 0.005;
  blackTrack.renderOrder = 21;
  hpBarBg.add(blackTrack);

  // Vivid crimson fill bar representing remaining HP (anchored left as HP decreases)
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW, innerH),
    new THREE.MeshBasicMaterial({
      color: 0xd6241c,
      depthTest: false,
    }),
  );
  hpBarFill.position.z = 0.01;
  hpBarFill.renderOrder = 22;
  hpBarBg.add(hpBarFill);

  // Subtle vertical black tick dividers (5 segments for normal, 10 for boss) so HP drain reads crisply
  const segments = isBoss ? 10 : 5;
  const tickMat = new THREE.MeshBasicMaterial({
    color: 0x050505,
    depthTest: false,
  });
  const tickW = isBoss ? 0.036 : 0.028;
  for (let t = 1; t < segments; t++) {
    const tick = new THREE.Mesh(
      new THREE.PlaneGeometry(tickW, innerH),
      tickMat,
    );
    tick.position.set(-innerW * 0.5 + (t / segments) * innerW, 0, 0.015);
    tick.renderOrder = 23;
    hpBarBg.add(tick);
  }

  const isQuadrupedModel =
    !isBoss &&
    ((stage.themeId === 'demon_wasteland' && variant % 2 === 0) ||
      (stage.themeId === 'mist_bamboo' && variant % 2 === 1));
  const rawModelHeight = isBoss ? 3.65 : isQuadrupedModel ? 1.65 : 2.75;

  return {
    group,
    body,
    shadow,
    hpBarBg,
    hpBarFill,
    hpBarInnerWidth: innerW,
    hpBarBaseY: barY,
    flashMaterials,
    halo,
    demonRing,
    bossCore,
    bossCoreMat,
    bossCoreRing,
    bossCoreRingMat,
    leftArm,
    rightArm,
    leftWing,
    rightWing,
    hitRadius: isBoss ? 2.85 : 1.25 * scale,
    centerHeight: isBoss ? 4.2 : 1.38 * scale,
    bodyHeight: rawModelHeight,
  };
}
