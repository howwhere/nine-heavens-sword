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
              <span className="font-bold text-[#2b2217]">精準瞄準・要害 1.5× 重擊</span>
              <KeyCap>準星鎖定頭顱</KeyCap>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              雙模式皆依妖魔真實軀幹計算垂直受擊判定；劍氣命中頭顱上段（頂部 28%）將觸發 <strong className="text-[#8c231c]">要害 1.5 倍傷害</strong>！
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#2b2217]">八卦準星・御劍劈彈</span>
              <KeyCap>滑鼠游標 / 左鍵</KeyCap>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              長按左鍵（或開啟單擊連發）射出月牙劍氣；可凌空劈散小怪妖氣彈。第 9 關魔王之暗金紫環<strong className="text-[#8c231c]">霸體魔彈不可劈散</strong>，須以走位、翻滾或五雷符應對！
            </p>
          </div>

          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 space-y-1">
            <div className="flex items-center justify-between gap-2">
              <span className="font-bold text-[#8c231c]">雙模式・禦風翻滾</span>
              <div className="flex gap-1">
                <KeyCap>空白鍵</KeyCap>
                <KeyCap>Shift</KeyCap>
                <KeyCap>雙擊 A/D</KeyCap>
              </div>
            </div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              「九天登仙」與「秘境伏魔」雙模式統一為貼地前滾翻（無跳躍），拖出 3 道水墨殘影並附帶 <strong className="text-[#8c231c]">0.35 秒無敵幀</strong>（冷卻 1.6 秒）。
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

      {/* 2. 平板與手機橫屏雙手觸控操控 */}
      <section className="border border-[#c5ad7e] bg-[#ece0c6] p-3.5">
        <div className="flex items-center gap-2 pb-2 mb-3 border-b border-[#c5ad7e]/80">
          <Smartphone className="w-4 h-4 text-[#8c231c]" />
          <h3 className="text-sm font-bold tracking-[0.18em] text-[#2b2217]">
            平板與手機橫屏・雙手觸控操控
          </h3>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5">
            <div className="font-bold text-[#2b2217] mb-1">左下圓形水墨水平搖桿</div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              左手大拇指左右拖曳控制奔跑速度（鎖定水平軸防誤偏、離手即停）；220ms 內同方向快推兩次可直接觸發「禦風翻滾」！
            </p>
          </div>
          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5">
            <div className="font-bold text-[#2b2217] mb-1">右指御劍瞄準 ＋ 右下「閃／雷」</div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              右手點按或拖曳螢幕即時鎖定頭顱與妖魔連發劍氣；多點觸控獨立運作，可一邊左指移動一邊右指點擊 <strong className="text-[#8c231c]">「閃」</strong>（帶 1.6 秒冷卻圈）或 <strong className="text-[#8c231c]">「雷」</strong>（安全間距防誤觸）。
            </p>
          </div>
          <div className="bg-[#f5eedc] border border-[#cfb98e] p-2.5 sm:col-span-2">
            <div className="font-bold text-[#2b2217] mb-1">左上丹藥快捷欄・全螢幕橫屏</div>
            <p className="text-[11px] text-[#5e4e3a] leading-relaxed">
              觸控裝置自動將小還丹、大還丹、暴氣散與五雷符移至畫面左上角，完整騰出左下角落給虛擬搖桿；點右上角「全螢幕」可啟用橫屏滿版與螢幕恆亮。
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
            <strong className="text-[#231b13]">16 處 2.5D 立體街景與「藏寶微光」：</strong>
            每次踏入秘境皆自 4 套校準古街版型隨機抽選並支援左右鏡像（含客棧 5 區、牌坊 3 區、茶肆 2 區與 6 件街景）；其中 2～3 處散發金翠「藏寶微光」，毀掉客棧一樓或牌坊雙柱將觸發階梯式連鎖切底崩塌，該處狙擊妖魔亦會立刻墜地轉為衝刺怪！
          </li>
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#231b13]">精準藏寶掉寶（微光閣半血噴法寶・崩塌噴靈石）：</strong>
            唯有帶金翠「藏寶微光」之建築打至 <strong className="text-[#8c231c]">50% 氣血以下</strong> 時 100% 噴出戰術法寶（普通建物半血不噴）：
            <span className="text-[#0c6c78] font-bold"> 三才散射訣</span>（8 秒三向劍氣）或
            <span className="text-[#217a4d] font-bold"> 甘露果</span>（回復 25% 氣血）；徹底擊垮建物則有機會掉落
            <span className="text-[#9e6910] font-bold"> 靈石袋</span>（+10 靈石）或
            <span className="text-[#8c231c] font-bold"> 天雷符卷</span>（+1 五雷轟頂符）。
          </li>
          <li className="bg-[#f5eedc] border border-[#cfb98e] px-3 py-2">
            <strong className="text-[#8c231c]">九天魔尊魔王戰與破陣獎賞：</strong>
            第 9 關魔尊會左右主動遊走閃避，發射不可劈散的「霸體魔彈」與半血「五連斜掃彈幕」，請善用 A/D 走位、Space/Shift 翻滾無敵幀與胸口 3× 弱點破陣！過關時剩餘建物連鎖震垮噴發折半靈石，手動破壞率達 80% 贈「拆城破陣賞」，100% 全拆再贈「夷為平地賞」。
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
