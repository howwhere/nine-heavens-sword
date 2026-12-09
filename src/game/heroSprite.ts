import * as THREE from 'three';

/**
 * 雙模式共用「8 關節水墨骨架・玄白勁裝新造型主角」手繪水墨紋理集合：
 * ① head（頭部＋硃砂紅抹額髮帶）＋ 獨立高馬尾 ponytail
 * ② torso（玄墨金邊短打外衫＋月白交領內襯＋硃砂寬幅束腰）
 * ③ leftArm（左手劍訣臂＋玄色護腕）
 * ④ rightArm（右手劍臂＋握劍拳，搭配 3D 發光仙劍）
 * ⑤ leftLeg（左大腿／小腿深墨束腳長褲與黑靴）
 * ⑥ rightLeg（右大腿／小腿深墨束腳長褲與黑靴）
 * ⑦ frontSkirt（前片開衩飄逸白紗下襬）
 * ⑧ backSkirt（後片白紗下襬）＋ 獨立腰間雙垂墨金飄帶 waistRibbons
 * 外加：暖金護體邊光 rimAura 與劍鍔星芒 starburst。
 */
export interface HeroSpriteTextures {
  head: THREE.CanvasTexture;
  ponytail: THREE.CanvasTexture;
  torso: THREE.CanvasTexture;
  leftArm: THREE.CanvasTexture;
  rightArm: THREE.CanvasTexture;
  leftLeg: THREE.CanvasTexture;
  rightLeg: THREE.CanvasTexture;
  frontSkirt: THREE.CanvasTexture;
  backSkirt: THREE.CanvasTexture;
  waistRibbons: THREE.CanvasTexture;
  rimAura: THREE.CanvasTexture;
  starburst: THREE.CanvasTexture;
  dispose: () => void;
}

function makeTex(canvas: HTMLCanvasElement, anisotropy: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.max(1, Math.min(8, anisotropy));
  tex.needsUpdate = true;
  return tex;
}

function createCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  return [c, ctx];
}

const INK = '#14110f';
const GOLD_TRIM = '#e4bd63';
const GOLD_BRIGHT = '#fff0b8';
const VERMILION = '#c93326';
const VERMILION_DARK = '#8c1d15';
const SKIN = '#ebd3b3';
const SKIN_SHADE = '#d2b28c';

export function createHeroSpriteTextures(anisotropy: number): HeroSpriteTextures {
  // === ① HEAD + 硃砂紅抹額髮帶 (256 x 256, neck bottom-center around x=128, y=224) ===
  const [headC, hCtx] = createCanvas(256, 256);
  // Neck & warm ear hint
  hCtx.fillStyle = SKIN_SHADE;
  hCtx.strokeStyle = INK;
  hCtx.lineWidth = 4;
  hCtx.fillRect(110, 186, 36, 42);
  hCtx.strokeRect(110, 186, 36, 42);

  hCtx.fillStyle = SKIN;
  hCtx.beginPath();
  hCtx.ellipse(174, 146, 10, 16, 0.14, 0, Math.PI * 2);
  hCtx.fill();
  hCtx.stroke();
  hCtx.beginPath();
  hCtx.ellipse(82, 146, 9, 15, -0.14, 0, Math.PI * 2);
  hCtx.fill();
  hCtx.stroke();

  // Sharp youthful jawline (hinted on back/3-4 profile)
  hCtx.fillStyle = SKIN;
  hCtx.beginPath();
  hCtx.moveTo(86, 134);
  hCtx.quadraticCurveTo(88, 184, 128, 198);
  hCtx.quadraticCurveTo(168, 184, 170, 134);
  hCtx.closePath();
  hCtx.fill();
  hCtx.stroke();

  // Thick glossy ink-black hair cap
  const hairGrad = hCtx.createRadialGradient(120, 104, 14, 128, 126, 68);
  hairGrad.addColorStop(0, '#443e37');
  hairGrad.addColorStop(0.55, '#1d1a17');
  hairGrad.addColorStop(1, '#0f0d0b');
  hCtx.fillStyle = hairGrad;
  hCtx.strokeStyle = INK;
  hCtx.lineWidth = 5.5;
  hCtx.beginPath();
  hCtx.moveTo(82, 154);
  hCtx.quadraticCurveTo(72, 102, 92, 66);
  hCtx.quadraticCurveTo(128, 46, 164, 68);
  hCtx.quadraticCurveTo(184, 104, 174, 156);
  hCtx.quadraticCurveTo(154, 176, 128, 178);
  hCtx.quadraticCurveTo(100, 176, 82, 154);
  hCtx.closePath();
  hCtx.fill();
  hCtx.stroke();

  // Silk strand sheen on crown
  hCtx.strokeStyle = 'rgba(226, 214, 192, 0.35)';
  hCtx.lineWidth = 2.6;
  hCtx.beginPath();
  hCtx.moveTo(98, 146);
  hCtx.quadraticCurveTo(96, 102, 114, 68);
  hCtx.moveTo(128, 158);
  hCtx.quadraticCurveTo(128, 110, 126, 62);
  hCtx.moveTo(156, 146);
  hCtx.quadraticCurveTo(158, 104, 140, 68);
  hCtx.stroke();

  // 硃砂紅抹額髮帶 (Crimson Martial Headband with Gold Filigree Edge)
  hCtx.fillStyle = VERMILION;
  hCtx.strokeStyle = INK;
  hCtx.lineWidth = 4;
  hCtx.beginPath();
  hCtx.moveTo(78, 118);
  hCtx.quadraticCurveTo(128, 134, 178, 118);
  hCtx.lineTo(176, 98);
  hCtx.quadraticCurveTo(128, 113, 80, 98);
  hCtx.closePath();
  hCtx.fill();
  hCtx.stroke();

  hCtx.strokeStyle = GOLD_TRIM;
  hCtx.lineWidth = 2.4;
  hCtx.beginPath();
  hCtx.moveTo(82, 101);
  hCtx.quadraticCurveTo(128, 116, 174, 101);
  hCtx.moveTo(80, 115);
  hCtx.quadraticCurveTo(128, 131, 176, 115);
  hCtx.stroke();

  // Short flying headband tie ends at crown knot
  hCtx.fillStyle = VERMILION;
  hCtx.strokeStyle = INK;
  hCtx.lineWidth = 3.2;
  hCtx.beginPath();
  hCtx.ellipse(104, 72, 14, 9, -0.35, 0, Math.PI * 2);
  hCtx.fill();
  hCtx.stroke();
  hCtx.fillStyle = GOLD_TRIM;
  hCtx.beginPath();
  hCtx.arc(104, 72, 4.5, 0, Math.PI * 2);
  hCtx.fill();

  // === ①-b LEFT-SWEEPING HIGH PONYTAIL (384 x 224, pivot at right root x=344, y=96) ===
  const [ponyC, pCtx] = createCanvas(384, 224);
  const ponyGrad = pCtx.createLinearGradient(350, 75, 24, 170);
  ponyGrad.addColorStop(0, '#191613');
  ponyGrad.addColorStop(0.38, '#363029');
  ponyGrad.addColorStop(1, '#110f0d');
  pCtx.fillStyle = ponyGrad;
  pCtx.strokeStyle = INK;
  pCtx.lineWidth = 4.6;

  // Dynamic sweeping high S-curve ponytail streaming left
  pCtx.beginPath();
  pCtx.moveTo(348, 92);
  pCtx.bezierCurveTo(298, 22, 206, 40, 138, 104);
  pCtx.bezierCurveTo(84, 152, 42, 142, 14, 118);
  pCtx.bezierCurveTo(60, 168, 128, 174, 194, 132);
  pCtx.bezierCurveTo(256, 92, 304, 96, 344, 112);
  pCtx.closePath();
  pCtx.fill();
  pCtx.stroke();

  // Secondary lower tapered ink lock
  pCtx.beginPath();
  pCtx.moveTo(334, 102);
  pCtx.bezierCurveTo(266, 116, 198, 152, 122, 196);
  pCtx.bezierCurveTo(92, 212, 60, 210, 38, 194);
  pCtx.bezierCurveTo(96, 196, 162, 158, 228, 126);
  pCtx.bezierCurveTo(274, 104, 312, 106, 338, 114);
  pCtx.closePath();
  pCtx.fill();
  pCtx.stroke();

  // Glossy hair streaks & crimson tie ribbon tip
  pCtx.strokeStyle = 'rgba(225, 216, 198, 0.36)';
  pCtx.lineWidth = 2.4;
  pCtx.beginPath();
  pCtx.moveTo(324, 84);
  pCtx.bezierCurveTo(270, 54, 204, 72, 144, 116);
  pCtx.moveTo(306, 104);
  pCtx.bezierCurveTo(244, 100, 186, 132, 116, 166);
  pCtx.stroke();

  pCtx.fillStyle = VERMILION;
  pCtx.strokeStyle = INK;
  pCtx.lineWidth = 3;
  pCtx.beginPath();
  pCtx.moveTo(342, 106);
  pCtx.quadraticCurveTo(308, 140, 272, 156);
  pCtx.lineTo(286, 166);
  pCtx.quadraticCurveTo(318, 144, 346, 114);
  pCtx.closePath();
  pCtx.fill();
  pCtx.stroke();

  // === ② TORSO (512 x 512, shoulder line y≈112, waist sash y≈366..442) ===
  const [torsoC, tCtx] = createCanvas(512, 512);
  // Subtle warm-gold edge rim aura around torso silhouette
  tCtx.save();
  tCtx.shadowColor = 'rgba(255, 224, 140, 0.42)';
  tCtx.shadowBlur = 16;

  // Inner 月白交領內襯 (Moon-white cross collar peaking cleanly at upper chest/nape)
  tCtx.fillStyle = '#f3efe4';
  tCtx.strokeStyle = INK;
  tCtx.lineWidth = 5.5;
  tCtx.beginPath();
  tCtx.moveTo(192, 82);
  tCtx.lineTo(256, 70);
  tCtx.lineTo(320, 82);
  tCtx.lineTo(328, 156);
  tCtx.lineTo(184, 156);
  tCtx.closePath();
  tCtx.fill();
  tCtx.stroke();

  // Crossed inner collar lapels
  tCtx.strokeStyle = '#302b25';
  tCtx.lineWidth = 4;
  tCtx.beginPath();
  tCtx.moveTo(206, 80);
  tCtx.lineTo(274, 156);
  tCtx.moveTo(306, 80);
  tCtx.lineTo(242, 156);
  tCtx.stroke();

  // 玄墨色金邊武俠短打外衫 (Dark Ink Martial Short Coat with Gold Trim)
  const coatGrad = tCtx.createLinearGradient(130, 88, 380, 410);
  coatGrad.addColorStop(0, '#2a2621');
  coatGrad.addColorStop(0.45, '#1d1a17');
  coatGrad.addColorStop(0.85, '#151310');
  coatGrad.addColorStop(1, '#26211c');
  tCtx.fillStyle = coatGrad;
  tCtx.strokeStyle = INK;
  tCtx.lineWidth = 6.5;

  tCtx.beginPath();
  tCtx.moveTo(202, 90);
  tCtx.quadraticCurveTo(154, 102, 134, 136);
  tCtx.quadraticCurveTo(148, 210, 174, 276);
  tCtx.lineTo(184, 384);
  tCtx.lineTo(328, 384);
  tCtx.lineTo(338, 276);
  tCtx.quadraticCurveTo(364, 210, 378, 136);
  tCtx.quadraticCurveTo(358, 102, 310, 90);
  tCtx.lineTo(286, 138);
  tCtx.lineTo(226, 138);
  tCtx.closePath();
  tCtx.fill();
  tCtx.stroke();
  tCtx.restore();

  // Moon-white vertical front/back panel strip & crisp gold trim borders
  tCtx.fillStyle = '#ece6d8';
  tCtx.strokeStyle = INK;
  tCtx.lineWidth = 4;
  tCtx.beginPath();
  tCtx.moveTo(226, 132);
  tCtx.lineTo(286, 132);
  tCtx.lineTo(276, 378);
  tCtx.lineTo(236, 378);
  tCtx.closePath();
  tCtx.fill();
  tCtx.stroke();

  // Calligraphic folds on white center strip & dark coat shoulders
  tCtx.strokeStyle = 'rgba(40, 35, 29, 0.55)';
  tCtx.lineWidth = 3;
  tCtx.beginPath();
  tCtx.moveTo(256, 138);
  tCtx.lineTo(256, 372);
  tCtx.moveTo(164, 152);
  tCtx.quadraticCurveTo(192, 232, 206, 344);
  tCtx.moveTo(348, 152);
  tCtx.quadraticCurveTo(320, 232, 306, 344);
  tCtx.stroke();

  // Metallic gold embroidery trim on outer lapels & shoulders
  tCtx.strokeStyle = GOLD_TRIM;
  tCtx.lineWidth = 4.2;
  tCtx.beginPath();
  tCtx.moveTo(202, 92);
  tCtx.lineTo(226, 138);
  tCtx.lineTo(236, 374);
  tCtx.moveTo(310, 92);
  tCtx.lineTo(286, 138);
  tCtx.lineTo(276, 374);
  tCtx.moveTo(138, 136);
  tCtx.quadraticCurveTo(164, 108, 200, 96);
  tCtx.moveTo(374, 136);
  tCtx.quadraticCurveTo(348, 108, 312, 96);
  tCtx.stroke();

  // 硃砂紅寬幅束腰 (Crimson Wide Waist Sash with Gold Buckle)
  const sashGrad = tCtx.createLinearGradient(176, 366, 336, 444);
  sashGrad.addColorStop(0, VERMILION_DARK);
  sashGrad.addColorStop(0.45, VERMILION);
  sashGrad.addColorStop(1, '#7a1912');
  tCtx.fillStyle = sashGrad;
  tCtx.strokeStyle = INK;
  tCtx.lineWidth = 5.5;
  tCtx.beginPath();
  tCtx.moveTo(180, 366);
  tCtx.quadraticCurveTo(256, 354, 332, 366);
  tCtx.lineTo(342, 434);
  tCtx.quadraticCurveTo(256, 448, 170, 434);
  tCtx.closePath();
  tCtx.fill();
  tCtx.stroke();

  // Sash gold edging & wrapped cloth folds
  tCtx.strokeStyle = GOLD_TRIM;
  tCtx.lineWidth = 3.2;
  tCtx.beginPath();
  tCtx.moveTo(182, 370);
  tCtx.quadraticCurveTo(256, 358, 330, 370);
  tCtx.moveTo(174, 429);
  tCtx.quadraticCurveTo(256, 443, 338, 429);
  tCtx.stroke();

  tCtx.strokeStyle = '#5e110c';
  tCtx.lineWidth = 3;
  tCtx.beginPath();
  tCtx.moveTo(178, 392);
  tCtx.quadraticCurveTo(256, 383, 334, 392);
  tCtx.moveTo(175, 412);
  tCtx.quadraticCurveTo(256, 405, 337, 412);
  tCtx.stroke();

  // Ornate gold & ink waist clasp
  tCtx.fillStyle = GOLD_TRIM;
  tCtx.strokeStyle = INK;
  tCtx.lineWidth = 3.5;
  tCtx.beginPath();
  tCtx.roundRect(236, 380, 40, 38, 6);
  tCtx.fill();
  tCtx.stroke();
  tCtx.fillStyle = VERMILION_DARK;
  tCtx.beginPath();
  tCtx.arc(256, 399, 8, 0, Math.PI * 2);
  tCtx.fill();

  // === ③ LEFT SWORD-SEAL ARM (256 x 384, shoulder pivot near top-right x=188, y=56) ===
  const [lArmC, laCtx] = createCanvas(256, 384);
  // White fitted inner sleeve cuff + dark coat upper sleeve with gold trim
  laCtx.fillStyle = '#24201c';
  laCtx.strokeStyle = INK;
  laCtx.lineWidth = 5;
  laCtx.beginPath();
  laCtx.moveTo(172, 38);
  laCtx.lineTo(214, 62);
  laCtx.lineTo(154, 186);
  laCtx.lineTo(116, 162);
  laCtx.closePath();
  laCtx.fill();
  laCtx.stroke();

  laCtx.strokeStyle = GOLD_TRIM;
  laCtx.lineWidth = 3;
  laCtx.beginPath();
  laCtx.moveTo(118, 158);
  laCtx.lineTo(152, 182);
  laCtx.stroke();

  // Forearm dark laced bracer with crimson cord ties
  laCtx.fillStyle = '#1b1815';
  laCtx.strokeStyle = INK;
  laCtx.lineWidth = 4.6;
  laCtx.beginPath();
  laCtx.moveTo(116, 164);
  laCtx.lineTo(150, 186);
  laCtx.lineTo(106, 286);
  laCtx.lineTo(78, 266);
  laCtx.closePath();
  laCtx.fill();
  laCtx.stroke();

  laCtx.strokeStyle = VERMILION;
  laCtx.lineWidth = 2.6;
  for (let i = 1; i <= 4; i++) {
    const f = i / 5;
    laCtx.beginPath();
    laCtx.moveTo(116 + (78 - 116) * f, 164 + (266 - 164) * f);
    laCtx.lineTo(150 + (106 - 150) * f, 186 + (286 - 186) * f);
    laCtx.stroke();
  }

  // Left hand forming Two-Finger Wuxia Sword Seal (劍訣手)
  laCtx.fillStyle = SKIN;
  laCtx.strokeStyle = INK;
  laCtx.lineWidth = 4;
  laCtx.beginPath();
  laCtx.moveTo(78, 268);
  laCtx.lineTo(104, 286);
  // Two extended index+middle sword-seal fingers
  laCtx.lineTo(66, 356);
  laCtx.lineTo(52, 350);
  laCtx.lineTo(76, 302);
  // Folded thumb/ring fingers
  laCtx.lineTo(54, 306);
  laCtx.lineTo(52, 286);
  laCtx.closePath();
  laCtx.fill();
  laCtx.stroke();

  // === ④ RIGHT SWORD ARM (256 x 384, shoulder pivot near top-left x=68, y=56) ===
  const [rArmC, raCtx] = createCanvas(256, 384);
  raCtx.fillStyle = '#24201c';
  raCtx.strokeStyle = INK;
  raCtx.lineWidth = 5;
  raCtx.beginPath();
  raCtx.moveTo(84, 38);
  raCtx.lineTo(42, 62);
  raCtx.lineTo(108, 186);
  raCtx.lineTo(144, 162);
  raCtx.closePath();
  raCtx.fill();
  raCtx.stroke();

  raCtx.strokeStyle = GOLD_TRIM;
  raCtx.lineWidth = 3;
  raCtx.beginPath();
  raCtx.moveTo(142, 158);
  raCtx.lineTo(108, 182);
  raCtx.stroke();

  // Forearm bracer
  raCtx.fillStyle = '#1b1815';
  raCtx.strokeStyle = INK;
  raCtx.lineWidth = 4.6;
  raCtx.beginPath();
  raCtx.moveTo(142, 164);
  raCtx.lineTo(110, 186);
  raCtx.lineTo(158, 286);
  raCtx.lineTo(186, 264);
  raCtx.closePath();
  raCtx.fill();
  raCtx.stroke();

  raCtx.strokeStyle = GOLD_TRIM;
  raCtx.lineWidth = 2.4;
  for (let i = 1; i <= 4; i++) {
    const f = i / 5;
    raCtx.beginPath();
    raCtx.moveTo(142 + (186 - 142) * f, 164 + (264 - 164) * f);
    raCtx.lineTo(110 + (158 - 110) * f, 186 + (286 - 186) * f);
    raCtx.stroke();
  }

  // Right gripping fist around sword hilt (bottom-right ~174, 282)
  raCtx.fillStyle = SKIN;
  raCtx.strokeStyle = INK;
  raCtx.lineWidth = 4.2;
  raCtx.beginPath();
  raCtx.ellipse(174, 282, 22, 19, 0.35, 0, Math.PI * 2);
  raCtx.fill();
  raCtx.stroke();
  raCtx.lineWidth = 2.4;
  raCtx.beginPath();
  raCtx.moveTo(162, 274);
  raCtx.lineTo(184, 280);
  raCtx.moveTo(160, 284);
  raCtx.lineTo(182, 290);
  raCtx.stroke();

  // === ⑤ LEFT LEG & BOOT (224 x 448, hip pivot near top x=116, y=34) ===
  function drawLeg(mirror: boolean): HTMLCanvasElement {
    const [legC, lCtx] = createCanvas(224, 448);
    if (mirror) {
      lCtx.translate(224, 0);
      lCtx.scale(-1, 1);
    }
    // Deep ink fitted martial trousers (深墨束腳長褲)
    const trouserGrad = lCtx.createLinearGradient(72, 24, 152, 320);
    trouserGrad.addColorStop(0, '#2a2621');
    trouserGrad.addColorStop(0.5, '#3b3630');
    trouserGrad.addColorStop(1, '#1b1815');
    lCtx.fillStyle = trouserGrad;
    lCtx.strokeStyle = INK;
    lCtx.lineWidth = 5.2;

    lCtx.beginPath();
    lCtx.moveTo(76, 26);
    lCtx.lineTo(154, 26);
    lCtx.quadraticCurveTo(158, 168, 134, 286);
    lCtx.lineTo(82, 286);
    lCtx.quadraticCurveTo(64, 168, 76, 26);
    lCtx.closePath();
    lCtx.fill();
    lCtx.stroke();

    // Crisp knee & calf ink drapery folds
    lCtx.strokeStyle = 'rgba(218, 206, 184, 0.24)';
    lCtx.lineWidth = 4;
    lCtx.beginPath();
    lCtx.moveTo(106, 74);
    lCtx.quadraticCurveTo(96, 148, 104, 224);
    lCtx.stroke();

    lCtx.strokeStyle = INK;
    lCtx.lineWidth = 3.2;
    lCtx.beginPath();
    lCtx.moveTo(86, 178);
    lCtx.quadraticCurveTo(108, 190, 134, 176);
    lCtx.moveTo(84, 232);
    lCtx.lineTo(132, 238);
    lCtx.stroke();

    // Leg wrap straps + Gold-trimmed tall black boot (束腳綁腿＋黑靴)
    lCtx.fillStyle = '#151210';
    lCtx.strokeStyle = INK;
    lCtx.lineWidth = 5;
    lCtx.beginPath();
    lCtx.moveTo(80, 276);
    lCtx.lineTo(136, 276);
    lCtx.lineTo(132, 396);
    lCtx.quadraticCurveTo(138, 424, 102, 428);
    lCtx.quadraticCurveTo(60, 428, 56, 404);
    lCtx.quadraticCurveTo(78, 376, 80, 276);
    lCtx.closePath();
    lCtx.fill();
    lCtx.stroke();

    // Gold cuff & vermilion boot trim
    lCtx.strokeStyle = GOLD_TRIM;
    lCtx.lineWidth = 3.2;
    lCtx.beginPath();
    lCtx.moveTo(80, 280);
    lCtx.lineTo(136, 280);
    lCtx.stroke();
    lCtx.strokeStyle = VERMILION;
    lCtx.lineWidth = 2.6;
    lCtx.beginPath();
    lCtx.moveTo(82, 314);
    lCtx.lineTo(134, 318);
    lCtx.moveTo(80, 344);
    lCtx.lineTo(132, 348);
    lCtx.stroke();

    return legC;
  }
  const leftLegC = drawLeg(false);
  const rightLegC = drawLeg(true);

  // === ⑦ FRONT SPLIT WHITE GAUZE SKIRT (384 x 448, waist pivot top-center x=192, y=30) ===
  const [fSkirtC, fCtx] = createCanvas(384, 448);
  const fGrad = fCtx.createLinearGradient(192, 24, 192, 428);
  fGrad.addColorStop(0, 'rgba(248, 245, 236, 0.96)');
  fGrad.addColorStop(0.65, 'rgba(235, 230, 218, 0.86)');
  fGrad.addColorStop(1, 'rgba(218, 212, 198, 0.42)');
  fCtx.fillStyle = fGrad;
  fCtx.strokeStyle = INK;
  fCtx.lineWidth = 4.6;

  // Left & Right front split panels
  // Left panel
  fCtx.beginPath();
  fCtx.moveTo(118, 28);
  fCtx.lineTo(188, 28);
  fCtx.bezierCurveTo(182, 182, 166, 304, 134, 406);
  fCtx.bezierCurveTo(96, 392, 68, 372, 48, 384);
  fCtx.bezierCurveTo(72, 272, 98, 146, 118, 28);
  fCtx.closePath();
  fCtx.fill();
  fCtx.stroke();

  // Right panel
  fCtx.beginPath();
  fCtx.moveTo(196, 28);
  fCtx.lineTo(266, 28);
  fCtx.bezierCurveTo(286, 146, 312, 272, 336, 384);
  fCtx.bezierCurveTo(316, 372, 288, 392, 250, 406);
  fCtx.bezierCurveTo(218, 304, 202, 182, 196, 28);
  fCtx.closePath();
  fCtx.fill();
  fCtx.stroke();

  // Gold filigree slit edge + delicate silk creases
  fCtx.strokeStyle = GOLD_TRIM;
  fCtx.lineWidth = 2.4;
  fCtx.beginPath();
  fCtx.moveTo(182, 36);
  fCtx.bezierCurveTo(176, 182, 160, 298, 132, 396);
  fCtx.moveTo(202, 36);
  fCtx.bezierCurveTo(208, 182, 224, 298, 252, 396);
  fCtx.stroke();

  fCtx.strokeStyle = 'rgba(42, 36, 30, 0.32)';
  fCtx.lineWidth = 2.6;
  fCtx.beginPath();
  fCtx.moveTo(148, 48);
  fCtx.quadraticCurveTo(122, 224, 88, 368);
  fCtx.moveTo(236, 48);
  fCtx.quadraticCurveTo(262, 224, 296, 368);
  fCtx.stroke();

  // === ⑧ BACK WHITE GAUZE SKIRT (448 x 480, waist pivot top-center x=224, y=30) ===
  const [bSkirtC, bCtx] = createCanvas(448, 480);
  const bGrad = bCtx.createLinearGradient(224, 24, 224, 460);
  bGrad.addColorStop(0, 'rgba(242, 237, 226, 0.94)');
  bGrad.addColorStop(0.6, 'rgba(222, 215, 200, 0.82)');
  bGrad.addColorStop(1, 'rgba(196, 188, 172, 0.35)');
  bCtx.fillStyle = bGrad;
  bCtx.strokeStyle = INK;
  bCtx.lineWidth = 4.8;

  bCtx.beginPath();
  bCtx.moveTo(146, 28);
  bCtx.lineTo(302, 28);
  bCtx.bezierCurveTo(334, 178, 378, 316, 408, 424);
  bCtx.bezierCurveTo(352, 412, 316, 444, 272, 448);
  bCtx.bezierCurveTo(238, 426, 210, 426, 176, 448);
  bCtx.bezierCurveTo(132, 444, 96, 412, 40, 424);
  bCtx.bezierCurveTo(70, 316, 114, 178, 146, 28);
  bCtx.closePath();
  bCtx.fill();
  bCtx.stroke();

  // Flowing dark coat inner tails & ink creases
  bCtx.strokeStyle = 'rgba(32, 28, 24, 0.45)';
  bCtx.lineWidth = 3.2;
  bCtx.beginPath();
  bCtx.moveTo(186, 44);
  bCtx.bezierCurveTo(166, 198, 134, 326, 98, 416);
  bCtx.moveTo(262, 44);
  bCtx.bezierCurveTo(282, 198, 314, 326, 350, 416);
  bCtx.moveTo(224, 44);
  bCtx.lineTo(224, 424);
  bCtx.stroke();

  // === ⑧-b 硃砂腰帶雙垂墨金飄帶 WAIST RIBBONS (256 x 420, knot pivot top-center x=128, y=24) ===
  const [ribC, rCtx] = createCanvas(256, 420);
  // Left ribbon
  rCtx.fillStyle = '#1d1a17';
  rCtx.strokeStyle = INK;
  rCtx.lineWidth = 3.8;
  rCtx.beginPath();
  rCtx.moveTo(116, 22);
  rCtx.bezierCurveTo(86, 142, 62, 260, 42, 378);
  rCtx.lineTo(74, 398);
  rCtx.bezierCurveTo(92, 270, 114, 152, 130, 26);
  rCtx.closePath();
  rCtx.fill();
  rCtx.stroke();

  // Right ribbon
  rCtx.beginPath();
  rCtx.moveTo(126, 26);
  rCtx.bezierCurveTo(148, 152, 176, 266, 194, 384);
  rCtx.lineTo(224, 368);
  rCtx.bezierCurveTo(198, 250, 166, 136, 140, 22);
  rCtx.closePath();
  rCtx.fill();
  rCtx.stroke();

  // Gold stripe & crimson tassel tips on ribbons
  rCtx.strokeStyle = GOLD_TRIM;
  rCtx.lineWidth = 2.8;
  rCtx.beginPath();
  rCtx.moveTo(114, 36);
  rCtx.bezierCurveTo(88, 152, 68, 264, 52, 370);
  rCtx.moveTo(140, 36);
  rCtx.bezierCurveTo(166, 148, 192, 258, 212, 362);
  rCtx.stroke();

  rCtx.fillStyle = VERMILION;
  rCtx.strokeStyle = INK;
  rCtx.lineWidth = 2.5;
  rCtx.beginPath();
  rCtx.moveTo(46, 364);
  rCtx.lineTo(74, 382);
  rCtx.lineTo(66, 408);
  rCtx.lineTo(36, 392);
  rCtx.closePath();
  rCtx.fill();
  rCtx.stroke();

  rCtx.beginPath();
  rCtx.moveTo(190, 368);
  rCtx.lineTo(222, 356);
  rCtx.lineTo(228, 388);
  rCtx.lineTo(196, 398);
  rCtx.closePath();
  rCtx.fill();
  rCtx.stroke();

  // === WARM GOLD RIM AURA (256 x 384) ===
  const [rimC, rimCtx] = createCanvas(256, 384);
  const rimGrad = rimCtx.createRadialGradient(128, 180, 18, 128, 180, 124);
  rimGrad.addColorStop(0, 'rgba(255, 232, 160, 0.36)');
  rimGrad.addColorStop(0.45, 'rgba(244, 200, 96, 0.14)');
  rimGrad.addColorStop(1, 'rgba(244, 200, 96, 0)');
  rimCtx.fillStyle = rimGrad;
  rimCtx.fillRect(0, 0, 256, 384);

  // === GOLDEN CROSSGUARD STARBURST FLARE (256 x 256) ===
  const [sbC, sbCtx] = createCanvas(256, 256);
  sbCtx.translate(128, 128);
  const glow = sbCtx.createRadialGradient(0, 0, 4, 0, 0, 118);
  glow.addColorStop(0, 'rgba(255, 253, 232, 1)');
  glow.addColorStop(0.24, 'rgba(255, 228, 128, 0.85)');
  glow.addColorStop(0.58, 'rgba(78, 226, 236, 0.25)');
  glow.addColorStop(1, 'rgba(78, 226, 236, 0)');
  sbCtx.fillStyle = glow;
  sbCtx.beginPath();
  sbCtx.arc(0, 0, 118, 0, Math.PI * 2);
  sbCtx.fill();

  const rays = [
    [0, 116, 11],
    [Math.PI / 2, 112, 10],
    [Math.PI / 4, 76, 7],
    [-Math.PI / 4, 72, 7],
  ];
  sbCtx.fillStyle = GOLD_BRIGHT;
  for (const [ang, len, halfW] of rays) {
    sbCtx.save();
    sbCtx.rotate(ang);
    sbCtx.beginPath();
    sbCtx.moveTo(-len, 0);
    sbCtx.quadraticCurveTo(0, -halfW, len, 0);
    sbCtx.quadraticCurveTo(0, halfW, -len, 0);
    sbCtx.closePath();
    sbCtx.fill();
    sbCtx.restore();
  }

  const head = makeTex(headC, anisotropy);
  const ponytail = makeTex(ponyC, anisotropy);
  const torso = makeTex(torsoC, anisotropy);
  const leftArm = makeTex(lArmC, anisotropy);
  const rightArm = makeTex(rArmC, anisotropy);
  const leftLeg = makeTex(leftLegC, anisotropy);
  const rightLeg = makeTex(rightLegC, anisotropy);
  const frontSkirt = makeTex(fSkirtC, anisotropy);
  const backSkirt = makeTex(bSkirtC, anisotropy);
  const waistRibbons = makeTex(ribC, anisotropy);
  const rimAura = makeTex(rimC, anisotropy);
  const starburst = makeTex(sbC, anisotropy);

  return {
    head,
    ponytail,
    torso,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    frontSkirt,
    backSkirt,
    waistRibbons,
    rimAura,
    starburst,
    dispose: () => {
      head.dispose();
      ponytail.dispose();
      torso.dispose();
      leftArm.dispose();
      rightArm.dispose();
      leftLeg.dispose();
      rightLeg.dispose();
      frontSkirt.dispose();
      backSkirt.dispose();
      waistRibbons.dispose();
      rimAura.dispose();
      starburst.dispose();
    },
  };
}
