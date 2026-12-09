import React, { useEffect, useState } from 'react';
import {
  BookOpen,
  Crosshair,
  Settings,
  Shield,
  Sparkles,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  BUNKER_COVER_HIT_PRESETS,
  BUNKER_COVER_MAX_HITS,
  BUNKER_COVER_MIN_HITS,
  SWORD_QI_COLORS,
  clampBunkerCoverHits,
  type BunkerCoverMode,
  type SwordQiColorId,
} from '../data/rpg';
import type { SaveData } from '../game/saveManager';
import { ControlsGuideContent } from './ControlsGuideModal';

interface SettingsModalProps {
  open: boolean;
  isBattleContext: boolean;
  saveData: SaveData;
  onClose: () => void;
  onChangeSoundEnabled: (enabled: boolean) => void;
  onChangeScreenShake: (enabled: boolean) => void;
  onChangeAutoFireToggle: (enabled: boolean) => void;
  onChangeDoubleTapRoll: (enabled: boolean) => void;
  onChangeSwordQiColor: (colorId: SwordQiColorId) => void;
  onChangeCoverMode: (mode: BunkerCoverMode) => void;
  onChangeCoverHits: (hits: number) => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  open,
  isBattleContext,
  saveData,
  onClose,
  onChangeSoundEnabled,
  onChangeScreenShake,
  onChangeAutoFireToggle,
  onChangeDoubleTapRoll,
  onChangeSwordQiColor,
  onChangeCoverMode,
  onChangeCoverHits,
}) => {
  const [activeTab, setActiveTab] = useState<'settings' | 'guide'>('settings');
  const [hitsInput, setHitsInput] = useState<string>(
    String(saveData.bunkerCoverHits),
  );

  useEffect(() => {
    setHitsInput(String(saveData.bunkerCoverHits));
  }, [saveData.bunkerCoverHits]);

  useEffect(() => {
    if (open) {
      setActiveTab('settings');
    }
  }, [open]);

  // Allow ESC to close when opened outside battle (battle handles ESC toggle in App.tsx)
  useEffect(() => {
    if (!open || isBattleContext) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, isBattleContext, onClose]);

  if (!open) return null;

  const commitHitsInput = (raw: string) => {
    const parsed = Number.parseInt(raw, 10);
    if (Number.isNaN(parsed)) {
      setHitsInput(String(saveData.bunkerCoverHits));
      return;
    }
    const clamped = clampBunkerCoverHits(parsed);
    setHitsInput(String(clamped));
    onChangeCoverHits(clamped);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(12,10,8,0.82)] p-3 sm:p-5 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="仙府設定"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[660px] max-h-[92vh] flex flex-col bg-[#f3ead6] text-[#1f1a14] border-2 border-[#a8823c] shadow-[0_24px_64px_rgba(0,0,0,0.72)]">
        {/* Antique inner gold rule */}
        <div className="pointer-events-none absolute inset-[5px] border border-[#b99652]/60" />

        {/* Header + Top Tabs */}
        <div className="relative bg-[#1e1913] text-[#f5ebd4] border-b-2 border-[#a8823c] shrink-0">
          <div className="flex items-center justify-between px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              {activeTab === 'settings' ? (
                <Settings className="w-4.5 h-4.5 text-[#e6c473]" />
              ) : (
                <BookOpen className="w-4.5 h-4.5 text-[#e6c473]" />
              )}
              <div>
                <h2 className="text-lg font-bold tracking-[0.22em] text-[#f7ebd1] leading-tight">
                  {activeTab === 'settings' ? '仙府設定' : '操作說明'}
                </h2>
                <p className="text-[11px] tracking-[0.12em] text-[#cbb68a]">
                  {isBattleContext
                    ? '戰局已暫停・調整將即時套用並自動存檔'
                    : '所有偏好設定將自動寫入玉簡存檔'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="flex items-center gap-1.5 px-3 py-1.5 border border-[#8e6e35] bg-[#2a231b] hover:bg-[#3a3024] text-[#f0dfba] text-xs font-semibold tracking-[0.14em] transition-colors cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
              <span>{isBattleContext ? '繼續 (ESC)' : '關閉'}</span>
            </button>
          </div>

          <div className="flex px-5 border-t border-[#403425]">
            <button
              type="button"
              onClick={() => setActiveTab('settings')}
              className={`px-4 py-2 text-xs font-bold tracking-[0.16em] border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'settings'
                  ? 'border-[#e8bc52] text-[#fff2d2] bg-[#2a2219]'
                  : 'border-transparent text-[#a99674] hover:text-[#ebd8b2]'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              <span>【仙府設定】</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`px-4 py-2 text-xs font-bold tracking-[0.16em] border-b-2 transition-colors cursor-pointer flex items-center gap-1.5 ${
                activeTab === 'guide'
                  ? 'border-[#e8bc52] text-[#fff2d2] bg-[#2a2219]'
                  : 'border-transparent text-[#a99674] hover:text-[#ebd8b2]'
              }`}
            >
              <BookOpen className="w-3.5 h-3.5" />
              <span>【操作說明】</span>
            </button>
          </div>
        </div>

        {/* Scrollable body */}
        <div className="relative overflow-y-auto px-5 py-4 space-y-4">
          {activeTab === 'guide' ? (
            <ControlsGuideContent />
          ) : (
            <>
          {/* Section 1: 音效與手感 */}
          <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
            <div className="flex items-center gap-2 pb-2 mb-3 border-b border-[#c5ad7e]/80">
              {saveData.soundEnabled ? (
                <Volume2 className="w-4 h-4 text-[#8c231c]" />
              ) : (
                <VolumeX className="w-4 h-4 text-[#6d5d46]" />
              )}
              <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
                音效與手感
              </h3>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {/* Global sound */}
              <div className="flex items-center justify-between gap-2 bg-[#f5eedc] border border-[#cfb98e] px-3 py-2.5">
                <div>
                  <div className="text-xs font-bold tracking-[0.12em] text-[#241c13]">
                    全域音效
                  </div>
                  <div className="text-[11px] text-[#6d5d46]">
                    劍鳴、命中、梵鐘與升級提示
                  </div>
                </div>
                <div className="flex shrink-0 border border-[#a8823c]">
                  <button
                    type="button"
                    onClick={() => onChangeSoundEnabled(true)}
                    className={`px-2.5 py-1 text-xs font-bold tracking-[0.08em] cursor-pointer transition-colors ${
                      saveData.soundEnabled
                        ? 'bg-[#8c231c] text-[#fff6e3]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    開啟
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeSoundEnabled(false)}
                    className={`px-2.5 py-1 text-xs font-bold tracking-[0.08em] border-l border-[#a8823c] cursor-pointer transition-colors ${
                      !saveData.soundEnabled
                        ? 'bg-[#2a231b] text-[#f0dfba]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    靜音
                  </button>
                </div>
              </div>

              {/* Screen shake */}
              <div className="flex items-center justify-between gap-2 bg-[#f5eedc] border border-[#cfb98e] px-3 py-2.5">
                <div>
                  <div className="text-xs font-bold tracking-[0.12em] text-[#241c13]">
                    受擊鏡頭震動
                  </div>
                  <div className="text-[11px] text-[#6d5d46]">
                    受擊與破陣時之畫面震幅回饋
                  </div>
                </div>
                <div className="flex shrink-0 border border-[#a8823c]">
                  <button
                    type="button"
                    onClick={() => onChangeScreenShake(true)}
                    className={`px-2.5 py-1 text-xs font-bold tracking-[0.08em] cursor-pointer transition-colors ${
                      saveData.screenShake
                        ? 'bg-[#8c231c] text-[#fff6e3]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    開啟
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeScreenShake(false)}
                    className={`px-2.5 py-1 text-xs font-bold tracking-[0.08em] border-l border-[#a8823c] cursor-pointer transition-colors ${
                      !saveData.screenShake
                        ? 'bg-[#2a231b] text-[#f0dfba]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    關閉
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Section 2: 御劍操控便利性 */}
          <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
            <div className="flex items-center gap-2 pb-2 mb-3 border-b border-[#c5ad7e]/80">
              <Crosshair className="w-4 h-4 text-[#8c231c]" />
              <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
                御劍操控便利性
              </h3>
            </div>

            <div className="space-y-2.5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#f5eedc] border border-[#cfb98e] px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-bold tracking-[0.12em] text-[#241c13]">
                    單擊切換自動連發
                  </div>
                  <div className="text-[11px] text-[#6d5d46] leading-relaxed">
                    開啟後單擊滑鼠左鍵即持續御劍連發、再次單擊停止（同時保留按住左鍵連發手感）。
                    空白鍵 / Shift 為貼地禦風翻滾。
                  </div>
                </div>
                <div className="flex shrink-0 self-start sm:self-center border border-[#a8823c]">
                  <button
                    type="button"
                    onClick={() => onChangeAutoFireToggle(true)}
                    className={`px-3 py-1.5 text-xs font-bold tracking-[0.08em] cursor-pointer transition-colors ${
                      saveData.autoFireToggle
                        ? 'bg-[#8c231c] text-[#fff6e3]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    開啟
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeAutoFireToggle(false)}
                    className={`px-3 py-1.5 text-xs font-bold tracking-[0.08em] border-l border-[#a8823c] cursor-pointer transition-colors ${
                      !saveData.autoFireToggle
                        ? 'bg-[#2a231b] text-[#f0dfba]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    關閉
                  </button>
                </div>
              </div>

              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#f5eedc] border border-[#cfb98e] px-3.5 py-2.5">
                <div>
                  <div className="text-xs font-bold tracking-[0.12em] text-[#241c13]">
                    雙擊方向鍵禦風翻滾（雙模式通用）
                  </div>
                  <div className="text-[11px] text-[#6d5d46] leading-relaxed">
                    開啟後於 180 毫秒內雙擊 A / D（← / →）亦可觸發貼地無敵翻滾；關閉後僅以空白鍵 / Shift 觸發以防微調誤觸。
                  </div>
                </div>
                <div className="flex shrink-0 self-start sm:self-center border border-[#a8823c]">
                  <button
                    type="button"
                    onClick={() => onChangeDoubleTapRoll(true)}
                    className={`px-3 py-1.5 text-xs font-bold tracking-[0.08em] cursor-pointer transition-colors ${
                      saveData.doubleTapRoll
                        ? 'bg-[#8c231c] text-[#fff6e3]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    開啟
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeDoubleTapRoll(false)}
                    className={`px-3 py-1.5 text-xs font-bold tracking-[0.08em] border-l border-[#a8823c] cursor-pointer transition-colors ${
                      !saveData.doubleTapRoll
                        ? 'bg-[#2a231b] text-[#f0dfba]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    關閉
                  </button>
                </div>
              </div>
            </div>
          </section>

          {/* Section 3: 劍氣色彩自訂 */}
          <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#c5ad7e]/80">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#8c231c]" />
                <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
                  劍氣色彩自訂
                </h3>
              </div>
              <span className="text-[11px] text-[#6d5d46]">
                即時同步仙劍光暈、長尖劍氣與命中閃花
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              {SWORD_QI_COLORS.map((preset) => {
                const active = saveData.swordQiColorId === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => onChangeSwordQiColor(preset.id)}
                    className={`group text-left p-2.5 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[#1f1912] border-[#d8ae52] text-[#f9eed6] shadow-[inset_0_0_0_1px_#d8ae52]'
                        : 'bg-[#f6efdf] border-[#c8b288] text-[#261d14] hover:bg-[#efe4ca] hover:border-[#9e7b3a]'
                    }`}
                  >
                    {/* Glowing diamond needle preview strip */}
                    <div className="relative h-7 mb-2 bg-[#14110e] border border-[#3e3428] flex items-center justify-center overflow-hidden">
                      <div
                        className="w-4/5 h-[10px]"
                        style={{
                          background: `linear-gradient(90deg, transparent 0%, ${preset.edgeHex} 28%, ${preset.coreHex} 50%, ${preset.edgeHex} 72%, transparent 100%)`,
                          clipPath:
                            'polygon(0% 50%, 26% 0%, 100% 50%, 26% 100%)',
                          boxShadow: `0 0 12px ${preset.edgeHex}`,
                        }}
                      />
                      <div
                        className="absolute w-3/5 h-[3px]"
                        style={{
                          background: preset.coreHex,
                          clipPath:
                            'polygon(0% 50%, 28% 0%, 100% 50%, 28% 100%)',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold tracking-[0.12em]">
                        {preset.name}
                      </span>
                      {active && (
                        <span className="text-[10px] font-bold px-1.5 py-0.5 bg-[#9e2a22] text-[#fff5df] border border-[#e0b865]">
                          啟用
                        </span>
                      )}
                    </div>
                    <div
                      className={`text-[10px] mt-0.5 flex items-center gap-1.5 ${
                        active ? 'text-[#cbb58a]' : 'text-[#6c5c46]'
                      }`}
                    >
                      <span
                        className="inline-block w-2.5 h-2.5 border border-[#443726]"
                        style={{ backgroundColor: preset.edgeHex }}
                      />
                      <span
                        className="inline-block w-2.5 h-2.5 border border-[#443726]"
                        style={{ backgroundColor: preset.coreHex }}
                      />
                      <span className="truncate">{preset.subtitle}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Section 4: 秘境掩體規則（與秘境選單雙向同步） */}
          <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
            <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#c5ad7e]/80">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-[#8c231c]" />
                <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
                  秘境掩體規則
                </h3>
              </div>
              <span className="text-[11px] text-[#6d5d46]">
                與秘境選單雙向同步・下場開戰生效
              </span>
            </div>

            <div className="bg-[#f5eedc] border border-[#cfb98e] p-3 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold tracking-[0.1em] text-[#2a2117]">
                  耐久計算模式
                </span>
                <div className="flex border border-[#a8823c]">
                  <button
                    type="button"
                    onClick={() => onChangeCoverMode('hits')}
                    className={`px-3 py-1 text-xs font-bold tracking-[0.08em] cursor-pointer transition-colors ${
                      saveData.bunkerCoverMode === 'hits'
                        ? 'bg-[#8c231c] text-[#fff6e3]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    受打擊次數
                  </button>
                  <button
                    type="button"
                    onClick={() => onChangeCoverMode('hp')}
                    className={`px-3 py-1 text-xs font-bold tracking-[0.08em] border-l border-[#a8823c] cursor-pointer transition-colors ${
                      saveData.bunkerCoverMode === 'hp'
                        ? 'bg-[#8c231c] text-[#fff6e3]'
                        : 'bg-[#ebe0c8] text-[#5c4e3b] hover:bg-[#e1d2b3]'
                    }`}
                  >
                    動態血量（1.2×）
                  </button>
                </div>
              </div>

              {saveData.bunkerCoverMode === 'hits' ? (
                <div className="space-y-2.5 pt-1 border-t border-[#d8c7a3]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="settings-cover-hits-range"
                      className="text-xs text-[#4f4130]"
                    >
                      每座可破壞掩體耐打次數（{BUNKER_COVER_MIN_HITS}～
                      {BUNKER_COVER_MAX_HITS} 次）：
                    </label>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        min={BUNKER_COVER_MIN_HITS}
                        max={BUNKER_COVER_MAX_HITS}
                        value={hitsInput}
                        onChange={(e) => setHitsInput(e.target.value)}
                        onBlur={(e) => commitHitsInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            commitHitsInput(hitsInput);
                          }
                        }}
                        className="w-16 px-2 py-1 text-center text-xs font-bold bg-[#fbf7ec] border border-[#a8823c] text-[#1f1811]"
                      />
                      <span className="text-xs font-semibold text-[#5a4a37]">
                        次
                      </span>
                    </div>
                  </div>

                  <input
                    id="settings-cover-hits-range"
                    type="range"
                    min={BUNKER_COVER_MIN_HITS}
                    max={BUNKER_COVER_MAX_HITS}
                    value={saveData.bunkerCoverHits}
                    onChange={(e) =>
                      onChangeCoverHits(clampBunkerCoverHits(Number(e.target.value)))
                    }
                    className="w-full accent-[#8c231c] cursor-pointer"
                  />

                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] text-[#6a5a44] mr-1">
                      常用基準：
                    </span>
                    {BUNKER_COVER_HIT_PRESETS.map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => onChangeCoverHits(preset)}
                        className={`px-2.5 py-0.5 text-xs font-bold border cursor-pointer transition-colors ${
                          saveData.bunkerCoverHits === preset
                            ? 'bg-[#2a231b] text-[#f7e7c2] border-[#b48b42]'
                            : 'bg-[#ede2ca] text-[#463827] border-[#c2aa7c] hover:bg-[#e1d1b0]'
                        }`}
                      >
                        {preset} 次
                      </button>
                    ))}
                  </div>
                  <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
                    套用「三級耐久倍率」：小型脆物（酒桶／燈籠／松竹）0.4×、中型（茶肆／石柱／巨岩）1.0×、大型主體建築（客棧樓牆屋頂／牌坊橫匾）2.0×（以預設 5 次為例分別為 2 / 5 / 10 下擊毀）。
                  </p>
                </div>
              ) : (
                <p className="text-[11px] text-[#5e4e3a] pt-1 border-t border-[#d8c7a3]">
                  目前採用「動態血量（1.2×）」：並依物件小／中／大型套用 0.4× / 1.0× / 2.0× 體積係數，攻擊力越高破陣越快。
                </p>
              )}
            </div>
          </section>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="relative flex items-center justify-between px-5 py-3 bg-[#e6d7b8] border-t border-[#bfa470] shrink-0">
          <div className="text-[11px] text-[#5f4e39] tracking-[0.06em]">
            快捷鍵：A/D 奔跑 · Space/Shift 禦風翻滾 · 左鍵 御劍 · 右鍵/F 五雷符(秘境) · ESC 暫停
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 bg-[#8c231c] hover:bg-[#a62d24] text-[#fff6e3] border border-[#e0b865] text-xs font-bold tracking-[0.2em] cursor-pointer transition-colors"
          >
            {isBattleContext ? '繼續戰鬥' : '完成'}
          </button>
        </div>
      </div>
    </div>
  );
};
