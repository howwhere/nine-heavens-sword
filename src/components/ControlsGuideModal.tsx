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
              秘境《破陣秘訣》：隨機布陣・藏寶微光・兩階段掉寶
            </h3>
          </div>
          <Sparkles className="w-4 h-4 text-[#9a7930]" />
        </div>
        <ul className="space-y-2 text-[11.5px] text-[#4a3e2e] leading-relaxed">
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#231b13]">每關隨機 6～10 座建築與「藏寶微光」：</strong>
            每次踏入秘境皆依三層景深抽籤配置 6～10 座不重疊水墨建築（含鏡像變化與漸進龜裂破洞）；其中 2～3 座散發金翠「藏寶微光」，毀掉客棧一樓或牌坊雙柱將觸發階梯式連鎖切底崩塌，該處狙擊妖魔亦會立刻墜地轉為衝刺怪！
          </li>
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#231b13]">兩階段打物掉寶（半血噴法寶・崩塌噴靈石）：</strong>
            打至 <strong className="text-[#8c231c]">50% 氣血以下</strong> 即提前掉出戰術法寶（微光藏寶閣 100% 必掉）：
            <span className="text-[#0c6c78] font-bold"> 三才散射訣</span>（8 秒三向劍氣）或
            <span className="text-[#217a4d] font-bold"> 甘露果</span>（回復 25% 氣血）；徹底擊垮建物則掉落
            <span className="text-[#9e6910] font-bold"> 靈石袋</span>（+10 靈石）或
            <span className="text-[#8c231c] font-bold"> 天雷符卷</span>（+1 五雷轟頂符）。
          </li>
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#8c231c]">過關連鎖震垮・拆城破陣賞與夷為平地賞：</strong>
            全數妖魔清剿瞬間，場上剩餘完好建築將自下而上連鎖轟然震垮並噴出折半靈石飛入體內！若戰中手動破壞率達 80% 贈「拆城破陣賞」，<strong className="text-[#8c231c]">100% 全手動夷平</strong> 再加贈「夷為平地賞」。遇擲彈怪丟出拋物線妖火罐時，請留意地面紅警圈並按空白鍵／Shift 禦風翻滾閃避。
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
