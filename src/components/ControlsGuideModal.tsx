import React, { useEffect } from 'react';
import { BookOpen, Keyboard, Shield, Smartphone, Sparkles, X } from 'lucide-react';

interface ControlsGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const KeyCap: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="inline-block px-2 py-0.5 bg-[#231b13] text-[#f7e7c2] border border-[#b48b42] text-[11px] font-bold tracking-[0.06em] whitespace-nowrap">
    {children}
  </span>
);

export const ControlsGuideContent: React.FC = () => {
  return (
    <div className="space-y-4 text-[#1f1a14]">
      {/* 1. PC 鍵盤與滑鼠操作 */}
      <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
        <div className="flex items-center gap-2 pb-2 mb-3 border-b border-[#c5ad7e]/80">
          <Keyboard className="w-4 h-4 text-[#8c231c]" />
          <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
            電腦鍵鼠操控（雙模式通用＋秘境專技）
          </h3>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#2b2217]">左右御風奔跑</span>
              <div className="flex gap-1">
                <KeyCap>A / D</KeyCap>
                <KeyCap>← / →</KeyCap>
              </div>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              地面橫向靈活閃避與走位；奔跑時身形前傾衝刺，馬尾與衣袂隨慣性飄擺。
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#2b2217]">登塔・御空跳躍</span>
              <KeyCap>Space 空白鍵</KeyCap>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              僅於「九天登仙」登塔模式生效，起跳騰空越過妖彈；「秘境伏魔」模式空白鍵改為禦風翻滾（無跳躍）。
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#2b2217]">八卦準星・御劍連發</span>
              <KeyCap>滑鼠游標 / 左鍵</KeyCap>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              長按左鍵（或於設定開啟單擊切換自動連發）射出月牙劍氣；可於空中直接劈散來襲的敵方妖氣彈！
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#8c231c]">秘境・禦風翻滾</span>
              <div className="flex gap-1">
                <KeyCap>空白鍵</KeyCap>
                <KeyCap>Shift</KeyCap>
                <KeyCap>雙擊 A/D</KeyCap>
              </div>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              貼地前滾翻閃避並拖出 3 道水墨殘影，附帶 <strong className="text-[#8c231c]">0.35 秒無敵幀</strong>（冷卻 1.6 秒），可於仙府設定開關雙擊觸發。
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#8c231c]">秘境・五雷轟頂符</span>
              <div className="flex gap-1">
                <KeyCap>滑鼠右鍵</KeyCap>
                <KeyCap>F / 3</KeyCap>
              </div>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              引動九霄神雷：100% 消除全場敵彈，固定削減小怪 45% 最大氣血（魔王 10%），並震損全場未毀景物 1 次耐久；庫存跨關持久化（上限 5 張，可於仙坊以 200 靈石購得）。
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#2b2217]">隨身丹藥與暫停設定</span>
              <div className="flex gap-1">
                <KeyCap>Q / 1</KeyCap>
                <KeyCap>E / 2</KeyCap>
                <KeyCap>ESC</KeyCap>
              </div>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              Q/1 服用回血丹藥、E/2 服用狂靈暴氣散（攻擊翻倍且劍氣最大寬度）；ESC 隨時暫停並開啟設定。
            </p>
          </div>
        </div>
      </section>

      {/* 2. 行動端／觸控螢幕 */}
      <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
        <div className="flex items-center gap-2 pb-2 mb-3 border-b border-[#c5ad7e]/80">
          <Smartphone className="w-4 h-4 text-[#8c231c]" />
          <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
            行動裝置與觸控螢幕操控
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5">
            <div className="font-bold text-[#2b2217] mb-1">戰場拖曳瞄準與連射</div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              單指於戰場畫面上滑動瞄準目標，按住即自動連續發射劍氣，放開即停。
            </p>
          </div>
          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5">
            <div className="font-bold text-[#2b2217] mb-1">方正硃砂快捷按鈕</div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              左下／右下配備「◀ / ▶」橫移；登塔模式配「躍」跳躍，秘境模式統一改為硃砂「閃」（禦風翻滾）與「雷」（五雷轟頂符）專鈕。
            </p>
          </div>
        </div>
      </section>

      {/* 3. 秘境破陣與掉寶攻略 */}
      <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
        <div className="flex items-center justify-between pb-2 mb-3 border-b border-[#c5ad7e]/80">
          <div className="flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#8c231c]" />
            <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
              秘境《破陣秘訣》：打物掉寶・三級耐久・拆城賞
            </h3>
          </div>
          <Sparkles className="w-4 h-4 text-[#9a7930]" />
        </div>
        <ul className="space-y-2 text-[11.5px] text-[#4a3e2e] leading-relaxed">
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#231b13]">無血條漸進破損與連鎖塌樓：</strong>
            全場 16～18 處水墨建築皆無血條遮擋，受擊將產生蜘蛛網龜裂與貫穿破洞；擊毀酒桶／燈籠（0.4×）、茶肆石柱（1.0×）或客棧主體（2.0×）將塌成煙塵雜物，1.6 秒後徹底清空。若轟毀客棧一樓三區，二樓與屋頂將自動連鎖傾塌！
          </li>
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#231b13]">打物掉寶即時吸取：</strong>
            擊毀建物或街面道具機率掉出法寶落於前景地面，橫移接觸即吸取：
            <span className="text-[#0c6c78] font-bold"> 三才散射訣</span>（8 秒三向劍氣，側翼 60% 傷害）、
            <span className="text-[#217a4d] font-bold"> 甘露果</span>（回復 25% 氣血）、
            <span className="text-[#9e6910] font-bold"> 靈石袋</span>（+10 靈石）與
            <span className="text-[#8c231c] font-bold"> 天雷符卷</span>（+1 五雷轟頂符）。
          </li>
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#8c231c]">拆城破陣賞（破壞率 ≥ 80%）：</strong>
            通關結算時若全場建築物與景物破壞率達 80% 以上，額外頒發「拆城破陣賞」豐厚靈石加成！遇擲彈怪投擲拋物線妖火罐時，務必留意地面紅色預警圈並使用「禦風翻滾」（空白鍵／Shift）迅速閃離。
          </li>
        </ul>
      </section>
    </div>
  );
};

export const ControlsGuideModal: React.FC<ControlsGuideModalProps> = ({
  open,
  onClose,
}) => {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(12,10,8,0.82)] p-3 sm:p-5 select-none"
      role="dialog"
      aria-modal="true"
      aria-label="操作說明"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-[700px] max-h-[92vh] flex flex-col bg-[#f3ead6] text-[#1f1a14] border-2 border-[#a8823c] shadow-[0_24px_64px_rgba(0,0,0,0.72)]">
        <div className="pointer-events-none absolute inset-[5px] border border-[#b99652]/60" />

        {/* Header */}
        <div className="relative flex items-center justify-between px-5 py-3.5 bg-[#1e1913] text-[#f5ebd4] border-b-2 border-[#a8823c] shrink-0">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-4.5 h-4.5 text-[#e6c473]" />
            <div>
              <h2 className="text-lg font-bold tracking-[0.22em] text-[#f7ebd1] leading-tight">
                操作說明・古卷指南
              </h2>
              <p className="text-[11px] tracking-[0.12em] text-[#cbb68a]">
                三界御劍行・九天登仙 ＆ 秘境伏魔全鍵位與破陣指南
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="flex items-center gap-1.5 px-3 py-1.5 border border-[#8e6e35] bg-[#2a231b] hover:bg-[#3a3024] text-[#f0dfba] text-xs font-semibold tracking-[0.14em] transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>關閉</span>
          </button>
        </div>

        {/* Scrollable body */}
        <div className="relative overflow-y-auto px-5 py-4">
          <ControlsGuideContent />
        </div>

        {/* Footer */}
        <div className="relative flex items-center justify-between px-5 py-3 bg-[#e6d7b8] border-t border-[#bfa470] shrink-0">
          <div className="text-[11px] text-[#5f4e39] tracking-[0.06em]">
            戰鬥途中按 ESC 可隨時暫停並切換「操作說明」分頁查閱
          </div>
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-1.5 bg-[#8c231c] hover:bg-[#a62d24] text-[#fff6e3] border border-[#e0b865] text-xs font-bold tracking-[0.2em] cursor-pointer transition-colors"
          >
            合上古卷
          </button>
        </div>
      </div>
    </div>
  );
};
