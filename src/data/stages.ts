/**
 * 是否為獨立離線單檔 HTML 建置版本（打包時由編譯器注入）。
 */
export const IS_OFFLINE_BUILD: boolean =
  typeof __OFFLINE_SINGLEFILE__ !== 'undefined' && __OFFLINE_SINGLEFILE__;

export const OFFLINE_DOWNLOAD_PATH = './sanjie-yujian-offline.html';
export const OFFLINE_DOWNLOAD_FILENAME = '三界御劍行-離線單檔版.html';

/**
 * 自訂《三界九天圖》直向長卷底圖網址。
 * 離線單檔版會自動注入 Base64 內嵌古卷原圖；線上版使用隨附古卷圖檔（採相對路徑相容 GitHub Pages 子目錄），
 * 若改為空字串 "" 或載入失敗則自動切換為內建程式化手繪水墨古卷。
 */
export const CUSTOM_MAP_URL: string =
  typeof __EMBEDDED_MAP_DATA_URL__ !== 'undefined' &&
  __EMBEDDED_MAP_DATA_URL__.length > 0
    ? __EMBEDDED_MAP_DATA_URL__
    : './assets/aistudio/33___73ced14d.jpg';

export type GameMode = 'tower' | 'bunker';

export type GameState =
  | 'MAP_SCREEN'
  | 'BUNKER_MENU'
  | 'CHARACTER_HUB'
  | 'BATTLE_SCREEN'
  | 'STAGE_CLEAR'
  | 'GAME_OVER'
  | 'ALL_CLEAR';

export type RealmName = '人界' | '靈界' | '仙界';

export type EnemyBehavior =
  | 'straight'
  | 'sine'
  | 'sprint'
  | 'armored'
  | 'formation'
  | 'dodge'
  | 'guard';

export type StageThemeId =
  | 'pine_mountain'
  | 'mist_bamboo'
  | 'ancient_temple'
  | 'ghost_ferry'
  | 'demon_wasteland'
  | 'penglai_island'
  | 'south_heaven_gate'
  | 'jade_pond'
  | 'nine_heavens_apex';

export interface StageConfig {
  id: number; // 1..9 (bottom to top)
  realm: RealmName;
  name: string;
  scrollLabel: string;
  atmosphere: string;
  enemySummary: string;
  traitSummary: string;
  enemyHp: number;
  enemySpeed: number;
  enemyScale: number;
  behavior: EnemyBehavior;
  spawnInterval: number;
  maxConcurrent: number;
  totalEnemies: number;
  hasBoss: boolean;
  bossName?: string;
  bossHp?: number;
  themeId: StageThemeId;
  // 3D palette tuned per realm while retaining antique ink-wash cohesion
  isDarkSky: boolean;
  skyTop: string;
  skyMid: string;
  skyHorizon: string;
  fogColor: number;
  fogDensity: number;
  ambientSky: number;
  ambientGround: number;
  keyLightColor: number;
  keyLightIntensity: number;
  rimLightColor: number;
  roadBase: string;
  roadSeam: string;
  pagodaRoof: number;
  pagodaWall: number;
  pagodaAccent: number;
  mountainColor: number;
  haloColor: number;
  enemyPrimary: number;
  enemySecondary: number;
  enemyEye: number;
  enemyAccent: number;
}

export const STAGES: StageConfig[] = [
  {
    id: 1,
    realm: '人界',
    name: '青雲山腳',
    scrollLabel: '壹・青雲山腳',
    atmosphere: '水墨松林、青石山門',
    enemySummary: '山精、野妖',
    traitSummary: '1 發劍氣擊殺，直線慢速前進',
    enemyHp: 1,
    enemySpeed: 4.5,
    enemyScale: 1.0,
    behavior: 'straight',
    spawnInterval: 1.55,
    maxConcurrent: 4,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'pine_mountain',
    isDarkSky: false,
    skyTop: '#C9B084',
    skyMid: '#DFC9A1',
    skyHorizon: '#E7D6B5',
    fogColor: 0xdec9a2,
    fogDensity: 0.0155,
    ambientSky: 0xf4e8ce,
    ambientGround: 0x5c5345,
    keyLightColor: 0xfff0d2,
    keyLightIntensity: 1.85,
    rimLightColor: 0xc2d5ce,
    roadBase: '#b8ac95',
    roadSeam: '#494238',
    pagodaRoof: 0x2d2823,
    pagodaWall: 0xa83226,
    pagodaAccent: 0xe8bc52,
    mountainColor: 0x6f6659,
    haloColor: 0xdba93c,
    enemyPrimary: 0x3b3d32,
    enemySecondary: 0x5d5342,
    enemyEye: 0xe8bc52,
    enemyAccent: 0xa83226,
  },
  {
    id: 2,
    realm: '人界',
    name: '迷霧竹林',
    scrollLabel: '貳・迷霧竹林',
    atmosphere: '淡墨竹海、石燈長道',
    enemySummary: '竹妖、靈狐',
    traitSummary: '1 發劍氣擊殺，移動速度中等',
    enemyHp: 1,
    enemySpeed: 5.7,
    enemyScale: 0.98,
    behavior: 'straight',
    spawnInterval: 1.35,
    maxConcurrent: 5,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'mist_bamboo',
    isDarkSky: false,
    skyTop: '#B5B8A0',
    skyMid: '#D4CEB3',
    skyHorizon: '#E0DAC2',
    fogColor: 0xd6d2bc,
    fogDensity: 0.0185,
    ambientSky: 0xe8ebd9,
    ambientGround: 0x4b5344,
    keyLightColor: 0xfff4dc,
    keyLightIntensity: 1.7,
    rimLightColor: 0xa5c4b0,
    roadBase: '#b1ad99',
    roadSeam: '#42473c',
    pagodaRoof: 0x293028,
    pagodaWall: 0x9b3729,
    pagodaAccent: 0xdfb44f,
    mountainColor: 0x5f685a,
    haloColor: 0xcfaa4d,
    enemyPrimary: 0x344a39,
    enemySecondary: 0xd8c6a8,
    enemyEye: 0xffc857,
    enemyAccent: 0xb8382c,
  },
  {
    id: 3,
    realm: '人界',
    name: '古剎荒村',
    scrollLabel: '參・古剎荒村',
    atmosphere: '殘破牌坊、落葉石階',
    enemySummary: '符咒傀儡、邪修',
    traitSummary: '2 發劍氣擊殺，體型略大',
    enemyHp: 2,
    enemySpeed: 4.9,
    enemyScale: 1.18,
    behavior: 'straight',
    spawnInterval: 1.6,
    maxConcurrent: 4,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'ancient_temple',
    isDarkSky: false,
    skyTop: '#AE8E67',
    skyMid: '#C9AD82',
    skyHorizon: '#D8C099',
    fogColor: 0xd1b78e,
    fogDensity: 0.017,
    ambientSky: 0xead4b1,
    ambientGround: 0x4f3e2e,
    keyLightColor: 0xffe0b2,
    keyLightIntensity: 1.9,
    rimLightColor: 0xc29e74,
    roadBase: '#a9977c',
    roadSeam: '#3c3227',
    pagodaRoof: 0x2e251f,
    pagodaWall: 0x8f2c21,
    pagodaAccent: 0xd4a442,
    mountainColor: 0x625343,
    haloColor: 0xd99636,
    enemyPrimary: 0x453b31,
    enemySecondary: 0x73634e,
    enemyEye: 0xff5a36,
    enemyAccent: 0xe8c456,
  },
  {
    id: 4,
    realm: '靈界',
    name: '幽冥渡口',
    scrollLabel: '肆・幽冥渡口',
    atmosphere: '暗青水墨、幽綠鬼火',
    enemySummary: '孤魂、鬼卒',
    traitSummary: '2 發劍氣擊殺，行進時左右正弦飄移',
    enemyHp: 2,
    enemySpeed: 5.2,
    enemyScale: 1.06,
    behavior: 'sine',
    spawnInterval: 1.55,
    maxConcurrent: 5,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'ghost_ferry',
    isDarkSky: true,
    skyTop: '#162124',
    skyMid: '#243638',
    skyHorizon: '#3B5250',
    fogColor: 0x2e4241,
    fogDensity: 0.019,
    ambientSky: 0x6ba69d,
    ambientGround: 0x1b2425,
    keyLightColor: 0xb9f0e2,
    keyLightIntensity: 1.55,
    rimLightColor: 0x4ee2b8,
    roadBase: '#5b6663',
    roadSeam: '#1e2726',
    pagodaRoof: 0x141d1f,
    pagodaWall: 0x5c2422,
    pagodaAccent: 0x56d9b1,
    mountainColor: 0x203030,
    haloColor: 0x5ce0b8,
    enemyPrimary: 0x203236,
    enemySecondary: 0x3b585c,
    enemyEye: 0x4ef7b7,
    enemyAccent: 0x69f0ca,
  },
  {
    id: 5,
    realm: '靈界',
    name: '萬妖荒原',
    scrollLabel: '伍・萬妖荒原',
    atmosphere: '黃沙巨石、古老圖騰',
    enemySummary: '妖狼、荒原魔獸',
    traitSummary: '2 發劍氣擊殺，衝刺速度較快',
    enemyHp: 2,
    enemySpeed: 6.4,
    enemyScale: 1.12,
    behavior: 'sprint',
    spawnInterval: 1.45,
    maxConcurrent: 4,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'demon_wasteland',
    isDarkSky: false,
    skyTop: '#A87D4B',
    skyMid: '#CFA469',
    skyHorizon: '#E0BF88',
    fogColor: 0xd9b37a,
    fogDensity: 0.018,
    ambientSky: 0xf4d8a8,
    ambientGround: 0x593d22,
    keyLightColor: 0xffd79a,
    keyLightIntensity: 2.0,
    rimLightColor: 0xe39e54,
    roadBase: '#ba9a6a',
    roadSeam: '#4f3a21',
    pagodaRoof: 0x3a2518,
    pagodaWall: 0x99301e,
    pagodaAccent: 0xe8b44c,
    mountainColor: 0x7a5734,
    haloColor: 0xd68c2e,
    enemyPrimary: 0x3b2820,
    enemySecondary: 0x6e4733,
    enemyEye: 0xff8c24,
    enemyAccent: 0xc23623,
  },
  {
    id: 6,
    realm: '靈界',
    name: '蓬萊仙島',
    scrollLabel: '陸・蓬萊仙島',
    atmosphere: '雲海懸橋、仙鶴石柱',
    enemySummary: '海妖、護島機關獸',
    traitSummary: '3 發劍氣擊殺，防禦較高',
    enemyHp: 3,
    enemySpeed: 4.8,
    enemyScale: 1.2,
    behavior: 'armored',
    spawnInterval: 1.75,
    maxConcurrent: 4,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'penglai_island',
    isDarkSky: false,
    skyTop: '#8EA8A2',
    skyMid: '#C7D3C7',
    skyHorizon: '#E2DCC8',
    fogColor: 0xd5d8cb,
    fogDensity: 0.0155,
    ambientSky: 0xdff0ec,
    ambientGround: 0x52615c,
    keyLightColor: 0xfff5de,
    keyLightIntensity: 1.85,
    rimLightColor: 0x78d8d0,
    roadBase: '#b8c0b6',
    roadSeam: '#42524e',
    pagodaRoof: 0x1f4547,
    pagodaWall: 0xa8382a,
    pagodaAccent: 0xe8bc52,
    mountainColor: 0x536e6c,
    haloColor: 0x3ec4ba,
    enemyPrimary: 0x2a4a4e,
    enemySecondary: 0x8f7a4c,
    enemyEye: 0x4ee2ec,
    enemyAccent: 0xe8bc52,
  },
  {
    id: 7,
    realm: '仙界',
    name: '南天門前',
    scrollLabel: '柒・南天門前',
    atmosphere: '金色雲層、巍峨天門',
    enemySummary: '墮落天兵',
    traitSummary: '3 發劍氣擊殺，列隊推進',
    enemyHp: 3,
    enemySpeed: 5.1,
    enemyScale: 1.18,
    behavior: 'formation',
    spawnInterval: 1.65,
    maxConcurrent: 5,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'south_heaven_gate',
    isDarkSky: false,
    skyTop: '#B98E43',
    skyMid: '#E2C37E',
    skyHorizon: '#F1DCAA',
    fogColor: 0xe8cf96,
    fogDensity: 0.014,
    ambientSky: 0xfff0c4,
    ambientGround: 0x6b5632,
    keyLightColor: 0xfff2cc,
    keyLightIntensity: 2.05,
    rimLightColor: 0xffd166,
    roadBase: '#d4c39b',
    roadSeam: '#6b5636',
    pagodaRoof: 0x9c7221,
    pagodaWall: 0xb02e23,
    pagodaAccent: 0xf5d06b,
    mountainColor: 0x8c7246,
    haloColor: 0xf2c249,
    enemyPrimary: 0x302925,
    enemySecondary: 0xa68337,
    enemyEye: 0xff4233,
    enemyAccent: 0xb82c21,
  },
  {
    id: 8,
    realm: '仙界',
    name: '瑤池幻境',
    scrollLabel: '捌・瑤池幻境',
    atmosphere: '蓮花水鏡、金光陣紋',
    enemySummary: '心魔幻影',
    traitSummary: '3 發劍氣擊殺，高速移動且帶左右閃避',
    enemyHp: 3,
    enemySpeed: 6.3,
    enemyScale: 1.1,
    behavior: 'dodge',
    spawnInterval: 1.65,
    maxConcurrent: 4,
    totalEnemies: 10,
    hasBoss: false,
    themeId: 'jade_pond',
    isDarkSky: false,
    skyTop: '#968B7F',
    skyMid: '#D8C5B0',
    skyHorizon: '#EADAC5',
    fogColor: 0xe0ceb7,
    fogDensity: 0.0145,
    ambientSky: 0xf6e6d8,
    ambientGround: 0x5c4f49,
    keyLightColor: 0xfff1dc,
    keyLightIntensity: 1.9,
    rimLightColor: 0xe8a898,
    roadBase: '#c6bab0',
    roadSeam: '#5a4e46',
    pagodaRoof: 0x3a2e33,
    pagodaWall: 0xb03a35,
    pagodaAccent: 0xf2ca63,
    mountainColor: 0x6c605c,
    haloColor: 0xe8bc52,
    enemyPrimary: 0x262028,
    enemySecondary: 0x6a3c47,
    enemyEye: 0xff70a6,
    enemyAccent: 0xe8bc52,
  },
  {
    id: 9,
    realm: '仙界',
    name: '九重天巔',
    scrollLabel: '玖・九重天巔',
    atmosphere: '星空太極陣、雷雲天宮',
    enemySummary: '9 名護法魔將 ＋「九天魔尊」',
    traitSummary: '魔將 3 發擊殺；最終 Boss 需 15 發劍氣',
    enemyHp: 3,
    enemySpeed: 5.5,
    enemyScale: 1.24,
    behavior: 'guard',
    spawnInterval: 1.6,
    maxConcurrent: 4,
    totalEnemies: 10,
    hasBoss: true,
    bossName: '九天魔尊',
    bossHp: 15,
    themeId: 'nine_heavens_apex',
    isDarkSky: true,
    skyTop: '#0E111B',
    skyMid: '#1D2030',
    skyHorizon: '#3B322C',
    fogColor: 0x22202b,
    fogDensity: 0.0135,
    ambientSky: 0x9aa4cf,
    ambientGround: 0x33261b,
    keyLightColor: 0xffe4ad,
    keyLightIntensity: 2.0,
    rimLightColor: 0x4ee2ec,
    roadBase: '#494542',
    roadSeam: '#a88943',
    pagodaRoof: 0x171419,
    pagodaWall: 0x8e1f1b,
    pagodaAccent: 0xf4c856,
    mountainColor: 0x1a1924,
    haloColor: 0xf4c856,
    enemyPrimary: 0x1b151a,
    enemySecondary: 0x631d1d,
    enemyEye: 0xff3b2f,
    enemyAccent: 0xf4c856,
  },
];

export const CHINESE_NUMERALS = ['壹', '貳', '參', '肆', '伍', '陸', '柒', '捌', '玖'];
