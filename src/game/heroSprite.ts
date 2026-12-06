import * as THREE from 'three';

export interface HeroSpriteTextures {
  body: THREE.CanvasTexture;
  ponytail: THREE.CanvasTexture;
  tailLeft: THREE.CanvasTexture;
  tailRight: THREE.CanvasTexture;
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

/**
 * Generates high-resolution articulated hand-inked wuxia swordsman textures
 * modeled faithfully after the user's reference illustration (game___3b4fe6ac.jfif):
 * - Low wide dynamic back-view martial stance (弓箭步)
 * - Off-white ink-washed long tunic with calligraphic brushstroke folds
 * - Layered dark wrapped waist sash & laced forearm bracers
 * - Left balancing arm with open fingers; right extended sword-gripping hand
 * - Separate animated wind-swept ponytail & split flaring left/right coattails
 */
export function createHeroSpriteTextures(anisotropy: number): HeroSpriteTextures {
  // === 1. MAIN BODY (1024 x 1024, feet anchored at y ≈ 945, right fist at (778, 466)) ===
  const bodyC = document.createElement('canvas');
  bodyC.width = 1024;
  bodyC.height = 1024;
  const ctx = bodyC.getContext('2d')!;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const ink = '#171411';
  const inkSoft = '#302b25';

  // --- Dark charcoal martial trousers & boots (behind coattails) ---
  // Left planted leg (back-left)
  const lLegGrad = ctx.createLinearGradient(255, 620, 465, 920);
  lLegGrad.addColorStop(0, '#2a2723');
  lLegGrad.addColorStop(0.45, '#4c463e');
  lLegGrad.addColorStop(1, '#1d1b18');
  ctx.fillStyle = lLegGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(415, 575);
  ctx.quadraticCurveTo(350, 690, 315, 775);
  ctx.quadraticCurveTo(285, 850, 245, 938);
  ctx.lineTo(322, 948);
  ctx.quadraticCurveTo(368, 865, 405, 792);
  ctx.quadraticCurveTo(450, 710, 488, 632);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Left trouser ink-wash fold strokes
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(395, 650);
  ctx.quadraticCurveTo(350, 730, 318, 795);
  ctx.moveTo(368, 770);
  ctx.quadraticCurveTo(315, 810, 290, 865);
  ctx.moveTo(268, 882);
  ctx.lineTo(335, 892);
  ctx.stroke();

  // Right dynamic bent knee leg (forward-right)
  const rLegGrad = ctx.createLinearGradient(470, 600, 645, 920);
  rLegGrad.addColorStop(0, '#25221e');
  rLegGrad.addColorStop(0.42, '#554f47');
  rLegGrad.addColorStop(0.8, '#2b2824');
  rLegGrad.addColorStop(1, '#171512');
  ctx.fillStyle = rLegGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(482, 575);
  ctx.quadraticCurveTo(598, 650, 642, 748);
  ctx.quadraticCurveTo(656, 780, 634, 818);
  ctx.lineTo(594, 938);
  ctx.lineTo(516, 934);
  ctx.quadraticCurveTo(548, 838, 558, 775);
  ctx.quadraticCurveTo(515, 725, 454, 655);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Right trouser crease highlights & ink folds
  ctx.strokeStyle = 'rgba(215, 205, 186, 0.28)';
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(518, 635);
  ctx.quadraticCurveTo(590, 692, 622, 758);
  ctx.stroke();

  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.2;
  ctx.beginPath();
  ctx.moveTo(482, 648);
  ctx.quadraticCurveTo(542, 706, 588, 756);
  ctx.moveTo(558, 772);
  ctx.quadraticCurveTo(602, 780, 634, 768);
  ctx.moveTo(542, 845);
  ctx.lineTo(612, 856);
  ctx.moveTo(529, 886);
  ctx.lineTo(602, 894);
  ctx.stroke();

  // Dark martial boots
  ctx.fillStyle = '#181512';
  ctx.beginPath();
  ctx.ellipse(275, 944, 48, 18, -0.1, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(562, 938, 48, 17, 0.08, 0, Math.PI * 2);
  ctx.fill();

  // Subtle inner center lower tunic flap between the two animated coattails
  const midFlapGrad = ctx.createLinearGradient(420, 540, 490, 740);
  midFlapGrad.addColorStop(0, '#cfc5b2');
  midFlapGrad.addColorStop(1, '#9d9380');
  ctx.fillStyle = midFlapGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.moveTo(424, 548);
  ctx.quadraticCurveTo(400, 635, 388, 686);
  ctx.quadraticCurveTo(454, 658, 514, 638);
  ctx.lineTo(528, 548);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // --- Left balancing open hand (behind bracer cuff) ---
  ctx.fillStyle = '#e7d2b5';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(222, 535);
  // Thumb pointing right-down
  ctx.lineTo(240, 565);
  ctx.lineTo(234, 594);
  ctx.lineTo(222, 588);
  ctx.lineTo(219, 566);
  // 4 splayed martial fingers
  ctx.lineTo(214, 608);
  ctx.lineTo(203, 605);
  ctx.lineTo(206, 572);
  ctx.lineTo(192, 610);
  ctx.lineTo(182, 604);
  ctx.lineTo(194, 569);
  ctx.lineTo(175, 598);
  ctx.lineTo(167, 589);
  ctx.lineTo(186, 560);
  ctx.lineTo(164, 578);
  ctx.lineTo(160, 566);
  ctx.lineTo(196, 530);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // --- Left wrapped dark forearm bracer (護腕) ---
  const lBracerGrad = ctx.createLinearGradient(200, 460, 315, 510);
  lBracerGrad.addColorStop(0, '#2a2520');
  lBracerGrad.addColorStop(0.5, '#4b433a');
  lBracerGrad.addColorStop(1, '#1a1714');
  ctx.fillStyle = lBracerGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(278, 434);
  ctx.lineTo(318, 466);
  ctx.lineTo(234, 550);
  ctx.lineTo(200, 526);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal cloth wrapping bands on left bracer
  ctx.strokeStyle = '#141210';
  ctx.lineWidth = 3.2;
  for (let i = 1; i <= 5; i++) {
    const f = i / 6;
    const x1 = 278 + (200 - 278) * f;
    const y1 = 434 + (526 - 434) * f;
    const x2 = 318 + (234 - 318) * f;
    const y2 = 466 + (550 - 466) * f;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // --- Right extended forearm bracer & gripping fist ---
  const rBracerGrad = ctx.createLinearGradient(640, 390, 765, 475);
  rBracerGrad.addColorStop(0, '#2c2722');
  rBracerGrad.addColorStop(0.45, '#594e42');
  rBracerGrad.addColorStop(1, '#1f1b17');
  ctx.fillStyle = rBracerGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(664, 378);
  ctx.lineTo(772, 436);
  ctx.lineTo(754, 480);
  ctx.lineTo(642, 432);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.strokeStyle = '#141210';
  ctx.lineWidth = 3.2;
  for (let i = 1; i <= 5; i++) {
    const f = i / 6;
    const x1 = 664 + (772 - 664) * f;
    const y1 = 378 + (436 - 378) * f;
    const x2 = 642 + (754 - 642) * f;
    const y2 = 432 + (480 - 432) * f;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
  }

  // Right gripping fist around sword hilt (centered near 778, 466)
  ctx.fillStyle = '#e7d2b5';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.ellipse(778, 462, 26, 23, 0.35, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Knuckle ink lines
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(768, 450);
  ctx.lineTo(790, 458);
  ctx.moveTo(764, 462);
  ctx.lineTo(788, 470);
  ctx.stroke();

  // --- Off-white ink-washed long tunic & sleeves (back view) ---
  const robeGrad = ctx.createLinearGradient(290, 290, 680, 560);
  robeGrad.addColorStop(0, '#f4ede0');
  robeGrad.addColorStop(0.38, '#ebe3d3');
  robeGrad.addColorStop(0.7, '#d3c9b6');
  robeGrad.addColorStop(1, '#b9ae9a');
  ctx.fillStyle = robeGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 8;

  ctx.beginPath();
  // Left collar -> left shoulder -> left elbow sleeve
  ctx.moveTo(458, 286);
  ctx.quadraticCurveTo(400, 302, 360, 336);
  ctx.quadraticCurveTo(302, 384, 268, 434);
  ctx.lineTo(328, 476);
  ctx.quadraticCurveTo(364, 444, 396, 408);
  // Left torso rib side down to waist sash
  ctx.quadraticCurveTo(412, 466, 420, 520);
  // Across waist bottom
  ctx.lineTo(542, 522);
  // Right torso side up to armpit
  ctx.quadraticCurveTo(552, 462, 566, 412);
  // Right sleeve flaring toward right elbow
  ctx.quadraticCurveTo(608, 432, 646, 438);
  ctx.lineTo(670, 374);
  ctx.quadraticCurveTo(626, 342, 588, 316);
  ctx.quadraticCurveTo(558, 294, 528, 286);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Watercolor ink-wash back shadow pooling along right back & lower waist
  ctx.save();
  ctx.clip();
  const backShadow = ctx.createRadialGradient(545, 435, 16, 535, 435, 155);
  backShadow.addColorStop(0, 'rgba(92, 82, 68, 0.36)');
  backShadow.addColorStop(1, 'rgba(92, 82, 68, 0)');
  ctx.fillStyle = backShadow;
  ctx.fillRect(360, 280, 320, 270);

  const lSleeveShade = ctx.createLinearGradient(280, 410, 375, 455);
  lSleeveShade.addColorStop(0, 'rgba(84, 75, 62, 0.34)');
  lSleeveShade.addColorStop(1, 'rgba(84, 75, 62, 0)');
  ctx.fillStyle = lSleeveShade;
  ctx.fillRect(255, 340, 150, 145);
  ctx.restore();

  // Re-stroke tunic contour & iconic hand-inked back drapery folds
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  // Vertical center back spine seam
  ctx.moveTo(492, 292);
  ctx.quadraticCurveTo(486, 405, 478, 514);
  // Diagonal shoulder-to-waist tension creases (matching game___3b4fe6ac.jfif)
  ctx.moveTo(568, 332);
  ctx.quadraticCurveTo(532, 396, 510, 498);
  ctx.moveTo(554, 410);
  ctx.quadraticCurveTo(518, 444, 496, 502);
  ctx.moveTo(396, 336);
  ctx.quadraticCurveTo(418, 406, 442, 498);
  ctx.moveTo(394, 406);
  ctx.quadraticCurveTo(428, 436, 454, 494);
  // Left & right sleeve crease folds
  ctx.moveTo(360, 362);
  ctx.quadraticCurveTo(324, 402, 294, 446);
  ctx.moveTo(582, 348);
  ctx.quadraticCurveTo(618, 378, 650, 398);
  ctx.moveTo(566, 392);
  ctx.quadraticCurveTo(604, 406, 638, 418);
  ctx.stroke();

  // Subtle dry-brush ink accent shadow lines
  ctx.strokeStyle = inkSoft;
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(525, 314);
  ctx.quadraticCurveTo(518, 368, 502, 424);
  ctx.moveTo(445, 326);
  ctx.quadraticCurveTo(452, 378, 464, 436);
  ctx.stroke();

  // Standing martial collar (立領) with crisp ink trim
  ctx.fillStyle = '#ece4d4';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(454, 292);
  ctx.lineTo(462, 260);
  ctx.quadraticCurveTo(494, 250, 526, 262);
  ctx.lineTo(534, 292);
  ctx.quadraticCurveTo(494, 280, 454, 292);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // --- Layered dark wrapped waist sash (黑布束腰) ---
  const sashGrad = ctx.createLinearGradient(410, 505, 555, 575);
  sashGrad.addColorStop(0, '#1e1b18');
  sashGrad.addColorStop(0.42, '#413b34');
  sashGrad.addColorStop(1, '#151311');
  ctx.fillStyle = sashGrad;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 6.5;
  ctx.beginPath();
  ctx.moveTo(414, 512);
  ctx.quadraticCurveTo(482, 502, 548, 514);
  ctx.lineTo(556, 566);
  ctx.quadraticCurveTo(482, 578, 406, 564);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Horizontal overlapping cloth folds on waist sash
  ctx.strokeStyle = '#12100e';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(412, 529);
  ctx.quadraticCurveTo(482, 521, 550, 531);
  ctx.moveTo(409, 547);
  ctx.quadraticCurveTo(482, 540, 553, 549);
  ctx.stroke();
  ctx.strokeStyle = 'rgba(220, 210, 190, 0.2)';
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(426, 521);
  ctx.quadraticCurveTo(476, 515, 528, 522);
  ctx.moveTo(424, 538);
  ctx.quadraticCurveTo(478, 533, 530, 539);
  ctx.stroke();

  // --- Head, nape & thick glossy ink-black hair (back 3/4 view) ---
  // Tiny glimpse of neck & right ear edge
  ctx.fillStyle = '#dfcaa9';
  ctx.strokeStyle = ink;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.rect(476, 240, 36, 26);
  ctx.fill();
  ctx.beginPath();
  ctx.ellipse(534, 214, 9, 15, 0.15, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // Back of head hair mass
  const hairGrad = ctx.createRadialGradient(488, 186, 10, 492, 206, 62);
  hairGrad.addColorStop(0, '#3e3a35');
  hairGrad.addColorStop(0.55, '#1d1a17');
  hairGrad.addColorStop(1, '#100e0c');
  ctx.fillStyle = hairGrad;
  ctx.strokeStyle = '#0e0c0a';
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(458, 250);
  ctx.quadraticCurveTo(436, 214, 444, 174);
  ctx.quadraticCurveTo(454, 134, 495, 134);
  ctx.quadraticCurveTo(536, 138, 540, 182);
  ctx.quadraticCurveTo(542, 224, 522, 254);
  ctx.quadraticCurveTo(494, 266, 458, 250);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Silk ink hair strand highlights converging toward high knot
  ctx.strokeStyle = 'rgba(218, 208, 190, 0.34)';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(468, 240);
  ctx.quadraticCurveTo(458, 198, 474, 154);
  ctx.moveTo(492, 248);
  ctx.quadraticCurveTo(488, 200, 488, 150);
  ctx.moveTo(516, 240);
  ctx.quadraticCurveTo(522, 196, 502, 154);
  ctx.stroke();

  // High ponytail hair tie ribbon (knot right at ~468, 150)
  ctx.fillStyle = '#2d2823';
  ctx.strokeStyle = '#110f0d';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.ellipse(466, 152, 16, 11, -0.45, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  // === 2. ANIMATED HIGH SWEEPING PONYTAIL (512 x 256, root pivot at right edge x=455, y=108) ===
  const ponyC = document.createElement('canvas');
  ponyC.width = 512;
  ponyC.height = 256;
  const pCtx = ponyC.getContext('2d')!;
  pCtx.lineCap = 'round';
  pCtx.lineJoin = 'round';

  const ponyGrad = pCtx.createLinearGradient(460, 80, 40, 180);
  ponyGrad.addColorStop(0, '#181512');
  ponyGrad.addColorStop(0.35, '#332f2a');
  ponyGrad.addColorStop(1, '#12100e');
  pCtx.fillStyle = ponyGrad;
  pCtx.strokeStyle = '#0e0c0a';
  pCtx.lineWidth = 5;

  // Main upper billowing S-curve ribbon (sweeping dramatically left!)
  pCtx.beginPath();
  pCtx.moveTo(462, 108);
  pCtx.bezierCurveTo(400, 32, 290, 48, 205, 112);
  pCtx.bezierCurveTo(132, 164, 70, 158, 22, 134);
  pCtx.bezierCurveTo(86, 186, 178, 192, 258, 146);
  pCtx.bezierCurveTo(336, 102, 402, 108, 458, 128);
  pCtx.closePath();
  pCtx.fill();
  pCtx.stroke();

  // Secondary lower tapered flying hair lock
  pCtx.beginPath();
  pCtx.moveTo(440, 118);
  pCtx.bezierCurveTo(356, 128, 264, 164, 178, 212);
  pCtx.bezierCurveTo(136, 232, 92, 232, 58, 218);
  pCtx.bezierCurveTo(126, 218, 210, 180, 295, 142);
  pCtx.bezierCurveTo(352, 118, 405, 122, 446, 128);
  pCtx.closePath();
  pCtx.fill();

  // Crisp flying ink wisp strands
  pCtx.strokeStyle = '#141210';
  pCtx.lineWidth = 3.2;
  pCtx.beginPath();
  pCtx.moveTo(320, 74);
  pCtx.quadraticCurveTo(212, 48, 112, 96);
  pCtx.moveTo(260, 142);
  pCtx.quadraticCurveTo(162, 186, 78, 194);
  pCtx.stroke();

  // Subtle sheen highlights inside ponytail
  pCtx.strokeStyle = 'rgba(222, 214, 196, 0.36)';
  pCtx.lineWidth = 2.6;
  pCtx.beginPath();
  pCtx.moveTo(436, 98);
  pCtx.bezierCurveTo(372, 62, 286, 78, 208, 126);
  pCtx.moveTo(418, 116);
  pCtx.bezierCurveTo(340, 108, 260, 142, 174, 176);
  pCtx.stroke();

  // === 3. ANIMATED LEFT FLARING COATTAIL (512 x 512, hip pivot at top-right x=395, y=42) ===
  const tlC = document.createElement('canvas');
  tlC.width = 512;
  tlC.height = 512;
  const tlCtx = tlC.getContext('2d')!;
  tlCtx.lineCap = 'round';
  tlCtx.lineJoin = 'round';

  const tlGrad = tlCtx.createLinearGradient(400, 40, 80, 440);
  tlGrad.addColorStop(0, '#eee6d6');
  tlGrad.addColorStop(0.55, '#dcd2bf');
  tlGrad.addColorStop(1, '#b8ae9a');
  tlCtx.fillStyle = tlGrad;
  tlCtx.strokeStyle = ink;
  tlCtx.lineWidth = 8.5;

  // Dramatic wind-whipped double-pointed lower left white coattail
  tlCtx.beginPath();
  tlCtx.moveTo(352, 34);
  tlCtx.lineTo(448, 42);
  tlCtx.bezierCurveTo(438, 180, 398, 315, 316, 448);
  tlCtx.bezierCurveTo(256, 398, 212, 386, 168, 420);
  tlCtx.bezierCurveTo(126, 360, 74, 342, 36, 382);
  tlCtx.bezierCurveTo(70, 272, 224, 186, 352, 34);
  tlCtx.closePath();
  tlCtx.fill();
  tlCtx.stroke();

  // Deep ink-wash drapery fold lines inside left coattail
  tlCtx.strokeStyle = 'rgba(72, 63, 52, 0.28)';
  tlCtx.lineWidth = 18;
  tlCtx.beginPath();
  tlCtx.moveTo(395, 76);
  tlCtx.quadraticCurveTo(324, 240, 222, 388);
  tlCtx.stroke();

  tlCtx.strokeStyle = ink;
  tlCtx.lineWidth = 4.6;
  tlCtx.beginPath();
  tlCtx.moveTo(382, 58);
  tlCtx.bezierCurveTo(320, 178, 242, 294, 168, 412);
  tlCtx.moveTo(418, 66);
  tlCtx.bezierCurveTo(386, 182, 336, 298, 282, 414);
  tlCtx.moveTo(360, 88);
  tlCtx.bezierCurveTo(256, 196, 168, 278, 84, 348);
  tlCtx.stroke();

  // === 4. ANIMATED RIGHT FLARING COATTAIL (512 x 512, hip pivot at top-left x=78, y=42) ===
  const trC = document.createElement('canvas');
  trC.width = 512;
  trC.height = 512;
  const trCtx = trC.getContext('2d')!;
  trCtx.lineCap = 'round';
  trCtx.lineJoin = 'round';

  const trGrad = trCtx.createLinearGradient(70, 40, 420, 360);
  trGrad.addColorStop(0, '#e5dccb');
  trGrad.addColorStop(0.55, '#cfc5b2');
  trGrad.addColorStop(1, '#a99e8a');
  trCtx.fillStyle = trGrad;
  trCtx.strokeStyle = ink;
  trCtx.lineWidth = 8.5;

  // Sweeping aerodynamic curved white right coattail billowing across right thigh
  trCtx.beginPath();
  trCtx.moveTo(52, 46);
  trCtx.lineTo(132, 32);
  trCtx.bezierCurveTo(246, 108, 386, 126, 448, 236);
  trCtx.bezierCurveTo(468, 282, 466, 342, 434, 388);
  trCtx.bezierCurveTo(426, 304, 384, 246, 304, 224);
  trCtx.bezierCurveTo(212, 200, 132, 164, 52, 46);
  trCtx.closePath();
  trCtx.fill();
  trCtx.stroke();

  trCtx.strokeStyle = ink;
  trCtx.lineWidth = 4.4;
  trCtx.beginPath();
  trCtx.moveTo(86, 62);
  trCtx.bezierCurveTo(210, 146, 346, 166, 428, 282);
  trCtx.moveTo(74, 82);
  trCtx.bezierCurveTo(174, 168, 294, 190, 388, 244);
  trCtx.stroke();

  // === 5. GOLDEN CROSSGUARD STARBURST FLARE (256 x 256) ===
  const sbC = document.createElement('canvas');
  sbC.width = 256;
  sbC.height = 256;
  const sbCtx = sbC.getContext('2d')!;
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

  // Crisp 8-ray golden sword-hilt starburst rays
  const rays = [
    [0, 116, 11],
    [Math.PI / 2, 112, 10],
    [Math.PI / 4, 76, 7],
    [-Math.PI / 4, 72, 7],
  ];
  sbCtx.fillStyle = 'rgba(255, 250, 218, 0.96)';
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

  const body = makeTex(bodyC, anisotropy);
  const ponytail = makeTex(ponyC, anisotropy);
  const tailLeft = makeTex(tlC, anisotropy);
  const tailRight = makeTex(trC, anisotropy);
  const starburst = makeTex(sbC, anisotropy);

  return {
    body,
    ponytail,
    tailLeft,
    tailRight,
    starburst,
    dispose: () => {
      body.dispose();
      ponytail.dispose();
      tailLeft.dispose();
      tailRight.dispose();
      starburst.dispose();
    },
  };
}
