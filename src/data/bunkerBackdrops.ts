import bgHumanUrl from '../assets/bunker/bg_human.jpeg';
import bgSpiritUrl from '../assets/bunker/bg_spirit.jpeg';
import bgImmortalUrl from '../assets/bunker/bg_immortal.jpeg';

export interface BackdropCropInset {
  /** Normalized left border fraction to crop out (0..0.25) */
  left: number;
  /** Normalized right border fraction to crop out (0..0.25) */
  right: number;
  /** Normalized top border fraction to crop out (0..0.25) */
  top: number;
  /** Normalized bottom border fraction to crop out (0..0.25) */
  bottom: number;
}

export interface BunkerBackdropConfig {
  stageId: number;
  stageName: string;
  /** Public web path or bundled data/asset URL */
  publicPath: string;
  /** Short description of the stage-specific destructible props shown in stage menu */
  propSummary: string;
  /** Exact inner-artwork crop inset to remove outer parchment/scroll roller borders */
  crop: BackdropCropInset;
  /** CSS object-position for aligning the painting horizon with the foreground hero */
  objectPosition: string;
  /** Whether the upper sky edge of the painting is dark enough to use light ink HUD text */
  isDarkTopHud: boolean;
  /** Opacity of the transparent Three.js ground shadow catcher plane */
  groundShadowOpacity: number;
}

/**
 * 原版「九天登仙」9 層爬塔模式專屬背景圖（100% 保留原版 9 張 `.jfif` 與裁切對位參數）。
 * 離線單檔版透過 `__EMBEDDED_BUNKER_BACKDROPS__` 注入 Base64 Data URL。
 */
export const TOWER_STAGE_BACKDROPS: Record<number, BunkerBackdropConfig> = {
  1: {
    stageId: 1,
    stageName: '青雲山腳',
    publicPath: './assets/aistudio/_____361ed98a.jfif',
    propSummary: '山門亭閣 / 酒桶 / 青石岩',
    crop: { left: 0.088, right: 0.088, top: 0.074, bottom: 0.076 },
    objectPosition: '50% 56%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.28,
  },
  2: {
    stageId: 2,
    stageName: '迷霧竹林',
    publicPath: './assets/aistudio/_____fd556eb2.jfif',
    propSummary: '青苔石燈 / 竹籬 / 竹軒亭',
    crop: { left: 0.068, right: 0.068, top: 0.062, bottom: 0.056 },
    objectPosition: '50% 58%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.27,
  },
  3: {
    stageId: 3,
    stageName: '古剎荒村',
    publicPath: './assets/aistudio/_____3b451b2e.jfif',
    propSummary: '荒村二層樓 / 殘破牌坊 / 斷垣',
    crop: { left: 0.022, right: 0.024, top: 0.034, bottom: 0.032 },
    objectPosition: '50% 54%',
    isDarkTopHud: true,
    groundShadowOpacity: 0.3,
  },
  4: {
    stageId: 4,
    stageName: '幽冥渡口',
    publicPath: './assets/aistudio/_____e470cf95.jfif',
    propSummary: '鎮魂甕 / 鬼火石燈 / 幽冥望樓',
    crop: { left: 0.026, right: 0.026, top: 0.046, bottom: 0.048 },
    objectPosition: '50% 56%',
    isDarkTopHud: true,
    groundShadowOpacity: 0.34,
  },
  5: {
    stageId: 5,
    stageName: '萬妖荒原',
    publicPath: './assets/aistudio/_____878c40f9.jfif',
    propSummary: '古老圖騰柱 / 黑岩巨石 / 枯木柵',
    crop: { left: 0.06, right: 0.06, top: 0.066, bottom: 0.066 },
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.3,
  },
  6: {
    stageId: 6,
    stageName: '蓬萊仙島',
    publicPath: './assets/aistudio/_____e64f3f15.jfif',
    propSummary: '仙鶴華表 / 觀雲亭 / 青玉燈',
    crop: { left: 0, right: 0, top: 0, bottom: 0 },
    objectPosition: '54% 55%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
  7: {
    stageId: 7,
    stageName: '南天門前',
    publicPath: './assets/aistudio/_____4a91a9f2.jfif',
    propSummary: '雷紋金鼎 / 白玉欄 / 守門仙亭',
    crop: { left: 0, right: 0, top: 0, bottom: 0 },
    objectPosition: '52% 52%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
  8: {
    stageId: 8,
    stageName: '瑤池幻境',
    publicPath: './assets/aistudio/_____729c6bf2.jfif',
    propSummary: '金蓮玉缸 / 水榭亭 / 金絲鼎',
    crop: { left: 0.028, right: 0.028, top: 0.036, bottom: 0.036 },
    objectPosition: '50% 56%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.22,
  },
  9: {
    stageId: 9,
    stageName: '九重天巔',
    publicPath: './assets/aistudio/_____a98c6608.jfif',
    propSummary: '鎮殿雷紋鼎 / 天壇玉欄 / 偏殿角樓',
    crop: { left: 0.03, right: 0.03, top: 0.046, bottom: 0.048 },
    objectPosition: '50% 54%',
    isDarkTopHud: true,
    groundShadowOpacity: 0.32,
  },
};

const ZERO_CROP: BackdropCropInset = { left: 0, right: 0, top: 0, bottom: 0 };

/**
 * v1.5.0「秘境伏魔」模式專用：三界純淨留白手繪水墨底圖（1~3 關人界、4~6 關妖冥、7~9 關仙界）。
 * 亮度維持 0.92 保留明亮留白感，讓前景可破壞建築與高對比敵人一目瞭然。
 */
export const BUNKER_STAGE_BACKDROPS: Record<number, BunkerBackdropConfig> = {
  1: {
    stageId: 1,
    stageName: '青雲山腳',
    publicPath: bgHumanUrl,
    propSummary: '雙層客棧 / 古風牌坊 / 街邊茶肆 / 酒桶',
    crop: ZERO_CROP,
    objectPosition: '50% 56%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
  2: {
    stageId: 2,
    stageName: '迷霧竹林',
    publicPath: bgHumanUrl,
    propSummary: '雙層客棧 / 竹林茶肆 / 古松翠竹 / 石燈籠',
    crop: ZERO_CROP,
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
  3: {
    stageId: 3,
    stageName: '古剎荒村',
    publicPath: bgHumanUrl,
    propSummary: '荒村客棧 / 殘牌坊 / 街邊茶肆 / 巨岩酒桶',
    crop: ZERO_CROP,
    objectPosition: '50% 55%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.25,
  },
  4: {
    stageId: 4,
    stageName: '幽冥渡口',
    publicPath: bgSpiritUrl,
    propSummary: '渡口客棧 / 鎮渡牌坊 / 石燈籠 / 寒江巨岩',
    crop: ZERO_CROP,
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
  5: {
    stageId: 5,
    stageName: '萬妖荒原',
    publicPath: bgSpiritUrl,
    propSummary: '荒原客棧 / 妖域牌坊 / 茶肆 / 巨岩酒桶',
    crop: ZERO_CROP,
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
  6: {
    stageId: 6,
    stageName: '蓬萊仙島',
    publicPath: bgSpiritUrl,
    propSummary: '雲嵐客棧 / 望海牌坊 / 古松翠竹 / 石燈籠',
    crop: ZERO_CROP,
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.22,
  },
  7: {
    stageId: 7,
    stageName: '南天門前',
    publicPath: bgImmortalUrl,
    propSummary: '天門棧樓 / 御天牌坊 / 雲闕茶肆 / 石燈巨岩',
    crop: ZERO_CROP,
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.22,
  },
  8: {
    stageId: 8,
    stageName: '瑤池幻境',
    publicPath: bgImmortalUrl,
    propSummary: '瑤池水閣 / 仙門牌坊 / 翠竹靈岩 / 石燈酒桶',
    crop: ZERO_CROP,
    objectPosition: '50% 54%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.22,
  },
  9: {
    stageId: 9,
    stageName: '九重天巔',
    publicPath: bgImmortalUrl,
    propSummary: '天巔主樓 / 九重牌坊 / 仙肆重簷 / 巨岩燈陣',
    crop: ZERO_CROP,
    objectPosition: '50% 52%',
    isDarkTopHud: false,
    groundShadowOpacity: 0.24,
  },
};

export const STAGE_BACKDROP_BRIGHTNESS = 0.85;
export const BUNKER_BACKDROP_BRIGHTNESS = 0.92;

/**
 * 原版九天登仙模式 9 關背景圖對照表（支援 optional `src/assets/stages/stage_N.jpg` 覆寫）。
 */
export const STAGE_BACKGROUNDS: Record<
  number,
  {
    stageId: number;
    stageName: string;
    overridePath: string;
    publicPath: string;
    crop: BackdropCropInset;
  }
> = Object.fromEntries(
  Object.entries(TOWER_STAGE_BACKDROPS).map(([id, cfg]) => [
    Number(id),
    {
      stageId: cfg.stageId,
      stageName: cfg.stageName,
      overridePath: `src/assets/stages/stage_${cfg.stageId}.jpg`,
      publicPath: cfg.publicPath,
      crop: cfg.crop,
    },
  ]),
);

const STAGE_OVERRIDE_MODULES = import.meta.glob<string>(
  '../assets/stages/stage_*.{jpg,jpeg,png,webp,jfif}',
  { eager: true, import: 'default' },
);

const STAGE_OVERRIDE_URLS: Record<number, string> = {};
for (const [modPath, assetUrl] of Object.entries(STAGE_OVERRIDE_MODULES)) {
  const match = modPath.match(/stage_(\d+)\.(?:jpg|jpeg|png|webp|jfif)$/i);
  if (match && typeof assetUrl === 'string' && assetUrl.length > 0) {
    const id = Number(match[1]);
    if (id >= 1 && id <= 9 && !STAGE_OVERRIDE_URLS[id]) {
      STAGE_OVERRIDE_URLS[id] = assetUrl;
    }
  }
}

/** 取得原版「九天登仙」爬塔關卡背景設定 */
export function getStageBackdropConfig(stageId: number): BunkerBackdropConfig {
  return TOWER_STAGE_BACKDROPS[stageId] ?? TOWER_STAGE_BACKDROPS[1];
}

/** 取得原版「九天登仙」爬塔關卡背景圖 URL */
export function getStageBackgroundUrl(stageId: number): string {
  const embedded =
    typeof __EMBEDDED_BUNKER_BACKDROPS__ !== 'undefined'
      ? __EMBEDDED_BUNKER_BACKDROPS__[stageId]
      : undefined;
  if (embedded && embedded.length > 0) {
    return embedded;
  }
  if (typeof __OFFLINE_SINGLEFILE__ === 'undefined' || !__OFFLINE_SINGLEFILE__) {
    const overrideUrl = STAGE_OVERRIDE_URLS[stageId];
    if (overrideUrl) {
      return overrideUrl;
    }
  }
  return getStageBackdropConfig(stageId).publicPath;
}

/** 取得「秘境伏魔」關卡純淨留白水墨底圖設定 */
export function getBunkerBackdropConfig(stageId: number): BunkerBackdropConfig {
  return BUNKER_STAGE_BACKDROPS[stageId] ?? BUNKER_STAGE_BACKDROPS[1];
}

/** 取得「秘境伏魔」關卡純淨留白水墨底圖 URL（靜態匯入，離線單檔自動內嵌 Base64） */
export function getBunkerBackdropUrl(stageId: number): string {
  return getBunkerBackdropConfig(stageId).publicPath;
}

/**
 * Computes a safe uniform CSS scale factor that pushes any parchment/scroll border
 * completely outside an `overflow-hidden` container across every viewport aspect ratio.
 */
export function computeBackdropCropScale(crop: BackdropCropInset): number {
  const maxEdge = Math.max(crop.left, crop.right, crop.top, crop.bottom);
  if (maxEdge <= 0.001) return 1;
  return Number(((1 / Math.max(0.5, 1 - 2 * maxEdge)) * 1.025).toFixed(4));
}
