import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Copy, Download, Upload, X } from 'lucide-react';
import { saveManager, type SaveData } from '../game/saveManager';

interface TransferModalProps {
  open: boolean;
  saveData: SaveData;
  onClose: () => void;
  onImportSave: (imported: SaveData) => void;
}

export const TransferModal: React.FC<TransferModalProps> = ({
  open,
  saveData,
  onClose,
  onImportSave,
}) => {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState<string | null>(null);
  const [importInput, setImportInput] = useState('');
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);
  const exportAreaRef = useRef<HTMLTextAreaElement | null>(null);

  const exportCode = useMemo(
    () => (open ? saveManager.exportTransferCode(saveData) : ''),
    [open, saveData],
  );

  // Live preview when pasted text parses cleanly
  const parsedPreview = useMemo(() => {
    const trimmed = importInput.trim();
    if (!trimmed) return null;
    const res = saveManager.importTransferCode(trimmed);
    return res.ok ? res.data : null;
  }, [importInput]);

  useEffect(() => {
    if (!open) return;
    setCopied(false);
    setCopyError(null);
    setImportInput('');
    setStatusError(null);
    setStatusSuccess(null);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleCopy = async () => {
    setCopyError(null);
    try {
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        await navigator.clipboard.writeText(exportCode);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2400);
        return;
      }
    } catch {
      // Fallback to execCommand below (common on file:// protocol)
    }

    const ta = exportAreaRef.current;
    if (ta) {
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, exportCode.length);
      try {
        const ok = document.execCommand('copy');
        if (ok) {
          setCopied(true);
          window.setTimeout(() => setCopied(false), 2400);
          return;
        }
      } catch {
        // Handled below
      }
    }
    setCopyError('請手動選取上方玉簡碼並按 Ctrl+C 複製。');
  };

  const handleImport = () => {
    setStatusError(null);
    setStatusSuccess(null);
    const result = saveManager.importTransferCode(importInput);
    if (!result.ok) {
      setStatusError(result.error);
      return;
    }
    onImportSave(result.data);
    setStatusSuccess(
      `引魂成功！已載入 Lv.${result.data.level}（靈石 ${result.data.spiritStones}、已解鎖第 ${result.data.unlockedStage} 層）。`,
    );
    setImportInput('');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-[#120e0b]/84 flex items-center justify-center p-4 sm:p-6 cursor-auto"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="transfer-modal-title"
    >
      <div
        className="animate-scroll-unfurl parchment-panel max-w-xl w-full p-6 sm:p-8 max-h-[90vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#4A443D]/30 pb-3.5">
          <div>
            <div className="text-[11px] font-bold tracking-[0.26em] text-[#A83226]">
              跨裝置存檔引繼
            </div>
            <h2
              id="transfer-modal-title"
              className="font-brush text-3xl sm:text-4xl text-[#1E1B18] tracking-[0.14em] mt-0.5"
            >
              引魂玉簡碼
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 text-[#3a3126] border border-[#4A443D]/40 hover:border-[#A83226] hover:text-[#A83226] transition-colors cursor-pointer"
            aria-label="關閉視窗"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <p className="text-[13px] text-[#4A443D] leading-relaxed mt-3.5">
          無論在網頁版或 Windows 離線單檔版遊玩，皆可複製「引魂玉簡碼」至另一台裝置貼上匯入，完整保留修為等級、屬性加點、靈石、裝備、丹藥與通關進度。
        </p>

        {/* Export Section */}
        <section className="mt-5 pt-4 border-t border-[#4A443D]/20">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="flex items-center gap-1.5 text-sm font-bold text-[#1E1B18] tracking-[0.12em]">
              <Download className="w-4 h-4 text-[#8a5d1c]" />
              匯出目前存檔
            </span>
            <span className="text-[11px] text-[#665640] tabular-nums">
              Lv.{saveData.level} · 靈石 {saveData.spiritStones} · 已破 {saveData.clearedStages.length}/9 層
            </span>
          </div>
          <textarea
            ref={exportAreaRef}
            readOnly
            value={exportCode}
            rows={3}
            onFocus={(e) => e.currentTarget.select()}
            className="w-full p-2.5 text-[11.5px] font-mono break-all bg-[#efe3c8] text-[#241d15] border border-[#5e4b30]/55 focus:outline-none focus:border-[#A83226] resize-none select-all"
            aria-label="匯出的引魂玉簡碼"
          />
          <div className="mt-2.5 flex items-center justify-between gap-3">
            <span className="text-[11px] text-[#7a3127]">
              {copyError ?? ''}
            </span>
            <button
              type="button"
              onClick={handleCopy}
              className="ink-brush-btn px-4 py-1.5 text-xs font-semibold tracking-[0.14em] flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-[#7de0b2]" />
                  <span>已複製玉簡碼</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-[#e8bc52]" />
                  <span>一鍵複製</span>
                </>
              )}
            </button>
          </div>
        </section>

        {/* Import Section */}
        <section className="mt-5 pt-4 border-t border-[#4A443D]/25">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="flex items-center gap-1.5 text-sm font-bold text-[#1E1B18] tracking-[0.12em]">
              <Upload className="w-4 h-4 text-[#A83226]" />
              匯入他機存檔
            </span>
            <span className="text-[11px] text-[#7c6a50]">匯入後將覆寫本機進度</span>
          </div>
          <textarea
            value={importInput}
            onChange={(e) => {
              setImportInput(e.target.value);
              setStatusError(null);
              setStatusSuccess(null);
            }}
            placeholder="在此貼上 SJYJ2:... 開頭的引魂玉簡碼"
            rows={3}
            className="w-full p-2.5 text-[11.5px] font-mono break-all bg-[#fbf4e4] text-[#1e1812] placeholder:text-[#9c8c72] border border-[#5e4b30]/55 focus:outline-none focus:border-[#A83226] resize-none"
            aria-label="貼上引魂玉簡碼"
          />

          {parsedPreview && (
            <div className="mt-2 px-3 py-2 bg-[#e8d9b7] border border-[#8a6a32]/55 text-[12px] text-[#282016] flex flex-wrap items-center justify-between gap-2 tabular-nums">
              <span className="font-semibold text-[#5a3c0e]">玉簡校驗通過</span>
              <span>
                Lv.{parsedPreview.level}｜靈石 {parsedPreview.spiritStones}｜解鎖第 {parsedPreview.unlockedStage} 層（已破 {parsedPreview.clearedStages.length}/9）
              </span>
            </div>
          )}

          {statusError && (
            <p className="mt-2 text-[12px] text-[#A83226] font-semibold">
              {statusError}
            </p>
          )}
          {statusSuccess && (
            <p className="mt-2 text-[12px] text-[#1c6b4a] font-semibold">
              {statusSuccess}
            </p>
          )}

          <div className="mt-3.5 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-xs font-semibold text-[#3a3126] border border-[#4A443D]/45 hover:border-[#1E1B18] transition-colors cursor-pointer"
            >
              關閉
            </button>
            <button
              type="button"
              onClick={handleImport}
              disabled={importInput.trim().length === 0}
              className="vermilion-brush-btn px-5 py-2 text-xs font-bold tracking-[0.16em] disabled:opacity-45 cursor-pointer whitespace-nowrap"
            >
              確認匯入覆寫
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
