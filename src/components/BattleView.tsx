import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Maximize2, Minimize2, Settings } from 'lucide-react';
import type { GameMode, GameState, StageConfig } from '../data/stages';
import {
  BUNKER_BACKDROP_BRIGHTNESS,
  computeBackdropCropScale,
  getBunkerBackdropConfig,
  getBunkerBackdropUrl,
} from '../data/bunkerBackdrops';
import {
  BUNKER_COVER_COUNT,
  BUNKER_COVER_DEFAULT_HITS,
  BUNKER_ROLL_COOLDOWN_SEC,
  BUNKER_THUNDER_MAX,
  BUNKER_TOTAL_ENEMIES,
  BUNKER_TOTAL_WAVES,
  COMBO_STEP,
  FURY_BUFF_DURATION,
  getBunkerBossHp,
  getBunkerCoverHp,
  getBunkerEnemyAttack,
  getBunkerEnemyHp,
  getStageBossHp,
  type BattleRuntimeSettings,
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
import { isTouchCapableDevice } from '../game/screenHelper';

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
  paused: boolean;
  runtimeSettings: BattleRuntimeSettings;
  loadout: BattlePlayerLoadout;
  hpPoints?: number;
  spiritPoints?: number;
  bunkerCoverMode?: BunkerCoverMode;
  bunkerCoverHits?: number;
  playerLevel: number;
  levelUpNotice: LevelUpNotice | null;
  isFullscreen?: boolean;
  onOpenSettings: () => void;
  onToggleFullscreen?: () => void;
  onReturnMap: () => void;
  onReturnBunkerMenu?: () => void;
  onOpenHub: () => void;
  onStageClear: (result: StageClearResult) => void;
  onGameOver: (killed: number, total: number) => void;
  onExpGain: (amount: number) => void;
  onPotionConsumed: (potionId: PotionId) => void;
  onThunderTalismanChange?: (remaining: number) => void;
  onRetryStage: () => void;
  onRestartAll: () => void;
  totalSlainAllStages: number;
}

interface ActiveFloatingText extends FloatingDamageEvent {
  bornAt: number;
  lifeMs: number;
}

const FLOAT_LIFE_MS = 650;
const JOYSTICK_SIZE_PX = 116;
const JOYSTICK_KNOB_PX = 48;
const JOYSTICK_MAX_TRAVEL_PX = (JOYSTICK_SIZE_PX - JOYSTICK_KNOB_PX) / 2; // 34px
const JOYSTICK_DEADZONE = 0.12;
const JOYSTICK_FLICK_THRESHOLD = 0.48;
const JOYSTICK_FLICK_RESET = 0.22;
const JOYSTICK_DOUBLE_FLICK_MS = 220;
const ROLL_RING_RADIUS = 29;
const ROLL_RING_CIRCUMFERENCE = 2 * Math.PI * ROLL_RING_RADIUS;

export const BattleView: React.FC<BattleViewProps> = ({
  mode = 'tower',
  stage,
  battleKey,
  gameState,
  paused,
  runtimeSettings,
  loadout,
  hpPoints = 0,
  spiritPoints = 0,
  bunkerCoverMode = 'hits',
  bunkerCoverHits = BUNKER_COVER_DEFAULT_HITS,
  playerLevel,
  levelUpNotice,
  isFullscreen = false,
  onOpenSettings,
  onToggleFullscreen,
  onReturnMap,
  onReturnBunkerMenu,
  onOpenHub,
  onStageClear,
  onGameOver,
  onExpGain,
  onPotionConsumed,
  onThunderTalismanChange,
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
    onThunderTalismanChange,
  });
  callbacksRef.current = {
    onStageClear,
    onGameOver,
    onExpGain,
    onPotionConsumed,
    onThunderTalismanChange,
  };

  const loadoutRef = useRef(loadout);
  loadoutRef.current = loadout;
  const runtimeSettingsRef = useRef(runtimeSettings);
  runtimeSettingsRef.current = runtimeSettings;
  const pausedRef = useRef(paused);
  pausedRef.current = paused;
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
    bossCoreExposed: false,
    furyTimer: 0,
    furyDuration: FURY_BUFF_DURATION,
    stonesEarned: 0,
    expEarned: 0,
    potions: { ...loadout.potions },
    selectedHealPotion: loadout.selectedHealPotion,
    qiWidthLevel: loadout.qiWidthLevel,
    effectiveAttack: loadout.attack,
    combo: 0,
    critChance: 0,
    autoFiring: false,
    rollCooldown: 0,
    rollMaxCooldown: 1.6,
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
          breakVulnTimer: 0,
          thunderTalismans: Math.max(
            0,
            Math.min(BUNKER_THUNDER_MAX, loadout.thunderTalismans),
          ),
          thunderMax: BUNKER_THUNDER_MAX,
          tripleShotTimer: 0,
          rollCooldown: 0,
          rollMaxCooldown: BUNKER_ROLL_COOLDOWN_SEC,
          demolitionRatio: 0,
        }
      : null,
  );

  const [lastDemolition, setLastDemolition] = useState<{
    rate: number;
    bonus: number;
    fullClearBonus: number;
  } | null>(null);
  const [damageFlashKey, setDamageFlashKey] = useState(0);
  const [bossBannerName, setBossBannerName] = useState<string | null>(null);
  const [allCoversBanner, setAllCoversBanner] = useState(false);
  const [contextLost, setContextLost] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState<boolean>(() =>
    isTouchCapableDevice(),
  );
  const [joyKnobX, setJoyKnobX] = useState(0);
  const [joyActive, setJoyActive] = useState(false);
  const allCoversTimerRef = useRef<number | null>(null);
  const bossBannerTimerRef = useRef<number | null>(null);
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const joystickPointerIdRef = useRef<number | null>(null);
  const aimPointerIdRef = useRef<number | null>(null);
  const joyFlickRef = useRef<{
    dir: -1 | 0 | 1;
    lastAt: number;
    armed: boolean;
  }>({ dir: 0, lastAt: 0, armed: true });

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
      const isBigPop =
        ft.kind === 'comboCrit' ||
        ft.kind === 'weakpoint' ||
        ft.kind === 'headshot';
      const peakScale = isBigPop ? 1.32 : 1.22;
      const bounce =
        p < 0.18
          ? 0.78 + (p / 0.18) * (peakScale - 0.78)
          : peakScale - Math.min(0.32, ((p - 0.18) / 0.82) * 0.32);
      const liftDist =
        ft.kind === 'weakpoint'
          ? 66
          : ft.kind === 'comboCrit' || ft.kind === 'headshot'
            ? 56
            : ft.kind === 'fury'
              ? 54
              : 44;
      const liftY = -(1 - Math.pow(1 - p, 2.2)) * liftDist;
      const alpha = p < 0.62 ? 1 : Math.max(0, 1 - (p - 0.62) / 0.38);

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(ft.screenX, ft.screenY + liftY);
      ctx.scale(bounce, bounce);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineJoin = 'round';

      if (ft.kind === 'comboCrit') {
        ctx.font =
          '900 32px "Noto Serif TC", "Songti TC", "PMingLiU", serif';
        ctx.strokeStyle = '#1a0a04';
        ctx.lineWidth = 8.5;
        ctx.strokeText(ft.text, 0, 0);
        ctx.strokeStyle = '#ffd700';
        ctx.lineWidth = 4.6;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = '#ff2424';
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
        continue;
      }

      if (ft.kind === 'headshot') {
        ctx.font =
          '900 25px "Noto Serif TC", "Songti TC", "PMingLiU", serif';
        ctx.strokeStyle = '#190804';
        ctx.lineWidth = 6.8;
        ctx.strokeText(ft.text, 0, 0);
        ctx.strokeStyle = '#b82e18';
        ctx.lineWidth = 3.4;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = '#ffd84d';
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
        continue;
      }

      if (ft.kind === 'weakpoint') {
        ctx.font =
          '900 36px "Noto Serif TC", "Songti TC", "PMingLiU", serif';
        ctx.strokeStyle = '#180703';
        ctx.lineWidth = 9.6;
        ctx.strokeText(ft.text, 0, 0);
        ctx.strokeStyle = '#ff3814';
        ctx.lineWidth = 5.4;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = '#ffe866';
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
        continue;
      }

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

    const snapLoadout: BattlePlayerLoadout = {
      ...loadoutRef.current,
      runtimeSettings: runtimeSettingsRef.current,
    };
    const snapStats = statPtsRef.current;
    const totalCount = isBunker ? BUNKER_TOTAL_ENEMIES : stage.totalEnemies;
    const bossMax = isBunker
      ? getBunkerBossHp(snapStats.spiritPoints)
      : getStageBossHp(stage.id);

    floatingTextsRef.current = [];
    setContextLost(false);
    setLastDemolition(null);
    setBossBannerName(null);
    setAllCoversBanner(false);
    if (allCoversTimerRef.current !== null) {
      window.clearTimeout(allCoversTimerRef.current);
      allCoversTimerRef.current = null;
    }
    if (bossBannerTimerRef.current !== null) {
      window.clearTimeout(bossBannerTimerRef.current);
      bossBannerTimerRef.current = null;
    }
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
      bossCoreExposed: false,
      furyTimer: 0,
      furyDuration: FURY_BUFF_DURATION,
      stonesEarned: 0,
      expEarned: 0,
      potions: { ...snapLoadout.potions },
      selectedHealPotion: snapLoadout.selectedHealPotion,
      qiWidthLevel: snapLoadout.qiWidthLevel,
      effectiveAttack: snapLoadout.attack,
      combo: 0,
      critChance: 0,
      autoFiring: false,
      rollCooldown: 0,
      rollMaxCooldown: 1.6,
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
    const handleViewportChange = () => {
      syncHudCanvasSize();
      engineRef.current?.resize();
      requestAnimationFrame(() => {
        syncHudCanvasSize();
        engineRef.current?.resize();
      });
    };
    syncHudCanvasSize();
    window.addEventListener('resize', handleViewportChange);
    window.addEventListener('orientationchange', handleViewportChange);
    document.addEventListener('fullscreenchange', handleViewportChange);
    document.addEventListener('webkitfullscreenchange', handleViewportChange);

    const hudCtx = hudCanvas.getContext('2d');
    crosshairRef.current.x = mount.clientWidth * 0.5;
    crosshairRef.current.y = mount.clientHeight * 0.42;

    const engineCallbacks: BattleEngineCallbacks = {
      onHudUpdate: (snap) => setHud(snap),
      onPlayerDamage: () => setDamageFlashKey((k) => k + 1),
      onBossAppear: (name) => {
        setBossBannerName(name);
        if (bossBannerTimerRef.current !== null) {
          window.clearTimeout(bossBannerTimerRef.current);
        }
        bossBannerTimerRef.current = window.setTimeout(() => {
          setBossBannerName(null);
          bossBannerTimerRef.current = null;
        }, 2700);
      },
      onStageClear: (result) => {
        if (isBunker) {
          setLastDemolition({
            rate: result.demolitionRate ?? 0,
            bonus: result.demolitionBonus ?? 0,
            fullClearBonus: result.fullClearBonus ?? 0,
          });
        }
        callbacksRef.current.onStageClear(result);
      },
      onGameOver: (killed, total) => callbacksRef.current.onGameOver(killed, total),
      onExpGain: (amount) => callbacksRef.current.onExpGain(amount),
      onPotionConsumed: (pid) => callbacksRef.current.onPotionConsumed(pid),
      onThunderTalismanChange: (remaining) =>
        callbacksRef.current.onThunderTalismanChange?.(remaining),
      onFloatingText: (ev) => {
        const list = floatingTextsRef.current;
        if (list.length >= 48) list.shift();
        const lifeMs =
          ev.kind === 'fury'
            ? 950
            : ev.kind === 'weakpoint'
              ? 920
              : ev.kind === 'comboCrit' || ev.kind === 'headshot'
                ? 820
                : FLOAT_LIFE_MS;
        list.push({
          ...ev,
          bornAt: performance.now(),
          lifeMs,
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
            gameStateRef.current === 'BATTLE_SCREEN' && !pausedRef.current,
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
          onAllCoversBroken: () => {
            setAllCoversBanner(true);
            if (allCoversTimerRef.current !== null) {
              window.clearTimeout(allCoversTimerRef.current);
            }
            allCoversTimerRef.current = window.setTimeout(() => {
              setAllCoversBanner(false);
              allCoversTimerRef.current = null;
            }, 2600);
          },
        })
      : new BattleEngine(mount, stage, snapLoadout, engineCallbacks);
    engineRef.current = engine;
    if (pausedRef.current) {
      engine.setPaused(true);
    }

    return () => {
      window.removeEventListener('resize', handleViewportChange);
      window.removeEventListener('orientationchange', handleViewportChange);
      document.removeEventListener('fullscreenchange', handleViewportChange);
      document.removeEventListener('webkitfullscreenchange', handleViewportChange);
      if (allCoversTimerRef.current !== null) {
        window.clearTimeout(allCoversTimerRef.current);
        allCoversTimerRef.current = null;
      }
      if (bossBannerTimerRef.current !== null) {
        window.clearTimeout(bossBannerTimerRef.current);
        bossBannerTimerRef.current = null;
      }
      engine.dispose();
      engineRef.current = null;
    };
  }, [stage, battleKey, isBunker]);

  // Live-update sword qi color, screen shake, and auto-fire without recreating WebGL
  useEffect(() => {
    engineRef.current?.updateSettings(runtimeSettings);
  }, [runtimeSettings]);

  // Automatically pause/resume all battle simulation when Settings/Transfer modal opens
  useEffect(() => {
    engineRef.current?.setPaused(paused);
  }, [paused]);

  const isPlaying = gameState === 'BATTLE_SCREEN';

  // 動態同步觸控裝置偵測（支援平板與手機橫屏雙手觸控，非觸控桌機保持鍵鼠介面）
  useEffect(() => {
    const syncTouchCapability = () => {
      setIsTouchDevice(isTouchCapableDevice());
    };
    syncTouchCapability();
    const coarseMq =
      typeof window !== 'undefined' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(pointer: coarse)')
        : null;
    window.addEventListener('resize', syncTouchCapability);
    coarseMq?.addEventListener?.('change', syncTouchCapability);
    return () => {
      window.removeEventListener('resize', syncTouchCapability);
      coarseMq?.removeEventListener?.('change', syncTouchCapability);
    };
  }, []);

  // 當暫停或離開戰鬥狀態時，立即釋放所有觸控 pointerId 並將搖桿回中煞停
  useEffect(() => {
    if (!isPlaying || paused) {
      joystickPointerIdRef.current = null;
      aimPointerIdRef.current = null;
      joyFlickRef.current.armed = true;
      setJoyKnobX(0);
      setJoyActive(false);
      engineRef.current?.setTouchMoveAxis(0);
      engineRef.current?.setTouchAimAndFire(
        crosshairRef.current.x,
        crosshairRef.current.y,
        false,
      );
    }
  }, [isPlaying, paused]);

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

  // 多點觸控獨立 pointerId 瞄準與射擊（僅處理觸控／觸控筆，滑鼠仍由引擎原生事件接管）
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || !isPlaying || paused) return;
    if (aimPointerIdRef.current !== null && aimPointerIdRef.current !== e.pointerId) {
      return;
    }
    aimPointerIdRef.current = e.pointerId;
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 忽略瀏覽器不支援或已釋放的 capture
    }
    engineRef.current?.setTouchAimAndFire(e.clientX, e.clientY, true);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse' || !isPlaying || paused) return;
    if (aimPointerIdRef.current !== e.pointerId) return;
    engineRef.current?.setTouchAimAndFire(e.clientX, e.clientY, true);
  };

  const releaseCanvasAim = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType === 'mouse') return;
    if (aimPointerIdRef.current !== e.pointerId) return;
    aimPointerIdRef.current = null;
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // 靜默忽略
    }
    engineRef.current?.setTouchAimAndFire(
      crosshairRef.current.x,
      crosshairRef.current.y,
      false,
    );
  };

  // 左下圓形水墨水平虛擬搖桿：嚴格鎖定 X 軸、12% 死區、220ms 同向快推雙擊翻滾
  const updateJoystickFromClientX = (clientX: number) => {
    const el = joystickRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const centerX = rect.left + rect.width * 0.5;
    const dx = clientX - centerX;
    const rawNorm = Math.max(-1, Math.min(1, dx / JOYSTICK_MAX_TRAVEL_PX));
    setJoyKnobX(rawNorm * JOYSTICK_MAX_TRAVEL_PX);

    const absRaw = Math.abs(rawNorm);
    const axis =
      absRaw < JOYSTICK_DEADZONE
        ? 0
        : Math.sign(rawNorm) *
          ((absRaw - JOYSTICK_DEADZONE) / (1 - JOYSTICK_DEADZONE));
    engineRef.current?.setTouchMoveAxis(axis);

    const flick = joyFlickRef.current;
    if (absRaw < JOYSTICK_FLICK_RESET) {
      flick.armed = true;
    } else if (flick.armed && absRaw >= JOYSTICK_FLICK_THRESHOLD) {
      const dir: -1 | 1 = rawNorm > 0 ? 1 : -1;
      flick.armed = false;
      if (runtimeSettingsRef.current.doubleTapRoll) {
        const now = performance.now();
        if (flick.dir === dir && now - flick.lastAt <= JOYSTICK_DOUBLE_FLICK_MS) {
          flick.lastAt = 0;
          engineRef.current?.triggerDodgeRoll(dir);
        } else {
          flick.dir = dir;
          flick.lastAt = now;
        }
      }
    }
  };

  const handleJoystickPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!isPlaying || paused) return;
    e.stopPropagation();
    if (
      joystickPointerIdRef.current !== null &&
      joystickPointerIdRef.current !== e.pointerId
    ) {
      return;
    }
    joystickPointerIdRef.current = e.pointerId;
    setJoyActive(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // 靜默忽略
    }
    updateJoystickFromClientX(e.clientX);
  };

  const handleJoystickPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joystickPointerIdRef.current) return;
    e.stopPropagation();
    if (!isPlaying || paused) return;
    updateJoystickFromClientX(e.clientX);
  };

  const releaseJoystick = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerId !== joystickPointerIdRef.current) return;
    e.stopPropagation();
    joystickPointerIdRef.current = null;
    joyFlickRef.current.armed = true;
    setJoyKnobX(0);
    setJoyActive(false);
    engineRef.current?.setTouchMoveAxis(0);
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // 靜默忽略
    }
  };

  const triggerHeal = (id: HealPotionId, e: React.SyntheticEvent) => {
    e.stopPropagation();
    engineRef.current?.useHealPotion(id);
  };
  const triggerFury = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    engineRef.current?.useFuryPotion();
  };

  const triggerThunder = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    if (isBunker && engineRef.current && 'useThunderTalisman' in engineRef.current) {
      engineRef.current.useThunderTalisman();
    }
  };
  const triggerRoll = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    if (!paused) {
      engineRef.current?.triggerDodgeRoll();
    }
  };
  const currentRollCooldown = isBunker
    ? (bunkerMeta?.rollCooldown ?? 0)
    : (hud.rollCooldown ?? 0);
  const currentRollMaxCooldown = isBunker
    ? (bunkerMeta?.rollMaxCooldown ?? BUNKER_ROLL_COOLDOWN_SEC)
    : (hud.rollMaxCooldown ?? BUNKER_ROLL_COOLDOWN_SEC);
  const rollCooldownRatio = Math.max(
    0,
    Math.min(1, currentRollCooldown / Math.max(0.1, currentRollMaxCooldown)),
  );

  return (
    <div
      onContextMenu={(e) => {
        if (isBunker) e.preventDefault();
      }}
      className={`battle-touch-surface relative w-full h-full overflow-hidden bg-[#d5bc8f] ${
        isPlaying && !paused ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {/* Per-stage full-bleed hand-painted ink-wash backdrop (秘境伏魔 mode only) */}
      {isBunker && bunkerBgCfg && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 z-0 overflow-hidden bg-[#ece6d8]"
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
              filter: `brightness(${BUNKER_BACKDROP_BRIGHTNESS})`,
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
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={releaseCanvasAim}
        onPointerCancel={releaseCanvasAim}
        onLostPointerCapture={releaseCanvasAim}
        className="battle-touch-surface relative z-10 w-full h-full"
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

      {/* TOP HUD LAYER (Zero backdrop-filter over WebGL; safe-area aware) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-30 pt-[max(0.875rem,env(safe-area-inset-top))] pl-[max(1rem,env(safe-area-inset-left))] pr-[max(1rem,env(safe-area-inset-right))] sm:pl-[max(1.75rem,env(safe-area-inset-left))] sm:pr-[max(1.75rem,env(safe-area-inset-right))] flex items-start justify-between gap-4">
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
          {isBunker && bunkerMeta && (
            <div
              className={`mt-0.5 text-[11.5px] font-bold tracking-[0.12em] tabular-nums whitespace-nowrap ${
                bunkerMeta.coversAlive === 0
                  ? 'text-[#ffcf56]'
                  : darkSky
                    ? 'text-[#e8d9b5]'
                    : 'text-[#2e2418]'
              } ${textShadowClass}`}
            >
              完好景物：{bunkerMeta.coversAlive} / {bunkerMeta.coversTotal}
              <span
                className={`ml-2 ${
                  bunkerMeta.demolitionRatio >= 0.8
                    ? 'text-[#A83226]'
                    : darkSky
                      ? 'text-[#f2d68a]'
                      : 'text-[#6c4f1d]'
                }`}
              >
                （破陣 {Math.round(bunkerMeta.demolitionRatio * 100)}%）
              </span>
            </div>
          )}
          {isBunker && bunkerMeta && bunkerMeta.tripleShotTimer > 0 && (
            <div className="mt-1 px-2 py-0.5 bg-[#152427]/92 border border-[#5be6ef] text-[11px] font-bold tracking-[0.1em] text-[#bdfbff] tabular-nums whitespace-nowrap">
              三才散射訣 {bunkerMeta.tripleShotTimer.toFixed(1)}s
            </div>
          )}
          {isBunker && bunkerMeta && bunkerMeta.breakVulnTimer > 0 && (
            <div className="mt-1 px-2 py-0.5 bg-[#2c150c]/92 border border-[#ffd25a] text-[11px] font-bold tracking-[0.1em] text-[#ffe17d] tabular-nums whitespace-nowrap">
              全敵易傷 +20% · {bunkerMeta.breakVulnTimer.toFixed(1)}s
            </div>
          )}
          {hud.autoFiring && isPlaying && (
            <div className="mt-1 px-2 py-0.5 bg-[rgba(22,20,17,0.88)] border border-[#4ee2ec]/75 text-[11px] font-bold tracking-[0.12em] text-[#aef7fc] flex items-center gap-1.5 whitespace-nowrap">
              <span className="inline-block w-1.5 h-1.5 bg-[#4ee2ec]" />
              自動連發中
            </div>
          )}
          {hud.furyTimer > 0 && (
            <div className="mt-1 px-2 py-0.5 bg-[#2a170c]/92 border border-[#ffe07a] text-[11px] font-bold tracking-[0.12em] text-[#ffe07a] tabular-nums whitespace-nowrap">
              狂靈暴氣 {hud.furyTimer.toFixed(1)}s（攻 {hud.effectiveAttack}）
            </div>
          )}

          {/* 觸控裝置（平板／手機）：快捷丹藥與五雷符改置於左上角，完整騰出左下角給圓形虛擬搖桿 */}
          {isPlaying && isTouchDevice && (
            <div className="mt-2 flex items-center gap-1 p-1 bg-[rgba(26,23,20,0.84)] border border-[#a8823c]/55 pointer-events-auto cursor-auto shadow-lg battle-touch-surface">
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.pointerType !== 'mouse' || e.button === 0) {
                    triggerHeal('small_heal', e);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.detail === 0) triggerHeal('small_heal', e);
                }}
                disabled={hud.potions.small_heal <= 0 || hud.hp >= hud.maxHp}
                className={`relative w-[50px] h-[40px] px-1 py-1 flex flex-col justify-between bg-[rgba(26,23,20,0.88)] text-[#f5ebd4] border text-left transition-colors disabled:opacity-55 ${
                  hud.selectedHealPotion === 'small_heal'
                    ? 'border-[#39c08b]'
                    : 'border-[#e8bc52]/45'
                }`}
                aria-label="服用小還丹"
              >
                <div className="flex items-center justify-between text-[9px] leading-none text-[#7ce6ba]">
                  <span className="font-bold">回50%</span>
                  <span className="tabular-nums font-bold text-[#f5ebd4]">
                    ×{hud.potions.small_heal}
                  </span>
                </div>
                <div className="text-[10px] font-bold text-[#f5ebd4] leading-none whitespace-nowrap">
                  小還丹
                </div>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.pointerType !== 'mouse' || e.button === 0) {
                    triggerHeal('great_heal', e);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.detail === 0) triggerHeal('great_heal', e);
                }}
                disabled={hud.potions.great_heal <= 0 || hud.hp >= hud.maxHp}
                className={`relative w-[50px] h-[40px] px-1 py-1 flex flex-col justify-between bg-[rgba(26,23,20,0.88)] text-[#f5ebd4] border text-left transition-colors disabled:opacity-55 ${
                  hud.selectedHealPotion === 'great_heal'
                    ? 'border-[#f4c856]'
                    : 'border-[#e8bc52]/45'
                }`}
                aria-label="服用九轉大還丹"
              >
                <div className="flex items-center justify-between text-[9px] leading-none text-[#f4c856]">
                  <span className="font-bold">全滿</span>
                  <span className="tabular-nums font-bold text-[#f5ebd4]">
                    ×{hud.potions.great_heal}
                  </span>
                </div>
                <div className="text-[10px] font-bold text-[#f5ebd4] leading-none whitespace-nowrap">
                  大還丹
                </div>
              </button>

              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.pointerType !== 'mouse' || e.button === 0) {
                    triggerFury(e);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.detail === 0) triggerFury(e);
                }}
                disabled={hud.potions.fury_powder <= 0}
                className={`relative w-[50px] h-[40px] px-1 py-1 flex flex-col justify-between bg-[rgba(26,23,20,0.88)] text-[#f5ebd4] border text-left transition-colors disabled:opacity-55 overflow-hidden ${
                  hud.furyTimer > 0
                    ? 'border-[#ffe07a]'
                    : 'border-[#e8bc52]/45'
                }`}
                aria-label="服用狂靈暴氣散"
              >
                <div className="flex items-center justify-between text-[9px] leading-none text-[#ff8b73]">
                  <span className="font-bold">雙倍</span>
                  <span className="tabular-nums font-bold text-[#f5ebd4]">
                    {hud.furyTimer > 0
                      ? `${hud.furyTimer.toFixed(1)}s`
                      : `×${hud.potions.fury_powder}`}
                  </span>
                </div>
                <div className="text-[10px] font-bold text-[#f5ebd4] leading-none whitespace-nowrap">
                  暴氣散
                </div>
                {hud.furyTimer > 0 && (
                  <div
                    className="absolute bottom-0 left-0 h-[2px] bg-[#ffe07a]"
                    style={{ width: `${furyPct}%` }}
                  />
                )}
              </button>

              {isBunker && bunkerMeta && (
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    if (e.pointerType !== 'mouse' || e.button === 0) {
                      triggerThunder(e);
                    }
                  }}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (e.detail === 0) triggerThunder(e);
                  }}
                  disabled={bunkerMeta.thunderTalismans <= 0}
                  className="relative w-[50px] h-[40px] px-1 py-1 flex flex-col justify-between bg-[rgba(48,20,14,0.92)] text-[#fdf0d2] border border-[#ffd25a]/75 text-left transition-colors disabled:opacity-50"
                  aria-label="施放五雷轟頂符"
                >
                  <div className="flex items-center justify-between text-[9px] leading-none text-[#ffd859]">
                    <span className="font-bold">清彈</span>
                    <span className="tabular-nums font-bold text-[#fff4d4]">
                      ×{bunkerMeta.thunderTalismans}
                    </span>
                  </div>
                  <div className="text-[10px] font-bold text-[#fff4d4] leading-none whitespace-nowrap">
                    五雷符
                  </div>
                </button>
              )}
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
              　·　景物 {bunkerMeta.coversAlive} / {bunkerMeta.coversTotal}
              {bunkerMeta.coverMode === 'hits'
                ? `（基準 ${bunkerMeta.coverHits} 擊）`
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
              {hud.bossCoreExposed && (
                <div className="mt-1.5 px-3 py-0.5 bg-[#261209]/95 border border-[#ffd84d] text-[11px] sm:text-xs font-bold tracking-[0.14em] text-[#ffe57a] animate-pulse whitespace-nowrap">
                  魔核暴露・擊中胸口核心 3 倍傷害！
                </div>
              )}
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
              onClick={onOpenSettings}
              title="仙府設定 (ESC)"
              className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/90 text-[#f2e2be] border border-[#e8bc52]/55 hover:border-[#e8bc52] hover:bg-[#2a2219] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label="開啟仙府設定"
            >
              <Settings className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span>設定</span>
              <span className="hidden sm:inline text-[10px] text-[#cbb58a] border border-[#e8bc52]/35 px-1 leading-tight">
                ESC
              </span>
            </button>
            {onToggleFullscreen && (
              <button
                type="button"
                onClick={onToggleFullscreen}
                title={isFullscreen ? '退出全屏' : '切換全螢幕'}
                className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/90 text-[#f2e2be] border border-[#e8bc52]/55 hover:border-[#e8bc52] hover:bg-[#2a2219] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
                aria-label={isFullscreen ? '退出全屏' : '切換全螢幕'}
              >
                {isFullscreen ? (
                  <Minimize2 className="w-3.5 h-3.5 text-[#e8bc52]" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5 text-[#e8bc52]" />
                )}
                <span className="hidden sm:inline">
                  {isFullscreen ? '退出全屏' : '全螢幕'}
                </span>
              </button>
            )}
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

      {/* Bunker All-9-Covers-Broken Banner */}
      {allCoversBanner && isPlaying && (
        <div className="pointer-events-none fixed top-44 left-1/2 -translate-x-1/2 z-30 animate-boss-banner flex flex-col items-center">
          <div className="px-8 py-2.5 bg-[#201208]/95 border-y-2 border-[#ffd45c] text-center shadow-2xl whitespace-nowrap">
            <div className="font-brush text-3xl sm:text-4xl tracking-[0.22em] text-[#ffe175]">
              陣破・全敵暴露！
            </div>
            <div className="text-xs font-bold tracking-[0.18em] text-[#f9ebd0] mt-0.5">
              全體妖魔易傷 +20%（3 秒）
            </div>
          </div>
        </div>
      )}

      {/* Side Calligraphic Combo & Crit% Counter */}
      {isPlaying && hud.combo >= 2 && (
        <div className="pointer-events-none fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-30 select-none">
          <div className="px-3.5 py-2 bg-[rgba(24,20,16,0.86)] border-r-[3px] border-y border-l border-r-[#e8bc52] border-[#a8823c]/60 text-right shadow-lg">
            <div className="flex items-baseline justify-end gap-1 leading-none">
              <span
                className={`font-brush text-3xl sm:text-4xl tabular-nums ${
                  hud.critChance > 0 ? 'text-[#ffd859]' : 'text-[#f6ead0]'
                }`}
              >
                {hud.combo}
              </span>
              <span className="text-xs font-bold tracking-[0.16em] text-[#e5cfa0]">
                連擊
              </span>
            </div>
            {hud.critChance > 0 ? (
              <div className="mt-1 text-[11px] font-bold tracking-[0.1em] text-[#ff7357] tabular-nums whitespace-nowrap">
                暴擊率 +{Math.round(hud.critChance * 100)}%
              </div>
            ) : (
              <div className="mt-1 text-[10px] tracking-[0.08em] text-[#cbb891] tabular-nums whitespace-nowrap">
                再 {Math.max(1, COMBO_STEP - hud.combo)} 擊啟暴擊
              </div>
            )}
          </div>
        </div>
      )}

      {/* 非觸控桌機瀏覽器：維持左下角緊湊 4/5 格丹藥與翻滾快捷欄 */}
      {isPlaying && !isTouchDevice && (
        <div className="fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] left-[max(0.5rem,env(safe-area-inset-left))] z-30 flex items-end gap-1 p-1 bg-[rgba(26,23,20,0.84)] border border-[#a8823c]/55 pointer-events-auto cursor-auto shadow-lg">
          {/* 小還丹 */}
          <button
            type="button"
            onClick={(e) => triggerHeal('small_heal', e)}
            disabled={hud.potions.small_heal <= 0 || hud.hp >= hud.maxHp}
            className={`relative w-[54px] sm:w-[56px] h-[44px] px-1.5 py-1 flex flex-col justify-between bg-[rgba(26,23,20,0.86)] text-[#f5ebd4] border text-left transition-colors cursor-pointer disabled:opacity-60 ${
              hud.selectedHealPotion === 'small_heal'
                ? 'border-[#39c08b]'
                : 'border-[#e8bc52]/45 hover:border-[#39c08b]'
            }`}
            title="小還丹：回復 50% 最大氣血（Q / 1）"
          >
            <div className="flex items-center justify-between gap-0.5 text-[9.5px] leading-none text-[#e2d2b0]">
              <span className="font-bold text-[#7ce6ba]">
                {hud.selectedHealPotion === 'small_heal' ? 'Q/1' : '點'}
              </span>
              <span className="tabular-nums font-bold text-[#f5ebd4]">
                ×{hud.potions.small_heal}
              </span>
            </div>
            <div className="text-[10.5px] font-bold text-[#f5ebd4] leading-none tracking-[0.04em] whitespace-nowrap">
              小還丹
            </div>
          </button>

          {/* 九轉大還丹 */}
          <button
            type="button"
            onClick={(e) => triggerHeal('great_heal', e)}
            disabled={hud.potions.great_heal <= 0 || hud.hp >= hud.maxHp}
            className={`relative w-[54px] sm:w-[56px] h-[44px] px-1.5 py-1 flex flex-col justify-between bg-[rgba(26,23,20,0.86)] text-[#f5ebd4] border text-left transition-colors cursor-pointer disabled:opacity-60 ${
              hud.selectedHealPotion === 'great_heal'
                ? 'border-[#f4c856]'
                : 'border-[#e8bc52]/45 hover:border-[#f4c856]'
            }`}
            title="九轉大還丹：回復 100% 最大氣血（Q / 1）"
          >
            <div className="flex items-center justify-between gap-0.5 text-[9.5px] leading-none text-[#e2d2b0]">
              <span className="font-bold text-[#f4c856]">
                {hud.selectedHealPotion === 'great_heal' ? 'Q/1' : '點'}
              </span>
              <span className="tabular-nums font-bold text-[#f5ebd4]">
                ×{hud.potions.great_heal}
              </span>
            </div>
            <div className="text-[10.5px] font-bold text-[#f5ebd4] leading-none tracking-[0.04em] whitespace-nowrap">
              大還丹
            </div>
          </button>

          {/* 狂靈暴氣散 */}
          <button
            type="button"
            onClick={triggerFury}
            disabled={hud.potions.fury_powder <= 0}
            className={`relative w-[54px] sm:w-[58px] h-[44px] px-1.5 py-1 flex flex-col justify-between bg-[rgba(26,23,20,0.86)] text-[#f5ebd4] border text-left transition-colors cursor-pointer disabled:opacity-60 overflow-hidden ${
              hud.furyTimer > 0
                ? 'border-[#ffe07a]'
                : 'border-[#e8bc52]/45 hover:border-[#ff7357]'
            }`}
            title="狂靈暴氣散：10 秒內靈力翻倍且劍氣暫達 Lv.5 最大寬度（E / 2）"
          >
            <div className="flex items-center justify-between gap-0.5 text-[9.5px] leading-none text-[#e2d2b0]">
              <span className="font-bold text-[#ff8b73]">E/2</span>
              <span className="tabular-nums font-bold text-[#f5ebd4]">
                {hud.furyTimer > 0
                  ? `${hud.furyTimer.toFixed(1)}s`
                  : `×${hud.potions.fury_powder}`}
              </span>
            </div>
            <div className="text-[10.5px] font-bold text-[#f5ebd4] leading-none tracking-[0.04em] whitespace-nowrap">
              暴氣散
            </div>
            {hud.furyTimer > 0 && (
              <div
                className="absolute bottom-0 left-0 h-[2px] bg-[#ffe07a]"
                style={{ width: `${furyPct}%` }}
              />
            )}
          </button>

          {/* 秘境專屬：五雷轟頂符 */}
          {isBunker && bunkerMeta && (
            <button
              type="button"
              onClick={triggerThunder}
              disabled={bunkerMeta.thunderTalismans <= 0}
              className="relative w-[56px] sm:w-[58px] h-[44px] px-1.5 py-1 flex flex-col justify-between bg-[rgba(48,20,14,0.9)] text-[#fdf0d2] border border-[#ffd25a]/75 hover:border-[#ffe68a] text-left transition-colors cursor-pointer disabled:opacity-50"
              title="五雷轟頂符：消除全場敵彈、削血小怪45%/魔王10%並震損未毀景物1耐久（滑鼠右鍵 / F / 3）"
            >
              <div className="flex items-center justify-between gap-0.5 text-[9.5px] leading-none text-[#f5dba0]">
                <span className="font-bold text-[#ffd859]">右/F</span>
                <span className="tabular-nums font-bold text-[#fff4d4]">
                  ×{bunkerMeta.thunderTalismans}
                </span>
              </div>
              <div className="text-[10.5px] font-bold text-[#fff4d4] leading-none tracking-[0.04em] whitespace-nowrap">
                五雷符
              </div>
            </button>
          )}

          {/* 雙模式通用：禦風翻滾快捷格 */}
          <button
            type="button"
            onClick={triggerRoll}
            disabled={currentRollCooldown > 0}
            className="relative flex w-[56px] sm:w-[58px] h-[44px] px-1.5 py-1 flex-col justify-between bg-[rgba(26,23,20,0.88)] text-[#f5ebd4] border border-[#e8bc52]/45 hover:border-[#8be8c2] text-left transition-colors cursor-pointer disabled:opacity-60"
            title={`禦風翻滾：貼地閃避並獲得 0.35 秒無敵（空白鍵 / Shift 或雙擊 A/D，冷卻 ${BUNKER_ROLL_COOLDOWN_SEC} 秒）`}
          >
            <div className="flex items-center justify-between gap-0.5 text-[9px] leading-none text-[#e2d2b0]">
              <span className="font-bold text-[#8be8c2]">空白</span>
              <span className="tabular-nums font-bold text-[#f5ebd4]">
                {currentRollCooldown > 0
                  ? `${currentRollCooldown.toFixed(1)}s`
                  : '就緒'}
              </span>
            </div>
            <div className="text-[10.5px] font-bold text-[#f5ebd4] leading-none tracking-[0.04em] whitespace-nowrap">
              禦風閃
            </div>
          </button>
        </div>
      )}

      {/* 非觸控桌機瀏覽器：右下鍵盤輔助提示列（觸控裝置完全隱藏） */}
      {isPlaying && !isTouchDevice && (
        <div className="pointer-events-none hidden lg:flex fixed bottom-[max(0.5rem,env(safe-area-inset-bottom))] right-[max(0.5rem,env(safe-area-inset-right))] z-20 px-2.5 py-1 bg-[rgba(26,23,20,0.82)] border border-[#e8bc52]/30 text-[10.5px] tracking-[0.06em] text-[#f5ebd4] whitespace-nowrap">
          {isBunker
            ? 'A/D 奔跑 · Space/Shift 翻滾 · 左鍵 御劍 · 右鍵/F 五雷符 · Q/E 丹藥（ESC 設定/說明）'
            : 'A/D 奔跑 · Space/Shift 翻滾 · 左鍵 御劍 · Q/1 回血丹 · E/2 暴氣散（ESC 設定/說明）'}
        </div>
      )}

      {/* 觸控裝置（平板／手機）專屬：左下圓形水墨水平虛擬搖桿 ＋ 右下「閃／雷」獨立動作鍵 */}
      {isPlaying && isTouchDevice && (
        <>
          {/* 左下角：116×116 圓形水墨羅盤水平虛擬搖桿 */}
          <div
            ref={joystickRef}
            onPointerDown={handleJoystickPointerDown}
            onPointerMove={handleJoystickPointerMove}
            onPointerUp={releaseJoystick}
            onPointerCancel={releaseJoystick}
            onLostPointerCapture={releaseJoystick}
            role="slider"
            aria-label="左右御風移動虛擬搖桿"
            aria-valuemin={-100}
            aria-valuemax={100}
            aria-valuenow={Math.round((joyKnobX / JOYSTICK_MAX_TRAVEL_PX) * 100)}
            className="battle-touch-surface fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-[max(1rem,env(safe-area-inset-left))] z-30 w-[116px] h-[116px] rounded-full flex items-center justify-center pointer-events-auto cursor-auto"
            style={{
              background:
                'radial-gradient(circle at 50% 50%, rgba(223, 201, 161, 0.24) 0%, rgba(36, 30, 24, 0.42) 72%, rgba(20, 17, 14, 0.62) 100%)',
              border: joyActive
                ? '1.5px solid rgba(232, 188, 82, 0.88)'
                : '1.5px solid rgba(232, 188, 82, 0.52)',
              boxShadow:
                '0 8px 24px rgba(0, 0, 0, 0.42), inset 0 0 18px rgba(20, 16, 12, 0.45)',
            }}
          >
            {/* 羅盤淡金內環與水平導軌線 */}
            <div className="pointer-events-none absolute inset-[9px] rounded-full border border-[#e8bc52]/25" />
            <div className="pointer-events-none absolute left-4 right-4 top-1/2 -translate-y-1/2 h-[2px] bg-[#e8bc52]/30" />
            {/* 中心 12% 靜止死區小刻度 */}
            <div className="pointer-events-none absolute w-2.5 h-2.5 rounded-full border border-[#e8bc52]/40 bg-[#1d1814]/45" />
            {/* 左右水墨方向箭頭刻度 */}
            <ChevronLeft className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 w-4 h-4 text-[#f4dfb0]/65" />
            <ChevronRight className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 w-4 h-4 text-[#f4dfb0]/65" />

            {/* 48×48 墨玉圓形搖桿頭（嚴格鎖定 X 軸位移，Y 恆為 0） */}
            <div
              className={`pointer-events-none w-12 h-12 rounded-full flex items-center justify-center ${
                joyActive ? '' : 'transition-transform duration-100 ease-out'
              }`}
              style={{
                transform: `translate3d(${joyKnobX.toFixed(1)}px, 0px, 0)`,
                background:
                  'radial-gradient(circle at 36% 32%, #4e635a 0%, #242e2a 55%, #121715 100%)',
                border: joyActive
                  ? '2px solid #f6d372'
                  : '1.5px solid rgba(232, 188, 82, 0.78)',
                boxShadow: joyActive
                  ? '0 4px 14px rgba(0,0,0,0.65), 0 0 14px rgba(78, 226, 236, 0.35)'
                  : '0 4px 12px rgba(0,0,0,0.55)',
              }}
            >
              <div className="w-3 h-3 rounded-full bg-[#e8bc52]/80 shadow-[0_0_6px_rgba(232,188,82,0.65)]" />
            </div>
          </div>

          {/* 右下角：大型圓形「閃」翻滾鈕（64×64）＋ 秘境安全間距「雷」五雷符鈕（48×48，邊距 >= 40px） */}
          <div className="battle-touch-surface fixed bottom-[max(1rem,env(safe-area-inset-bottom))] right-[max(1rem,env(safe-area-inset-right))] z-30 w-16 h-16 pointer-events-none">
            {isBunker && bunkerMeta && (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (e.pointerType !== 'mouse' || e.button === 0) {
                    triggerThunder(e);
                  }
                }}
                onClick={(e) => {
                  e.stopPropagation();
                  if (e.detail === 0) triggerThunder(e);
                }}
                disabled={bunkerMeta.thunderTalismans <= 0}
                style={{ right: '76px', bottom: '76px' }}
                className="battle-touch-surface pointer-events-auto absolute w-12 h-12 rounded-full bg-[#8c231c]/92 border-2 border-[#ffd859] text-[#fff6da] font-brush text-2xl flex items-center justify-center active:scale-95 disabled:opacity-45 shadow-[0_6px_18px_rgba(0,0,0,0.55)]"
                aria-label="施放五雷轟頂符"
              >
                雷
                <span className="absolute -top-1 -right-1 min-w-[18px] px-1 rounded-full bg-[#1a130c] border border-[#ffd859] text-[10px] font-sans font-bold text-[#ffe27a] leading-tight text-center tabular-nums">
                  {bunkerMeta.thunderTalismans}
                </span>
              </button>
            )}

            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                if (e.pointerType !== 'mouse' || e.button === 0) {
                  triggerRoll(e);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                if (e.detail === 0) triggerRoll(e);
              }}
              disabled={currentRollCooldown > 0}
              className="battle-touch-surface pointer-events-auto relative w-16 h-16 rounded-full flex flex-col items-center justify-center active:scale-95 transition-transform shadow-[0_8px_22px_rgba(0,0,0,0.6)]"
              style={{
                background:
                  currentRollCooldown > 0
                    ? 'radial-gradient(circle at 38% 32%, rgba(36, 33, 29, 0.88), rgba(18, 16, 14, 0.92))'
                    : 'radial-gradient(circle at 38% 32%, rgba(44, 62, 54, 0.94), rgba(19, 25, 22, 0.96))',
                border:
                  currentRollCooldown > 0
                    ? '2px solid rgba(232, 188, 82, 0.4)'
                    : '2px solid rgba(232, 188, 82, 0.92)',
              }}
              aria-label="禦風翻滾"
            >
              {/* 即時 1.6s 翻滾冷卻環狀 SVG 進度條 */}
              <svg
                viewBox="0 0 64 64"
                className="pointer-events-none absolute inset-0 w-full h-full -rotate-90"
                aria-hidden="true"
              >
                <circle
                  cx="32"
                  cy="32"
                  r={ROLL_RING_RADIUS}
                  fill="none"
                  stroke="rgba(232, 188, 82, 0.18)"
                  strokeWidth="3"
                />
                {currentRollCooldown > 0 && (
                  <circle
                    cx="32"
                    cy="32"
                    r={ROLL_RING_RADIUS}
                    fill="none"
                    stroke="#4ee2ec"
                    strokeWidth="3.2"
                    strokeLinecap="round"
                    strokeDasharray={ROLL_RING_CIRCUMFERENCE}
                    strokeDashoffset={
                      ROLL_RING_CIRCUMFERENCE * (1 - rollCooldownRatio)
                    }
                  />
                )}
              </svg>
              <span
                className={`font-brush text-[28px] leading-none ${
                  currentRollCooldown > 0
                    ? 'text-[#cbb98d]/75'
                    : 'text-[#fdf2d9]'
                }`}
              >
                閃
              </span>
              {currentRollCooldown > 0 && (
                <span className="mt-0.5 text-[10px] font-sans font-bold text-[#aef7fc] leading-none tabular-nums">
                  {currentRollCooldown.toFixed(1)}s
                </span>
              )}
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
            {isBunker && lastDemolition && lastDemolition.bonus > 0 && (
              <div className="mt-1 px-2.5 py-0.5 bg-[#A83226]/90 border border-[#f5dfa9]/70 text-xs font-bold text-[#fff1c9] tracking-[0.14em] inline-block">
                拆城破陣賞！（破壞率 {Math.round(lastDemolition.rate * 100)}% · 額外靈石 +{lastDemolition.bonus}）
              </div>
            )}
            {isBunker && lastDemolition && lastDemolition.fullClearBonus > 0 && (
              <div className="mt-1 px-2.5 py-0.5 bg-[#6e4711]/95 border border-[#ffe27a] text-xs font-bold text-[#fff5c4] tracking-[0.14em] inline-block ml-1">
                夷為平地賞！（全場 100% 手動拆毀 · 額外靈石 +{lastDemolition.fullClearBonus}）
              </div>
            )}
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
