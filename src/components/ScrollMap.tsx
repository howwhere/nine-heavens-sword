import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Backpack, BookOpen, Download, KeyRound, Maximize2, Minimize2, Settings, Shield } from 'lucide-react';
import {
  CUSTOM_MAP_URL,
  OFFLINE_DOWNLOAD_FILENAME,
  OFFLINE_DOWNLOAD_PATH,
  STAGES,
  CHINESE_NUMERALS,
  type StageConfig,
} from '../data/stages';
import { useOfflineDownload } from '../game/offlineDownload';
import {
  getStageBossAttack,
  getStageBossHp,
  getStageEnemyAttack,
  getStageEnemyHp,
} from '../data/rpg';
import {
  AXIS_X,
  SCROLL_H,
  SCROLL_W,
  createProceduralScrollCanvas,
  drawMapOverlay,
  getNodeY,
} from '../game/mapPainter';
import { soundEngine } from '../game/audio';

interface ScrollMapProps {
  unlockedStage: number; // 1..9
  clearedStages: Set<number>;
  selectedStage: number; // 1..9
  ascendFromStage: number | null; // if non-null, animate straight up from N-1 -> N
  playerLevel: number;
  spiritStones: number;
  statPoints: number;
  bunkerClearedCount: number;
  isFullscreen: boolean;
  onAscendComplete: () => void;
  onSelectStage: (stageId: number) => void;
  onEnterStage: (stageId: number) => void;
  onOpenBunkerMenu: () => void;
  onOpenHub: () => void;
  onOpenTransfer: () => void;
  onOpenSettings: () => void;
  onOpenControlsGuide: () => void;
  onToggleFullscreen: () => void;
  onHardReset: () => void;
}

type MapArtMode = 'antique' | 'procedural';

const ASCEND_DELAY_MS = 260;
const ASCEND_DURATION_MS = 1220;

export const ScrollMap: React.FC<ScrollMapProps> = ({
  unlockedStage,
  clearedStages,
  selectedStage,
  ascendFromStage,
  playerLevel,
  spiritStones,
  statPoints,
  bunkerClearedCount,
  isFullscreen,
  onAscendComplete,
  onSelectStage,
  onEnterStage,
  onOpenBunkerMenu,
  onOpenHub,
  onOpenTransfer,
  onOpenSettings,
  onOpenControlsGuide,
  onToggleFullscreen,
  onHardReset,
}) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const proceduralCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const customImageRef = useRef<HTMLImageElement | null>(null);

  const [hasCustomImage, setHasCustomImage] = useState(false);
  const [artMode, setArtMode] = useState<MapArtMode>(
    CUSTOM_MAP_URL ? 'antique' : 'procedural',
  );
  const [hoveredStage, setHoveredStage] = useState<number | null>(null);
  const [isAscending, setIsAscending] = useState(Boolean(ascendFromStage));
  const [ctaReady, setCtaReady] = useState(!ascendFromStage);
  const [confirmHardReset, setConfirmHardReset] = useState(false);
  const { showOfflineDownload, downloadState, handleDownloadOffline } =
    useOfflineDownload();

  // Mutable animation state inside ref so rAF loop stays allocation-free and smooth
  const animRef = useRef({
    playerY: getNodeY(ascendFromStage ?? selectedStage),
    startY: getNodeY(ascendFromStage ?? selectedStage),
    targetY: getNodeY(selectedStage),
    ascendStartedAt: 0,
    ascendActive: Boolean(ascendFromStage),
    ascendSoundPlayed: false,
    arrivalPulse: 0,
    arrivalY: getNodeY(selectedStage),
    unlockedStage,
    clearedStages,
    selectedStage,
    hoveredStage: null as number | null,
    artMode: (CUSTOM_MAP_URL ? 'antique' : 'procedural') as MapArtMode,
  });

  useEffect(() => {
    animRef.current.unlockedStage = unlockedStage;
    animRef.current.clearedStages = clearedStages;
    animRef.current.selectedStage = selectedStage;
    animRef.current.hoveredStage = hoveredStage;
    animRef.current.artMode = artMode;
    if (!animRef.current.ascendActive) {
      animRef.current.targetY = getNodeY(selectedStage);
    }
  }, [unlockedStage, clearedStages, selectedStage, hoveredStage, artMode]);

  // Helper to scroll viewport vertically to center a given logical scroll Y coordinate
  const scrollToLogicalY = useCallback(
    (logicalY: number, behavior: ScrollBehavior = 'auto') => {
      const container = scrollContainerRef.current;
      const canvas = canvasRef.current;
      if (!container || !canvas) return;

      const scale = canvas.clientHeight / SCROLL_H;
      if (!scale || !Number.isFinite(scale)) return;

      const canvasOffsetTop = canvas.offsetTop;
      const pixelY = canvasOffsetTop + logicalY * scale;
      const desiredTop = pixelY - container.clientHeight * 0.52;
      const maxTop = container.scrollHeight - container.clientHeight;
      const clamped = Math.max(0, Math.min(maxTop, desiredTop));
      container.scrollTo({ top: clamped, behavior });
    },
    [],
  );

  // Build procedural antique scroll once + optionally load CUSTOM_MAP_URL
  useEffect(() => {
    proceduralCanvasRef.current = createProceduralScrollCanvas();

    if (CUSTOM_MAP_URL && CUSTOM_MAP_URL.trim().length > 0) {
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        customImageRef.current = img;
        setHasCustomImage(true);
      };
      img.onerror = () => {
        customImageRef.current = null;
        setHasCustomImage(false);
        setArtMode('procedural');
      };
      img.src = CUSTOM_MAP_URL;
    }
  }, []);

  // Trigger vertical ascent animation when returning after clearing a stage
  useEffect(() => {
    if (ascendFromStage !== null && ascendFromStage !== selectedStage) {
      const fromY = getNodeY(ascendFromStage);
      const toY = getNodeY(selectedStage);
      animRef.current.playerY = fromY;
      animRef.current.startY = fromY;
      animRef.current.targetY = toY;
      animRef.current.ascendStartedAt = performance.now();
      animRef.current.ascendActive = true;
      animRef.current.ascendSoundPlayed = false;
      animRef.current.arrivalPulse = 0;
      setIsAscending(true);
      setCtaReady(false);

      // Immediately frame scroll on the previous node before climbing
      requestAnimationFrame(() => scrollToLogicalY(fromY, 'auto'));
    } else {
      const targetY = getNodeY(selectedStage);
      animRef.current.playerY = targetY;
      animRef.current.targetY = targetY;
      animRef.current.ascendActive = false;
      setIsAscending(false);
      setCtaReady(true);

      requestAnimationFrame(() => scrollToLogicalY(targetY, 'auto'));
    }
  }, [ascendFromStage, selectedStage, scrollToLogicalY]);

  // Main 2D map canvas render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(SCROLL_W * dpr);
    canvas.height = Math.round(SCROLL_H * dpr);

    let rafId = 0;
    let lastNow = performance.now();

    const frame = (now: number) => {
      const dt = Math.min(0.05, (now - lastNow) / 1000);
      lastNow = now;
      const tSec = now / 1000;
      const st = animRef.current;

      // Update vertical ascent tween (strictly Y-axis only!)
      if (st.ascendActive) {
        const elapsed = now - st.ascendStartedAt;
        if (elapsed >= ASCEND_DELAY_MS) {
          if (!st.ascendSoundPlayed) {
            st.ascendSoundPlayed = true;
            soundEngine.playAscend();
          }
          const raw = Math.min(1, (elapsed - ASCEND_DELAY_MS) / ASCEND_DURATION_MS);
          // Smooth cubic ease-in-out
          const eased =
            raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
          st.playerY = st.startY + (st.targetY - st.startY) * eased;

          // Keep scroll viewport smoothly centered on the ascending swordsman
          scrollToLogicalY(st.playerY, 'auto');

          if (raw >= 1) {
            st.playerY = st.targetY;
            st.ascendActive = false;
            st.arrivalPulse = 1;
            st.arrivalY = st.targetY;
            soundEngine.playClearBell(false);
            setIsAscending(false);
            setCtaReady(true);
            onAscendComplete();
          }
        }
      } else {
        // Gentle smooth vertical glide when clicking another unlocked floor
        const diff = st.targetY - st.playerY;
        if (Math.abs(diff) > 0.25) {
          st.playerY += diff * (1 - Math.exp(-10 * dt));
        } else {
          st.playerY = st.targetY;
        }
      }

      if (st.arrivalPulse > 0) {
        st.arrivalPulse = Math.max(0, st.arrivalPulse - dt * 0.92);
      }

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // Draw scroll background: authentic custom scroll image or procedural hand-painted scroll
      const img = customImageRef.current;
      if (st.artMode === 'antique' && img && img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, 0, 0, SCROLL_W, SCROLL_H);
        // Subtle warm antique vignette along left/right silk edge
        const edge = ctx.createLinearGradient(0, 0, SCROLL_W, 0);
        edge.addColorStop(0, 'rgba(30, 22, 14, 0.24)');
        edge.addColorStop(0.04, 'rgba(30, 22, 14, 0)');
        edge.addColorStop(0.96, 'rgba(30, 22, 14, 0)');
        edge.addColorStop(1, 'rgba(30, 22, 14, 0.24)');
        ctx.fillStyle = edge;
        ctx.fillRect(0, 0, SCROLL_W, SCROLL_H);
      } else if (proceduralCanvasRef.current) {
        ctx.drawImage(proceduralCanvasRef.current, 0, 0, SCROLL_W, SCROLL_H);
      }

      // Draw strictly vertical golden pillar, 9 aligned nodes, and ink swordsman
      drawMapOverlay(ctx, {
        time: tSec,
        unlockedStage: st.unlockedStage,
        clearedStages: st.clearedStages,
        selectedStage: st.selectedStage,
        hoveredStage: st.hoveredStage,
        playerY: st.playerY,
        isAscending: st.ascendActive,
        arrivalPulse: st.arrivalPulse,
        arrivalY: st.arrivalY,
      });

      ctx.restore();
      rafId = requestAnimationFrame(frame);
    };

    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [onAscendComplete, scrollToLogicalY]);

  // Hit-test pointer against the 9 vertical nodes & their side plaques
  const findStageAtEvent = (e: React.MouseEvent<HTMLCanvasElement>): number | null => {
    const canvas = canvasRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    const lx = ((e.clientX - rect.left) / rect.width) * SCROLL_W;
    const ly = ((e.clientY - rect.top) / rect.height) * SCROLL_H;

    for (const st of STAGES) {
      const ny = getNodeY(st.id);
      const dy = Math.abs(ly - ny);
      if (dy <= 30) {
        // Central golden pedestal OR alternating flanking label
        if (Math.abs(lx - AXIS_X) <= 44) return st.id;
        const side = st.id % 2 === 1 ? 1 : -1;
        if (side === 1 && lx >= AXIS_X + 20 && lx <= AXIS_X + 185) return st.id;
        if (side === -1 && lx <= AXIS_X - 20 && lx >= AXIS_X - 185) return st.id;
      }
    }
    return null;
  };

  const handleCanvasMove = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isAscending) return;
    const hit = findStageAtEvent(e);
    if (hit !== hoveredStage) {
      setHoveredStage(hit);
    }
  };

  const handleCanvasClick = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (isAscending) return;
    const hit = findStageAtEvent(e);
    if (hit !== null && hit <= unlockedStage) {
      if (hit === selectedStage) {
        onEnterStage(hit);
      } else {
        onSelectStage(hit);
        scrollToLogicalY(getNodeY(hit), 'smooth');
      }
    }
  };

  const focusStage: StageConfig =
    STAGES.find((s) => s.id === (hoveredStage ?? selectedStage)) ?? STAGES[0];
  const activeStage: StageConfig =
    STAGES.find((s) => s.id === selectedStage) ?? STAGES[0];
  const isFocusLocked = focusStage.id > unlockedStage;

  const handleJumpStage = (stageId: number) => {
    if (isAscending) return;
    scrollToLogicalY(getNodeY(stageId), 'smooth');
    if (stageId <= unlockedStage) {
      onSelectStage(stageId);
    }
  };

  return (
    <div className="relative w-full h-full silk-mounting-bg overflow-hidden flex items-center justify-center">
      {/* Subtle antique corner golden framing lines on desktop */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden lg:block fixed inset-5 border border-[#e8bc52]/18"
      />

      {/* LEFT DESKTOP COLOPHON — Quiet calligraphy directly on silk mounting */}
      <aside className="hidden xl:flex flex-col justify-between gap-4 fixed left-10 top-7 bottom-7 w-[264px] z-20 overflow-y-auto overflow-x-hidden pr-1 scroll-viewport">
        <div>
          <div className="flex items-start gap-4">
            <h1 className="font-brush text-[38px] 2xl:text-[46px] leading-[1.05] text-[#f1e1bf] tracking-[0.14em] writing-vertical select-none drop-shadow-[0_4px_12px_rgba(0,0,0,0.7)]">
              三界御劍行
            </h1>
            <div className="flex flex-col items-center gap-2.5 pt-1.5">
              <div className="w-7 h-15 bg-[#A83226] border border-[#f2d79c]/45 flex items-center justify-center shadow-md">
                <span className="writing-vertical text-[12px] font-bold tracking-[0.18em] text-[#f9ebd0]">
                  斬妖印
                </span>
              </div>
              <p className="writing-vertical text-[12.5px] tracking-[0.24em] text-[#cbb68e]/85 leading-relaxed">
                三界九天圖・直上九霄
              </p>
            </div>
          </div>

          <div className="mt-4 2xl:mt-6 pt-3 2xl:pt-4 border-t border-[#e8bc52]/20 space-y-1.5 text-[13px] text-[#d6c29c]/85 leading-relaxed">
            <div className="flex items-center justify-between tabular-nums text-[#f2dfb8] font-semibold">
              <span>修為 Lv.{playerLevel}</span>
              <span className="text-[#ffd966]">靈石 {spiritStones}</span>
            </div>
            <p className="tabular-nums text-[#cbb68e] text-[12px]">
              已破關數：{clearedStages.size} / 9 層
            </p>
            <div className="pt-1.5 flex flex-col gap-1.5">
              <button
                type="button"
                disabled={isAscending}
                onClick={onOpenBunkerMenu}
                className="w-full vermilion-brush-btn px-3.5 py-2 text-[12.5px] font-bold tracking-[0.12em] flex items-center justify-between disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <span className="flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-[#fde2a0] shrink-0" />
                  <span>秘境伏魔｜掩體破陣</span>
                </span>
                <span className="text-[10.5px] text-[#fdecc8]/90 tabular-nums">
                  {bunkerClearedCount}/9
                </span>
              </button>
              <button
                type="button"
                disabled={isAscending}
                onClick={onOpenHub}
                className="w-full ink-brush-btn px-3.5 py-2 text-[13px] font-bold tracking-[0.16em] flex items-center justify-between disabled:opacity-45 cursor-pointer whitespace-nowrap"
              >
                <span className="flex items-center gap-2">
                  <Backpack className="w-4 h-4 text-[#e8bc52]" />
                  <span>洞府整備</span>
                </span>
                {statPoints > 0 ? (
                  <span className="px-1.5 py-0.5 text-[11px] leading-none bg-[#A83226] text-[#fbf0d8] tabular-nums">
                    +{statPoints}
                  </span>
                ) : (
                  <span className="text-[11px] text-[#c8b288]">屬性・裝備・仙坊</span>
                )}
              </button>
              <button
                type="button"
                disabled={isAscending}
                onClick={onOpenTransfer}
                className="w-full px-3 py-1.5 text-[12px] tracking-[0.14em] text-[#e6d5b2] bg-[#14100d]/85 border border-[#e8bc52]/35 hover:border-[#e8bc52]/80 disabled:opacity-45 transition-colors flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#e8bc52]" />
                <span>引魂玉簡（跨裝置存檔）</span>
              </button>
              {showOfflineDownload && (
                <div className="space-y-1">
                  <button
                    type="button"
                    onClick={handleDownloadOffline}
                    disabled={downloadState === 'downloading'}
                    className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 text-[12px] tracking-[0.1em] text-[#f4e2bd] bg-[#1b140d]/90 border border-[#e8bc52]/50 hover:border-[#ffd966] hover:bg-[#e8bc52]/14 disabled:opacity-60 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <Download className="w-3.5 h-3.5 text-[#e8bc52] shrink-0" />
                    <span>
                      {downloadState === 'downloading'
                        ? '下載準備中…'
                        : downloadState === 'done'
                          ? '已開始下載單檔版'
                          : '下載離線版（單檔 HTML）'}
                    </span>
                  </button>
                  {downloadState === 'error' && (
                    <p className="text-[11px] leading-relaxed text-[#e09d8f]">
                      預覽環境可能限制直接下載，請改試
                      <a
                        href={OFFLINE_DOWNLOAD_PATH}
                        download={OFFLINE_DOWNLOAD_FILENAME}
                        className="mx-1 text-[#f2d07e] underline underline-offset-2"
                      >
                        直接連結
                      </a>
                      ，或至 GitHub Releases 取得。
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Minimal quiet controls legend & utility controls */}
        <div className="space-y-2.5 shrink-0">
          <div className="pt-3 border-t border-[#e8bc52]/18 space-y-0.5 text-[11.5px] text-[#bfa982]/80">
            <div className="text-[#e2cfab] font-semibold tracking-wider mb-1">
              御劍操控
            </div>
            <div>A / D 或 ← / →　橫移 · Space / Shift 翻滾</div>
            <div>滑鼠瞄準 · 按住左鍵連發（要害 1.5×）</div>
            <div>Q / 1 回血丹 · E / 2 暴氣散</div>
            <div>秘境：右鍵 / F / 3 五雷符 · 劍氣可劈彈</div>
          </div>

          <div className="flex flex-wrap items-center gap-2 pt-0.5">
            {hasCustomImage && (
              <div className="flex items-center bg-[#14100d]/85 border border-[#e8bc52]/30 p-0.5 text-[12px]">
                <button
                  type="button"
                  onClick={() => setArtMode('antique')}
                  className={`px-2.5 py-1 transition-colors whitespace-nowrap cursor-pointer ${
                    artMode === 'antique'
                      ? 'bg-[#e8bc52]/22 text-[#f6e4bc]'
                      : 'text-[#a89472] hover:text-[#e8d6b0]'
                  }`}
                >
                  古卷原圖
                </button>
                <button
                  type="button"
                  onClick={() => setArtMode('procedural')}
                  className={`px-2.5 py-1 transition-colors whitespace-nowrap cursor-pointer ${
                    artMode === 'procedural'
                      ? 'bg-[#e8bc52]/22 text-[#f6e4bc]'
                      : 'text-[#a89472] hover:text-[#e8d6b0]'
                  }`}
                >
                  水墨手繪
                </button>
              </div>
            )}
            <button
              type="button"
              onClick={onOpenControlsGuide}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-[#e6d5b2] bg-[#14100d]/85 border border-[#e8bc52]/30 hover:border-[#e8bc52]/70 transition-colors cursor-pointer whitespace-nowrap"
              aria-label="開啟操作說明"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span>操作說明</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-[#e6d5b2] bg-[#14100d]/85 border border-[#e8bc52]/30 hover:border-[#e8bc52]/70 transition-colors cursor-pointer whitespace-nowrap"
              aria-label="開啟仙府設定"
            >
              <Settings className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span>設定</span>
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] text-[#e6d5b2] bg-[#14100d]/85 border border-[#e8bc52]/30 hover:border-[#e8bc52]/70 transition-colors cursor-pointer whitespace-nowrap"
              aria-label={isFullscreen ? '退出全屏' : '切換全螢幕'}
              title={isFullscreen ? '退出全屏 (ESC)' : '切換全螢幕'}
            >
              {isFullscreen ? (
                <Minimize2 className="w-3.5 h-3.5 text-[#e8bc52]" />
              ) : (
                <Maximize2 className="w-3.5 h-3.5 text-[#e8bc52]" />
              )}
              <span>{isFullscreen ? '退出全屏' : '全螢幕'}</span>
            </button>
          </div>
        </div>
      </aside>

      {/* MOBILE / COMPACT TOP BAR (hidden on xl where left colophon shows) */}
      <div className="xl:hidden fixed top-0 left-0 right-0 z-30">
        <header className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5 px-3 sm:px-4 py-2 bg-[#191410]/94 border-b border-[#e8bc52]/25">
          <div className="flex items-center gap-2 min-w-0">
            <span className="font-brush text-xl sm:text-2xl tracking-[0.1em] text-[#f4e5c3] whitespace-nowrap">
              三界御劍行
            </span>
            <span className="text-[11px] text-[#f4c856] tabular-nums whitespace-nowrap">
              Lv.{playerLevel} · {spiritStones}石
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              disabled={isAscending}
              onClick={onOpenBunkerMenu}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-bold text-[#fbf0d8] bg-[#A83226] border border-[#f2d79c]/70 hover:bg-[#be3b2e] disabled:opacity-45 whitespace-nowrap cursor-pointer"
              title="秘境伏魔｜掩體破陣"
            >
              <Shield className="w-3.5 h-3.5 text-[#fde2a0]" />
              <span className="hidden lg:inline">秘境伏魔｜掩體破陣</span>
              <span className="lg:hidden">秘境伏魔</span>
            </button>
            <button
              type="button"
              disabled={isAscending}
              onClick={onOpenHub}
              className="flex items-center gap-1 px-2 sm:px-2.5 py-1 text-xs font-bold text-[#fbf0d8] bg-[#2a2016] border border-[#e8bc52]/70 hover:border-[#ffd966] disabled:opacity-45 whitespace-nowrap cursor-pointer"
            >
              <Backpack className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span>洞府</span>
              {statPoints > 0 && (
                <span className="px-1 text-[10px] leading-tight bg-[#A83226] text-[#fbf0d8] tabular-nums">
                  +{statPoints}
                </span>
              )}
            </button>
            <button
              type="button"
              disabled={isAscending}
              onClick={onOpenTransfer}
              className="p-1.5 text-[#e8d6b0] border border-[#e8bc52]/35 hover:border-[#e8bc52]/75 cursor-pointer"
              title="引魂玉簡（跨裝置存檔）"
              aria-label="引魂玉簡（跨裝置存檔）"
            >
              <KeyRound className="w-3.5 h-3.5 text-[#e8bc52]" />
            </button>
            {hasCustomImage && (
              <button
                type="button"
                onClick={() =>
                  setArtMode((m) => (m === 'antique' ? 'procedural' : 'antique'))
                }
                className="hidden md:inline-block px-2 py-1 text-xs text-[#e8d6b0] border border-[#e8bc52]/35 hover:border-[#e8bc52]/75 whitespace-nowrap cursor-pointer"
              >
                {artMode === 'antique' ? '手繪卷' : '古卷圖'}
              </button>
            )}
            {showOfflineDownload && (
              <button
                type="button"
                onClick={handleDownloadOffline}
                disabled={downloadState === 'downloading'}
                className="flex items-center gap-1 px-2 py-1 text-xs text-[#f4e2bd] bg-[#241b12] border border-[#e8bc52]/55 hover:border-[#ffd966] disabled:opacity-60 whitespace-nowrap cursor-pointer"
                title="下載離線單檔 HTML（Windows 雙擊即玩）"
                aria-label="下載離線單檔 HTML"
              >
                <Download className="w-3.5 h-3.5 text-[#e8bc52] shrink-0" />
                <span className="hidden sm:inline">
                  {downloadState === 'downloading'
                    ? '下載中'
                    : downloadState === 'done'
                      ? '已下載'
                      : '離線版'}
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenControlsGuide}
              className="flex items-center gap-1 px-2 py-1 text-xs text-[#e8d6b0] border border-[#e8bc52]/35 hover:border-[#e8bc52]/75 cursor-pointer whitespace-nowrap"
              aria-label="開啟操作說明"
              title="操作說明"
            >
              <BookOpen className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span className="hidden sm:inline">說明</span>
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex items-center gap-1 px-2 py-1 text-xs text-[#e8d6b0] border border-[#e8bc52]/35 hover:border-[#e8bc52]/75 cursor-pointer whitespace-nowrap"
              aria-label="開啟仙府設定"
              title="仙府設定"
            >
              <Settings className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span className="hidden sm:inline">設定</span>
            </button>
            <button
              type="button"
              onClick={onToggleFullscreen}
              className="flex items-center gap-1 px-2 py-1 text-xs text-[#e8d6b0] border border-[#e8bc52]/35 hover:border-[#e8bc52]/75 cursor-pointer whitespace-nowrap"
              aria-label={isFullscreen ? '退出全屏' : '切換全螢幕'}
              title={isFullscreen ? '退出全屏' : '切換全螢幕'}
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
          </div>
        </header>
        {showOfflineDownload && downloadState === 'error' && (
          <div className="px-4 py-1.5 bg-[#221612]/95 border-b border-[#a83226]/60 text-[11px] text-[#f0c7b8] text-center">
            預覽環境可能限制下載，請試
            <a
              href={OFFLINE_DOWNLOAD_PATH}
              download={OFFLINE_DOWNLOAD_FILENAME}
              className="mx-1 text-[#f2d07e] underline underline-offset-2"
            >
              直接連結
            </a>
            或至 GitHub Releases 下載。
          </div>
        )}
      </div>

      {/* CENTER VERTICAL HANGING SCROLL VIEWPORT */}
      <div
        ref={scrollContainerRef}
        className="scroll-viewport relative w-full h-full overflow-y-auto overflow-x-hidden flex justify-center pt-16 xl:pt-10 pb-36"
      >
        <div className="relative flex flex-col items-center shrink-0 w-[min(92vw,540px)]">
          {/* Top wooden hanging scroll roller */}
          <div className="w-[calc(100%+28px)] h-4 scroll-roller flex items-center justify-between rounded-[2px] z-10">
            <div className="w-4 h-5 jade-cap -ml-1 rounded-l-[2px] border-r border-[#22160a]" />
            <div className="w-4 h-5 jade-cap -mr-1 rounded-r-[2px] border-l border-[#22160a]" />
          </div>

          {/* Outer pale-gold brocade trim framing the vertical antique scroll */}
          <div className="w-full p-[6px] bg-gradient-to-b from-[#9c8254] via-[#806840] to-[#6a5432] shadow-[0_24px_70px_rgba(0,0,0,0.85)]">
            <div className="w-full border border-[#2a2015]/70 bg-[#d5bc8f]">
              <canvas
                id="map-canvas"
                ref={canvasRef}
                onMouseMove={handleCanvasMove}
                onMouseLeave={() => setHoveredStage(null)}
                onClick={handleCanvasClick}
                className={`block w-full h-auto aspect-[540/2360] ${
                  hoveredStage !== null && hoveredStage <= unlockedStage && !isAscending
                    ? 'cursor-pointer'
                    : 'cursor-grab'
                }`}
              />
            </div>
          </div>

          {/* Bottom wooden hanging scroll roller */}
          <div className="w-[calc(100%+36px)] h-6 scroll-roller flex items-center justify-between rounded-[3px] z-10">
            <div className="w-5 h-7 jade-cap -ml-1 rounded-l-[3px] border-r border-[#22160a]" />
            <div className="w-5 h-7 jade-cap -mr-1 rounded-r-[3px] border-l border-[#22160a]" />
          </div>
        </div>
      </div>

      {/* RIGHT DESKTOP STAGE INSPECTOR & VERTICAL LAYER INDEX */}
      <aside className="hidden xl:flex flex-col justify-between fixed right-10 top-10 bottom-10 w-[268px] z-20 pointer-events-none">
        {/* Focused floor briefing (quiet antique border, zero card-in-card nesting) */}
        <div className="pointer-events-auto pt-1 pb-5 border-b border-[#e8bc52]/22">
          <div className="flex items-center justify-between text-[12px] text-[#cbb68e] tracking-widest">
            <span>
              第 {focusStage.id} 層 · {focusStage.realm}
            </span>
            <span
              className={
                clearedStages.has(focusStage.id)
                  ? 'text-[#e8bc52]'
                  : isFocusLocked
                    ? 'text-[#8e8068]'
                    : 'text-[#e06a5c]'
              }
            >
              {clearedStages.has(focusStage.id)
                ? '已斬妖'
                : isFocusLocked
                  ? '尚未開啟'
                  : '當前樓層'}
            </span>
          </div>

          <h2 className="font-brush text-[34px] text-[#f4e5c3] tracking-[0.12em] mt-1.5 leading-tight">
            {focusStage.name}
          </h2>

          <div className="mt-4 space-y-2.5 text-[13px] leading-relaxed">
            <div className="flex justify-between gap-3">
              <span className="text-[#9e8b6a] shrink-0">界域景致</span>
              <span className="text-[#e6d6b5] text-right">{focusStage.atmosphere}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#9e8b6a] shrink-0">鎮守妖魔</span>
              <span className="text-[#e6d6b5] text-right">{focusStage.enemySummary}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#9e8b6a] shrink-0">妖魔特性</span>
              <span className="text-[#dfca9e] text-right">{focusStage.traitSummary}</span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#9e8b6a] shrink-0">關卡數量</span>
              <span className="text-[#e8bc52] tabular-nums text-right">
                共 {focusStage.totalEnemies} 名
              </span>
            </div>
            <div className="flex justify-between gap-3">
              <span className="text-[#9e8b6a] shrink-0">妖魔氣血 / 攻</span>
              <span className="text-[#f0c8be] tabular-nums text-right">
                {getStageEnemyHp(focusStage.id)} / {getStageEnemyAttack(focusStage.id)}
              </span>
            </div>
            {focusStage.hasBoss && (
              <div className="flex justify-between gap-3">
                <span className="text-[#e06a5c] shrink-0 font-semibold">魔王氣血 / 攻</span>
                <span className="text-[#ff8f75] font-semibold tabular-nums text-right">
                  {getStageBossHp(focusStage.id)} / {getStageBossAttack(focusStage.id)}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 9-Layer Vertical Quick Index (top = 9, bottom = 1) */}
        <nav
          aria-label="九重天樓層導覽"
          className="pointer-events-auto my-auto py-4 space-y-1"
        >
          <div className="text-[11px] tracking-[0.22em] text-[#a69270] mb-2">
            九重天中軸樓層（由上而下）
          </div>
          {[...STAGES].reverse().map((s) => {
            const locked = s.id > unlockedStage;
            const cleared = clearedStages.has(s.id);
            const active = s.id === selectedStage;
            return (
              <button
                key={s.id}
                type="button"
                onClick={() => handleJumpStage(s.id)}
                onMouseEnter={() => setHoveredStage(s.id)}
                onMouseLeave={() => setHoveredStage(null)}
                className={`w-full flex items-center justify-between px-2.5 py-1.5 text-[12.5px] transition-colors cursor-pointer whitespace-nowrap ${
                  active
                    ? 'bg-[#e8bc52]/18 text-[#fff1cf] border border-[#e8bc52]/55'
                    : locked
                      ? 'text-[#7f715a] hover:text-[#b4a180] border border-transparent'
                      : 'text-[#d9c59d] hover:bg-[#e8bc52]/10 border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2">
                  <span className="tabular-nums text-[11px] text-[#e8bc52]/85 w-4 text-left">
                    {CHINESE_NUMERALS[s.id - 1]}
                  </span>
                  <span>{s.name}</span>
                </span>
                <span className="text-[11px] tracking-wider">
                  {cleared ? (
                    <span className="text-[#e05a4b]">斬</span>
                  ) : active ? (
                    <span className="text-[#e8bc52]">所在</span>
                  ) : (
                    <span className="opacity-60">{s.realm}</span>
                  )}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Independent Hard Reset Trigger (opens inline two-step confirmation modal) */}
        <div className="pointer-events-auto flex items-center justify-between text-[12px] text-[#9b8969] pt-3 border-t border-[#e8bc52]/18">
          <span>滾輪可縱覽全卷</span>
          <button
            type="button"
            disabled={isAscending}
            onClick={() => setConfirmHardReset(true)}
            className="text-[#c9b38b] hover:text-[#f06d5e] underline underline-offset-4 disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            徹底洗髓
          </button>
        </div>
      </aside>

      {/* BOTTOM FOCAL CTA — Matches the reference scroll's bold ink-brush "進入關卡" button */}
      <div className="fixed bottom-0 left-0 right-0 z-30 pointer-events-none flex flex-col items-center pb-5 pt-10 bg-gradient-to-t from-[#14100c] via-[#14100c]/75 to-transparent">
        {isAscending ? (
          <div className="px-8 py-3 bg-[#1a1510]/94 border border-[#e8bc52]/45 text-[#f4dfaa] font-serif-tc tracking-[0.26em] text-sm">
            御劍登臨第 {activeStage.id} 層・{activeStage.name}……
          </div>
        ) : (
          <div
            className={`pointer-events-auto flex flex-col items-center gap-2 transition-all duration-300 ${
              ctaReady ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-3'
            }`}
          >
            <div className="xl:hidden text-xs tracking-[0.18em] text-[#e3cf9f]">
              第 {activeStage.id} 層 · {activeStage.realm} · {activeStage.name}（{activeStage.enemySummary}）
            </div>
            <button
              type="button"
              onClick={() => onEnterStage(activeStage.id)}
              className="vermilion-brush-btn px-11 py-3.5 flex items-center gap-3 cursor-pointer whitespace-nowrap"
            >
              <span className="font-brush text-[28px] leading-none tracking-[0.2em]">
                進入第 {activeStage.id} 關
              </span>
              <span className="h-5 w-px bg-[#f4d48a]/45" aria-hidden="true" />
              <span className="text-[14px] font-semibold tracking-[0.14em] text-[#fdecc8]">
                {activeStage.name}
              </span>
            </button>
            <div className="xl:hidden flex items-center gap-3 text-[11px] text-[#cbb68e]">
              <button
                type="button"
                onClick={() => setConfirmHardReset(true)}
                className="underline underline-offset-4 hover:text-[#f06d5e] cursor-pointer"
              >
                徹底洗髓（清空存檔）
              </button>
            </div>
          </div>
        )}
      </div>

      {/* INLINE TWO-STEP HARD RESET CONFIRMATION MODAL (Zero window.confirm) */}
      {confirmHardReset && (
        <div
          className="fixed inset-0 z-50 bg-[#120e0b]/84 flex items-center justify-center p-5 cursor-auto"
          onClick={() => setConfirmHardReset(false)}
          role="dialog"
          aria-modal="true"
          aria-labelledby="hard-reset-title"
        >
          <div
            className="animate-scroll-unfurl parchment-panel max-w-md w-full p-7 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="text-[11px] font-bold tracking-[0.28em] text-[#A83226]">
              危險操作・二次確認
            </div>
            <h2
              id="hard-reset-title"
              className="font-brush text-4xl text-[#1E1B18] tracking-[0.16em] mt-1.5"
            >
              徹底洗髓
            </h2>
            <div className="w-20 h-[2px] bg-[#A83226]/55 mx-auto my-3" />
            <p className="text-sm text-[#3f362b] leading-relaxed">
              此操作將<strong className="text-[#A83226]">永久清空全部本機存檔</strong>，包含修為等級（Lv.{playerLevel}）、屬性加點、靈石（{spiritStones}）、已購飛劍與道袍、隨身丹藥及所有關卡進度，且無法復原。
            </p>
            <p className="text-xs text-[#6e5d47] mt-2">
              建議先至「引魂玉簡」複製備份碼後再執行。
            </p>
            <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => setConfirmHardReset(false)}
                className="ink-brush-btn px-6 py-2.5 text-xs font-semibold tracking-[0.16em] cursor-pointer whitespace-nowrap"
              >
                暫且取消
              </button>
              <button
                type="button"
                onClick={() => {
                  setConfirmHardReset(false);
                  onHardReset();
                }}
                className="vermilion-brush-btn px-6 py-2.5 text-xs font-bold tracking-[0.14em] cursor-pointer whitespace-nowrap"
              >
                確認清空全部存檔
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
