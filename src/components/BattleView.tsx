import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Volume2, VolumeX } from 'lucide-react';
import type { GameState, StageConfig } from '../data/stages';
import {
  BattleEngine,
  MAX_HP,
  type BattleHudSnapshot,
  type CrosshairTelemetry,
} from '../game/battleEngine';

interface BattleViewProps {
  stage: StageConfig;
  battleKey: number;
  gameState: GameState;
  isMuted: boolean;
  onToggleMute: () => void;
  onReturnMap: () => void;
  onStageClear: (killed: number, total: number) => void;
  onGameOver: (killed: number, total: number) => void;
  onRetryStage: () => void;
  onRestartAll: () => void;
  totalSlainAllStages: number;
}

/** Ornate octagonal emerald protective Qi Jade Orb SVG (matching game___3b4fe6ac.jfif!) */
const JadeQiOrb: React.FC<{ active: boolean; index: number }> = ({ active, index }) => (
  <svg
    viewBox="0 0 64 64"
    className={`w-11 h-11 sm:w-12 sm:h-12 transition-all duration-300 ${
      active ? 'opacity-100 scale-100' : 'opacity-38 scale-90 grayscale'
    }`}
    aria-label={active ? `護體真氣玉 ${index + 1} 完好` : `護體真氣玉 ${index + 1} 已碎`}
  >
    <defs>
      <radialGradient id={`jadeGrad-${index}`} cx="36%" cy="30%" r="68%">
        <stop offset="0%" stopColor={active ? '#c9ffea' : '#8a867e'} />
        <stop offset="32%" stopColor={active ? '#55d9a5' : '#65625c'} />
        <stop offset="72%" stopColor={active ? '#1d8a60' : '#3f3d39'} />
        <stop offset="100%" stopColor={active ? '#0d4a34' : '#252320'} />
      </radialGradient>
    </defs>
    {/* Antique bronze-ink octagonal scalloped bezel */}
    <polygon
      points="32,2 44,7 57,20 62,32 57,44 44,57 32,62 20,57 7,44 2,32 7,20 20,7"
      fill="#383024"
      stroke="#c9a452"
      strokeWidth="2.2"
    />
    <polygon
      points="32,6 42,10 54,22 58,32 54,42 42,54 32,58 22,54 10,42 6,32 10,22 22,10"
      fill="none"
      stroke="#1e1812"
      strokeWidth="1.6"
    />
    {/* Emerald jade sphere */}
    <circle
      cx="32"
      cy="32"
      r="21"
      fill={`url(#jadeGrad-${index})`}
      stroke="#1d1812"
      strokeWidth="2"
    />
    {/* Inner swirling sheen */}
    {active ? (
      <>
        <ellipse
          cx="25"
          cy="23"
          rx="7.5"
          ry="4.2"
          transform="rotate(-28 25 23)"
          fill="#eafff6"
          opacity="0.7"
        />
        <circle cx="32" cy="32" r="15.5" fill="none" stroke="#9bf4cf" strokeWidth="1" opacity="0.45" />
      </>
    ) : (
      /* Ink shatter crack lines when orb is lost */
      <path
        d="M21 16 L31 30 L24 44 M31 30 L45 27 M34 36 L42 47"
        stroke="#151210"
        strokeWidth="2"
        fill="none"
      />
    )}
  </svg>
);

export const BattleView: React.FC<BattleViewProps> = ({
  stage,
  battleKey,
  gameState,
  isMuted,
  onToggleMute,
  onReturnMap,
  onStageClear,
  onGameOver,
  onRetryStage,
  onRestartAll,
  totalSlainAllStages,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const hudCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<BattleEngine | null>(null);

  const callbacksRef = useRef({ onStageClear, onGameOver });
  callbacksRef.current = { onStageClear, onGameOver };

  const [hud, setHud] = useState<BattleHudSnapshot>({
    hp: MAX_HP,
    maxHp: MAX_HP,
    remaining: stage.totalEnemies,
    killed: 0,
    breached: 0,
    total: stage.totalEnemies,
    bossActive: false,
    bossName: stage.bossName ?? '九天魔尊',
    bossHp: stage.bossHp ?? 15,
    bossMaxHp: stage.bossHp ?? 15,
  });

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
    angle: 0,
    scale: 1,
  });

  // Draw precision micro Bagua crosshair (~1/10 size of the original 90px compass)
  const drawBaguaCrosshair = (
    ctx: CanvasRenderingContext2D,
    w: number,
    h: number,
    t: CrosshairTelemetry & { angle: number; scale: number },
    isPlaying: boolean,
  ) => {
    ctx.clearRect(0, 0, w, h);
    if (!isPlaying) return;

    const targetScale = t.locked ? 0.82 : 1.0;
    t.scale += (targetScale - t.scale) * 0.25;
    t.angle += t.locked ? 0.045 : 0.018;

    const kickScale = 1 + t.fireKick * 0.22;
    const sc = t.scale * kickScale;
    const primary = t.locked ? '#e03a2b' : '#f2c95c';
    const core = t.locked ? '#ff4433' : '#fffbe6';

    ctx.save();
    ctx.translate(t.x, t.y);
    ctx.scale(sc, sc);

    // Subtle tiny fire discharge pulse
    if (t.fireKick > 0.12) {
      const pr = 5 + (1 - t.fireKick) * 4;
      ctx.strokeStyle = `rgba(78, 226, 236, ${t.fireKick * 0.7})`;
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(0, 0, pr, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Dark ink contrast backing ring so the micro crosshair stays legible on bright rice paper
    ctx.strokeStyle = 'rgba(20, 16, 12, 0.78)';
    ctx.lineWidth = 2.0;
    ctx.beginPath();
    ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
    ctx.stroke();

    // Rotating delicate outer micro-ring with 4 cardinal ticks (total diameter ~10px)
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

    // Crisp razor center dot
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

    setContextLost(false);
    setBossBannerName(null);
    setHud({
      hp: MAX_HP,
      maxHp: MAX_HP,
      remaining: stage.totalEnemies,
      killed: 0,
      breached: 0,
      total: stage.totalEnemies,
      bossActive: false,
      bossName: stage.bossName ?? '九天魔尊',
      bossHp: stage.bossHp ?? 15,
      bossMaxHp: stage.bossHp ?? 15,
    });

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

    const engine = new BattleEngine(mount, stage, {
      onHudUpdate: (snap) => setHud(snap),
      onPlayerDamage: () => setDamageFlashKey((k) => k + 1),
      onBossAppear: (name) => {
        setBossBannerName(name);
        window.setTimeout(() => setBossBannerName(null), 2700);
      },
      onStageClear: (killed, total) => callbacksRef.current.onStageClear(killed, total),
      onGameOver: (killed, total) => callbacksRef.current.onGameOver(killed, total),
      onContextLost: () => setContextLost(true),
      onCrosshairFrame: (tel) => {
        const cr = crosshairRef.current;
        cr.x = tel.x;
        cr.y = tel.y;
        cr.locked = tel.locked;
        cr.lockedScreenX = tel.lockedScreenX;
        cr.lockedScreenY = tel.lockedScreenY;
        cr.fireKick = tel.fireKick;

        if (hudCtx) {
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          hudCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
          drawBaguaCrosshair(
            hudCtx,
            mount.clientWidth,
            mount.clientHeight,
            cr,
            gameStateRef.current === 'BATTLE_SCREEN',
          );
        }
      },
    });
    engineRef.current = engine;

    return () => {
      window.removeEventListener('resize', syncHudCanvasSize);
      engine.dispose();
      engineRef.current = null;
    };
  }, [stage, battleKey]);

  const isPlaying = gameState === 'BATTLE_SCREEN';
  const darkSky = stage.isDarkSky;
  const textShadowClass = darkSky ? 'hud-text-dark-shadow' : 'hud-text-light-shadow';
  const primaryHudColor = darkSky ? 'text-[#f6ead0]' : 'text-[#1E1B18]';
  const bossPct = Math.max(0, Math.min(100, (hud.bossHp / Math.max(1, hud.bossMaxHp)) * 100));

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

  return (
    <div
      className={`relative w-full h-full overflow-hidden bg-[#d5bc8f] ${
        isPlaying ? 'cursor-none' : 'cursor-default'
      }`}
    >
      {/* Dedicated empty Three.js WebGL mount container */}
      <div
        ref={mountRef}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        className="w-full h-full"
      />

      {/* 2D HUD Canvas for Rotating Golden Bagua Crosshair */}
      <canvas
        id="hud-canvas"
        ref={hudCanvasRef}
        className="pointer-events-none fixed inset-0 w-full h-full z-20"
      />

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

      {/* TOP HUD LAYER (Zero backdrop-filter over WebGL; authentic painted scroll look!) */}
      <div className="pointer-events-none fixed top-0 left-0 right-0 z-30 px-4 sm:px-7 pt-3.5 sm:pt-5 flex items-start justify-between gap-4">
        {/* Top-Left: 3 Emerald Protective Qi Jade Orbs */}
        <div className="flex flex-col items-start gap-1">
          <div className="flex items-center gap-1.5 sm:gap-2">
            {Array.from({ length: MAX_HP }).map((_, i) => (
              <JadeQiOrb key={i} active={i < hud.hp} index={i} />
            ))}
          </div>
          <span
            className={`text-[11px] font-semibold tracking-[0.2em] pl-0.5 ${
              darkSky ? 'text-[#cde7dc]/90' : 'text-[#2b241d]/85'
            } ${textShadowClass}`}
          >
            護體真氣 {hud.hp}/{hud.maxHp}
          </span>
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

          {/* Boss HP Bar (Stage 9「九天魔尊」) */}
          {hud.bossActive && (
            <div className="mt-3 w-[min(72vw,420px)] flex flex-col items-center">
              <div className="w-full flex items-baseline justify-between text-xs sm:text-sm font-bold tracking-[0.18em] text-[#fce7bc] hud-text-dark-shadow mb-1">
                <span className="font-brush text-lg sm:text-xl text-[#ff6f59]">
                  {hud.bossName}
                </span>
                <span className="tabular-nums">
                  {hud.bossHp} / {hud.bossMaxHp}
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
                第 {stage.id} 層 · {stage.realm}
              </div>
            </div>
            {/* Authentic tiny vertical vermilion seal stamp */}
            <div className="w-7 h-11 bg-[#A83226] border border-[#f5dfa9]/55 flex items-center justify-center shadow shrink-0">
              <span className="writing-vertical text-[11px] font-bold tracking-[0.14em] text-[#f9ecd0]">
                {stage.realm}
              </span>
            </div>
          </div>

          <div className="pointer-events-auto cursor-auto flex items-center gap-2">
            <button
              type="button"
              onClick={onToggleMute}
              className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/88 text-[#f2e2be] border border-[#e8bc52]/45 hover:border-[#e8bc52] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
              aria-label={isMuted ? '開啟音效' : '靜音'}
            >
              {isMuted ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{isMuted ? '靜音' : '音效'}</span>
            </button>
            <button
              type="button"
              onClick={onReturnMap}
              className="px-2.5 py-1 text-xs font-semibold bg-[#1d1813]/88 text-[#f2e2be] border border-[#e8bc52]/45 hover:border-[#e8bc52] transition-colors cursor-pointer whitespace-nowrap"
            >
              返回九天圖
            </button>
          </div>
        </div>
      </div>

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

      {/* Subtle Bottom Helper Text (Desktop) & Touch Strafe Controls (Mobile) */}
      {isPlaying && (
        <>
          <div className="pointer-events-none hidden md:flex fixed bottom-3 left-1/2 -translate-x-1/2 z-20 px-4 py-1 bg-[#1b1612]/72 border border-[#e8bc52]/25 text-[11.5px] tracking-[0.16em] text-[#e9d9b4] whitespace-nowrap">
            A / D 或 ← / → 橫移閃避妖彈　·　滑鼠精準瞄準　·　左鍵（或空白鍵）連發劍氣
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

      {/* STAGE_CLEAR OVERLAY — Dramatic Vermilion Square Seal 「斬妖成功」 */}
      {gameState === 'STAGE_CLEAR' && (
        <div className="fixed inset-0 z-40 bg-[#16110c]/42 flex flex-col items-center justify-center pointer-events-none">
          <div className="animate-seal-slam relative w-52 h-52 sm:w-60 sm:h-60 bg-[#A83226]/95 border-[6px] border-[#f4dfba]/25 shadow-[0_18px_60px_rgba(68,12,8,0.72)] p-3 flex items-center justify-center">
            {/* Traditional double-line carved square seal border */}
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
          <div className="mt-6 px-6 py-2 bg-[#1a140f]/92 border border-[#e8bc52]/65 text-[#f6e5c0] text-sm tracking-[0.24em] tabular-nums">
            第 {stage.id} 層・{stage.name} 已平　|　斬殺 {hud.killed} / {hud.total}　|　即將登臨上一層
          </div>
        </div>
      )}

      {/* GAME_OVER OVERLAY — 「真氣耗盡」 */}
      {gameState === 'GAME_OVER' && (
        <div className="fixed inset-0 z-40 bg-[#120e0b]/72 flex items-center justify-center p-6 cursor-auto">
          <div className="animate-scroll-unfurl parchment-panel max-w-md w-full px-8 py-9 text-center">
            <div className="text-xs tracking-[0.28em] text-[#A83226] font-bold">
              第 {stage.id} 層 · {stage.realm} · {stage.name}
            </div>
            <h2 className="font-brush text-[58px] leading-tight text-[#1E1B18] tracking-[0.18em] mt-2">
              真氣耗盡
            </h2>
            <div className="w-24 h-[2px] bg-[#1E1B18]/45 mx-auto my-3" />
            <p className="text-sm text-[#4A443D] leading-relaxed tabular-nums">
              此役斬除妖魔 {hud.killed} / {hud.total} 名。調息凝神，再御仙劍斬妖除魔。
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onRetryStage}
                className="vermilion-brush-btn px-8 py-3 font-brush text-2xl tracking-[0.18em] cursor-pointer whitespace-nowrap"
              >
                再戰此關
              </button>
              <button
                type="button"
                onClick={onReturnMap}
                className="ink-brush-btn px-6 py-3 text-sm font-semibold tracking-[0.16em] cursor-pointer whitespace-nowrap"
              >
                返回九天圖
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ALL_CLEAR OVERLAY — Stage 9 Cleared 「飛升九重天・全破」 */}
      {gameState === 'ALL_CLEAR' && (
        <div className="fixed inset-0 z-40 bg-[#0d0a08]/78 flex items-center justify-center p-6 cursor-auto">
          <div className="animate-scroll-unfurl parchment-panel max-w-lg w-full px-9 py-10 text-center">
            <div className="mx-auto w-14 h-14 bg-[#A83226] border-2 border-[#f4dfba] flex items-center justify-center shadow-lg mb-4 -rotate-3">
              <span className="font-brush text-2xl text-[#fbf0d8] leading-none">
                飛升
              </span>
            </div>
            <div className="text-xs font-bold tracking-[0.3em] text-[#8a5d1c]">
              三界九地之圖 ・ 功德圓滿
            </div>
            <h2 className="font-brush text-[48px] sm:text-[54px] leading-tight text-[#1E1B18] tracking-[0.14em] mt-2">
              飛升九重天・全破
            </h2>
            <div className="w-32 h-[2px] bg-[#A83226]/65 mx-auto my-4" />
            <p className="text-[15px] text-[#3a3126] leading-relaxed">
              九天魔尊伏誅，妖氛盡散。劍修沿寶塔中軸踏破人、靈、仙三界九重樓閣，證道無色界巔！
            </p>
            <div className="mt-5 pt-4 border-t border-[#4A443D]/25 flex items-center justify-center gap-8 text-sm text-[#2b231a] tabular-nums">
              <div>
                <div className="text-xs text-[#6a5a44]">通關層數</div>
                <div className="font-bold text-lg mt-0.5">9 / 9 層</div>
              </div>
              <div className="h-8 w-px bg-[#4A443D]/25" />
              <div>
                <div className="text-xs text-[#6a5a44]">累計斬妖</div>
                <div className="font-bold text-lg mt-0.5">{totalSlainAllStages} 名</div>
              </div>
            </div>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3.5">
              <button
                type="button"
                onClick={onRestartAll}
                className="vermilion-brush-btn px-8 py-3 font-brush text-2xl tracking-[0.18em] cursor-pointer whitespace-nowrap"
              >
                重頭再戰
              </button>
              <button
                type="button"
                onClick={onReturnMap}
                className="ink-brush-btn px-6 py-3 text-sm font-semibold tracking-[0.16em] cursor-pointer whitespace-nowrap"
              >
                覽九天全卷
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
