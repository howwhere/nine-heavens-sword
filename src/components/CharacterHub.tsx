import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ArrowUp,
  KeyRound,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Sparkles,
  Sword,
} from 'lucide-react';
import {
  ARMORS,
  ATTACK_PER_STAT_POINT,
  BASE_PLAYER_ATTACK,
  BASE_PLAYER_HP,
  BUNKER_THUNDER_MAX,
  BUNKER_THUNDER_SHOP_COST,
  HP_PER_STAT_POINT,
  POTIONS,
  QI_WIDTH_SPECS,
  RESPEC_COST,
  WEAPONS,
  computeDerivedStats,
  getArmorDef,
  getExpForNextLevel,
  getSwordQiColorDef,
  getWeaponDef,
  type ArmorDef,
  type ArmorId,
  type HealPotionId,
  type PotionId,
  type SwordQiColorDef,
  type WeaponDef,
  type WeaponId,
} from '../data/rpg';
import { STAGES, type GameMode } from '../data/stages';
import {
  animateSwordsmanRig,
  applySwordsmanEquipment,
  createSwordsman,
  detectSoftwareWebGL,
  type SwordsmanRig,
} from '../game/models';
import { soundEngine } from '../game/audio';
import type { SaveData } from '../game/saveManager';

type HubTab = 'stats' | 'equip' | 'shop';
type ShopSubTab = 'weapon' | 'armor' | 'potion';

export interface LastClearReward {
  stageId: number;
  stageName: string;
  stonesEarned: number;
  expEarned: number;
  levelsGained: number;
  demolitionRate?: number;
  demolitionBonus?: number;
  fullClearBonus?: number;
}

interface CharacterHubProps {
  saveData: SaveData;
  activeMode?: GameMode;
  selectedStage: number;
  pendingAscendFrom: number | null;
  lastClearReward: LastClearReward | null;
  onOpenSettings: () => void;
  onContinueAscend: () => void;
  onReturnMap: () => void;
  onEnterStage: (stageId: number) => void;
  onAllocateStat: (stat: 'hp' | 'spirit', amount: number) => void;
  onRespecStats: () => void;
  onEquipWeapon: (id: WeaponId) => void;
  onEquipArmor: (id: ArmorId) => void;
  onSelectHealPotion: (id: HealPotionId) => void;
  onBuyWeapon: (id: WeaponId) => void;
  onBuyArmor: (id: ArmorId) => void;
  onBuyPotion: (id: PotionId, qty: number) => void;
  onBuyThunderTalisman: () => void;
  onOpenTransfer: () => void;
}

/** Creates a soft radial ink shadow texture for the 3D hub pedestal. */
function createPreviewShadowTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(64, 64, 10, 64, 64, 60);
    g.addColorStop(0, 'rgba(18, 14, 10, 0.78)');
    g.addColorStop(0.55, 'rgba(18, 14, 10, 0.34)');
    g.addColorStop(1, 'rgba(18, 14, 10, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Interactive 3D rotating preview showing the hand-inked swordsman with live Socket gear. */
const HeroPreview3D: React.FC<{
  weapon: WeaponDef;
  armor: ArmorDef;
  qiColor: SwordQiColorDef;
}> = ({ weapon, armor, qiColor }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const rigRef = useRef<SwordsmanRig | null>(null);
  const yawRef = useRef<number>(0.18); // slight heroic rear-3/4 angle showcasing sword & back halo
  const draggingRef = useRef<{ active: boolean; lastX: number }>({
    active: false,
    lastX: 0,
  });
  const [autoSpin, setAutoSpin] = useState(false);
  const autoSpinRef = useRef(false);
  autoSpinRef.current = autoSpin;

  const weaponRef = useRef(weapon);
  const armorRef = useRef(armor);
  const qiColorRef = useRef(qiColor);
  weaponRef.current = weapon;
  armorRef.current = armor;
  qiColorRef.current = qiColor;

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.12;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    renderer.setSize(w, h, false);
    renderer.domElement.className = 'block w-full h-full';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x211a13);

    const camera = new THREE.PerspectiveCamera(38, w / h, 0.2, 60);
    camera.position.set(0.15, 2.15, 6.9);
    camera.lookAt(0.12, 1.55, 0);

    // Warm antique lantern lighting rig
    const hemi = new THREE.HemisphereLight(0xfff0d0, 0x3b2f22, 1.45);
    scene.add(hemi);
    const key = new THREE.DirectionalLight(0xffe7b8, 1.6);
    key.position.set(5, 9, 7);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0x69dce6, 0.9);
    rim.position.set(-6, 5, -6);
    scene.add(rim);

    // Carved ink-stone circular pedestal & golden array rim
    const pedestalGroup = new THREE.Group();
    const stoneMat = new THREE.MeshStandardMaterial({
      color: 0x362d23,
      roughness: 0.78,
      metalness: 0.14,
    });
    const goldTrimMat = new THREE.MeshStandardMaterial({
      color: 0xd9b054,
      roughness: 0.32,
      metalness: 0.82,
    });
    const slab = new THREE.Mesh(
      new THREE.CylinderGeometry(1.95, 2.2, 0.34, 32),
      stoneMat,
    );
    slab.position.y = -0.17;
    pedestalGroup.add(slab);

    const rimRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.96, 0.045, 8, 48),
      goldTrimMat,
    );
    rimRing.rotation.x = Math.PI / 2;
    rimRing.position.y = 0.01;
    pedestalGroup.add(rimRing);

    const outerGlowRing = new THREE.Mesh(
      new THREE.RingGeometry(2.08, 2.15, 48),
      new THREE.MeshBasicMaterial({
        color: 0xe8bc52,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.36,
        depthWrite: false,
      }),
    );
    outerGlowRing.rotation.x = -Math.PI / 2;
    outerGlowRing.position.y = 0.02;
    pedestalGroup.add(outerGlowRing);
    scene.add(pedestalGroup);

    // Faint backdrop golden sanctuary halo behind pedestal
    const bgHalo = new THREE.Mesh(
      new THREE.RingGeometry(2.15, 2.21, 64),
      new THREE.MeshBasicMaterial({
        color: 0xc9a452,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
      }),
    );
    bgHalo.position.set(0, 2.1, -2.8);
    scene.add(bgHalo);

    // Hand-inked Swordsman Rig with live Socket equipment
    const shadowTex = createPreviewShadowTexture();
    const maxAniso = renderer.capabilities.getMaxAnisotropy();
    const rig = createSwordsman(shadowTex, maxAniso);
    applySwordsmanEquipment(
      rig,
      weaponRef.current,
      armorRef.current,
      qiColorRef.current,
    );
    // Heroic raised angled sword posture showcasing blade length & glow clearly
    rig.swordPivot.position.set(0.92, 1.58, -0.02);
    rig.swordPivot.rotation.set(-0.62, 0.58, 0.18);
    rig.hiltStar.position.set(0.95, 1.58, 0.12);
    scene.add(rig.root);
    rigRef.current = rig;

    let disposed = false;
    let frameId = 0;
    let lastNow = performance.now();
    let elapsed = 0;

    const handleResize = () => {
      if (disposed || !container) return;
      const nw = Math.max(1, container.clientWidth);
      const nh = Math.max(1, container.clientHeight);
      camera.aspect = nw / nh;
      camera.updateProjectionMatrix();
      renderer.setSize(nw, nh, false);
    };
    window.addEventListener('resize', handleResize);

    const schedule = () => {
      if (disposed) return;
      if (isSoftwareGl) {
        frameId = window.setTimeout(renderFrame, 75);
      } else {
        frameId = requestAnimationFrame(renderFrame);
      }
    };

    const renderFrame = () => {
      if (disposed) return;
      const now = performance.now();
      const dt = Math.min(0.05, Math.max(0.001, (now - lastNow) / 1000));
      lastNow = now;
      elapsed += dt;

      if (autoSpinRef.current && !draggingRef.current.active) {
        yawRef.current += dt * 0.55;
      }

      rig.root.rotation.y = yawRef.current;
      outerGlowRing.rotation.z += dt * 0.18;

      // Gentle breathing / robe / ponytail breeze idle via shared 8-joint rig animator (1.0 scale)
      animateSwordsmanRig(
        rig,
        {
          elapsed,
          velX: 0,
          isAirborne: false,
          velY: 0,
          furyActive: false,
          recoil: 0,
          aimPoint: null,
          isPreview: true,
        },
        dt,
      );

      renderer.render(scene, camera);
      schedule();
    };

    renderFrame();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      window.removeEventListener('resize', handleResize);
      rigRef.current = null;

      scene.traverse((obj) => {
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
      rig.disposeTextures();
      shadowTex.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Live-update Socket equipment & sword-qi tint whenever player swaps gear or settings
  useEffect(() => {
    if (rigRef.current) {
      applySwordsmanEquipment(rigRef.current, weapon, armor, qiColor);
    }
  }, [weapon, armor, qiColor]);

  return (
    <div className="flex flex-col h-full bg-[#211a13] border-2 border-[#7b6236] shadow-inner">
      <div className="px-3.5 py-2 border-b border-[#e8bc52]/25 flex items-center justify-between text-[12px] text-[#e5d2ab]">
        <span className="tracking-[0.16em] font-semibold">
          即時法相預覽（拖曳旋轉）
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setAutoSpin((s) => !s)}
            className={`px-2 py-0.5 text-[11px] border transition-colors cursor-pointer ${
              autoSpin
                ? 'bg-[#e8bc52]/25 border-[#e8bc52] text-[#fff0c4]'
                : 'border-[#e8bc52]/35 text-[#cbb58a] hover:border-[#e8bc52]'
            }`}
          >
            {autoSpin ? '停止自轉' : '自動旋轉'}
          </button>
          <button
            type="button"
            onClick={() => {
              yawRef.current = 0.18;
              setAutoSpin(false);
            }}
            className="p-1 border border-[#e8bc52]/35 text-[#cbb58a] hover:border-[#e8bc52] hover:text-[#fff0c4] cursor-pointer"
            title="重置視角"
            aria-label="重置視角"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
      </div>

      <div
        ref={mountRef}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = { active: true, lastX: e.clientX };
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current.active) return;
          const dx = e.clientX - draggingRef.current.lastX;
          draggingRef.current.lastX = e.clientX;
          yawRef.current += dx * 0.011;
        }}
        onPointerUp={(e) => {
          draggingRef.current.active = false;
          if (e.currentTarget.hasPointerCapture(e.pointerId)) {
            e.currentTarget.releasePointerCapture(e.pointerId);
          }
        }}
        onPointerCancel={() => {
          draggingRef.current.active = false;
        }}
        className="relative flex-1 min-h-[280px] sm:min-h-[360px] cursor-grab active:cursor-grabbing select-none touch-none"
      />

      <div className="px-3.5 py-2.5 border-t border-[#e8bc52]/25 bg-[#18120d] flex flex-wrap items-center justify-between gap-2 text-[11.5px] text-[#dfcba3]">
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 inline-block border border-[#fff2d2]/45"
            style={{ backgroundColor: weapon.swatchHex }}
          />
          <span>{weapon.name}</span>
        </div>
        <div className="flex items-center gap-2">
          <span
            className="w-2.5 h-2.5 inline-block border border-[#fff2d2]/45"
            style={{ backgroundColor: armor.swatchHex }}
          />
          <span>{armor.name}</span>
        </div>
      </div>
    </div>
  );
};

export const CharacterHub: React.FC<CharacterHubProps> = ({
  saveData,
  activeMode = 'tower',
  selectedStage,
  pendingAscendFrom,
  lastClearReward,
  onOpenSettings,
  onContinueAscend,
  onReturnMap,
  onEnterStage,
  onAllocateStat,
  onRespecStats,
  onEquipWeapon,
  onEquipArmor,
  onSelectHealPotion,
  onBuyWeapon,
  onBuyArmor,
  onBuyPotion,
  onBuyThunderTalisman,
  onOpenTransfer,
}) => {
  const [tab, setTab] = useState<HubTab>('stats');
  const [shopSubTab, setShopSubTab] = useState<ShopSubTab>('weapon');
  const [confirmRespec, setConfirmRespec] = useState(false);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const flashToast = (msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMsg(null);
      toastTimerRef.current = null;
    }, 2200);
  };

  const derived = useMemo(
    () =>
      computeDerivedStats({
        hpPoints: saveData.hpPoints,
        spiritPoints: saveData.spiritPoints,
        equippedWeapon: saveData.equippedWeapon,
        equippedArmor: saveData.equippedArmor,
      }),
    [
      saveData.hpPoints,
      saveData.spiritPoints,
      saveData.equippedWeapon,
      saveData.equippedArmor,
    ],
  );

  const expNeeded = getExpForNextLevel(saveData.level);
  const expPct = Math.max(0, Math.min(100, (saveData.exp / expNeeded) * 100));
  const qiSpec = QI_WIDTH_SPECS[derived.qiWidthLevel];
  const nextStageId =
    pendingAscendFrom !== null ? Math.min(9, pendingAscendFrom + 1) : selectedStage;
  const nextStage = STAGES.find((s) => s.id === nextStageId) ?? STAGES[0];
  const ownedWeaponSet = useMemo(
    () => new Set(saveData.ownedWeapons),
    [saveData.ownedWeapons],
  );
  const ownedArmorSet = useMemo(
    () => new Set(saveData.ownedArmors),
    [saveData.ownedArmors],
  );

  const qiColor = useMemo(
    () => getSwordQiColorDef(saveData.swordQiColorId),
    [saveData.swordQiColorId],
  );
  const totalAllocatedPoints = saveData.hpPoints + saveData.spiritPoints;
  const canRespec =
    totalAllocatedPoints > 0 && saveData.spiritStones >= RESPEC_COST;

  const handleStatAdd = (stat: 'hp' | 'spirit', amount: number) => {
    if (saveData.statPoints < amount) return;
    setConfirmRespec(false);
    soundEngine.playPurchase();
    onAllocateStat(stat, amount);
    flashToast(
      stat === 'hp'
        ? `氣血 +${amount}（最大氣血 +${amount * HP_PER_STAT_POINT}，氣血已回滿）`
        : `靈力 +${amount}（劍氣攻擊力 +${amount * ATTACK_PER_STAT_POINT}）`,
    );
  };

  const handleConfirmRespec = () => {
    if (!canRespec) return;
    const refunded = totalAllocatedPoints;
    setConfirmRespec(false);
    soundEngine.playPurchase();
    onRespecStats();
    flashToast(
      `洗髓重修完成：消耗 ${RESPEC_COST} 靈石，返還 ${refunded} 點潛能，秘境妖魔數值已同步重算`,
    );
  };

  return (
    <div className="relative w-full h-full silk-mounting-bg overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Top Antique Header Bar */}
      <header className="shrink-0 bg-[#17120e] border-b border-[#e8bc52]/35 px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-7 h-10 bg-[#A83226] border border-[#f4dfba]/50 flex items-center justify-center shrink-0">
            <span className="writing-vertical text-[11px] font-bold text-[#fbf0d8] tracking-[0.12em]">
              洞府
            </span>
          </div>
          <div>
            <div className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5">
              <h1 className="font-brush text-2xl sm:text-3xl leading-none text-[#f4e5c3] tracking-[0.16em]">
                洞府整備
              </h1>
              <span className="text-[11px] text-[#bfa77c] tracking-[0.12em]">
                靈台已銘刻（進度已自動保存）
              </span>
            </div>
            <div className="text-[11.5px] text-[#cbb68e] tracking-[0.12em] mt-1 tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>修為 Lv.{saveData.level}</span>
              <span className="text-[#f4c856] font-semibold">
                靈石 {saveData.spiritStones}
              </span>
              {saveData.statPoints > 0 && (
                <span className="text-[#ff8f75] font-semibold">
                  待分配潛能 +{saveData.statPoints}
                </span>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenTransfer}
            className="px-3 py-1.5 text-xs text-[#e8d6b0] bg-[#211a14] border border-[#e8bc52]/40 hover:border-[#e8bc52] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span>引魂玉簡</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-2.5 py-1.5 text-xs text-[#e8d6b0] bg-[#211a14] border border-[#e8bc52]/40 hover:border-[#e8bc52] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            aria-label="開啟仙府設定"
          >
            <Settings className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span>設定</span>
          </button>
          {pendingAscendFrom !== null ? (
            <button
              type="button"
              onClick={onContinueAscend}
              className="vermilion-brush-btn px-5 py-2 text-sm font-bold tracking-[0.16em] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <ArrowUp className="w-4 h-4" />
              <span>
                {activeMode === 'bunker' ? '返回秘境選單' : '繼續攀登下一重天'}
              </span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={onReturnMap}
                className="ink-brush-btn px-3.5 py-1.5 text-xs font-semibold tracking-[0.14em] cursor-pointer whitespace-nowrap"
              >
                {activeMode === 'bunker' ? '返回秘境選單' : '返回九天圖'}
              </button>
              <button
                type="button"
                onClick={() => onEnterStage(selectedStage)}
                className="vermilion-brush-btn px-4 py-1.5 text-xs font-bold tracking-[0.14em] cursor-pointer whitespace-nowrap"
              >
                {activeMode === 'bunker'
                  ? `進入第 ${selectedStage} 秘境`
                  : `進入第 ${selectedStage} 關`}
              </button>
            </>
          )}
        </div>
      </header>

      {/* Post-Clear Reward Summary Strip */}
      {pendingAscendFrom !== null && lastClearReward && (
        <div className="shrink-0 bg-[#261c12] border-b border-[#e8bc52]/30 px-4 sm:px-8 py-2 flex flex-wrap items-center justify-center gap-x-6 gap-y-1 text-xs sm:text-[13px] text-[#f2dfb8] tracking-[0.12em] tabular-nums">
          <span className="text-[#e8bc52] font-bold">
            {activeMode === 'bunker'
              ? `秘境伏魔・第 ${lastClearReward.stageId} 關・${lastClearReward.stageName} 破陣成功`
              : `第 ${lastClearReward.stageId} 層・${lastClearReward.stageName} 斬妖成功`}
          </span>
          <span>
            獲得靈石 <strong className="text-[#ffd966]">+{lastClearReward.stonesEarned}</strong>
          </span>
          {(lastClearReward.demolitionBonus ?? 0) > 0 && (
            <span className="px-2 py-0.5 bg-[#A83226] border border-[#f5dfa9]/60 text-[#fff0c4] text-xs font-bold">
              拆城破陣賞 +{lastClearReward.demolitionBonus}（破壞 {Math.round((lastClearReward.demolitionRate ?? 0) * 100)}%）
            </span>
          )}
          {(lastClearReward.fullClearBonus ?? 0) > 0 && (
            <span className="px-2 py-0.5 bg-[#6e4711] border border-[#ffe27a] text-[#fff5c4] text-xs font-bold">
              夷為平地賞 +{lastClearReward.fullClearBonus}
            </span>
          )}
          <span>
            獲得經驗 <strong className="text-[#8be8c2]">+{lastClearReward.expEarned}</strong>
          </span>
          {lastClearReward.levelsGained > 0 && (
            <span className="text-[#ff9c82] font-bold">
              修為突破 +{lastClearReward.levelsGained} 級（潛能 +{lastClearReward.levelsGained * 3}）
            </span>
          )}
          <span className="text-[#cbb58a]">
            下一層：第 {nextStage.id} 層・{nextStage.name}
          </span>
        </div>
      )}

      {/* Main Content Scroll Area */}
      <div className="flex-1 w-full max-w-5xl mx-auto px-4 sm:px-7 py-5 sm:py-6 flex flex-col gap-4">
        {/* Three Antique Square Tabs */}
        <div className="flex items-stretch border-b-2 border-[#e8bc52]/40 gap-1.5">
          {(
            [
              {
                id: 'stats' as const,
                label: '修為屬性',
                badge:
                  saveData.statPoints > 0 ? `+${saveData.statPoints}` : undefined,
              },
              { id: 'equip' as const, label: '人物裝備欄' },
              { id: 'shop' as const, label: '仙坊商店' },
            ]
          ).map((item) => {
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`px-4 sm:px-7 py-2.5 text-sm sm:text-base font-bold tracking-[0.18em] border-t-2 border-x-2 -mb-[2px] transition-colors flex items-center gap-2 cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#e8d9b7] text-[#1E1B18] border-[#e8bc52]'
                    : 'bg-[#1c1611] text-[#c8b288] border-[#e8bc52]/25 hover:text-[#f4e4bf] hover:border-[#e8bc52]/55'
                }`}
              >
                <span>{item.label}</span>
                {item.badge && (
                  <span className="px-1.5 py-0.5 text-[11px] leading-none bg-[#A83226] text-[#fbf0d8] tabular-nums">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Inline Feedback Strip */}
        {toastMsg && (
          <div className="px-4 py-2 bg-[#1c1611] border border-[#e8bc52]/65 text-[#f6e5bc] text-xs sm:text-[13px] tracking-[0.12em]">
            {toastMsg}
          </div>
        )}

        {/* TAB 1: 修為屬性頁 */}
        {tab === 'stats' && (
          <section className="parchment-panel p-5 sm:p-8 grid grid-cols-1 lg:grid-cols-12 gap-7">
            {/* Left: Level, EXP & Allocation */}
            <div className="lg:col-span-7 flex flex-col justify-between gap-6">
              <div>
                <div className="flex items-baseline justify-between gap-4 border-b border-[#4A443D]/30 pb-3">
                  <div>
                    <div className="text-[11px] font-bold tracking-[0.26em] text-[#8a5d1c]">
                      當前境界修為
                    </div>
                    <div className="font-brush text-4xl sm:text-5xl text-[#1E1B18] tracking-[0.1em] mt-1 tabular-nums">
                      Lv.{saveData.level}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] tracking-[0.18em] text-[#5e5140]">
                      剩餘潛能點數
                    </div>
                    <div
                      className={`font-serif-tc font-black text-3xl tabular-nums mt-0.5 ${
                        saveData.statPoints > 0
                          ? 'text-[#A83226]'
                          : 'text-[#4A443D]'
                      }`}
                    >
                      {saveData.statPoints}
                    </div>
                    <div className="text-[11px] text-[#75644d]">
                      每升 1 級獲得 3 點
                    </div>
                  </div>
                </div>

                {/* EXP Bar */}
                <div className="mt-4">
                  <div className="flex items-center justify-between text-xs text-[#3b3226] font-semibold tracking-[0.12em] tabular-nums mb-1.5">
                    <span>修為經驗</span>
                    <span>
                      {saveData.exp} / {expNeeded}
                    </span>
                  </div>
                  <div className="w-full h-3.5 bg-[#231c14] border border-[#6e5732] p-[2px]">
                    <div
                      className="h-full bg-gradient-to-r from-[#8f6722] via-[#d9ad48] to-[#f4d47c] transition-[width] duration-300"
                      style={{ width: `${expPct}%` }}
                    />
                  </div>
                  <div className="text-[11px] text-[#6d5e48] mt-1 tabular-nums">
                    下一級門檻：{expNeeded}（公式 250 + (等級 - 1) × 150）
                  </div>
                </div>
              </div>

              {/* Stat Allocation Controls */}
              <div className="space-y-4">
                <div className="text-xs font-bold tracking-[0.24em] text-[#5c4829] border-b border-[#4A443D]/22 pb-1.5">
                  潛能加點分配
                </div>

                {/* 氣血 */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#f4ead2] border border-[#6e5938]/55">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-[#1E1B18] tracking-[0.14em]">
                        氣血
                      </span>
                      <span className="text-xs text-[#A83226] font-semibold tabular-nums">
                        已投 {saveData.hpPoints} 點（+{saveData.hpPoints * HP_PER_STAT_POINT}）
                      </span>
                    </div>
                    <p className="text-xs text-[#544838] mt-0.5">
                      每點 +{HP_PER_STAT_POINT} 最大氣血並回滿當前氣血
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saveData.statPoints < 1}
                      onClick={() => handleStatAdd('hp', 1)}
                      className="vermilion-brush-btn px-3.5 py-2 text-xs font-bold flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>1</span>
                    </button>
                    {saveData.statPoints >= 3 && (
                      <button
                        type="button"
                        onClick={() => handleStatAdd('hp', 3)}
                        className="ink-brush-btn px-3 py-2 text-xs font-bold cursor-pointer"
                      >
                        +3
                      </button>
                    )}
                  </div>
                </div>

                {/* 靈力 */}
                <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 bg-[#f4ead2] border border-[#6e5938]/55">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-base text-[#1E1B18] tracking-[0.14em]">
                        靈力
                      </span>
                      <span className="text-xs text-[#1f6a73] font-semibold tabular-nums">
                        已投 {saveData.spiritPoints} 點（+{saveData.spiritPoints * ATTACK_PER_STAT_POINT}）
                      </span>
                    </div>
                    <p className="text-xs text-[#544838] mt-0.5">
                      每點 +{ATTACK_PER_STAT_POINT} 劍氣基礎攻擊力（達 6 / 14 點額外擴寬劍氣）
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={saveData.statPoints < 1}
                      onClick={() => handleStatAdd('spirit', 1)}
                      className="vermilion-brush-btn px-3.5 py-2 text-xs font-bold flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>1</span>
                    </button>
                    {saveData.statPoints >= 3 && (
                      <button
                        type="button"
                        onClick={() => handleStatAdd('spirit', 3)}
                        className="ink-brush-btn px-3 py-2 text-xs font-bold cursor-pointer"
                      >
                        +3
                      </button>
                    )}
                  </div>
                </div>
                {/* 洗髓重修（50 靈石返還所有已分配潛能點） */}
                <div className="p-3 bg-[#e9dcbf] border border-[#8e7445]/60 flex flex-wrap items-center justify-between gap-2.5">
                  <div>
                    <div className="text-xs font-bold tracking-[0.14em] text-[#2a2117] flex items-center gap-2">
                      <RotateCcw className="w-3.5 h-3.5 text-[#8c231c]" />
                      <span>洗髓重修（重置加點）</span>
                      <span className="text-[11px] font-semibold text-[#8a5d1c] tabular-nums">
                        消耗 {RESPEC_COST} 靈石
                      </span>
                    </div>
                    <p className="text-[11px] text-[#5e4e3a] mt-0.5 tabular-nums">
                      {totalAllocatedPoints > 0
                        ? `可返還已投 ${totalAllocatedPoints} 點潛能（氣血 ${saveData.hpPoints} + 靈力 ${saveData.spiritPoints}），並重算秘境動態數值`
                        : '尚未分配任何氣血或靈力潛能點'}
                    </p>
                  </div>

                  {!confirmRespec ? (
                    <button
                      type="button"
                      disabled={!canRespec}
                      onClick={() => setConfirmRespec(true)}
                      className="px-3 py-1.5 text-xs font-bold tracking-[0.12em] bg-[#241d15] text-[#f5e7c6] border border-[#a8823c] hover:bg-[#352a1e] disabled:opacity-35 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
                    >
                      洗髓重修
                    </button>
                  ) : (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={handleConfirmRespec}
                        className="vermilion-brush-btn px-3 py-1.5 text-xs font-bold tracking-[0.1em] cursor-pointer whitespace-nowrap"
                      >
                        確認花 {RESPEC_COST} 石
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmRespec(false)}
                        className="px-2.5 py-1.5 text-xs font-semibold bg-[#f4ead2] text-[#3a2f22] border border-[#8e7445] hover:bg-[#ead9b6] cursor-pointer whitespace-nowrap"
                      >
                        取消
                      </button>
                    </div>
                  )}
                </div>
              </div>
            </div>

            {/* Right: Full Derived Stat Ledger */}
            <div className="lg:col-span-5 lg:border-l lg:border-[#4A443D]/25 lg:pl-7 flex flex-col justify-between gap-5">
              <div>
                <div className="text-xs font-bold tracking-[0.24em] text-[#5c4829] border-b border-[#4A443D]/25 pb-2">
                  實戰總覽
                </div>
                <dl className="mt-3 divide-y divide-[#4A443D]/18 text-sm">
                  <div className="py-2.5 flex items-baseline justify-between gap-2">
                    <dt className="text-[#4f4436]">當前 / 最大氣血</dt>
                    <dd className="font-bold text-[#A83226] tabular-nums">
                      {derived.maxHp} / {derived.maxHp}
                    </dd>
                  </div>
                  <div className="py-1.5 text-[11.5px] text-[#6d5e48] tabular-nums flex justify-between">
                    <span>基礎 {BASE_PLAYER_HP} + 潛能 {saveData.hpPoints * HP_PER_STAT_POINT} + 裝甲 {derived.armor.hpBonus}</span>
                  </div>

                  <div className="py-2.5 flex items-baseline justify-between gap-2">
                    <dt className="text-[#4f4436]">劍氣攻擊力</dt>
                    <dd className="font-bold text-[#1E1B18] tabular-nums">
                      {derived.attack}
                    </dd>
                  </div>
                  <div className="py-1.5 text-[11.5px] text-[#6d5e48] tabular-nums flex justify-between">
                    <span>基礎 {BASE_PLAYER_ATTACK} + 潛能 {saveData.spiritPoints * ATTACK_PER_STAT_POINT} + 飛劍 {derived.weapon.attackBonus}</span>
                  </div>

                  <div className="py-2.5 flex items-baseline justify-between gap-2">
                    <dt className="text-[#4f4436]">受擊減傷</dt>
                    <dd className="font-bold text-[#2b5748] tabular-nums">
                      {Math.round(derived.damageReduction * 100)}%
                    </dd>
                  </div>

                  <div className="py-2.5 flex items-baseline justify-between gap-2">
                    <dt className="text-[#4f4436]">劍氣寬度階級</dt>
                    <dd className="font-bold text-[#1f6a73] tabular-nums">
                      {qiSpec.label}
                    </dd>
                  </div>
                  <div className="py-2">
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((lv) => (
                        <div
                          key={lv}
                          className={`h-2 flex-1 border border-[#4A443D]/45 ${
                            lv <= derived.qiWidthLevel
                              ? 'bg-[#2faeb8]'
                              : 'bg-[#d8c7a3]'
                          }`}
                        />
                      ))}
                    </div>
                    <div className="text-[11px] text-[#6d5e48] mt-1">
                      {qiSpec.canSweepMultiple
                        ? '已開啟寬刃橫掃：單發可同時斬擊並排妖魔'
                        : 'Lv.3 以上劍氣可橫掃並排妖魔'}
                    </div>
                  </div>
                </dl>
              </div>

              <div className="pt-3 border-t border-[#4A443D]/25 text-xs text-[#594b38] flex items-center justify-between tabular-nums">
                <span>佩劍：{derived.weapon.name}</span>
                <span>道袍：{derived.armor.name}</span>
              </div>
            </div>
          </section>
        )}

        {/* TAB 2: 人物裝備欄頁 */}
        {tab === 'equip' && (
          <section className="parchment-panel p-5 sm:p-7 grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left: Real-time 3D rotatable preview */}
            <div className="lg:col-span-5 flex flex-col">
              <HeroPreview3D
                weapon={derived.weapon}
                armor={derived.armor}
                qiColor={qiColor}
              />
            </div>

            {/* Right: Weapon Slot, Armor Slot, Potion Pouch */}
            <div className="lg:col-span-7 flex flex-col gap-5">
              {/* 飛劍槽 */}
              <div>
                <div className="flex items-center justify-between border-b border-[#4A443D]/28 pb-1.5 mb-2.5">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-[#1E1B18] tracking-[0.16em]">
                    <Sword className="w-4 h-4 text-[#8a5d1c]" />
                    飛劍槽
                  </span>
                  <span className="text-xs text-[#5e503d] tabular-nums">
                    已持有 {saveData.ownedWeapons.length} / {WEAPONS.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {WEAPONS.filter((w) => ownedWeaponSet.has(w.id)).map((w) => {
                    const equipped = saveData.equippedWeapon === w.id;
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => {
                          if (!equipped) {
                            onEquipWeapon(w.id);
                            soundEngine.playSwordSlash();
                            flashToast(`已佩掛飛劍：${w.name}`);
                          }
                        }}
                        className={`text-left p-3 border-2 transition-colors cursor-pointer ${
                          equipped
                            ? 'bg-[#211a13] text-[#f6e8c8] border-[#e8bc52]'
                            : 'bg-[#f4ead2] text-[#1E1B18] border-[#6e5938]/50 hover:border-[#A83226]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-bold text-sm tracking-[0.1em]">
                            <span
                              className="w-3 h-3 inline-block border border-black/35 shrink-0"
                              style={{ backgroundColor: w.swatchHex }}
                            />
                            {w.name}
                          </span>
                          <span
                            className={`text-[11px] font-bold tracking-wider ${
                              equipped ? 'text-[#f4c856]' : 'text-[#8a5d1c]'
                            }`}
                          >
                            {equipped ? '已穿戴' : '切換'}
                          </span>
                        </div>
                        <div
                          className={`text-[11.5px] mt-1 tabular-nums ${
                            equipped ? 'text-[#d8c59e]' : 'text-[#5b4d3b]'
                          }`}
                        >
                          攻擊 +{w.attackBonus}｜劍氣寬度 Lv.{w.qiWidthLevel}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 道袍護甲槽 */}
              <div>
                <div className="flex items-center justify-between border-b border-[#4A443D]/28 pb-1.5 mb-2.5">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-[#1E1B18] tracking-[0.16em]">
                    <Shield className="w-4 h-4 text-[#8a5d1c]" />
                    道袍護甲槽
                  </span>
                  <span className="text-xs text-[#5e503d] tabular-nums">
                    已持有 {saveData.ownedArmors.length} / {ARMORS.length}
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {ARMORS.filter((a) => ownedArmorSet.has(a.id)).map((a) => {
                    const equipped = saveData.equippedArmor === a.id;
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => {
                          if (!equipped) {
                            onEquipArmor(a.id);
                            soundEngine.playPurchase();
                            flashToast(`已換穿道袍：${a.name}`);
                          }
                        }}
                        className={`text-left p-3 border-2 transition-colors cursor-pointer ${
                          equipped
                            ? 'bg-[#211a13] text-[#f6e8c8] border-[#e8bc52]'
                            : 'bg-[#f4ead2] text-[#1E1B18] border-[#6e5938]/50 hover:border-[#A83226]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-2 font-bold text-sm tracking-[0.1em]">
                            <span
                              className="w-3 h-3 inline-block border border-black/35 shrink-0"
                              style={{ backgroundColor: a.swatchHex }}
                            />
                            {a.name}
                          </span>
                          <span
                            className={`text-[11px] font-bold tracking-wider ${
                              equipped ? 'text-[#f4c856]' : 'text-[#8a5d1c]'
                            }`}
                          >
                            {equipped ? '已穿戴' : '切換'}
                          </span>
                        </div>
                        <div
                          className={`text-[11.5px] mt-1 tabular-nums ${
                            equipped ? 'text-[#d8c59e]' : 'text-[#5b4d3b]'
                          }`}
                        >
                          氣血 +{a.hpBonus}｜減傷 {Math.round(a.damageReduction * 100)}%
                          {a.backHalo === 'taiji'
                            ? '｜太極光輪'
                            : a.backHalo === 'gold'
                              ? '｜金色靈輪'
                              : a.hasShoulders
                                ? '｜玄鐵護肩'
                                : ''}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 隨身丹藥袋 */}
              <div>
                <div className="flex items-center justify-between border-b border-[#4A443D]/28 pb-1.5 mb-2.5">
                  <span className="flex items-center gap-1.5 text-sm font-bold text-[#1E1B18] tracking-[0.16em]">
                    <Sparkles className="w-4 h-4 text-[#8a5d1c]" />
                    隨身丹藥袋
                  </span>
                  <span className="text-[11px] text-[#6d5e48]">
                    點擊回血丹可設為 Q / 1 優先服用
                  </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                  {POTIONS.map((p) => {
                    const count = saveData.potions[p.id];
                    const isPrimaryHeal =
                      p.kind === 'heal' && saveData.selectedHealPotion === p.id;
                    return (
                      <div
                        key={p.id}
                        onClick={() => {
                          if (p.kind === 'heal') {
                            onSelectHealPotion(p.id as HealPotionId);
                            flashToast(`已設「${p.name}」為 Q / 1 優先回血丹`);
                          }
                        }}
                        className={`p-3 border transition-colors ${
                          p.kind === 'heal' ? 'cursor-pointer' : ''
                        } ${
                          isPrimaryHeal
                            ? 'bg-[#211a13] text-[#f6e8c8] border-[#e8bc52]'
                            : 'bg-[#f4ead2] text-[#1E1B18] border-[#6e5938]/50'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span className="font-bold text-[13px]">{p.name}</span>
                          <span
                            className={`text-sm font-black tabular-nums ${
                              count > 0
                                ? isPrimaryHeal
                                  ? 'text-[#f4c856]'
                                  : 'text-[#A83226]'
                                : 'opacity-45'
                            }`}
                          >
                            ×{count}
                          </span>
                        </div>
                        <div
                          className={`text-[11px] mt-1 flex items-center justify-between ${
                            isPrimaryHeal ? 'text-[#d8c59e]' : 'text-[#5b4d3b]'
                          }`}
                        >
                          <span>快捷 {p.hotkeyLabel}</span>
                          {isPrimaryHeal && (
                            <span className="text-[#8be8c2] font-semibold">優先</span>
                          )}
                        </div>
                      </div>
                    );
                  })}

                  <div className="p-3 border bg-[#f4ead2] text-[#1E1B18] border-[#8c231c]/45">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-bold text-[13px] text-[#8c231c]">
                        五雷轟頂符
                      </span>
                      <span
                        className={`text-sm font-black tabular-nums ${
                          saveData.thunderTalismans > 0
                            ? 'text-[#8c231c]'
                            : 'opacity-45'
                        }`}
                      >
                        ×{saveData.thunderTalismans} / {BUNKER_THUNDER_MAX}
                      </span>
                    </div>
                    <div className="text-[11px] mt-1 flex items-center justify-between text-[#5b4d3b]">
                      <span>右鍵 / F / 3</span>
                      <span className="text-[#8a5d1c] font-semibold">秘境清場</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: 仙坊商店頁 */}
        {tab === 'shop' && (
          <section className="parchment-panel p-5 sm:p-7 flex flex-col gap-5">
            {/* Top Balance + Sub-Tabs */}
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#4A443D]/28 pb-3.5">
              <div className="flex items-center gap-1.5">
                {(
                  [
                    { id: 'weapon' as const, label: '武器類' },
                    { id: 'armor' as const, label: '裝甲類' },
                    { id: 'potion' as const, label: '丹藥符籙' },
                  ]
                ).map((sub) => (
                  <button
                    key={sub.id}
                    type="button"
                    onClick={() => setShopSubTab(sub.id)}
                    className={`px-4 py-1.5 text-xs sm:text-sm font-bold tracking-[0.16em] border transition-colors cursor-pointer ${
                      shopSubTab === sub.id
                        ? 'bg-[#211a13] text-[#f5d57a] border-[#211a13]'
                        : 'bg-[#f4ead2] text-[#3a3126] border-[#6e5938]/55 hover:border-[#A83226]'
                    }`}
                  >
                    {sub.label}
                  </button>
                ))}
              </div>

              <div className="px-4 py-1.5 bg-[#211a13] border border-[#e8bc52]/65 text-sm text-[#f4e5c3] tracking-[0.14em] tabular-nums">
                持有靈石：<strong className="text-[#ffd966] text-base">{saveData.spiritStones}</strong>
              </div>
            </div>

            {/* 武器類 */}
            {shopSubTab === 'weapon' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {WEAPONS.map((w) => {
                  const owned = ownedWeaponSet.has(w.id);
                  const equipped = saveData.equippedWeapon === w.id;
                  const canAfford = saveData.spiritStones >= w.cost;
                  return (
                    <div
                      key={w.id}
                      className={`p-4 border-2 flex flex-col justify-between gap-3 ${
                        equipped
                          ? 'bg-[#efe1c0] border-[#A83226]'
                          : 'bg-[#f6ecd6] border-[#6e5938]/55'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-4 h-4 border border-[#1e1812]/55 shrink-0"
                              style={{
                                background: w.isTaiji
                                  ? `linear-gradient(135deg, ${w.swatchHex} 50%, ${w.accentHex} 50%)`
                                  : w.swatchHex,
                              }}
                            />
                            <h3 className="font-bold text-lg text-[#1E1B18] tracking-[0.12em]">
                              {w.name}
                            </h3>
                          </div>
                          <span className="text-xs font-bold text-[#8a5d1c] tabular-nums whitespace-nowrap">
                            {w.cost === 0 ? '初始擁有' : `${w.cost} 靈石`}
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs font-semibold text-[#A83226] tabular-nums tracking-[0.08em]">
                          攻擊 +{w.attackBonus}　｜　劍氣寬度 Lv.{w.qiWidthLevel}
                        </div>
                        <p className="mt-2 text-xs text-[#4f4436] leading-relaxed">
                          {w.description}
                        </p>
                      </div>

                      <div className="flex justify-end">
                        {equipped ? (
                          <span className="px-4 py-1.5 text-xs font-bold bg-[#211a13] text-[#f4c856] tracking-[0.16em]">
                            已穿戴
                          </span>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => {
                              onEquipWeapon(w.id);
                              soundEngine.playSwordSlash();
                              flashToast(`已切換佩劍：${w.name}`);
                            }}
                            className="ink-brush-btn px-4 py-1.5 text-xs font-bold tracking-[0.14em] cursor-pointer"
                          >
                            穿戴此劍
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => {
                              onBuyWeapon(w.id);
                              soundEngine.playPurchase();
                              flashToast(`購得並佩掛「${getWeaponDef(w.id).name}」！`);
                            }}
                            className="vermilion-brush-btn px-4 py-1.5 text-xs font-bold tracking-[0.14em] disabled:opacity-38 cursor-pointer"
                          >
                            {canAfford ? `購買（${w.cost} 靈石）` : '靈石不足'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 裝甲類 */}
            {shopSubTab === 'armor' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {ARMORS.map((a) => {
                  const owned = ownedArmorSet.has(a.id);
                  const equipped = saveData.equippedArmor === a.id;
                  const canAfford = saveData.spiritStones >= a.cost;
                  return (
                    <div
                      key={a.id}
                      className={`p-4 border-2 flex flex-col justify-between gap-3 ${
                        equipped
                          ? 'bg-[#efe1c0] border-[#A83226]'
                          : 'bg-[#f6ecd6] border-[#6e5938]/55'
                      }`}
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2.5">
                            <span
                              className="w-4 h-4 border border-[#1e1812]/55 shrink-0"
                              style={{
                                background:
                                  a.backHalo === 'taiji'
                                    ? `linear-gradient(135deg, ${a.accentHex} 50%, ${a.swatchHex} 50%)`
                                    : a.swatchHex,
                              }}
                            />
                            <h3 className="font-bold text-lg text-[#1E1B18] tracking-[0.12em]">
                              {a.name}
                            </h3>
                          </div>
                          <span className="text-xs font-bold text-[#8a5d1c] tabular-nums whitespace-nowrap">
                            {a.cost === 0 ? '初始擁有' : `${a.cost} 靈石`}
                          </span>
                        </div>
                        <div className="mt-1.5 text-xs font-semibold text-[#1f6a52] tabular-nums tracking-[0.08em]">
                          氣血 +{a.hpBonus}　｜　受擊減傷 {Math.round(a.damageReduction * 100)}%
                        </div>
                        <p className="mt-2 text-xs text-[#4f4436] leading-relaxed">
                          {a.description}
                        </p>
                      </div>

                      <div className="flex justify-end">
                        {equipped ? (
                          <span className="px-4 py-1.5 text-xs font-bold bg-[#211a13] text-[#f4c856] tracking-[0.16em]">
                            已穿戴
                          </span>
                        ) : owned ? (
                          <button
                            type="button"
                            onClick={() => {
                              onEquipArmor(a.id);
                              soundEngine.playPurchase();
                              flashToast(`已換穿道袍：${a.name}`);
                            }}
                            className="ink-brush-btn px-4 py-1.5 text-xs font-bold tracking-[0.14em] cursor-pointer"
                          >
                            穿戴此甲
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={!canAfford}
                            onClick={() => {
                              onBuyArmor(a.id);
                              soundEngine.playPurchase();
                              flashToast(`購得並換穿「${getArmorDef(a.id).name}」！`);
                            }}
                            className="vermilion-brush-btn px-4 py-1.5 text-xs font-bold tracking-[0.14em] disabled:opacity-38 cursor-pointer"
                          >
                            {canAfford ? `購買（${a.cost} 靈石）` : '靈石不足'}
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* 丹藥與符籙 */}
            {shopSubTab === 'potion' && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {POTIONS.map((p) => {
                  const count = saveData.potions[p.id];
                  const canAfford1 = saveData.spiritStones >= p.cost;
                  const canAfford5 = saveData.spiritStones >= p.cost * 5;
                  return (
                    <div
                      key={p.id}
                      className="p-4 bg-[#f6ecd6] border-2 border-[#6e5938]/55 flex flex-col justify-between gap-3"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 border border-[#1e1812]/55 shrink-0"
                              style={{ backgroundColor: p.swatchHex }}
                            />
                            <h3 className="font-bold text-base text-[#1E1B18] tracking-[0.1em]">
                              {p.name}
                            </h3>
                          </div>
                          <span className="text-xs font-bold text-[#8a5d1c] tabular-nums whitespace-nowrap">
                            {p.cost} 靈石
                          </span>
                        </div>
                        <div className="mt-1.5 text-[11.5px] font-semibold text-[#5a4526] flex items-center justify-between tabular-nums">
                          <span>快捷鍵：{p.hotkeyLabel}</span>
                          <span>已持有 ×{count}</span>
                        </div>
                        <p className="mt-2 text-xs text-[#4f4436] leading-relaxed">
                          {p.description}
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={!canAfford1}
                          onClick={() => {
                            onBuyPotion(p.id, 1);
                            soundEngine.playPurchase();
                            flashToast(`購得 ${p.name} ×1`);
                          }}
                          className="vermilion-brush-btn px-3.5 py-1.5 text-xs font-bold tracking-[0.12em] disabled:opacity-38 cursor-pointer"
                        >
                          買 ×1
                        </button>
                        <button
                          type="button"
                          disabled={!canAfford5}
                          onClick={() => {
                            onBuyPotion(p.id, 5);
                            soundEngine.playPurchase();
                            flashToast(`購得 ${p.name} ×5`);
                          }}
                          className="ink-brush-btn px-3 py-1.5 text-xs font-bold tabular-nums disabled:opacity-35 cursor-pointer"
                        >
                          ×5
                        </button>
                      </div>
                    </div>
                  );
                })}

                {/* 秘境符籙：五雷轟頂符（200 靈石／張，全局持久化上限 5 張） */}
                {(() => {
                  const held = saveData.thunderTalismans;
                  const isMax = held >= BUNKER_THUNDER_MAX;
                  const canAfford = saveData.spiritStones >= BUNKER_THUNDER_SHOP_COST;
                  return (
                    <div className="p-4 bg-[#f3e4c5] border-2 border-[#8c231c]/65 flex flex-col justify-between gap-3">
                      <div>
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span
                              className="w-3.5 h-3.5 border border-[#1e1812]/55 shrink-0"
                              style={{ backgroundColor: '#d99b1e' }}
                            />
                            <h3 className="font-bold text-base text-[#8c231c] tracking-[0.1em]">
                              五雷轟頂符
                            </h3>
                          </div>
                          <span className="text-xs font-bold text-[#8c231c] tabular-nums whitespace-nowrap">
                            {BUNKER_THUNDER_SHOP_COST} 靈石 / 張
                          </span>
                        </div>
                        <div className="mt-1.5 text-[11.5px] font-semibold text-[#5a4526] flex items-center justify-between tabular-nums">
                          <span>秘境快捷：右鍵 / F / 3</span>
                          <span className={isMax ? 'text-[#8c231c] font-bold' : ''}>
                            已持有 ×{held} / {BUNKER_THUNDER_MAX}
                            {isMax ? '（已滿）' : ''}
                          </span>
                        </div>
                        <p className="mt-2 text-xs text-[#4f4436] leading-relaxed">
                          引動九霄神雷：100% 消除全場敵方妖氣彈，固定削減小怪 45% 最大氣血（第 9 關魔王 10%），並震損全場未毀景物 1 次耐久。跨關持久化保存，過關不自動補滿。
                        </p>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          disabled={isMax || !canAfford}
                          onClick={() => {
                            onBuyThunderTalisman();
                            soundEngine.playPurchase();
                            flashToast('購得 五雷轟頂符 ×1');
                          }}
                          className="vermilion-brush-btn px-4 py-1.5 text-xs font-bold tracking-[0.12em] disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                        >
                          {isMax
                            ? '已達上限'
                            : canAfford
                              ? `買 ×1（${BUNKER_THUNDER_SHOP_COST} 靈石）`
                              : '靈石不足'}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </div>
            )}
          </section>
        )}
      </div>

      {/* Bottom Sticky Ascend Bar (mobile/tablet convenience when pending ascend) */}
      {pendingAscendFrom !== null && (
        <div className="shrink-0 bg-[#17120e] border-t border-[#e8bc52]/30 px-4 py-3 flex items-center justify-center">
          <button
            type="button"
            onClick={onContinueAscend}
            className="vermilion-brush-btn px-9 py-2.5 flex items-center gap-3 cursor-pointer whitespace-nowrap"
          >
            <span className="font-brush text-2xl leading-none tracking-[0.18em]">
              {activeMode === 'bunker' ? '返回秘境選單' : '繼續攀登下一重天'}
            </span>
            <span className="h-4 w-px bg-[#f4d48a]/45" aria-hidden="true" />
            <span className="text-xs font-semibold tracking-[0.14em] text-[#fdecc8]">
              {activeMode === 'bunker'
                ? `已解鎖第 ${nextStage.id} 秘境 · ${nextStage.name}`
                : `第 ${nextStage.id} 層 · ${nextStage.name}`}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
