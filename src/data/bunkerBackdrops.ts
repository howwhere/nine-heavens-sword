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
  /** Public web path served from /public/assets/aistudio/... */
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
 * 1-to-1 stage background image mapping for「秘境伏魔」mode (Stages 1–9).
 * Each path corresponds to the user-supplied hand-painted ink-wash backdrop in
 * `public/assets/aistudio/` (offline single-file builds inject Base64 data URLs
 * via `__EMBEDDED_BUNKER_BACKDROPS__` automatically).
 */
export const BUNKER_STAGE_BACKDROPS: Record<number, BunkerBackdropConfig> = {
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

export const STAGE_BACKDROP_BRIGHTNESS = 0.85;

/**
 * 雙模式通用九關背景圖對照表（支援 optional `src/assets/stages/stage_N.jpg` 覆寫，
 * 預設對應已隨專案內嵌之手繪水墨背景，離線打包會自動轉為 Base64 Data URL）。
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
  Object.entries(BUNKER_STAGE_BACKDROPS).map(([id, cfg]) => [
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

/**
 * 選填覆寫圖檔偵測：若專案存在 `src/assets/stages/stage_1..9.{jpg,jpeg,png,webp,jfif}`，
 * 線上建置（`npm run build`）會自動透過 Vite ES Module 打包進 `dist/assets/`（支援 `base: './'`）；
 * 缺圖時安全回落為空物件，不中斷編譯。
 */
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

export function getBunkerBackdropConfig(stageId: number): BunkerBackdropConfig {
  return BUNKER_STAGE_BACKDROPS[stageId] ?? BUNKER_STAGE_BACKDROPS[1];
}

export function getBunkerBackdropUrl(stageId: number): string {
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
  return getBunkerBackdropConfig(stageId).publicPath;
}

export function getStageBackgroundUrl(stageId: number): string {
  return getBunkerBackdropUrl(stageId);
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

