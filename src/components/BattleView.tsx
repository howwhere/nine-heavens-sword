import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import type { GameMode, GameState, StageConfig } from '../data/stages';
import {
  computeBackdropCropScale,
  getBunkerBackdropConfig,
  getBunkerBackdropUrl,
} from '../data/bunkerBackdrops';
import {
  BUNKER_COVER_COUNT,
  BUNKER_COVER_DEFAULT_HITS,
  BUNKER_TOTAL_ENEMIES,
  BUNKER_TOTAL_WAVES,
  FURY_BUFF_DURATION,
  getBunkerBossHp,
  getBunkerCoverHp,
  getBunkerEnemyAttack,
  getBunkerEnemyHp,
  getStageBossHp,
  type BunkerCoverMode,
  type HealPotionId,
  type PotionId,
} from '../data/rpg';
import {
  BattleEngine,
  type BattleEngineCallbacks,
  type BattleHudSnapshot,
  type BattlePlayerLoadout,
  type CrosshairTelemetry,
  type FloatingDamageEvent,
  type StageClearResult,
} from '../game/battleEngine';
import {
  BunkerBattleEngine,
  type BunkerHudMeta,
} from '../game/bunkerBattleEngine';

type ActiveEngineInstance = BattleEngine | BunkerBattleEngine;

export interface LevelUpNotice {
  level: number;
  levelsGained: number;
  key: number;
}

interface BattleViewProps {
  mode?: GameMode;
  stage: StageConfig;
  battleKey: number;
  gameState: GameState;
  loadout: BattlePlayerLoadout;
  hpPoints?: number;
  spiritPoints?: number;
  bunkerCoverMode?: BunkerCoverMode;
  bunkerCoverHits?: number;
  playerLevel: number;
  levelUpNotice: LevelUpNotice | null;
  isMuted: boolean;
  onToggleMute: () => void;
  onReturnMap: () => void;
  onReturnBunkerMenu?: () => void;
  onOpenHub: () => void;
  onStageClear: (result: StageClearResult) => void;
  onGameOver: (killed: number, total: number) => void;
  onExpGain: (amount: number) => void;
  onPotionConsumed: (potionId: PotionId) => void;
  onRetryStage: () => void;
  onRestartAll: () => void;
  totalSlainAllStages: number;
}

interface ActiveFloatingText extends FloatingDamageEvent {
  bornAt: number;
  lifeMs: number;
}

const FLOAT_LIFE_MS = 650;

export const BattleView: React.FC<BattleViewProps> = ({
  mode = 'tower',
  stage,
  battleKey,
  gameState,
  loadout,
  hpPoints = 0,
  spiritPoints = 0,
  bunkerCoverMode = 'hits',
  bunkerCoverHits = BUNKER_COVER_DEFAULT_HITS,
  playerLevel,
  levelUpNotice,
  isMuted,
  onToggleMute,
  onReturnMap,
  onReturnBunkerMenu,
  onOpenHub,
  onStageClear,
  onGameOver,
  onExpGain,
  onPotionConsumed,
  onRetryStage,
  onRestartAll,
  totalSlainAllStages,
}) => {
  const isBunker = mode === 'bunker';
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const heroHpBarRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<ActiveEngineInstance | null>(null);
  const floatingTextsRef = useRef<ActiveFloatingText[]>([]);

  const callbacksRef = useRef({
    onStageClear,
    onGameOver,
    onExpGain,
    onPotionConsumed,
  });
  callbacksRef.current = {
    onStageClear,
    onGameOver,
    onExpGain,
    onPotionConsumed,
  };

  const loadoutRef = useRef(loadout);
  loadoutRef.current = loadout;
  const statPtsRef = useRef({
    hpPoints,
    spiritPoints,
    bunkerCoverMode,
    bunkerCoverHits,
  });
  statPtsRef.current = {
    hpPoints,
    spiritPoints,
    bunkerCoverMode,
    bunkerCoverHits,
  };

  const initialTotal = isBunker ? BUNKER_TOTAL_ENEMIES : stage.totalEnemies;
  const initialBossMaxHp = isBunker
    ? getBunkerBossHp(spiritPoints)
    : getStageBossHp(stage.id);

  const [hud, setHud] = useState<BattleHudSnapshot>({
    hp: loadout.maxHp,
    maxHp: loadout.maxHp,
    remaining: initialTotal,
    killed: 0,
    breached: 0,
    total: initialTotal,
    bossActive: false,
    bossName: stage.bossName ?? '九天魔尊',
    bossHp: initialBossMaxHp,
    bossMaxHp: initialBossMaxHp,
    furyTimer: 0,
    furyDuration: FURY_BUFF_DURATION,
    stonesEarned: 0,
    expEarned: 0,
    potions: { ...loadout.potions },
    selectedHealPotion: loadout.selectedHealPotion,
    qiWidthLevel: loadout.qiWidthLevel,
    effectiveAttack: loadout.attack,
  });

  const [bunkerMeta, setBunkerMeta] = useState<BunkerHudMeta | null>(() =>
    isBunker
      ? {
          waveCurrent: 1,
          waveTotal: BUNKER_TOTAL_WAVES,
          nextWaveSec: 5,
          coversAlive: BUNKER_COVER_COUNT,
          coversTotal: BUNKER_COVER_COUNT,
          enemyHp: getBunkerEnemyHp(stage.id, spiritPoints),
          enemyAtk: getBunkerEnemyAttack(hpPoints),
          coverHp:
            bunkerCoverMode === 'hits'
              ? bunkerCoverHits
              : getBunkerCoverHp(stage.id, spiritPoints),
          coverMode: bunkerCoverMode,
          coverHits: bunkerCoverHits,
        }
      : null,
  );

  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [bossBannerName, setBossBannerName] = useState<string | null>(null);
  const [contextLost, setContextLost] = useState(false);

  // Latest crosshair state updated directly from Three.js frame loop
  const crosshairRef = useRef<CrosshairTelemetry & { angle: number; scale: number }>({
    x: 0,
    y: 0,
    locked: false,
    lockedScreenX: 0,
    lockedScreenY: 0,
    fireKick: 0,
    heroScreenX: 0,
    heroScreenY: 0,
    heroHpOpacity: 0.35,
    angle: 0,
    scale: 1,
  });

  // Draw floating ink damage numbers + precision 10px micro Bagua crosshair on 2D HUD canvas
  const drawHudCanvas = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: CrosshairTelemetry & { angle: number; scale: number },
    isPlaying: boolean,
  ) => {
    ctx.clearRect(0, 0, w, h);

    // 1. Floating damage / heal / fury ink text (0.65s upward float + subtle bounce + fade)
    const now = performance.now();
    const list = floatingTextsRef.current;
    for (let i = list.length - 1; i >= 0; i--) {
      const ft = list[i];
      const elapsed = now - ft.bornAt;
      if (elapsed >= ft.lifeMs) {
        list.splice(i, 1);
        continue;
      }
      const p = elapsed / ft.lifeMs; // 0..1
      // Pop-bounce scale peaking early at p ~ 0.16
      const bounce =
        p < 0.18
          ? 0.78 + (p / 0.18) * 0.44
          : 1.22 - Math.min(0.24, ((p - 0.18) / 0.82) * 0.24);
      const liftY = -(1 - Math.pow(1 - p, 2.2)) * (ft.kind === 'fury' ? 54 : 44);
      const alpha = p < 0.62 ? 1 : Math.max(0, 1 - (p - 0.62) / 0.38);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.screenX, ft.screenY + liftY);
      ctx.scale(bounce, bounce);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      let fontSize = 19;
      let fill = '#e62419';
      let stroke = '#160d0a';
      let lineWidth = 4;

      if (ft.kind === 'crit') {
        fontSize = 23;
        fill = '#ff4422';
        stroke = '#1a0c06';
        lineWidth = 4.6;
      } else if (ft.kind === 'heal') {
        fontSize = 19;
        fill = '#39d197';
        stroke = '#0d2219';
        lineWidth = 4;
      } else if (ft.kind === 'playerDmg') {
        fontSize = 18;
        fill = '#ff382b';
        stroke = '#140908';
        lineWidth = 4;
      } else if (ft.kind === 'fury') {
        fontSize = 21;
        fill = '#ffe07a';
        stroke = '#2b1906';
        lineWidth = 4.5;
      }

      ctx.font = `900 ${fontSize}px "Noto Serif TC", "Songti TC", "PMingLiU", serif`;
      ctx.lineJoin = 'round';
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lineWidth;
      ctx.strokeText(ft.text, 0, 0);
      ctx.fillStyle = fill;
      ctx.fillText(ft.text, 0, 0);
      ctx.restore();
    }

    if (!isPlaying) return;

    // 2. Precision 20px Bagua crosshair (enlarged 2x per user request)
    const targetScale = t.locked ? 0.82 : 1.0;
    t.scale += (targetScale - t.scale) * 0.25;
    t.angle += t.locked ? 0.045 : 0.018;

    const kickScale = 1 + t.fireKick * 0.22;
    const sc = t.scale * kickScale * 2;
    const primary = t.locked ? '#e03a2b' : '#f2c95c';
    const core = t.locked ? '#ff4433' : '#fffbe6';

    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(sc, sc);

    if (t.fireKick > 0.12) {
      const pr = 5 + (1 - t.fireKick) * 4;
      ctx.strokeStyle = `rgba(242, 201, 92, ${t.fireKick * 0.65})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    ctx.strokeStyle = 'rgba(20, 16, 12, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.stroke();

    ctx.save();
    ctx.rotate(t.angle);
    ctx.strokeStyle = primary;
    ctx.lineWidth = 1.0;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.stroke();

    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      ctx.beginPath();
      ctx.moveTo(Math.cos(a) * 3.8, Math.sin(a) * 3.8);
      ctx.lineTo(Math.cos(a) * 5.2, Math.sin(a) * 5.2);
      ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(0, 0, 1.15, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  };

  const gameStateRef = useRef(gameState);
  gameStateRef.current = gameState;

  // Mount & cleanly dispose the Three.js BattleEngine once per stage/retry
  useEffect(() => {
    const mount = mountRef.current;
    const hudCanvas = hudCanvasRef.current;
    if (!mount || !hudCanvas) return;

    const snapLoadout = loadoutRef.current;
    const snapStats = statPtsRef.current;
    const totalCount = isBunker ? BUNKER_TOTAL_ENEMIES : stage.totalEnemies;
    const bossMax = isBunker
      ? getBunkerBossHp(snapStats.spiritPoints)
      : getStageBossHp(stage.id);

    floatingTextsRef.current = [];
    setContextLost(false);
    setBossBannerName(null);
    setHud({
      hp: snapLoadout.maxHp,
      maxHp: snapLoadout.maxHp,
      remaining: totalCount,
      killed: 0,
      breached: 0,
      total: totalCount,
      bossActive: false,
      bossName: stage.bossName ?? '九天魔尊',
      bossHp: bossMax,
      bossMaxHp: bossMax,
      furyTimer: 0,
      furyDuration: FURY_BUFF_DURATION,
      stonesEarned: 0,
      expEarned: 0,
      potions: { ...snapLoadout.potions },
      selectedHealPotion: snapLoadout.selectedHealPotion,
      qiWidthLevel: snapLoadout.qiWidthLevel,
      effectiveAttack: snapLoadout.attack,
    });
    if (!isBunker) {
      setBunkerMeta(null);
    }

    const syncHudCanvasSize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      hudCanvas.width = Math.round(w * dpr);
      hudCanvas.height = Math.round(h * dpr);
    };
    syncHudCanvasSize();
    window.addEventListener('resize', syncHudCanvasSize);

    const hudCtx = hudCanvas.getContext('2d');
    crosshairRef.current.x = mount.clientWidth * 0.5;
    crosshairRef.current.y = mount.clientHeight * 0.42;

    const engineCallbacks: BattleEngineCallbacks = {
      onHudUpdate: (snap) => setHud(snap),
      onPlayerDamage: () => setDamageFlashKey((k) => k + 1),
      onBossAppear: (name) => {
        setBossBannerName(name);
        window.setTimeout(() => setBossBannerName(null), 2700);
      },
      onStageClear: (result) => callbacksRef.current.onStageClear(result),
      onGameOver: (killed, total) => callbacksRef.current.onGameOver(killed, total),
      onExpGain: (amount) => callbacksRef.current.onExpGain(amount),
      onPotionConsumed: (pid) => callbacksRef.current.onPotionConsumed(pid),
      onFloatingText: (ev) => {
        const list = floatingTextsRef.current;
        if (list.length >= 48) list.shift();
        list.push({
          ...ev,
          bornAt: performance.now(),
          lifeMs: ev.kind === 'fury' ? 950 : FLOAT_LIFE_MS,
        });
      },
      onContextLost: () => setContextLost(true),
      onCrosshairFrame: (tel) => {
        const cr = crosshairRef.current;
        cr.x = tel.x;
        cr.y = tel.y;
        cr.locked = tel.locked;
        cr.lockedScreenX = tel.lockedScreenX;
        cr.lockedScreenY = tel.lockedScreenY;
        cr.fireKick = tel.fireKick;
        cr.heroScreenX = tel.heroScreenX;
        cr.heroScreenY = tel.heroScreenY;
        cr.heroHpOpacity = tel.heroHpOpacity;

        // Directly position overhead hero HP bar (zero React re-renders per frame)
        const barEl = heroHpBarRef.current;
        if (barEl) {
          const visible = gameStateRef.current === 'BATTLE_SCREEN';
          barEl.style.transform = `translate3d(${tel.heroScreenX.toFixed(1)}px, ${(tel.heroScreenY - 8).toFixed(1)}px, 0) translate(-50%, -100%)`;
          barEl.style.opacity = visible ? String(tel.heroHpOpacity) : '0';
        }

        if (hudCtx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawHudCanvas(
            hudCtx,
            mount.clientWidth,
            mount.clientHeight,
            cr,
            gameStateRef.current === 'BATTLE_SCREEN',
          );
        }
      },
    };

    const engine: ActiveEngineInstance = isBunker
      ? new BunkerBattleEngine(mount, stage, snapLoadout, engineCallbacks, {
          hpPoints: snapStats.hpPoints,
          spiritPoints: snapStats.spiritPoints,
          coverMode: snapStats.bunkerCoverMode,
          coverHits: snapStats.bunkerCoverHits,
          onBunkerMeta: (meta) => setBunkerMeta(meta),
        })
      : new BattleEngine(mount, stage, snapLoadout, engineCallbacks);
    engineRef.current = engine;

    return () => {
      window.removeEventListener('resize', syncHudCanvasSize);
      engine.dispose();
      engineRef.current = null;
    };
  }, [stage, battleKey, isBunker]);

  const isPlaying = gameState === 'BATTLE_SCREEN';
  const bunkerBgCfg = isBunker ? getBunkerBackdropConfig(stage.id) : null;
  const bunkerBgUrl = isBunker ? getBunkerBackdropUrl(stage.id) : '';
  const bunkerBgScale = bunkerBgCfg
    ? computeBackdropCropScale(bunkerBgCfg.crop)
    : 1;
  const darkSky = isBunker
    ? Boolean(bunkerBgCfg?.isDarkTopHud)
    : stage.isDarkSky;
  const textShadowClass = darkSky ? 'hud-text-dark-shadow' : 'hud-text-light-shadow';
  const primaryHudColor = darkSky ? 'text-[#f6ead0]' : 'text-[#1E1B18]';
  const bossPct = Math.max(
    0,
    Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100),
  );
  const heroHpPct = Math.max(
    0,
    Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100),
  );
  const furyPct = Math.max(
    0,
    Math.min(100, (hud.furyTimer / Math.max(1, hud.furyDuration)) * 100),
  );

  const handleTouchStart = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isPlaying || e.touches.length === 0) return;
    const t = e.touches[0];
    engineRef.current?.setTouchAimAndFire(t.clientX, t.clientY, true);
  };
  const handleTouchMove = (e: React.TouchEvent<HTMLDivElement>) => {
    if (!isPlaying || e.touches.length === 0) return;
    const t = e.touches[0];
    engineRef.current?.setTouchAimAndFire(t.clientX, t.clientY, true);
  };
  const handleTouchEnd = () => {
    engineRef.current?.setTouchAimAndFire(
      crosshairRef.current.x,
      crosshairRef.current.y,
      false,
    );
  };

  const triggerHeal = (id: HealPotionId, e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    engineRef.current?.useHealPotion(id);
  };
  const triggerFury = (e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    engineRef.current?.useFuryPotion();
  };

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-[#d5bc8f] ${
        isPlaying ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {/* Per-stage full-bleed hand-painted ink-wash backdrop (秘境伏魔 mode only) */}
      {isBunker && bunkerBgCfg && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#1e1812]"
        >
          <img
            src={bunkerBgUrl}
            alt=""
            draggable={false}
            className="w-full h-full object-cover select-none"
            style={{
              objectPosition: bunkerBgCfg.objectPosition,
              transform: `scale(${bunkerBgScale})`,
              transformOrigin: '50% 50%',
            }}
          />
          {/* Subtle antique scroll edge framing without backdrop-filter */}
          <div
            className="absolute inset-0"
            style={{
              boxShadow: 'inset 0 0 92px rgba(20, 14, 9, 0.34)',
            }}
          />
        </div>
      )}

      {/* Dedicated empty Three.js WebGL mount container */}
      <div
        ref={mountRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="relative z-10 w-full h-full"
      />

      {/* 2D HUD Canvas for Floating Damage Numbers + Precision 10px Micro Bagua Crosshair */}
      <canvas
        id="hud-canvas"
        ref={hudCanvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full z-20"
      />

      {/* HERO OVERHEAD NUMERIC HP BAR (replaces top-left 3 green orbs; 35% idle full -> 100% for 3s on hit/heal) */}
      <div
        ref={heroHpBarRef}
        className="pointer-events-none fixed top-0 left-0 z-20 flex flex-col items-center transition-opacity duration-200 will-change-transform"
        style={{ opacity: 0 }}
        aria-label={`主角氣血 ${hud.hp} / ${hud.maxHp}`}
      >
        <span className="text-[11px] font-bold tracking-[0.06em] tabular-nums text-[#fdf4df] hud-text-dark-shadow leading-none mb-1 whitespace-nowrap">
          {hud.hp} / {hud.maxHp}
        </span>
        <div className="w-[98px] h-[9px] bg-[#050505] border border-[#d8b86a] p-[1px] shadow-[0_2px_6px_rgba(0,0,0,0.65)]">
          <div
            className="h-full bg-[#d6241c] transition-[width] duration-150"
            style={{ width: `${heroHpPct}%` }}
          />
        </div>
      </div>

      {/* Damage Vermilion Edge Vignette Flash */}
      {damageFlashKey > 0 && (
        <div
          key={damageFlashKey}
          aria-hidden="true"
          className="pointer-events-none fixed inset-0 z-20 animate-damage-flash"
          style={{
            boxShadow: 'inset 0 0 120px 38px rgba(184, 38, 28, 0.85)',
          }}
        />
      )}

      {/* TOP HUD LAYER (Zero backdrop-filter over WebGL; top-left green jade orbs removed!) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-30 px-4 sm:px-7 pt-3.5 sm:pt-5 flex items-start justify-between gap-4">
        {/* Top-Left: Quiet Cultivation & Harvest Summary */}
        <div className="flex flex-col items-start gap-0.5 min-w-[96px]">
          <div
            className={`font-serif-tc font-bold text-sm sm:text-base tracking-[0.14em] tabular-nums whitespace-nowrap ${primaryHudColor} ${textShadowClass}`}
          >
            修為 Lv.{playerLevel}
          </div>
          <div
            className={`text-[11.5px] font-semibold tracking-[0.12em] tabular-nums whitespace-nowrap ${
              darkSky ? 'text-[#f2d68a]' : 'text-[#5b3d0d]'
            } ${textShadowClass}`}
          >
            靈石 +{hud.stonesEarned}　·　經驗 +{hud.expEarned}
          </div>
          {hud.furyTimer > 0 && (
            <div className="mt-1 px-2 py-0.5 bg-[#2a170c]/92 border border-[#ffe07a] text-[11px] font-bold tracking-[0.12em] text-[#ffe07a] tabular-nums whitespace-nowrap">
              狂靈暴氣 {hud.furyTimer.toFixed(1)}s（攻 {hud.effectiveAttack}）
            </div>
          )}
        </div>

        {/* Top-Center: Calligraphic Remaining Demons Counter with Brush Underline + Boss HP */}
        <div className="flex flex-col items-center">
          <div
            className={`font-serif-tc font-black text-2xl sm:text-[32px] leading-none tracking-[0.12em] tabular-nums whitespace-nowrap ${primaryHudColor} ${textShadowClass}`}
          >
            剩餘妖魔　{hud.remaining} / {hud.total}
          </div>
          {/* Hand-drawn tapered ink brushstroke underline */}
          <svg
            viewBox="0 0 260 12"
            className="w-44 sm:w-60 h-3 mt-1 opacity-90"
            aria-hidden="true"
          >
            <path
              d="M4 6 Q80 2 180 5 T256 6 Q180 10 85 8.5 T4 6 Z"
              fill={darkSky ? '#e8bc52' : '#1E1B18'}
            />
          </svg>

          {/* Compact Bunker Wave & Cover Status Line */}
          {isBunker && bunkerMeta && (
            <div
              className={`mt-1 text-[11px] sm:text-xs font-bold tracking-[0.14em] tabular-nums whitespace-nowrap ${
                darkSky ? 'text-[#f2dfb8]' : 'text-[#332a20]'
              } ${textShadowClass}`}
            >
              第 {bunkerMeta.waveCurrent} / {bunkerMeta.waveTotal} 波
              {bunkerMeta.nextWaveSec > 0
                ? `（${bunkerMeta.nextWaveSec}s 後增援）`
                : '（全波次進場）'}
              　·　掩體 {bunkerMeta.coversAlive} / {bunkerMeta.coversTotal}
              {bunkerMeta.coverMode === 'hits'
                ? `（每座 ${bunkerMeta.coverHits} 擊）`
                : ''}
            </div>
          )}

          {/* Boss HP Bar (Stage 9「九天魔尊」) */}
          {hud.bossActive && (
            <div className="mt-3 w-[min(72vw,420px)] flex flex-col items-center">
              <div className="w-full flex items-baseline justify-between text-xs sm:text-sm font-bold tracking-[0.18em] text-[#fce7bc] hud-text-dark-shadow mb-1">
                <span className="font-brush text-lg sm:text-xl text-[#ff6f59]">
                  {hud.bossName}
                </span>
                <span className="tabular-nums">
                  {hud.bossHp.toLocaleString()} / {hud.bossMaxHp.toLocaleString()}
                </span>
              </div>
              <div className="w-full h-3.5 bg-[#050505] border border-[#e8bc52]/85 p-[1.5px] shadow-lg">
                <div className="w-full h-full bg-[#050505] overflow-hidden">
                  <div
                    className="h-full bg-[#d6241c] transition-[width] duration-150"
                    style={{ width: `${bossPct}%` }}
                  />
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Top-Right: Stage Name + Vermilion Realm Seal + Quiet Utility Buttons */}
        <div className="flex flex-col items-end gap-2">
          <div className="flex items-center gap-2.5">
            <div className="text-right">
              <div
                className={`font-brush text-xl sm:text-2xl leading-none tracking-[0.12em] whitespace-nowrap ${primaryHudColor} ${textShadowClass}`}
              >
                {stage.name}
              </div>
              <div
                className={`text-[11px] sm:text-xs font-semibold tracking-[0.16em] mt-0.5 whitespace-nowrap ${
                  darkSky ? 'text-[#e8d5ac]' : 'text-[#3c3329]'
                } ${textShadowClass}`}
              >
                {isBunker
                  ? `秘境伏魔 · 第 ${stage.id} 關 · ${stage.realm}`
                  : `第 ${stage.id} 層 · ${stage.realm}`}
              </div>
            </div>
            {/* Authentic tiny vertical vermilion seal stamp */}
            <div className="w-7 h-11 bg-[#A83226] border border-[#f5dfa9]/55 flex items-center justify-center shadow shrink-0">
              <span className="writing-vertical text-[11px] font-bold tracking-[0.14em] text-[#f9ecd0]">
                {isBunker ? '秘境' : stage.realm}
              </span>
            </div>
          </div>

          <div className="pointer-events-auto cursor-auto flex flex-wrap justify-end items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/88 text-[#f2e2be] border border-[#e8bc52]/45 hover:border-[#e8bc52] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label={isMuted ? '開啟音效' : '靜音'}
            >
              {isMuted ? (
                <VolumeX className="w-3.5 h-3.5" />
              ) : (
                <Volume2 className="w-3.5 h-3.5" />
              )}
              <span className="hidden sm:inline">{isMuted ? '靜音' : '音效'}</span>
            </button>
            {isBunker && onReturnBunkerMenu && (
              <button
                type="button"
                onClick={onReturnBunkerMenu}
                className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/88 text-[#f2e2be] border border-[#e8bc52]/45 hover:border-[#e8bc52] transition-colors cursor-pointer whitespace-nowrap"
              >
                秘境選單
              </button>
            )}
            <button
              type="button"
              onClick={onReturnMap}
              className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/88 text-[#f2e2be] border border-[#e8bc52]/45 hover:border-[#e8bc52] transition-colors cursor-pointer whitespace-nowrap"
            >
              {isBunker ? '返回九天登仙' : '返回九天圖'}
            </button>
          </div>
        </div>
      </div>

      {/* Mid-Battle Level-Up Breakthrough Banner */}
      {levelUpNotice && isPlaying && (
        <div
          key={levelUpNotice.key}
          className="pointer-events-none fixed top-24 left-1/2 -translate-x-1/2 z-30 animate-boss-banner"
        >
          <div className="px-6 py-1.5 bg-[#1e150c]/94 border-y-2 border-[#f4c856] text-center shadow-xl whitespace-nowrap">
            <span className="font-brush text-2xl tracking-[0.18em] text-[#ffe07a]">
              修為突破・Lv.{levelUpNotice.level}
            </span>
            <span className="ml-3 text-xs font-bold tracking-[0.14em] text-[#f6e6c2] tabular-nums">
              潛能點 +{levelUpNotice.levelsGained * 3}
            </span>
          </div>
        </div>
      )}

      {/* Dramatic Boss Entrance Banner (Stage 9) */}
      {bossBannerName && isPlaying && (
        <div className="pointer-events-none fixed top-36 left-1/2 -translate-x-1/2 z-30 animate-boss-banner flex flex-col items-center">
          <div className="px-8 py-2.5 bg-[#1b1114]/94 border-y-2 border-[#e8bc52]/80 text-center shadow-2xl">
            <div className="text-[11px] tracking-[0.35em] text-[#e8bc52]">
              九重天魔主降臨
            </div>
            <div className="font-brush text-4xl tracking-[0.22em] text-[#ff5a45] mt-0.5">
              {bossBannerName}
            </div>
          </div>
        </div>
      )}

      {/* Bottom-Left Battle Potion Quick-Slots (Q/1 heal, E/2 fury; clickable/tappable) */}
      {isPlaying && (
        <div className="fixed bottom-24 md:bottom-4 left-3 md:left-5 z-30 flex items-end gap-1.5 sm:gap-2 pointer-events-auto cursor-auto">
          {/* 小還丹 */}
          <button
            type="button"
            onClick={(e) => triggerHeal('small_heal', e)}
            onTouchStart={(e) => triggerHeal('small_heal', e)}
            disabled={hud.potions.small_heal <= 0 || hud.hp >= hud.maxHp}
            className={`relative px-2.5 py-1.5 bg-[#1a1510]/92 border text-left transition-colors min-w-[74px] cursor-pointer disabled:opacity-45 ${
              hud.selectedHealPotion === 'small_heal'
                ? 'border-[#39c08b]'
                : 'border-[#e8bc52]/40 hover:border-[#39c08b]'
            }`}
            title="小還丹：回復 50% 最大氣血（Q / 1）"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] text-[#cbb68e]">
              <span className="font-bold text-[#7ce6ba]">
                {hud.selectedHealPotion === 'small_heal' ? 'Q/1' : '點擊'}
              </span>
              <span className="tabular-nums font-bold text-[#f6e8c8]">
                ×{hud.potions.small_heal}
              </span>
            </div>
            <div className="text-[11.5px] font-bold text-[#f4e5c3] tracking-[0.08em] mt-0.5 whitespace-nowrap">
              小還丹
            </div>
          </button>

          {/* 九轉大還丹 */}
          <button
            type="button"
            onClick={(e) => triggerHeal('great_heal', e)}
            onTouchStart={(e) => triggerHeal('great_heal', e)}
            disabled={hud.potions.great_heal <= 0 || hud.hp >= hud.maxHp}
            className={`relative px-2.5 py-1.5 bg-[#1a1510]/92 border text-left transition-colors min-w-[74px] cursor-pointer disabled:opacity-45 ${
              hud.selectedHealPotion === 'great_heal'
                ? 'border-[#f4c856]'
                : 'border-[#e8bc52]/40 hover:border-[#f4c856]'
            }`}
            title="九轉大還丹：回復 100% 最大氣血（Q / 1）"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] text-[#cbb68e]">
              <span className="font-bold text-[#f4c856]">
                {hud.selectedHealPotion === 'great_heal' ? 'Q/1' : '點擊'}
              </span>
              <span className="tabular-nums font-bold text-[#f6e8c8]">
                ×{hud.potions.great_heal}
              </span>
            </div>
            <div className="text-[11.5px] font-bold text-[#f4e5c3] tracking-[0.06em] mt-0.5 whitespace-nowrap">
              大還丹
            </div>
          </button>

          {/* 狂靈暴氣散 */}
          <button
            type="button"
            onClick={triggerFury}
            onTouchStart={triggerFury}
            disabled={hud.potions.fury_powder <= 0}
            className={`relative px-2.5 py-1.5 bg-[#1a1510]/92 border text-left transition-colors min-w-[82px] cursor-pointer disabled:opacity-45 overflow-hidden ${
              hud.furyTimer > 0
                ? 'border-[#ffe07a]'
                : 'border-[#e8bc52]/40 hover:border-[#ff7357]'
            }`}
            title="狂靈暴氣散：10 秒內靈力翻倍且劍氣暫達 Lv.5 最大寬度（E / 2）"
          >
            <div className="flex items-center justify-between gap-1 text-[10px] text-[#cbb68e]">
              <span className="font-bold text-[#ff8b73]">E/2</span>
              <span className="tabular-nums font-bold text-[#f6e8c8]">
                {hud.furyTimer > 0
                  ? `${hud.furyTimer.toFixed(1)}s`
                  : `×${hud.potions.fury_powder}`}
              </span>
            </div>
            <div className="text-[11.5px] font-bold text-[#f4e5c3] tracking-[0.06em] mt-0.5 whitespace-nowrap">
              暴氣散
            </div>
            {hud.furyTimer > 0 && (
              <div
                className="absolute bottom-0 left-0 h-[2.5px] bg-[#ffe07a]"
                style={{ width: `${furyPct}%` }}
              />
            )}
          </button>
        </div>
      )}

      {/* Subtle Bottom Helper Text (Desktop) & Touch Strafe Controls (Mobile) */}
      {isPlaying && (
        <>
          <div className="pointer-events-none hidden lg:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-20 px-4 py-1 bg-[#1b1612]/74 border border-[#e8bc52]/25 text-[11px] tracking-[0.14em] text-[#e9d9b4] whitespace-nowrap">
            A / D 橫移閃避　·　滑鼠瞄準　·　左鍵 / 空白鍵連發　·　Q/1 回血丹　·　E/2 暴氣散
          </div>

          <div className="md:hidden fixed bottom-5 left-4 right-4 z-30 flex items-center justify-between pointer-events-none">
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                engineRef.current?.setTouchMove('left', true);
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                engineRef.current?.setTouchMove('left', false);
              }}
              onMouseDown={() => engineRef.current?.setTouchMove('left', true)}
              onMouseUp={() => engineRef.current?.setTouchMove('left', false)}
              onMouseLeave={() => engineRef.current?.setTouchMove('left', false)}
              className="pointer-events-auto w-14 h-14 bg-[#1c1712]/85 border border-[#e8bc52]/60 text-[#f4e4bf] flex items-center justify-center active:bg-[#e8bc52]/30"
              aria-label="向左橫移"
            >
              <ChevronLeft className="w-7 h-7" />
            </button>
            <span className="text-[11px] tracking-widest text-[#f4e4bf] bg-[#1c1712]/75 px-3 py-1 border border-[#e8bc52]/30">
              觸控畫面瞄準連發
            </span>
            <button
              type="button"
              onTouchStart={(e) => {
                e.stopPropagation();
                engineRef.current?.setTouchMove('right', true);
              }}
              onTouchEnd={(e) => {
                e.stopPropagation();
                engineRef.current?.setTouchMove('right', false);
              }}
              onMouseDown={() => engineRef.current?.setTouchMove('right', true)}
              onMouseUp={() => engineRef.current?.setTouchMove('right', false)}
              onMouseLeave={() => engineRef.current?.setTouchMove('right', false)}
              className="pointer-events-auto w-14 h-14 bg-[#1c1712]/85 border border-[#e8bc52]/60 text-[#f4e4bf] flex items-center justify-center active:bg-[#e8bc52]/30"
              aria-label="向右橫移"
            >
              <ChevronRight className="w-7 h-7" />
            </button>
          </div>
        </>
      )}

      {/* WEBGL CONTEXT LOST FALLBACK */}
      {contextLost && (
        <div className="fixed inset-0 z-50 bg-[#1c1712]/94 flex items-center justify-center p-6 cursor-auto">
          <div className="parchment-panel max-w-sm w-full p-7 text-center">
            <h2 className="font-brush text-3xl text-[#1E1B18] tracking-widest">
              畫境暫歇
            </h2>
            <p className="text-sm text-[#4A443D] mt-2 leading-relaxed">
              3D 繪圖環境暫時中斷，請重新載入此關卡繼續御劍。
            </p>
            <div className="mt-5 flex justify-center gap-3">
              <button
                type="button"
                onClick={onRetryStage}
                className="vermilion-brush-btn px-6 py-2.5 text-sm font-bold tracking-widest cursor-pointer"
              >
                重新進入
              </button>
              <button
                type="button"
                onClick={onReturnMap}
                className="ink-brush-btn px-5 py-2.5 text-sm tracking-widest cursor-pointer"
              >
                返回地圖
              </button>
            </div>
          </div>
        </div>
      )}

      {/* STAGE_CLEAR OVERLAY — LOCKED 2×2 Vermilion Square Seal 「斬妖成功」 + Spirit Stone & EXP Reward */}
      {gameState === 'STAGE_CLEAR' && (
        <div className="fixed inset-0 z-40 bg-[#16110c]/36 flex flex-col items-center justify-center pointer-events-none px-4">
          <div className="animate-seal-slam relative w-52 h-52 sm:w-60 sm:h-60 bg-[#A83226]/95 border-[6px] border-[#f4dfba]/25 shadow-[0_18px_60px_rgba(68,12,8,0.72)] p-3 flex items-center justify-center">
            <div className="w-full h-full border-[4px] border-[#f7e7c8] grid grid-cols-2 grid-rows-2 items-center justify-items-center p-2">
              <span className="font-brush text-[68px] sm:text-[78px] leading-none text-[#fbf0d9] select-none">
                斬
              </span>
              <span className="font-brush text-[68px] sm:text-[78px] leading-none text-[#fbf0d9] select-none">
                妖
              </span>
              <span className="font-brush text-[68px] sm:text-[78px] leading-none text-[#fbf0d9] select-none">
                成
              </span>
              <span className="font-brush text-[68px] sm:text-[78px] leading-none text-[#fbf0d9] select-none">
                功
              </span>
            </div>
          </div>
          <div className="mt-6 px-6 py-2.5 bg-[#1a140f]/94 border border-[#e8bc52]/70 text-[#f6e5c0] text-sm tracking-[0.18em] tabular-nums text-center">
            <div className="font-bold text-[#ffd966]">
              獲得靈石 +{hud.stonesEarned}　｜　經驗 +{hud.expEarned}
            </div>
            <div className="text-xs text-[#e0cca3] mt-1 tracking-[0.2em]">
              {isBunker
                ? `秘境第 ${stage.id} 關・${stage.name} 已破`
                : `第 ${stage.id} 層・${stage.name} 已平`}
              　|　斬殺 {hud.killed} / {hud.total}　|　
              {stage.id < 9 ? '即將進入洞府整備' : '功德圓滿'}
            </div>
          </div>
        </div>
      )}

      {/* GAME_OVER OVERLAY — 「真氣耗盡」 */}
      {gameState === 'GAME_OVER' && (
        <div className="fixed inset-0 z-40 bg-[#120e0b]/74 flex items-center justify-center p-6 cursor-auto">
          <div className="animate-scroll-unfurl parchment-panel max-w-md w-full px-8 py-9 text-center">
            <div className="text-xs tracking-[0.28em] text-[#A83226] font-bold">
              {isBunker
                ? `秘境伏魔 · 第 ${stage.id} 關 · ${stage.realm} · ${stage.name}`
                : `第 ${stage.id} 層 · ${stage.realm} · ${stage.name}`}
            </div>
            <h2 className="font-brush text-[58px] leading-tight text-[#1E1B18] tracking-[0.18em] mt-2">
              真氣耗盡
            </h2>
            <div className="w-24 h-[2px] bg-[#1E1B18]/45 mx-auto my-3" />
            <p className="text-sm text-[#4A443D] leading-relaxed tabular-nums">
              此役斬除妖魔 {hud.killed} / {hud.total} 名（已獲經驗 +{hud.expEarned}）。可前往洞府強化修為裝備，或調息再戰。
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={onRetryStage}
                className="vermilion-brush-btn px-7 py-2.5 font-brush text-2xl tracking-[0.18em] cursor-pointer whitespace-nowrap"
              >
                再戰此關
              </button>
              <button
                type="button"
                onClick={onOpenHub}
                className="ink-brush-btn px-5 py-2.5 text-sm font-semibold tracking-[0.16em] cursor-pointer whitespace-nowrap"
              >
                洞府整備
              </button>
              {isBunker && onReturnBunkerMenu ? (
                <button
                  type="button"
                  onClick={onReturnBunkerMenu}
                  className="px-4 py-2.5 text-sm font-semibold text-[#3a3126] border border-[#4A443D]/45 hover:border-[#1E1B18] transition-colors cursor-pointer whitespace-nowrap"
                >
                  返回秘境選單
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onReturnMap}
                  className="px-4 py-2.5 text-sm font-semibold text-[#3a3126] border border-[#4A443D]/45 hover:border-[#1E1B18] transition-colors cursor-pointer whitespace-nowrap"
                >
                  返回九天圖
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ALL_CLEAR OVERLAY — Stage 9 Cleared */}
      {gameState === 'ALL_CLEAR' && (
        <div className="fixed inset-0 z-40 bg-[#0d0a08]/78 flex items-center justify-center p-6 cursor-auto">
          <div className="animate-scroll-unfurl parchment-panel max-w-lg w-full px-9 py-10 text-center">
            <div className="mx-auto w-14 h-14 bg-[#A83226] border-2 border-[#f4dfba] flex items-center justify-center shadow-lg mb-4 -rotate-3">
              <span className="font-brush text-2xl text-[#fbf0d8] leading-none">
                {isBunker ? '破陣' : '飛升'}
              </span>
            </div>
            <div className="text-xs font-bold tracking-[0.3em] text-[#8a5d1c]">
              {isBunker
                ? '秘境伏魔・掩體破陣・功德圓滿'
                : '三界九地之圖 ・ 功德圓滿'}
            </div>
            <h2 className="font-brush text-[48px] sm:text-[54px] leading-tight text-[#1E1B18] tracking-[0.14em] mt-2">
              {isBunker ? '秘境九重・伏魔全破' : '飛升九重天・全破'}
            </h2>
            <div className="w-32 h-[2px] bg-[#A83226]/65 mx-auto my-4" />
            <p className="text-[15px] text-[#3a3126] leading-relaxed">
              {isBunker
                ? '二百六十九妖與九天魔尊盡數伏誅，九重秘境掩體大陣全數踏破，劍道修為登峰造極！'
                : '九天魔尊伏誅，妖氛盡散。劍修沿寶塔中軸踏破人、靈、仙三界九重樓閣，證道無色界巔！'}
            </p>
            <div className="mt-5 pt-4 border-t border-[#4A443D]/25 flex items-center justify-center gap-6 sm:gap-8 text-sm text-[#2b231a] tabular-nums">
              <div>
                <div className="text-xs text-[#6a5a44]">修為等級</div>
                <div className="font-bold text-lg mt-0.5">Lv.{playerLevel}</div>
              </div>
              <div className="h-8 w-px bg-[#4A443D]/25" />
              <div>
                <div className="text-xs text-[#6a5a44]">
                  {isBunker ? '破陣關數' : '通關層數'}
                </div>
                <div className="font-bold text-lg mt-0.5">
                  {isBunker ? '9 / 9 關' : '9 / 9 層'}
                </div>
              </div>
              <div className="h-8 w-px bg-[#4A443D]/25" />
              <div>
                <div className="text-xs text-[#6a5a44]">累計斬妖</div>
                <div className="font-bold text-lg mt-0.5">{totalSlainAllStages} 名</div>
              </div>
            </div>
            <p className="mt-4 text-xs text-[#6b5638]">
              {isBunker
                ? '「重頭再戰」將僅重置秘境伏魔關卡至第 1 關，完整保留九天登仙進度與全部修為、靈石、裝備與丹藥。'
                : '「重頭再戰」將僅重置關卡至第 1 層，完整保留等級、屬性、靈石、裝備與丹藥。'}
            </p>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onRestartAll}
                className="vermilion-brush-btn px-8 py-3 font-brush text-2xl tracking-[0.18em] cursor-pointer whitespace-nowrap"
              >
                重頭再戰
              </button>
              {isBunker && onReturnBunkerMenu && (
                <button
                  type="button"
                  onClick={onReturnBunkerMenu}
                  className="ink-brush-btn px-5 py-3 text-sm font-semibold tracking-[0.14em] cursor-pointer whitespace-nowrap"
                >
                  秘境選單
                </button>
              )}
              <button
                type="button"
                onClick={onReturnMap}
                className="ink-brush-btn px-6 py-3 text-sm font-semibold tracking-[0.16em] cursor-pointer whitespace-nowrap"
              >
                {isBunker ? '返回九天登仙' : '覽九天全卷'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
