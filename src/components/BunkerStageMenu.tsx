import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Backpack,
  BookOpen,
  Download,
  KeyRound,
  Lock,
  Maximize2,
  Minimize2,
  Minus,
  Plus,
  RotateCcw,
  Settings,
  Shield,
  Swords,
} from 'lucide-react';
import {
  CHINESE_NUMERALS,
  OFFLINE_DOWNLOAD_FILENAME,
  OFFLINE_DOWNLOAD_PATH,
  STAGES,
} from '../data/stages';
import { useOfflineDownload } from '../game/offlineDownload';
import {
  computeBackdropCropScale,
  getBunkerBackdropConfig,
  getBunkerBackdropUrl,
} from '../data/bunkerBackdrops';
import {
  BUNKER_COVER_HIT_PRESETS,
  BUNKER_COVER_MAX_HITS,
  BUNKER_COVER_MIN_HITS,
  BUNKER_TOTAL_ENEMIES,
  BUNKER_WAVE_INTERVAL,
  BUNKER_WAVE_SIZE,
  clampBunkerCoverHits,
  computeDerivedStats,
  getBunkerBossAttack,
  getBunkerBossHp,
  getBunkerCoverHp,
  getBunkerEnemyAttack,
  getBunkerEnemyHp,
  getBunkerHitsToKill,
  getUnarmoredBaseAttack,
  getUnarmoredMaxHp,
  type BunkerCoverMode,
} from '../data/rpg';
import type { SaveData } from '../game/saveManager';

interface BunkerStageMenuProps {
  saveData: SaveData;
  selectedBunkerStage: number;
  isFullscreen: boolean;
  onOpenSettings: () => void;
  onOpenControlsGuide: () => void;
  onToggleFullscreen: () => void;
  onSelectBunkerStage: (stageId: number) => void;
  onEnterBunkerStage: (stageId: number) => void;
  onOpenHub: () => void;
  onOpenTransfer: () => void;
  onReturnTowerMap: () => void;
  onResetBunkerStages: () => void;
  onChangeCoverMode: (mode: BunkerCoverMode) => void;
  onChangeCoverHits: (hits: number) => void;
}



export const BunkerStageMenu: React.FC<BunkerStageMenuProps> = ({
  saveData,
  selectedBunkerStage,
  isFullscreen,
  onOpenSettings,
  onOpenControlsGuide,
  onToggleFullscreen,
  onSelectBunkerStage,
  onEnterBunkerStage,
  onOpenHub,
  onOpenTransfer,
  onReturnTowerMap,
  onResetBunkerStages,
  onChangeCoverMode,
  onChangeCoverHits,
}) => {
  const isHitMode = saveData.bunkerCoverMode === 'hits';
  const [hitsDraft, setHitsDraft] = useState<string>(
    String(saveData.bunkerCoverHits),
  );
  const { showOfflineDownload, downloadState, handleDownloadOffline } =
    useOfflineDownload();

  useEffect(() => {
    setHitsDraft(String(saveData.bunkerCoverHits));
  }, [saveData.bunkerCoverHits]);

  const commitHitsDraft = () => {
    const parsed = Number.parseInt(hitsDraft.trim(), 10);
    if (Number.isNaN(parsed)) {
      setHitsDraft(String(saveData.bunkerCoverHits));
      return;
    }
    const clamped = clampBunkerCoverHits(parsed);
    setHitsDraft(String(clamped));
    onChangeCoverHits(clamped);
  };

  const clearedSet = new Set(saveData.bunkerClearedStages);
  const allCleared = clearedSet.size >= STAGES.length;

  const unarmoredHp = getUnarmoredMaxHp(saveData.hpPoints);
  const unarmoredAtk = getUnarmoredBaseAttack(saveData.spiritPoints);
  const enemyAtk = getBunkerEnemyAttack(saveData.hpPoints);
  const bossHp = getBunkerBossHp(saveData.spiritPoints);
  const bossAtk = getBunkerBossAttack(saveData.hpPoints);

  const derived = computeDerivedStats({
    hpPoints: saveData.hpPoints,
    spiritPoints: saveData.spiritPoints,
    equippedWeapon: saveData.equippedWeapon,
    equippedArmor: saveData.equippedArmor,
  });

  const activeStage =
    STAGES.find((s) => s.id === selectedBunkerStage) ?? STAGES[0];
  const activeUnlocked = activeStage.id <= saveData.bunkerUnlockedStage;

  return (
    <div className="relative w-full h-full silk-mounting-bg overflow-y-auto overflow-x-hidden flex flex-col">
      {/* Top Antique Header Bar */}
      <header className="shrink-0 bg-[#17120e] border-b border-[#e8bc52]/35 px-4 sm:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="w-7 h-11 bg-[#A83226] border border-[#f4dfba]/55 flex items-center justify-center shrink-0 shadow">
            <span className="writing-vertical text-[11px] font-bold text-[#fbf0d8] tracking-[0.14em]">
              秘境
            </span>
          </div>
          <div>
            <div className="flex items-baseline gap-2.5 flex-wrap">
              <h1 className="font-brush text-2xl sm:text-3xl leading-none text-[#f4e5c3] tracking-[0.16em]">
                秘境伏魔・掩體破陣
              </h1>
              <span className="text-[11px] font-semibold tracking-[0.18em] text-[#e8bc52]">
                已破 {clearedSet.size} / 9 關
              </span>
            </div>
            <div className="text-[11.5px] text-[#cbb68e] tracking-[0.1em] mt-1 tabular-nums flex flex-wrap items-center gap-x-3 gap-y-0.5">
              <span>修為 Lv.{saveData.level}</span>
              <span className="text-[#ffd966] font-semibold">
                靈石 {saveData.spiritStones}
              </span>
              <span className="text-[#d6c29c]/85">
                靜止全景 · 每 {BUNKER_WAVE_INTERVAL} 秒湧入 {BUNKER_WAVE_SIZE} 妖 · 共 {BUNKER_TOTAL_ENEMIES} 妖
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenHub}
            className="ink-brush-btn px-3 py-1.5 text-xs font-bold tracking-[0.14em] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <Backpack className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span>洞府整備</span>
            {saveData.statPoints > 0 && (
              <span className="px-1 py-0.5 text-[10px] leading-none bg-[#A83226] text-[#fbf0d8] tabular-nums">
                +{saveData.statPoints}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={onOpenTransfer}
            className="px-2.5 py-1.5 text-xs text-[#e8d6b0] bg-[#211a14] border border-[#e8bc52]/40 hover:border-[#e8bc52] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
          >
            <KeyRound className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span className="hidden sm:inline">引魂玉簡</span>
          </button>
          {showOfflineDownload && (
            <button
              type="button"
              onClick={handleDownloadOffline}
              disabled={downloadState === 'downloading'}
              className="px-2.5 py-1.5 text-xs text-[#f4e2bd] bg-[#241b12] border border-[#e8bc52]/55 hover:border-[#ffd966] disabled:opacity-60 transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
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
            className="px-2.5 py-1.5 text-xs text-[#e8d6b0] bg-[#211a14] border border-[#e8bc52]/40 hover:border-[#e8bc52] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
            aria-label="開啟操作說明"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span className="hidden sm:inline">操作說明</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettings}
            className="px-2.5 py-1.5 text-xs text-[#e8d6b0] bg-[#211a14] border border-[#e8bc52]/40 hover:border-[#e8bc52] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
            aria-label="開啟仙府設定"
          >
            <Settings className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span className="hidden sm:inline">設定</span>
          </button>
          <button
            type="button"
            onClick={onToggleFullscreen}
            className="px-2.5 py-1.5 text-xs text-[#e8d6b0] bg-[#211a14] border border-[#e8bc52]/40 hover:border-[#e8bc52] transition-colors flex items-center gap-1 cursor-pointer whitespace-nowrap"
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
          <button
            type="button"
            onClick={onReturnTowerMap}
            className="px-3.5 py-1.5 text-xs font-bold tracking-[0.14em] text-[#fbf0d8] bg-[#2c2117] border border-[#e8bc52]/70 hover:bg-[#3b2c1e] hover:border-[#ffd966] transition-colors flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5 text-[#e8bc52]" />
            <span>返回九天登仙</span>
          </button>
        </div>
      </header>
      {showOfflineDownload && downloadState === 'error' && (
        <div className="shrink-0 px-4 py-1.5 bg-[#221612] border-b border-[#a83226]/60 text-[11px] text-[#f0c7b8] text-center">
          預覽環境可能限制直接下載，請試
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

      {/* Main Content Container */}
      <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-8 py-6 space-y-5">
        {/* Live Dynamic Unarmored Scaling Summary Bar */}
        <section className="parchment-panel p-4 sm:p-5 border-2 border-[#7b633d]">
          <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
            <div>
              <div className="text-[11px] font-bold tracking-[0.26em] text-[#A83226]">
                動態裸裝相對規則・雙模式修為裝備 100% 互通
              </div>
              <p className="text-xs sm:text-[13px] text-[#3f3529] mt-1 leading-relaxed">
                九重秘境皆鋪設<strong className="text-[#1E1B18]">純淨留白水墨戰場與全視野 16 處 2.5D 立體街景</strong>（自 4 套校準古街版型隨機抽選並支援左右鏡像，含客棧、牌坊、茶肆與松竹巨岩，並為 2～3 處注入「藏寶微光」金翠裂紋），毀掉一樓或石柱將觸發連鎖切底崩塌！
                支援<strong className="text-[#1E1B18]">劍氣劈散小怪彈幕、藏寶閣半血必噴法寶（甘露果／三才散射訣）＋倒塌噴靈石符、要害 1.5 倍重擊、空白鍵／Shift 禦風翻滾</strong>與<strong className="text-[#A83226]">右鍵／F 五雷清場符</strong>；第 9 關魔尊具不可劈散之霸體魔彈，過關剩餘建物連鎖震垮噴發靈石，破壞率達 80% 贈「拆城破陣賞」，100% 手動拆毀再加贈「夷為平地賞」。
              </p>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 shrink-0 text-center tabular-nums">
              <div className="px-3 py-2 bg-[#efe2c6] border border-[#8e744b]/55">
                <div className="text-[10px] text-[#6d5a3d] tracking-wider">裸裝氣血</div>
                <div className="text-sm font-black text-[#1E1B18] mt-0.5">{unarmoredHp}</div>
                <div className="text-[10px] text-[#7a6340]">實戰 {derived.maxHp}</div>
              </div>
              <div className="px-3 py-2 bg-[#efe2c6] border border-[#8e744b]/55">
                <div className="text-[10px] text-[#6d5a3d] tracking-wider">裸裝靈力</div>
                <div className="text-sm font-black text-[#1E1B18] mt-0.5">{unarmoredAtk}</div>
                <div className="text-[10px] text-[#7a6340]">實戰 {derived.attack}</div>
              </div>
              <div className="px-3 py-2 bg-[#efe2c6] border border-[#a83226]/45">
                <div className="text-[10px] text-[#873226] tracking-wider">妖魔單擊</div>
                <div className="text-sm font-black text-[#A83226] mt-0.5">{enemyAtk}</div>
                <div className="text-[10px] text-[#7a6340]">減傷 {Math.round(derived.damageReduction * 100)}%</div>
              </div>
              <div className="px-3 py-2 bg-[#efe2c6] border border-[#8e744b]/55">
                <div className="text-[10px] text-[#6d5a3d] tracking-wider">九天魔尊血</div>
                <div className="text-sm font-black text-[#8a2319] mt-0.5">
                  {bossHp.toLocaleString()}
                </div>
                <div className="text-[10px] text-[#7a6340]">269 妖總和</div>
              </div>
            </div>
          </div>

          {/* Destructible Cover Durability Config Strip */}
          <div className="mt-4 pt-3.5 border-t border-[#7b633d]/35 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-1.5 text-xs font-bold tracking-[0.14em] text-[#2b2218]">
                <Shield className="w-3.5 h-3.5 text-[#9a7930]" />
                <span>三級建築耐久基準（小 0.4× / 中 1.0× / 大 2.0×）</span>
              </span>
              <div className="inline-flex border border-[#7b633d]/75 bg-[#e6d6b5]">
                <button
                  type="button"
                  onClick={() => onChangeCoverMode('hits')}
                  className={`px-2.5 py-1 text-[11.5px] font-bold tracking-[0.12em] transition-colors cursor-pointer whitespace-nowrap ${
                    isHitMode
                      ? 'bg-[#A83226] text-[#fbf0d8]'
                      : 'text-[#4a3d2c] hover:bg-[#dcc89f]'
                  }`}
                >
                  受打擊次數
                </button>
                <button
                  type="button"
                  onClick={() => onChangeCoverMode('hp')}
                  className={`px-2.5 py-1 text-[11.5px] font-bold tracking-[0.12em] border-l border-[#7b633d]/60 transition-colors cursor-pointer whitespace-nowrap ${
                    !isHitMode
                      ? 'bg-[#231b13] text-[#f4dfaa]'
                      : 'text-[#4a3d2c] hover:bg-[#dcc89f]'
                  }`}
                >
                  動態血量 1.2×
                </button>
              </div>
            </div>

            {isHitMode ? (
              <div className="flex flex-wrap items-center gap-2 tabular-nums">
                <span className="text-[11.5px] text-[#5c4a32] tracking-wider">
                  基準耐打：
                </span>
                <div className="inline-flex items-center border border-[#7b633d]/80 bg-[#fbf3e1]">
                  <button
                    type="button"
                    disabled={saveData.bunkerCoverHits <= BUNKER_COVER_MIN_HITS}
                    onClick={() =>
                      onChangeCoverHits(
                        clampBunkerCoverHits(saveData.bunkerCoverHits - 1),
                      )
                    }
                    className="w-7 h-7 flex items-center justify-center text-[#231b13] hover:bg-[#e8d7b3] disabled:opacity-35 cursor-pointer"
                    aria-label="減少受打擊次數"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={BUNKER_COVER_MIN_HITS}
                    max={BUNKER_COVER_MAX_HITS}
                    step={1}
                    value={hitsDraft}
                    onChange={(e) => {
                      const raw = e.target.value;
                      setHitsDraft(raw);
                      const n = Number.parseInt(raw, 10);
                      if (!Number.isNaN(n) && n >= BUNKER_COVER_MIN_HITS && n <= BUNKER_COVER_MAX_HITS) {
                        onChangeCoverHits(n);
                      }
                    }}
                    onBlur={commitHitsDraft}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        commitHitsDraft();
                        (e.currentTarget as HTMLInputElement).blur();
                      }
                    }}
                    aria-label="每座掩體受打擊次數"
                    className="w-12 h-7 text-center text-sm font-black text-[#1E1B18] bg-transparent border-x border-[#7b633d]/45 focus:outline-none focus:bg-[#fffaf0]"
                  />
                  <button
                    type="button"
                    disabled={saveData.bunkerCoverHits >= BUNKER_COVER_MAX_HITS}
                    onClick={() =>
                      onChangeCoverHits(
                        clampBunkerCoverHits(saveData.bunkerCoverHits + 1),
                      )
                    }
                    className="w-7 h-7 flex items-center justify-center text-[#231b13] hover:bg-[#e8d7b3] disabled:opacity-35 cursor-pointer"
                    aria-label="增加受打擊次數"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-[11.5px] font-bold text-[#3f3324]">次</span>

                <div className="flex items-center gap-1 ml-0.5">
                  {BUNKER_COVER_HIT_PRESETS.map((preset) => {
                    const active = saveData.bunkerCoverHits === preset;
                    return (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeCoverHits(preset)}
                        className={`px-2 py-1 text-[11px] font-bold border transition-colors cursor-pointer ${
                          active
                            ? 'bg-[#231b13] text-[#f4d78b] border-[#231b13]'
                            : 'bg-[#efe2c6] text-[#4c3e2b] border-[#8e744b]/60 hover:border-[#231b13]'
                        }`}
                      >
                        {preset}擊
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <div className="text-[11.5px] text-[#5c4a32] tracking-wide">
                依各關普通妖魔血量 × 1.2 動態計算（高攻擊飛劍可更快破陣）
              </div>
            )}
          </div>
        </section>

        {/* 9-Stage Grid (3 Realms × 3 Stages) */}
        <section aria-label="秘境九重關選單" className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {STAGES.map((st) => {
            const unlocked = st.id <= saveData.bunkerUnlockedStage;
            const cleared = clearedSet.has(st.id);
            const selected = st.id === selectedBunkerStage;
            const hits = getBunkerHitsToKill(st.id);
            const enemyHp = getBunkerEnemyHp(st.id, saveData.spiritPoints);
            const coverHp = getBunkerCoverHp(st.id, saveData.spiritPoints);
            const bgCfg = getBunkerBackdropConfig(st.id);
            const bgUrl = getBunkerBackdropUrl(st.id);
            const bgScale = computeBackdropCropScale(bgCfg.crop);

            return (
              <div
                key={st.id}
                onClick={() => {
                  if (unlocked) onSelectBunkerStage(st.id);
                }}
                onDoubleClick={() => {
                  if (unlocked) onEnterBunkerStage(st.id);
                }}
                className={`relative p-4 flex flex-col justify-between gap-3 border-2 transition-colors ${
                  !unlocked
                    ? 'bg-[#211b15]/92 border-[#594b36]/40 text-[#8c7d65]'
                    : selected
                      ? 'bg-[#f8eed9] border-[#A83226] text-[#1E1B18] shadow-[0_8px_24px_rgba(0,0,0,0.45)] cursor-pointer'
                      : 'bg-[#efe2c5] border-[#7b633d]/70 hover:border-[#c99b3b] text-[#1E1B18] cursor-pointer'
                }`}
              >
                <div>
                  {/* Stage Backdrop Preview Strip */}
                  <div
                    className={`relative w-full h-24 mb-3 overflow-hidden border ${
                      unlocked ? 'border-[#7b633d]/65' : 'border-[#594b36]/45'
                    } bg-[#1c1610]`}
                  >
                    <img
                      src={bgUrl}
                      alt={`${st.name} 戰場背景`}
                      loading="lazy"
                      draggable={false}
                      className={`w-full h-full object-cover select-none ${
                        unlocked ? 'opacity-100' : 'opacity-40 grayscale'
                      }`}
                      style={{
                        objectPosition: bgCfg.objectPosition,
                        transform: `scale(${bgScale})`,
                        transformOrigin: '50% 50%',
                      }}
                    />
                    <div
                      className="absolute inset-0 pointer-events-none"
                      style={{
                        boxShadow: 'inset 0 0 28px rgba(16, 11, 7, 0.45)',
                      }}
                    />
                  </div>

                  {/* Top Row: Index + Realm + Antique Square Stamp */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-7 h-7 flex items-center justify-center font-brush text-lg border ${
                          !unlocked
                            ? 'bg-[#1a1510] border-[#594b36]/50 text-[#7d6f58]'
                            : st.hasBoss
                              ? 'bg-[#A83226] border-[#f4dfba]/60 text-[#fbf0d8]'
                              : 'bg-[#231b13] border-[#e8bc52]/65 text-[#f4dfaa]'
                        }`}
                      >
                        {CHINESE_NUMERALS[st.id - 1]}
                      </span>
                      <div>
                        <div
                          className={`text-[10.5px] font-bold tracking-[0.2em] ${
                            unlocked ? 'text-[#7b5d2b]' : 'text-[#746752]'
                          }`}
                        >
                          第 {st.id} 秘境 · {st.realm}
                        </div>
                        <h2
                          className={`font-brush text-2xl leading-tight tracking-[0.12em] ${
                            unlocked ? 'text-[#1E1B18]' : 'text-[#8c7d65]'
                          }`}
                        >
                          {st.name}
                        </h2>
                      </div>
                    </div>

                    {cleared ? (
                      <div className="px-2 py-0.5 bg-[#A83226] border border-[#f5dfa9]/65 text-[#fbf0d8] text-[10.5px] font-bold tracking-[0.14em] shrink-0">
                        已破陣
                      </div>
                    ) : unlocked ? (
                      <div className="px-2 py-0.5 bg-[#2a2016] border border-[#e8bc52]/75 text-[#f4d78b] text-[10.5px] font-bold tracking-[0.14em] shrink-0">
                        可挑戰
                      </div>
                    ) : (
                      <div className="px-2 py-0.5 bg-[#18130e] border border-[#594b36]/55 text-[#8a7b63] text-[10.5px] tracking-[0.1em] flex items-center gap-1 shrink-0">
                        <Lock className="w-3 h-3" />
                        <span>未解鎖</span>
                      </div>
                    )}
                  </div>

                  {/* Divider */}
                  <div
                    className={`h-px my-2.5 ${
                      unlocked ? 'bg-[#7b633d]/30' : 'bg-[#594b36]/30'
                    }`}
                  />

                  {/* Stage Numerical Intel */}
                  <div className="space-y-1.5 text-[12px] tabular-nums">
                    <div className="flex items-center justify-between gap-2">
                      <span className={unlocked ? 'text-[#66543a]' : 'text-[#736652]'}>
                        2.5D 立體街景（16 處）
                      </span>
                      <span className="font-semibold text-right">
                        {bgCfg.propSummary}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={unlocked ? 'text-[#66543a]' : 'text-[#736652]'}>
                        妖魔血量（裸裝 {hits} 劍）
                      </span>
                      <span className="font-bold">
                        {enemyHp.toLocaleString()}　·　攻 {enemyAtk}
                      </span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className={unlocked ? 'text-[#66543a]' : 'text-[#736652]'}>
                        {isHitMode ? '三級耐久（小/中/大）' : '掩體基準血量（1.2×）'}
                      </span>
                      <span className="font-semibold flex items-center gap-1">
                        <Shield className="w-3 h-3 text-[#9a7930]" />
                        {isHitMode
                          ? `${Math.max(1, Math.round(saveData.bunkerCoverHits * 0.4))} / ${saveData.bunkerCoverHits} / ${Math.round(saveData.bunkerCoverHits * 2)} 擊`
                          : coverHp.toLocaleString()}
                      </span>
                    </div>
                    {st.hasBoss ? (
                      <div
                        className={`mt-1.5 pt-1.5 border-t flex items-center justify-between gap-2 text-[11.5px] ${
                          unlocked
                            ? 'border-[#A83226]/30 text-[#A83226]'
                            : 'border-[#594b36]/30 text-[#8a6159]'
                        }`}
                      >
                        <span className="font-bold">第 30 敵・九天魔尊</span>
                        <span className="font-black">
                          {bossHp.toLocaleString()} / 攻 {bossAtk}
                        </span>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 text-[11.5px]">
                        <span className={unlocked ? 'text-[#66543a]' : 'text-[#736652]'}>
                          鎮守妖魔
                        </span>
                        <span className="text-right truncate max-w-[165px]">
                          {st.enemySummary}（30 名）
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Action Button */}
                <div className="pt-1 flex items-center justify-end">
                  {unlocked ? (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onEnterBunkerStage(st.id);
                      }}
                      className={`w-full py-2 text-xs font-bold tracking-[0.18em] flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap ${
                        selected || !cleared
                          ? 'vermilion-brush-btn'
                          : 'ink-brush-btn'
                      }`}
                    >
                      <Swords className="w-3.5 h-3.5" />
                      <span>
                        {cleared ? `再戰第 ${st.id} 秘境` : `進入第 ${st.id} 秘境`}
                      </span>
                    </button>
                  ) : (
                    <div className="w-full py-1.5 text-center text-[11px] tracking-[0.14em] border border-[#594b36]/40 text-[#7d6f58]">
                      需先通關第 {st.id - 1} 秘境
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </section>

        {/* All-Cleared NG+ Reset Strip for Bunker Mode */}
        {allCleared && (
          <section className="parchment-panel p-4 border-2 border-[#A83226]/70 flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-[#A83226] tracking-[0.14em]">
                秘境九重・全數破陣！
              </div>
              <p className="text-xs text-[#4a3e2f] mt-0.5">
                「重戰秘境九重」僅重置秘境伏魔關卡至第 1 關，完整保留九天登仙進度與全部修為、靈石、裝備與丹藥。
              </p>
            </div>
            <button
              type="button"
              onClick={onResetBunkerStages}
              className="ink-brush-btn px-4 py-2 text-xs font-bold tracking-[0.14em] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5 text-[#e8bc52]" />
              <span>重戰秘境九重</span>
            </button>
          </section>
        )}
      </div>

      {/* Bottom Sticky Launch Bar */}
      <footer className="shrink-0 bg-[#17120e] border-t border-[#e8bc52]/30 px-4 py-3 flex flex-wrap items-center justify-center gap-3">
        <button
          type="button"
          disabled={!activeUnlocked}
          onClick={() => onEnterBunkerStage(activeStage.id)}
          className="vermilion-brush-btn px-9 py-2.5 flex items-center gap-3 disabled:opacity-40 cursor-pointer whitespace-nowrap"
        >
          <span className="font-brush text-2xl leading-none tracking-[0.18em]">
            破陣第 {activeStage.id} 關
          </span>
          <span className="h-4 w-px bg-[#f4d48a]/45" aria-hidden="true" />
          <span className="text-xs font-semibold tracking-[0.14em] text-[#fdecc8]">
            {activeStage.name}（{activeStage.realm}）
          </span>
        </button>
      </footer>
    </div>
  );
};
