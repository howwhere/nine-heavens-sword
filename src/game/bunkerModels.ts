import * as THREE from 'three';
import type { StageConfig } from '../data/stages';
import type { BattleTextureSet } from './textures';
import type { WorldAnimatedHandles } from './models';

export interface CoverMeshBundle {
  group: THREE.Group;
  body: THREE.Group;
  crackStage1: THREE.Group;
  crackStage2: THREE.Group;
  hpBarBg: THREE.Mesh;
  hpBarFill: THREE.Mesh;
  hpBarInnerWidth: number;
  flashMaterials: THREE.MeshStandardMaterial[];
  halfWidth: number;
  halfDepth: number;
  height: number;
  centerHeight: number;
  hitRadius: number;
  label: string;
}

function addOutline(mesh: THREE.Mesh, scale = 1.045, color = 0x17130f): void {
  const out = new THREE.Mesh(
    mesh.geometry,
    new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide,
    }),
  );
  out.scale.setScalar(scale);
  mesh.add(out);
}

/**
 * Builds one of the 6 realm-themed destructible ink-wash battlefield covers:
 * - 人界 (Stages 1–3): 水墨巨岩 / 斷碑
 * - 靈界 (Stages 4–6): 幽冥石燈 / 圖騰柱
 * - 仙界 (Stages 7–9): 仙宮玉欄 / 雷紋鼎
 * Each includes 50% & 25% charred-ink crack overlays and an overhead
 * stone-gray (#9E9A90) / dark-gold (#D8B86A) durability bar.
 */
export function createCoverMesh(
  stage: StageConfig,
  slotIndex: number,
  textures: BattleTextureSet,
  barSegments = 4,
): CoverMeshBundle {
  const group = new THREE.Group();
  const body = new THREE.Group();
  group.add(body);

  const flashMaterials: THREE.MeshStandardMaterial[] = [];
  const regMat = (params: THREE.MeshStandardMaterialParameters) => {
    const m = new THREE.MeshStandardMaterial(params);
    flashMaterials.push(m);
    return m;
  };

  // Ground contact shadow beneath the cover
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(5.2, 3.3),
    new THREE.MeshBasicMaterial({
      map: textures.shadow,
      transparent: true,
      depthWrite: false,
      opacity: 0.58,
    }),
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.03;
  group.add(shadow);

  const isAlt = slotIndex % 2 === 1;
  let label = '水墨巨岩';
  let halfWidth = 1.92;
  let halfDepth = 0.92;
  let height = 2.65;

  if (stage.realm === '人界') {
    const stoneMain = regMat({
      color: isAlt ? 0x6c6558 : 0x5c574d,
      map: textures.wall,
      roughness: 0.88,
      metalness: 0.06,
    });
    const stoneDark = regMat({
      color: 0x38342d,
      roughness: 0.92,
      metalness: 0.05,
    });
    const mossMat = regMat({
      color: stage.themeId === 'mist_bamboo' ? 0x4c6b4b : 0x566444,
      roughness: 0.85,
      metalness: 0.04,
    });

    if (!isAlt) {
      // 水墨巨岩 (Layered ink-wash boulder cluster)
      label = '水墨巨岩';
      halfWidth = 2.02;
      height = 2.55;

      const base = new THREE.Mesh(new THREE.DodecahedronGeometry(1.45, 0), stoneMain);
      base.scale.set(1.42, 0.85, 0.68);
      base.position.set(0, 1.02, 0);
      base.rotation.set(0.12, slotIndex * 0.5, 0.08);
      base.castShadow = true;
      base.receiveShadow = true;
      addOutline(base, 1.045);
      body.add(base);

      const leftRock = new THREE.Mesh(new THREE.DodecahedronGeometry(0.95, 0), stoneDark);
      leftRock.scale.set(1.05, 0.92, 0.72);
      leftRock.position.set(-1.35, 0.78, 0.08);
      leftRock.rotation.set(-0.2, 0.6, 0.25);
      leftRock.castShadow = true;
      addOutline(leftRock, 1.05);
      body.add(leftRock);

      const rightPeak = new THREE.Mesh(new THREE.DodecahedronGeometry(1.05, 0), stoneMain);
      rightPeak.scale.set(0.95, 1.24, 0.66);
      rightPeak.position.set(1.12, 1.26, -0.05);
      rightPeak.rotation.set(0.15, -0.4, -0.18);
      rightPeak.castShadow = true;
      addOutline(rightPeak, 1.045);
      body.add(rightPeak);

      const capMoss = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.2, 0.72), mossMat);
      capMoss.position.set(-0.1, 2.05, 0.08);
      capMoss.rotation.z = 0.08;
      body.add(capMoss);
    } else {
      // 斷碑 (Ancient fractured calligraphy stone stele + flanking rubble)
      label = '古剎斷碑';
      halfWidth = 1.92;
      height = 2.75;

      const plinth = new THREE.Mesh(new THREE.BoxGeometry(3.85, 0.55, 1.55), stoneDark);
      plinth.position.set(0, 0.275, 0);
      plinth.castShadow = true;
      plinth.receiveShadow = true;
      addOutline(plinth, 1.03);
      body.add(plinth);

      const slab = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.15, 0.68), stoneMain);
      slab.position.set(-0.18, 1.52, 0);
      slab.rotation.z = 0.05;
      slab.castShadow = true;
      slab.receiveShadow = true;
      addOutline(slab, 1.035);
      body.add(slab);

      // Jagged broken diagonal top chip
      const chip = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.9, 4), stoneMain);
      chip.scale.set(1.2, 0.7, 0.45);
      chip.rotation.y = Math.PI / 4;
      chip.rotation.z = -0.22;
      chip.position.set(-0.62, 2.55, 0);
      addOutline(chip, 1.04);
      body.add(chip);

      // Engraved gold-ink tablet plaque inset
      const plaque = new THREE.Mesh(
        new THREE.BoxGeometry(1.55, 1.28, 0.08),
        regMat({ color: 0x2c2620, roughness: 0.72, metalness: 0.12 }),
      );
      plaque.position.set(-0.18, 1.48, 0.34);
      plaque.rotation.z = 0.05;
      body.add(plaque);

      const sideStone = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.32, 0.92), stoneDark);
      sideStone.position.set(1.38, 0.92, 0.14);
      sideStone.rotation.z = -0.18;
      addOutline(sideStone, 1.04);
      body.add(sideStone);
    }
  } else if (stage.realm === '靈界') {
    const darkRock = regMat({
      color: stage.isDarkSky ? 0x30373c : 0x4f443d,
      map: textures.wall,
      roughness: 0.78,
      metalness: 0.16,
    });
    const trimMat = regMat({
      color: stage.themeId === 'penglai_island' ? 0xc7a254 : 0x6f5a42,
      roughness: 0.46,
      metalness: 0.45,
    });
    const glowHex =
      stage.themeId === 'ghost_ferry'
        ? 0x3ef7b5
        : stage.themeId === 'demon_wasteland'
          ? 0xe86c36
          : 0x6be0da;
    const glowMat = new THREE.MeshBasicMaterial({
      color: glowHex,
      transparent: true,
      opacity: 0.85,
    });

    if (!isAlt) {
      // 幽冥石燈 (Wide low stone parapet flanked by twin nether stone lanterns)
      label = '幽冥石燈';
      halfWidth = 1.98;
      height = 2.68;

      const lowWall = new THREE.Mesh(new THREE.BoxGeometry(3.8, 1.72, 1.1), darkRock);
      lowWall.position.set(0, 0.86, 0);
      lowWall.castShadow = true;
      lowWall.receiveShadow = true;
      addOutline(lowWall, 1.03);
      body.add(lowWall);

      const cap = new THREE.Mesh(new THREE.BoxGeometry(4.05, 0.24, 1.32), trimMat);
      cap.position.set(0, 1.82, 0);
      addOutline(cap, 1.03);
      body.add(cap);

      // Center spirit stone lantern
      const firebox = new THREE.Mesh(new THREE.BoxGeometry(0.92, 0.66, 0.92), glowMat);
      firebox.position.set(0, 2.24, 0);
      body.add(firebox);

      const lanternFrame = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.16, 1.02), darkRock);
      lanternFrame.position.set(0, 2.0, 0);
      body.add(lanternFrame);

      const roof = new THREE.Mesh(new THREE.ConeGeometry(1.18, 0.62, 4), darkRock);
      roof.rotation.y = Math.PI / 4;
      roof.position.set(0, 2.82, 0);
      addOutline(roof, 1.045);
      body.add(roof);

      for (const sx of [-1.45, 1.45]) {
        const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.24, 0), glowMat);
        orb.position.set(sx, 2.18, 0);
        body.add(orb);
      }
    } else {
      // 圖騰柱 (Clustered ancient carved spirit-realm totem pillars)
      label = '荒原圖騰柱';
      halfWidth = 1.94;
      height = 2.78;

      const base = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.45, 1.3), darkRock);
      base.position.set(0, 0.225, 0);
      addOutline(base, 1.03);
      body.add(base);

      const heights = [2.05, 2.68, 2.15];
      const xs = [-1.25, 0, 1.25];
      xs.forEach((px, idx) => {
        const h = heights[idx];
        const col = new THREE.Mesh(
          new THREE.CylinderGeometry(0.54, 0.62, h, 8),
          darkRock,
        );
        col.position.set(px, 0.35 + h * 0.5, idx === 1 ? 0.08 : -0.05);
        col.castShadow = true;
        addOutline(col, 1.04);
        body.add(col);

        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(0.58, 0.08, 6, 14),
          trimMat,
        );
        ring.rotation.x = Math.PI / 2;
        ring.position.set(px, 0.35 + h * 0.72, idx === 1 ? 0.08 : -0.05);
        body.add(ring);

        const rune = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.48, 0.1), glowMat);
        rune.position.set(px, 0.35 + h * 0.48, (idx === 1 ? 0.08 : -0.05) + 0.55);
        body.add(rune);
      });

      // Crossbar carved horn
      const horn = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.28, 0.28), trimMat);
      horn.position.set(0, 2.18, 0.1);
      addOutline(horn, 1.04);
      body.add(horn);
    }
  } else {
    // 仙界 (Stages 7–9): 仙宮玉欄 / 雷紋鼎
    const jadeMat = regMat({
      color: stage.isDarkSky ? 0x9aa4a0 : 0xdcd3be,
      map: textures.wall,
      roughness: 0.48,
      metalness: 0.22,
    });
    const bronzeMat = regMat({
      color: stage.isDarkSky ? 0x3b3530 : 0x524838,
      roughness: 0.38,
      metalness: 0.68,
    });
    const goldMat = regMat({
      color: 0xe6be58,
      roughness: 0.26,
      metalness: 0.85,
    });

    if (!isAlt) {
      // 仙宮玉欄 (Carved celestial jade balustrade wall with gilded lotus finials)
      label = '仙宮玉欄';
      halfWidth = 2.04;
      height = 2.52;

      const base = new THREE.Mesh(new THREE.BoxGeometry(4.15, 0.44, 1.28), jadeMat);
      base.position.set(0, 0.22, 0);
      addOutline(base, 1.028);
      body.add(base);

      const panel = new THREE.Mesh(new THREE.BoxGeometry(3.75, 1.56, 0.72), jadeMat);
      panel.position.set(0, 1.2, 0);
      panel.castShadow = true;
      panel.receiveShadow = true;
      addOutline(panel, 1.03);
      body.add(panel);

      // Recessed gilded cloud relief band
      const relief = new THREE.Mesh(new THREE.BoxGeometry(3.15, 0.72, 0.1), goldMat);
      relief.position.set(0, 1.22, 0.36);
      body.add(relief);

      const topRail = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.26, 0.98), goldMat);
      topRail.position.set(0, 2.08, 0);
      addOutline(topRail, 1.03);
      body.add(topRail);

      for (const px of [-1.72, 0, 1.72]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.38, 0.92), jadeMat);
        post.position.set(px, 1.22, 0.04);
        addOutline(post, 1.04);
        body.add(post);

        const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), goldMat);
        finial.position.set(px, 2.58, 0.04);
        body.add(finial);
      }
    } else {
      // 雷紋鼎 (Grand ancient bronze-gold thunder-pattern tripod cauldron)
      label = '雷紋古鼎';
      halfWidth = 1.92;
      height = 2.7;

      const dais = new THREE.Mesh(
        new THREE.CylinderGeometry(1.92, 2.08, 0.36, 12),
        jadeMat,
      );
      dais.position.set(0, 0.18, 0);
      addOutline(dais, 1.03);
      body.add(dais);

      // Three sturdy bronze legs
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2 + Math.PI / 6;
        const leg = new THREE.Mesh(
          new THREE.CylinderGeometry(0.28, 0.22, 0.9, 8),
          bronzeMat,
        );
        leg.position.set(Math.cos(a) * 1.08, 0.72, Math.sin(a) * 0.56);
        addOutline(leg, 1.05);
        body.add(leg);
      }

      // Wide rectangular-bellied ceremonial cauldron
      const belly = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.42, 1.38), bronzeMat);
      belly.position.set(0, 1.66, 0);
      belly.castShadow = true;
      belly.receiveShadow = true;
      addOutline(belly, 1.035);
      body.add(belly);

      const band = new THREE.Mesh(new THREE.BoxGeometry(3.32, 0.32, 1.46), goldMat);
      band.position.set(0, 1.88, 0);
      body.add(band);

      const lip = new THREE.Mesh(new THREE.BoxGeometry(3.55, 0.22, 1.62), goldMat);
      lip.position.set(0, 2.42, 0);
      addOutline(lip, 1.03);
      body.add(lip);

      // Twin upright bronze handles (鼎耳)
      for (const sx of [-1.22, 1.22]) {
        const ear = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.09, 6, 12, Math.PI),
          goldMat,
        );
        ear.position.set(sx, 2.48, 0);
        body.add(ear);
      }
    }
  }

  // === Damage Crack Overlays (50% charred ink cracks -> 25% severe fracture seams) ===
  const crackInkMat = new THREE.MeshBasicMaterial({
    color: 0x0e0c0a,
    depthWrite: false,
  });
  const crackAmberMat = new THREE.MeshBasicMaterial({
    color: stage.isDarkSky ? 0xd8b86a : 0x261d14,
    depthWrite: false,
  });

  const crackStage1 = new THREE.Group();
  const c1Specs: Array<[number, number, number, number, number]> = [
    [-0.55, 1.48, 0.72, 1.15, 0.42],
    [-0.22, 1.1, 0.73, 0.78, -0.58],
    [0.65, 1.35, 0.72, 1.02, -0.34],
    [0.35, 1.68, 0.73, 0.62, 0.72],
  ];
  for (const [cx, cy, cz, len, rot] of c1Specs) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.11, len, 0.08), crackInkMat);
    strip.position.set(cx, cy, cz);
    strip.rotation.z = rot;
    crackStage1.add(strip);
  }
  crackStage1.visible = false;
  body.add(crackStage1);

  const crackStage2 = new THREE.Group();
  const c2Specs: Array<[number, number, number, number, number]> = [
    [-1.12, 1.12, 0.74, 1.35, -0.45],
    [0.05, 1.56, 0.76, 1.55, 0.14],
    [1.15, 1.06, 0.74, 1.25, 0.52],
    [-0.3, 0.78, 0.75, 0.96, 1.02],
    [0.48, 0.84, 0.75, 0.92, -0.95],
  ];
  for (const [cx, cy, cz, len, rot] of c2Specs) {
    const strip = new THREE.Mesh(new THREE.BoxGeometry(0.16, len, 0.1), crackInkMat);
    strip.position.set(cx, cy, cz);
    strip.rotation.z = rot;
    crackStage2.add(strip);

    const vein = new THREE.Mesh(new THREE.BoxGeometry(0.06, len * 0.85, 0.12), crackAmberMat);
    vein.position.set(cx, cy, cz + 0.01);
    vein.rotation.z = rot;
    crackStage2.add(vein);
  }
  crackStage2.visible = false;
  body.add(crackStage2);

  // === Overhead Stone-Gray (#9E9A90) / Dark-Gold (#D8B86A) Durability Bar ===
  const barW = 2.95;
  const barH = 0.27;
  const pad = 0.055;
  const innerW = barW - pad * 2;
  const innerH = barH - pad * 2;

  const hpBarBg = new THREE.Mesh(
    new THREE.PlaneGeometry(barW, barH),
    new THREE.MeshBasicMaterial({
      color: 0x201c18,
      depthTest: false,
    }),
  );
  hpBarBg.position.set(0, height + 0.62, 0);
  hpBarBg.renderOrder = 18;
  group.add(hpBarBg);

  // Depleted stone-gray track (#9E9A90)
  const grayTrack = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW, innerH),
    new THREE.MeshBasicMaterial({
      color: 0x9e9a90,
      depthTest: false,
    }),
  );
  grayTrack.position.z = 0.005;
  grayTrack.renderOrder = 19;
  hpBarBg.add(grayTrack);

  // Remaining dark-gold durability fill (#D8B86A)
  const hpBarFill = new THREE.Mesh(
    new THREE.PlaneGeometry(innerW, innerH),
    new THREE.MeshBasicMaterial({
      color: 0xd8b86a,
      depthTest: false,
    }),
  );
  hpBarFill.position.z = 0.01;
  hpBarFill.renderOrder = 20;
  hpBarBg.add(hpBarFill);

  // Divider ticks: exact hit blocks for 2..12 hits, none for 1 hit, 4-segment (25/50/75%) otherwise
  const clampedSegs =
    barSegments <= 1 ? 1 : barSegments <= 12 ? Math.round(barSegments) : 4;
  if (clampedSegs > 1) {
    const tickMat = new THREE.MeshBasicMaterial({
      color: 0x241f1a,
      depthTest: false,
    });
    const tickW = clampedSegs >= 10 ? 0.024 : 0.032;
    for (let t = 1; t < clampedSegs; t++) {
      const tick = new THREE.Mesh(new THREE.PlaneGeometry(tickW, innerH), tickMat);
      tick.position.set(-innerW * 0.5 + (t / clampedSegs) * innerW, 0, 0.015);
      tick.renderOrder = 21;
      hpBarBg.add(tick);
    }
  }

  return {
    group,
    body,
    crackStage1,
    crackStage2,
    hpBarBg,
    hpBarFill,
    hpBarInnerWidth: innerW,
    flashMaterials,
    halfWidth,
    halfDepth,
    height,
    centerHeight: height * 0.5,
    hitRadius: Math.max(halfWidth * 0.92, 1.75),
    label,
  };
}

/**
 * Builds the flat panoramic ancient ink-wash courtyard arena for the static-camera
 * 「秘境伏魔」 mode, completely separate from Tower mode's ascending stairway.
 */
export function buildBunkerArena(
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

  // 1. Sky dome (parchment / realm horizon texture)
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(145, 24, 16),
    new THREE.MeshBasicMaterial({
      map: textures.sky,
      side: THREE.BackSide,
      fog: false,
      depthWrite: false,
    }),
  );
  scene.add(sky);

  // 2. Wide flat stone courtyard plaza (X in [-16, 16], Z in [-32, 15])
  const floorTex = textures.road;
  const plaza = new THREE.Mesh(
    new THREE.PlaneGeometry(34, 48),
    new THREE.MeshStandardMaterial({
      map: floorTex,
      roughness: 0.9,
      metalness: 0.06,
    }),
  );
  plaza.rotation.x = -Math.PI / 2;
  plaza.position.set(0, 0, -8.5);
  plaza.receiveShadow = true;
  scene.add(plaza);

  // Outer misty sea-of-clouds abyss apron below the courtyard ledge
  const skirt = new THREE.Mesh(
    new THREE.PlaneGeometry(180, 140),
    new THREE.MeshBasicMaterial({
      color: stage.fogColor,
      transparent: true,
      opacity: 0.95,
    }),
  );
  skirt.rotation.x = -Math.PI / 2;
  skirt.position.set(0, -1.6, -24);
  scene.add(skirt);

  // Retaining stone curb along courtyard edges
  const curbMat = new THREE.MeshStandardMaterial({
    map: textures.wall,
    color: stage.isDarkSky ? 0x3b4046 : 0x7b7161,
    roughness: 0.85,
  });
  const backCurb = new THREE.Mesh(new THREE.BoxGeometry(34.5, 1.8, 1.4), curbMat);
  backCurb.position.set(0, -0.7, -32.2);
  scene.add(backCurb);

  for (const sx of [-1, 1]) {
    const sideCurb = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.0, 49), curbMat);
    sideCurb.position.set(sx * 16.8, -0.8, -8.5);
    scene.add(sideCurb);

    // Decorative corner pillars marking the arena boundary
    for (const pz of [-27, -16, -5, 6]) {
      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.42, 0.5, 3.6, 8),
        curbMat,
      );
      pillar.position.set(sx * 15.6, 1.8, pz);
      addOutline(pillar, 1.04);
      scene.add(pillar);

      const cap = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.44, 0),
        new THREE.MeshBasicMaterial({ color: stage.pagodaAccent }),
      );
      cap.position.set(sx * 15.6, 4.05, pz);
      scene.add(cap);
      handles.wisps.push({
        mesh: cap,
        baseY: 4.05,
        phase: pz * 0.4 + sx,
      });
    }
  }

  // 3. Embedded golden Bagua battle array on center courtyard floor
  const arrayMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(18, 18),
    new THREE.MeshBasicMaterial({
      map: textures.arrayGlyph,
      transparent: true,
      opacity: stage.isDarkSky ? 0.34 : 0.24,
      depthWrite: false,
    }),
  );
  arrayMesh.rotation.x = -Math.PI / 2;
  arrayMesh.position.set(0, 0.025, -11.5);
  scene.add(arrayMesh);
  handles.groundArray = arrayMesh;

  // 4. Crisp golden strafing track line near player's bottom rail (z = 8.2)
  const lineGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(21.5, 0.16),
    new THREE.MeshBasicMaterial({
      color: 0xe8bc52,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    }),
  );
  lineGlow.rotation.x = -Math.PI / 2;
  lineGlow.position.set(0, 0.035, 8.25);
  scene.add(lineGlow);

  // Subtle decorative back-wall shrine arch / pagoda silhouette in far background
  const pagodaGroup = new THREE.Group();
  pagodaGroup.position.set(0, 0, -40);
  const roofMat = new THREE.MeshStandardMaterial({
    color: stage.pagodaRoof,
    roughness: 0.55,
    metalness: 0.22,
  });
  const wallMat = new THREE.MeshStandardMaterial({
    color: stage.pagodaWall,
    roughness: 0.68,
  });
  for (let tier = 0; tier < 4; tier++) {
    const w = 8.6 - tier * 1.45;
    const y = tier * 3.1 + 1.5;
    const core = new THREE.Mesh(new THREE.BoxGeometry(w * 0.68, 2.4, w * 0.68), wallMat);
    core.position.y = y;
    pagodaGroup.add(core);
    const roof = new THREE.Mesh(new THREE.ConeGeometry(w * 0.78, 1.35, 4), roofMat);
    roof.rotation.y = Math.PI / 4;
    roof.position.y = y + 1.55;
    pagodaGroup.add(roof);
  }
  const spire = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.32, 3.6, 8),
    new THREE.MeshBasicMaterial({ color: stage.pagodaAccent }),
  );
  spire.position.y = 14.8;
  pagodaGroup.add(spire);
  scene.add(pagodaGroup);

  // Rotating golden spiritual halos behind the distant pagoda
  for (let i = 0; i < 4; i++) {
    const r = 10.5 + i * 3.4;
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(r, 0.12, 6, 48),
      new THREE.MeshBasicMaterial({
        color: stage.haloColor,
        transparent: true,
        opacity: 0.36 - i * 0.06,
        depthWrite: false,
      }),
    );
    ring.position.set(0, 12.5, -49 - i * 0.6);
    scene.add(ring);
    handles.haloRings.push(ring);
  }

  // 5. Layered distant ink mountains framing the static vista
  const mtnMat = new THREE.MeshBasicMaterial({
    color: stage.mountainColor,
    transparent: true,
    opacity: 0.88,
  });
  const mtnPositions: Array<[number, number, number, number]> = [
    [-42, -52, 22, 26],
    [-25, -58, 19, 32],
    [26, -57, 20, 30],
    [43, -51, 22, 25],
    [-55, -36, 18, 20],
    [55, -36, 18, 20],
    [-12, -64, 17, 28],
    [13, -64, 17, 29],
  ];
  for (const [mx, mz, rad, h] of mtnPositions) {
    const m = new THREE.Mesh(new THREE.ConeGeometry(rad, h, 7), mtnMat);
    m.scale.set(1.25, 1, 0.55);
    m.position.set(mx, h * 0.42 - 2, mz);
    scene.add(m);
  }

  // 6. Drifting ink-wash clouds
  for (let i = 0; i < 10; i++) {
    const cm = new THREE.Mesh(
      new THREE.PlaneGeometry(16 + (i % 3) * 6, 5.5),
      new THREE.MeshBasicMaterial({
        map: textures.cloud,
        transparent: true,
        opacity: stage.isDarkSky ? 0.25 : 0.44,
        depthWrite: false,
      }),
    );
    const bx = -38 + i * 8.4;
    cm.position.set(bx, 11 + (i % 4) * 3.8, -36 - (i % 3) * 10);
    scene.add(cm);
    handles.clouds.push({
      mesh: cm,
      baseX: bx,
      speed: 0.28 + (i % 3) * 0.12,
      phase: i * 1.4,
    });
  }

  return handles;
}
