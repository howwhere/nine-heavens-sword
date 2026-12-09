export type WeaponId = 'qingfeng' | 'zidian' | 'lihuo' | 'taiji';
export type ArmorId = 'buyi' | 'xuantie' | 'jinsi' | 'jiutian';
export type PotionId = 'small_heal' | 'great_heal' | 'fury_powder';
export type HealPotionId = 'small_heal' | 'great_heal';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  cost: number;
  attackBonus: number;
  qiWidthLevel: 1 | 2 | 3 | 4 | 5;
  description: string;
  // 3D socket visual tokens
  bladeLength: number;
  bladeColor: number;
  bladeEmissive: number;
  bladeEmissiveIntensity: number;
  guardColor: number;
  auraColor: number;
  starTint: number;
  qiCoreColor: number;
  qiEdgeColor: number;
  isTaiji?: boolean;
  swatchHex: string;
  accentHex: string;
}

export interface ArmorDef {
  id: ArmorId;
  name: string;
  cost: number;
  hpBonus: number;
  damageReduction: number; // 0..0.45
  description: string;
  // 3D socket visual tokens
  robeTint: number;
  hasShoulders: boolean;
  shoulderColor: number;
  shoulderTrimColor: number;
  shoulderMetalness: number;
  backHalo: 'none' | 'gold' | 'taiji';
  swatchHex: string;
  accentHex: string;
}

export interface PotionDef {
  id: PotionId;
  name: string;
  cost: number;
  hotkeyLabel: string;
  kind: 'heal' | 'fury';
  healRatio?: number;
  buffDuration?: number;
  description: string;
  swatchHex: string;
}

export const BASE_PLAYER_HP = 100;
export const BASE_PLAYER_ATTACK = 25;
export const HP_PER_STAT_POINT = 40;
export const ATTACK_PER_STAT_POINT = 15;
export const STAT_POINTS_PER_LEVEL = 3;
export const FURY_BUFF_DURATION = 10; // seconds

export const WEAPONS: WeaponDef[] = [
  {
    id: 'qingfeng',
    name: '青鋒靈劍',
    cost: 0,
    attackBonus: 0,
    qiWidthLevel: 1,
    description: '入門修道常佩之青鋒直劍，劍氣凝練細長。',
    bladeLength: 2.05,
    bladeColor: 0xf2fdff,
    bladeEmissive: 0x4ee2ec,
    bladeEmissiveIntensity: 1.05,
    guardColor: 0xf0c95c,
    auraColor: 0xf7dc82,
    starTint: 0xfff0b0,
    qiCoreColor: 0xfffde8,
    qiEdgeColor: 0x4ee2ec,
    swatchHex: '#4ee2ec',
    accentHex: '#e8bc52',
  },
  {
    id: 'zidian',
    name: '紫電雷鳴劍',
    cost: 120,
    attackBonus: 45,
    qiWidthLevel: 2,
    description: '引九霄紫雷鍛鑄，出劍附帶奔雷紫芒，劍鋒加寬。',
    bladeLength: 2.28,
    bladeColor: 0xf5ebff,
    bladeEmissive: 0xa855f7,
    bladeEmissiveIntensity: 1.25,
    guardColor: 0xe5c465,
    auraColor: 0xd8b4fe,
    starTint: 0xe9d5ff,
    qiCoreColor: 0xfbf7ff,
    qiEdgeColor: 0xb76eff,
    swatchHex: '#a855f7',
    accentHex: '#e9d5ff',
  },
  {
    id: 'lihuo',
    name: '離火赤霄劍',
    cost: 320,
    attackBonus: 160,
    qiWidthLevel: 4,
    description: '採地脈離火精鐵煉成，赤金寬刃可橫掃並排妖邪。',
    bladeLength: 2.52,
    bladeColor: 0xfff2dc,
    bladeEmissive: 0xf4511e,
    bladeEmissiveIntensity: 1.35,
    guardColor: 0xf5b841,
    auraColor: 0xffb74d,
    starTint: 0xffd180,
    qiCoreColor: 0xfff9db,
    qiEdgeColor: 0xff6d2e,
    swatchHex: '#f4511e',
    accentHex: '#ffd180',
  },
  {
    id: 'taiji',
    name: '太極開天劍',
    cost: 680,
    attackBonus: 420,
    qiWidthLevel: 5,
    description: '陰陽二氣凝於一劍，青金雙色流光，寬芒破盡九重天。',
    bladeLength: 2.8,
    bladeColor: 0xffffff,
    bladeEmissive: 0x4ee2ec,
    bladeEmissiveIntensity: 1.45,
    guardColor: 0xffe07a,
    auraColor: 0xffe07a,
    starTint: 0xfff6c4,
    qiCoreColor: 0xfffef2,
    qiEdgeColor: 0x4ee2ec,
    isTaiji: true,
    swatchHex: '#4ee2ec',
    accentHex: '#ffe07a',
  },
];

export const ARMORS: ArmorDef[] = [
  {
    id: 'buyi',
    name: '布衣道袍',
    cost: 0,
    hpBonus: 0,
    damageReduction: 0,
    description: '素白麻布長袍，輕便飄逸，初入山門所著。',
    robeTint: 0xffffff,
    hasShoulders: false,
    shoulderColor: 0x4a443d,
    shoulderTrimColor: 0xc9a452,
    shoulderMetalness: 0.2,
    backHalo: 'none',
    swatchHex: '#eae0cc',
    accentHex: '#4a443d',
  },
  {
    id: 'xuantie',
    name: '玄鐵鎖子道衣',
    cost: 100,
    hpBonus: 120,
    damageReduction: 0.15,
    description: '袍內襯玄鐵細環，雙肩配寒鐵護甲，減免 15% 傷害。',
    robeTint: 0xcbd4dc,
    hasShoulders: true,
    shoulderColor: 0x3b434d,
    shoulderTrimColor: 0xc49f59,
    shoulderMetalness: 0.78,
    backHalo: 'none',
    swatchHex: '#5b6773',
    accentHex: '#c49f59',
  },
  {
    id: 'jinsi',
    name: '金絲雲紋仙甲',
    cost: 280,
    hpBonus: 350,
    damageReduction: 0.3,
    description: '金絲織雲紋、朱金護肩加身，背後浮現金色靈輪，減傷 30%。',
    robeTint: 0xfceec8,
    hasShoulders: true,
    shoulderColor: 0xb9892d,
    shoulderTrimColor: 0xa83226,
    shoulderMetalness: 0.86,
    backHalo: 'gold',
    swatchHex: '#d4a442',
    accentHex: '#a83226',
  },
  {
    id: 'jiutian',
    name: '九天混元聖袍',
    cost: 620,
    hpBonus: 800,
    damageReduction: 0.45,
    description: '九重仙雲凝絲而成，背負雙重自轉太極光輪，減傷 45%。',
    robeTint: 0xe6f8fc,
    hasShoulders: true,
    shoulderColor: 0xf0c95c,
    shoulderTrimColor: 0x4ee2ec,
    shoulderMetalness: 0.92,
    backHalo: 'taiji',
    swatchHex: '#4ee2ec',
    accentHex: '#f4c856',
  },
];

export const POTIONS: PotionDef[] = [
  {
    id: 'small_heal',
    name: '小還丹',
    cost: 35,
    hotkeyLabel: 'Q / 1',
    kind: 'heal',
    healRatio: 0.5,
    description: '戰鬥中按 Q 或 1，立即回復 50% 最大氣血。',
    swatchHex: '#39c08b',
  },
  {
    id: 'great_heal',
    name: '九轉大還丹',
    cost: 80,
    hotkeyLabel: 'Q / 1',
    kind: 'heal',
    healRatio: 1.0,
    description: '戰鬥中按 Q 或 1，立即回復 100% 最大氣血。',
    swatchHex: '#e8bc52',
  },
  {
    id: 'fury_powder',
    name: '狂靈暴氣散',
    cost: 60,
    hotkeyLabel: 'E / 2',
    kind: 'fury',
    buffDuration: FURY_BUFF_DURATION,
    description: '戰鬥中按 E 或 2，10 秒內靈力翻倍且劍氣暫達 Lv.5 最大寬度。',
    swatchHex: '#e04f3e',
  },
];

export function getWeaponDef(id: WeaponId): WeaponDef {
  return WEAPONS.find((w) => w.id === id) ?? WEAPONS[0];
}

export function getArmorDef(id: ArmorId): ArmorDef {
  return ARMORS.find((a) => a.id === id) ?? ARMORS[0];
}

export function getPotionDef(id: PotionId): PotionDef {
  return POTIONS.find((p) => p.id === id) ?? POTIONS[0];
}

/** 升級所需經驗值公式：250 + (level - 1) * 150 */
export function getExpForNextLevel(level: number): number {
  const safeLv = Math.max(1, Math.floor(level));
  return 250 + (safeLv - 1) * 150;
}

/** 套用獲得經驗值，支援一次連升多級，每級 +3 潛能點 */
export function applyExpGain(
  level: number,
  exp: number,
  statPoints: number,
  gained: number,
): { level: number; exp: number; statPoints: number; levelsGained: number } {
  let lv = Math.max(1, Math.floor(level));
  let curExp = Math.max(0, Math.floor(exp + gained));
  let pts = Math.max(0, Math.floor(statPoints));
  let levelsGained = 0;

  while (curExp >= getExpForNextLevel(lv)) {
    curExp -= getExpForNextLevel(lv);
    lv += 1;
    pts += STAT_POINTS_PER_LEVEL;
    levelsGained += 1;
  }

  return { level: lv, exp: curExp, statPoints: pts, levelsGained };
}

/** 1.5 倍指數成長：普通妖魔血量 */
export function getStageEnemyHp(level: number): number {
  const safeLv = Math.max(1, Math.min(9, Math.floor(level)));
  return Math.round(100 * Math.pow(1.5, safeLv - 1));
}

/** 1.5 倍指數成長：普通妖魔攻擊力 */
export function getStageEnemyAttack(level: number): number {
  const safeLv = Math.max(1, Math.min(9, Math.floor(level)));
  return Number((5 * Math.pow(1.5, safeLv - 1)).toFixed(2));
}

/** 第 9 關守關魔王「九天魔尊」：第 9 關基礎 3 倍血量 (7689) */
export function getStageBossHp(level: number): number {
  return getStageEnemyHp(level) * 3;
}

/** 第 9 關守關魔王「九天魔尊」：第 9 關基礎 1.5 倍攻擊力 (192.2) */
export function getStageBossAttack(level: number): number {
  const safeLv = Math.max(1, Math.min(9, Math.floor(level)));
  return Number((5 * Math.pow(1.5, safeLv - 1) * 1.5).toFixed(1));
}

/** 計算受擊實際扣血（套用裝甲減傷，最低扣 1 點） */
export function computeReducedDamage(
  rawAttack: number,
  damageReduction: number,
): number {
  const dr = Math.max(0, Math.min(0.9, damageReduction));
  return Math.max(1, Math.round(rawAttack * (1 - dr)));
}

/** 計算主角衍生屬性 */
export interface DerivedPlayerStats {
  maxHp: number;
  attack: number;
  damageReduction: number;
  qiWidthLevel: 1 | 2 | 3 | 4 | 5;
  weapon: WeaponDef;
  armor: ArmorDef;
}

export function computeDerivedStats(params: {
  hpPoints: number;
  spiritPoints: number;
  equippedWeapon: WeaponId;
  equippedArmor: ArmorId;
}): DerivedPlayerStats {
  const weapon = getWeaponDef(params.equippedWeapon);
  const armor = getArmorDef(params.equippedArmor);
  const maxHp =
    BASE_PLAYER_HP + params.hpPoints * HP_PER_STAT_POINT + armor.hpBonus;
  const attack =
    BASE_PLAYER_ATTACK +
    params.spiritPoints * ATTACK_PER_STAT_POINT +
    weapon.attackBonus;

  // High spirit cultivation can empower weapon's sword qi width up to Lv.5
  const spiritWidthBonus =
    params.spiritPoints >= 14 ? 2 : params.spiritPoints >= 6 ? 1 : 0;
  const rawWidth = Math.min(5, weapon.qiWidthLevel + spiritWidthBonus);
  const qiWidthLevel = Math.max(1, Math.min(5, rawWidth)) as 1 | 2 | 3 | 4 | 5;

  return {
    maxHp,
    attack,
    damageReduction: armor.damageReduction,
    qiWidthLevel,
    weapon,
    armor,
  };
}

/** 5 階長尖菱形劍氣寬度縮放與橫掃碰撞半徑加成 */
export interface QiWidthSpec {
  level: 1 | 2 | 3 | 4 | 5;
  scaleX: number;
  scaleY: number;
  scaleZ: number;
  extraHitRadius: number;
  canSweepMultiple: boolean;
  label: string;
}

export const QI_WIDTH_SPECS: Record<1 | 2 | 3 | 4 | 5, QiWidthSpec> = {
  1: {
    level: 1,
    scaleX: 1.0,
    scaleY: 1.0,
    scaleZ: 1.0,
    extraHitRadius: 0.14,
    canSweepMultiple: false,
    label: 'Lv.1 凝針',
  },
  2: {
    level: 2,
    scaleX: 1.85,
    scaleY: 1.12,
    scaleZ: 1.08,
    extraHitRadius: 0.36,
    canSweepMultiple: false,
    label: 'Lv.2 鋒芒',
  },
  3: {
    level: 3,
    scaleX: 2.8,
    scaleY: 1.22,
    scaleZ: 1.16,
    extraHitRadius: 0.62,
    canSweepMultiple: true,
    label: 'Lv.3 裂空',
  },
  4: {
    level: 4,
    scaleX: 3.9,
    scaleY: 1.34,
    scaleZ: 1.24,
    extraHitRadius: 0.92,
    canSweepMultiple: true,
    label: 'Lv.4 寬刃',
  },
  5: {
    level: 5,
    scaleX: 5.3,
    scaleY: 1.46,
    scaleZ: 1.34,
    extraHitRadius: 1.28,
    canSweepMultiple: true,
    label: 'Lv.5 開天',
  },
};

export function rollEnemyExp(isBoss: boolean): number {
  if (isBoss) return 1000;
  return 10 + Math.floor(Math.random() * 91); // 10 ~ 100
}

export function rollEnemyStoneDrop(
  _stageId: number,
  isBoss: boolean,
): { particleCount: number; totalStones: number } {
  const totalStones = isBoss ? 12 : 2 + Math.floor(Math.random() * 3); // 小怪 2~4、魔王固定 12
  return { particleCount: totalStones, totalStones };
}

/** 秘境伏魔靈石掉落：普通妖魔 40% 機率噴 1~3 顆（60% 不掉），魔王固定 12 顆 */
export function rollBunkerEnemyStoneDrop(isBoss: boolean): {
  particleCount: number;
  totalStones: number;
} {
  if (isBoss) {
    return { particleCount: 12, totalStones: 12 };
  }
  if (Math.random() >= 0.4) {
    return { particleCount: 0, totalStones: 0 };
  }
  const totalStones = 1 + Math.floor(Math.random() * 3); // 1 ~ 3
  return { particleCount: totalStones, totalStones };
}

/** 敵人基礎移動速度（原第1關 4.5 降速 2 倍為 2.25）與每關 +10% 成長率 */
export const BASE_ENEMY_SPEED = 2.25;
export const ENEMY_SPEED_STAGE_GROWTH = 1.1;
/** 第 9 關魔王「九天魔尊」基礎移速（原 2.45 降速 2 倍） */
export const BOSS_BASE_SPEED = 1.23;

/** 同關 5 檔速度倍率：相鄰檔位差 >= 10%，最快與最慢相差正好 50%（1.20 / 0.80 = 1.50），均值 ~1.0 */
export const ENEMY_SPEED_TIERS = [0.8, 0.89, 0.99, 1.09, 1.2] as const;

export function getStageBaseEnemySpeed(stageId: number): number {
  const lv = Math.max(1, Math.min(9, Math.floor(stageId)));
  return Number(
    (BASE_ENEMY_SPEED * Math.pow(ENEMY_SPEED_STAGE_GROWTH, lv - 1)).toFixed(3),
  );
}

export function getStageBossSpeed(): number {
  return BOSS_BASE_SPEED;
}

/** 為單關產生打亂後的敵人移速倍率陣列，確保同關不同敵人間具備 10%～50% 明顯速度差異 */
export function buildStageSpeedMultipliers(count: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    out.push(ENEMY_SPEED_TIERS[i % ENEMY_SPEED_TIERS.length]);
  }
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

const HIGH_FLYER_THEMES = new Set([
  'ghost_ferry',
  'penglai_island',
  'jade_pond',
  'south_heaven_gate',
]);

/** 為單關產生飛空敵人布林陣列（每關皆混合地面與飛空妖魔，且前 3 隻必有飛空單位） */
export function buildStageFlyingFlags(count: number, themeId: string): boolean[] {
  if (count <= 0) return [];
  const ratio = HIGH_FLYER_THEMES.has(themeId) ? 0.5 : 0.4;
  const flyCount = Math.min(count, Math.max(1, Math.round(count * ratio)));
  const flags: boolean[] = [];
  for (let i = 0; i < count; i++) {
    flags.push(i < flyCount);
  }
  for (let i = flags.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [flags[i], flags[j]] = [flags[j], flags[i]];
  }
  // 確保開局前 3 隻內至少出現 1 隻飛空敵人，體感更豐富
  const earlyWindow = Math.min(3, count);
  if (!flags.slice(0, earlyWindow).some(Boolean)) {
    const flyIdx = flags.findIndex(Boolean);
    if (flyIdx >= earlyWindow) {
      const swapIdx = Math.floor(Math.random() * earlyWindow);
      [flags[swapIdx], flags[flyIdx]] = [flags[flyIdx], flags[swapIdx]];
    }
  }
  return flags;
}

// ============================================================================
// 第二遊戲模式：「秘境伏魔（靜止戰場・掩體破陣模式）」動態裸裝相對數值公式
// ============================================================================

export const BUNKER_TOTAL_ENEMIES = 30;
export const BUNKER_WAVE_SIZE = 5;
export const BUNKER_WAVE_INTERVAL = 5.0; // 每 5 秒生 5 隻（t = 0, 5, 10, 15, 20, 25s 共 6 波）
export const BUNKER_TOTAL_WAVES = 6;
export const BUNKER_COVER_COUNT = 16;
export const BUNKER_SLOTS_PER_COVER = 4;

export type BunkerCoverMode = 'hits' | 'hp';
export type BunkerCoverTier = 'small' | 'medium' | 'large';
export const BUNKER_COVER_MIN_HITS = 1;
export const BUNKER_COVER_MAX_HITS = 99;
export const BUNKER_COVER_DEFAULT_HITS = 5;
export const BUNKER_COVER_HIT_PRESETS = [3, 5, 8, 12, 20] as const;

/** 方案二「大中小三級耐久倍率」：小型 0.4×、中型 1.0×、大型主體建築 2.0× */
export const BUNKER_COVER_TIER_MULT: Record<BunkerCoverTier, number> = {
  small: 0.4,
  medium: 1.0,
  large: 2.0,
};

export function getScaledCoverDurability(
  baseValue: number,
  tier: BunkerCoverTier,
): number {
  return Math.max(1, Math.round(baseValue * BUNKER_COVER_TIER_MULT[tier]));
}

export const BUNKER_TRIPLE_SHOT_SEC = 8.0; // 三才散射訣持續秒數
export const BUNKER_THUNDER_INIT = 2; // 初始／洗髓後五雷轟頂符張數
export const BUNKER_THUNDER_MAX = 5; // 五雷轟頂符攜帶上限
export const BUNKER_THUNDER_SHOP_COST = 200; // 洞府仙坊五雷轟頂符單價（靈石）
export const BUNKER_THUNDER_STONE_BAG = 10; // 秘境打物掉寶靈石袋固定獲得靈石
export const BUNKER_ROLL_INVULN_SEC = 0.35; // 禦風翻滾無敵時間（秒）
export const BUNKER_ROLL_COOLDOWN_SEC = 1.6; // 禦風翻滾冷卻（秒）
export const BUNKER_DOUBLE_TAP_MS = 180; // 雙擊方向鍵觸發翻滾視窗（毫秒）
export const BUNKER_DEMOLITION_RATIO = 0.8; // 拆城破陣賞需求破壞率（80%）
export const BUNKER_DEMOLITION_STONE_BONUS_BASE = 24; // 拆城破陣賞基礎額外靈石
export const BUNKER_FULL_CLEAR_STONE_BONUS_BASE = 20; // 夷為平地賞（100% 手動全毀）額外靈石基數
/** 過關自動連鎖震垮未毀建築時，依大中小體積噴出的減半靈石獎勵 */
export const BUNKER_AUTO_CLEAR_STONES_BY_TIER: Record<BunkerCoverTier, number> = {
  small: 1,
  medium: 3,
  large: 5,
};

export function clampBunkerCoverHits(value: number): number {
  if (!Number.isFinite(value)) return BUNKER_COVER_DEFAULT_HITS;
  return Math.max(
    BUNKER_COVER_MIN_HITS,
    Math.min(BUNKER_COVER_MAX_HITS, Math.round(value)),
  );
}

/** 裸裝最大氣血：100 + hpStatPoints * 40（不計裝甲加成） */
export function getUnarmoredMaxHp(hpStatPoints: number): number {
  const pts = Math.max(0, Math.floor(hpStatPoints));
  return BASE_PLAYER_HP + pts * HP_PER_STAT_POINT;
}

/** 裸裝原始攻擊力：25 + spiritStatPoints * 15（不計武器加成） */
export function getUnarmoredBaseAttack(spiritStatPoints: number): number {
  const pts = Math.max(0, Math.floor(spiritStatPoints));
  return BASE_PLAYER_ATTACK + pts * ATTACK_PER_STAT_POINT;
}

/** 秘境伏魔普通妖魔所需裸裝普攻次數：1~2關 3下、3~4關 4下、5~6關 5下、7~9關 6下 */
export function getBunkerHitsToKill(stageId: number): number {
  const lv = Math.max(1, Math.min(9, Math.floor(stageId)));
  return Math.min(6, 3 + Math.floor((lv - 1) / 2));
}

/** 秘境伏魔普通妖魔攻擊力：playerUnarmoredMaxHp / 5（保留 1 位小數，裸裝至多挨 5 下） */
export function getBunkerEnemyAttack(hpStatPoints: number): number {
  return Number((getUnarmoredMaxHp(hpStatPoints) / 5).toFixed(1));
}

/** 秘境伏魔普通妖魔血量：Math.round(playerBaseAtk * hitsToKill) */
export function getBunkerEnemyHp(stageId: number, spiritStatPoints: number): number {
  const baseAtk = getUnarmoredBaseAttack(spiritStatPoints);
  return Math.round(baseAtk * getBunkerHitsToKill(stageId));
}

/** 秘境伏魔遮蔽物耐久度：Math.round(enemyHp * 1.2) */
export function getBunkerCoverHp(stageId: number, spiritStatPoints: number): number {
  return Math.round(getBunkerEnemyHp(stageId, spiritStatPoints) * 1.2);
}

/**
 * 秘境伏魔第 9 關守關魔王「九天魔尊」總血量：
 * 嚴格等於第 1～8 關（各 30 隻）與第 9 關（前 29 隻）共 269 隻普通妖魔血量總和。
 */
export function getBunkerBossHp(spiritStatPoints: number): number {
  const playerBaseAtk = getUnarmoredBaseAttack(spiritStatPoints);
  let bossTotalHp = 0;
  for (let s = 1; s <= 9; s++) {
    const hits = Math.min(6, 3 + Math.floor((s - 1) / 2));
    const count = s === 9 ? 29 : 30;
    bossTotalHp += Math.round(playerBaseAtk * hits) * count;
  }
  return bossTotalHp;
}

/** 秘境伏魔魔王攻擊力：enemyAtk * 1.5（保留 1 位小數） */
export function getBunkerBossAttack(hpStatPoints: number): number {
  return Number((getBunkerEnemyAttack(hpStatPoints) * 1.5).toFixed(1));
}

export function getBunkerDemolitionBonus(stageId: number): number {
  const lv = Math.max(1, Math.min(9, Math.floor(stageId)));
  return Math.round(BUNKER_DEMOLITION_STONE_BONUS_BASE * (1 + (lv - 1) * 0.25));
}

export function getBunkerFullClearBonus(stageId: number): number {
  const lv = Math.max(1, Math.min(9, Math.floor(stageId)));
  return Math.round(BUNKER_FULL_CLEAR_STONE_BONUS_BASE * (1 + (lv - 1) * 0.25));
}

// ============================================================================
// 仙府設定：劍氣色彩自訂（6 種高對比流光）與戰鬥即時設定
// ============================================================================

export type SwordQiColorId =
  | 'cyan_gold'
  | 'crimson_flame'
  | 'purple_thunder'
  | 'jade_light'
  | 'gengjin_edge'
  | 'glaze_ice';

export interface SwordQiColorDef {
  id: SwordQiColorId;
  name: string;
  edgeHex: string;
  coreHex: string;
  edgeColor: number;
  coreColor: number;
  subtitle: string;
}

export const SWORD_QI_COLORS: SwordQiColorDef[] = [
  {
    id: 'cyan_gold',
    name: '青金靈芒',
    edgeHex: '#4EE2EC',
    coreHex: '#FFFDE8',
    edgeColor: 0x4ee2ec,
    coreColor: 0xfffde8,
    subtitle: '預設・清越靈光',
  },
  {
    id: 'crimson_flame',
    name: '赤霄烈焰',
    edgeHex: '#FF3B1F',
    coreHex: '#FFE600',
    edgeColor: 0xff3b1f,
    coreColor: 0xffe600,
    subtitle: '熾烈・離火焚邪',
  },
  {
    id: 'purple_thunder',
    name: '紫電天雷',
    edgeHex: '#C84BFF',
    coreHex: '#FFFFFF',
    edgeColor: 0xc84bff,
    coreColor: 0xffffff,
    subtitle: '凌厲・九霄奔雷',
  },
  {
    id: 'jade_light',
    name: '翠玉仙光',
    edgeHex: '#10F57A',
    coreHex: '#E8FFF0',
    edgeColor: 0x10f57a,
    coreColor: 0xe8fff0,
    subtitle: '空靈・蓬萊碧芒',
  },
  {
    id: 'gengjin_edge',
    name: '庚金神鋒',
    edgeHex: '#FFD000',
    coreHex: '#FFFFFF',
    edgeColor: 0xffd000,
    coreColor: 0xffffff,
    subtitle: '威嚴・破陣金芒',
  },
  {
    id: 'glaze_ice',
    name: '琉璃冰魄',
    edgeHex: '#1E90FF',
    coreHex: '#E0F7FF',
    edgeColor: 0x1e90ff,
    coreColor: 0xe0f7ff,
    subtitle: '凜冽・玄冰寒鋒',
  },
];

export const VALID_SWORD_QI_COLOR_IDS = new Set<string>(
  SWORD_QI_COLORS.map((c) => c.id),
);

export function getSwordQiColorDef(id: SwordQiColorId | string): SwordQiColorDef {
  return SWORD_QI_COLORS.find((c) => c.id === id) ?? SWORD_QI_COLORS[0];
}

export interface BattleRuntimeSettings {
  screenShake: boolean;
  autoFireToggle: boolean;
  doubleTapRoll: boolean;
  swordQiColorId: SwordQiColorId;
}

// ============================================================================
// 高對比視覺分離系統：九關互補敵人色盤與敵方妖氣彈霓虹配色
// ============================================================================

export interface StageEnemyPalette {
  stageId: number;
  primary: number; // 主甲／軀幹高飽和色
  secondary: number; // 副甲／紋飾／符文色
  eyeGlow: number; // 雙眸／核心發光色
  isDarkStage: boolean; // 暗夜／黑雷關卡啟用亮色逆光描邊
  outlineColor: number; // 雙向描邊色
  outlineBoost: number; // 額外描邊厚度加成
  ringColor: number; // 腳下／懸空高對比妖陣光環色
  ringOpacity: number;
}

export const STAGE_ENEMY_PALETTES: Record<number, StageEnemyPalette> = {
  1: {
    stageId: 1,
    primary: 0xd92b2b, // 硃砂赤紅
    secondary: 0xf2b84b, // 泥金甲
    eyeGlow: 0xffe46b,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0xff2b2b,
    ringOpacity: 0.82,
  },
  2: {
    stageId: 2,
    primary: 0xe84a1a, // 熾焰橙紅
    secondary: 0x2a1838, // 暗紫紋
    eyeGlow: 0xffd166,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0xff5a1f,
    ringOpacity: 0.82,
  },
  3: {
    stageId: 3,
    primary: 0x1d8fe1, // 幽藍鬼青
    secondary: 0xe2f1ff, // 亮銀符
    eyeGlow: 0x7ef2ff,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0x22b8ff,
    ringOpacity: 0.84,
  },
  4: {
    stageId: 4,
    primary: 0xff4d2a, // 熾紅火甲
    secondary: 0xffd54f, // 耀金眸／紋
    eyeGlow: 0xfff08a,
    isDarkStage: true,
    outlineColor: 0x00ffb3, // 暗夜亮青綠逆光描邊
    outlineBoost: 0.045,
    ringColor: 0x00ffb3,
    ringOpacity: 0.88,
  },
  5: {
    stageId: 5,
    primary: 0x4b2299, // 深靛紫甲
    secondary: 0x29f2e4, // 螢光青
    eyeGlow: 0x4effef,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0x29f2e4,
    ringOpacity: 0.84,
  },
  6: {
    stageId: 6,
    primary: 0x1f1629, // 玄墨黑紫
    secondary: 0xd62828, // 硃砂紅
    eyeGlow: 0xff4b4b,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0xff2a3c,
    ringOpacity: 0.84,
  },
  7: {
    stageId: 7,
    primary: 0x181524, // 深玄黑鎧
    secondary: 0x9d4edd, // 雷電紫
    eyeGlow: 0xe0aaff,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0xb967ff,
    ringOpacity: 0.84,
  },
  8: {
    stageId: 8,
    primary: 0xb8142c, // 深緋赤紅
    secondary: 0x141018, // 墨影黑
    eyeGlow: 0xff6b81,
    isDarkStage: false,
    outlineColor: 0x0a0808,
    outlineBoost: 0.04,
    ringColor: 0xff1e56,
    ringOpacity: 0.84,
  },
  9: {
    stageId: 9,
    primary: 0xff2a2a, // 熾烈赤金
    secondary: 0x00f0ff, // 亮青電弧
    eyeGlow: 0xffe45c,
    isDarkStage: true,
    outlineColor: 0xffd54f, // 黑雷天巔耀金逆光描邊
    outlineBoost: 0.048,
    ringColor: 0x00f0ff,
    ringOpacity: 0.9,
  },
};

export function getStageEnemyPalette(stageId: number): StageEnemyPalette {
  return STAGE_ENEMY_PALETTES[stageId] ?? STAGE_ENEMY_PALETTES[1];
}

/**
 * 敵方妖氣彈高對比霓虹外殼色（碰撞判定半徑保持原狀：普通 0.18、魔王 0.28）
 * - 明亮關卡（1,2,3,5,6,7,8）：霓虹洋紅 #FF1E7A
 * - 暗夜第 4 關（幽冥渡口）：霓虹青綠 #00FFB3
 * - 第 9 關（九重天巔）與所有魔王三連扇形彈：熾亮金橘 #FFAE00
 */
export function getEnemyOrbColor(stageId: number, isBoss = false): number {
  if (isBoss || stageId === 9) return 0xffae00;
  if (stageId === 4) return 0x00ffb3;
  return 0xff1e7a;
}

// ============================================================================
// 雙模式禦風翻滾、頭部要害重擊、連擊暴擊、魔王魔核破綻與洞府洗點常數
// ============================================================================

export const RESPEC_COST = 50; // 洞府洗髓重修消耗靈石

export const HERO_ROLL_SPEED = 11.2; // 雙模式統一禦風翻滾貼地橫移速率（units/s）
export const HERO_ROLL_DURATION_SEC = 0.36; // 雙模式統一禦風翻滾動作持續時間（秒）
export const HERO_ROLL_INVULN_SEC = 0.35; // 雙模式統一禦風翻滾無敵時間（秒）
export const HERO_ROLL_COOLDOWN_SEC = 1.6; // 雙模式統一禦風翻滾冷卻時間（秒）

export const HEADSHOT_TOP_RATIO = 0.28; // 敵人頂部 28% 高度判定為頭部要害區域
export const HEADSHOT_DAMAGE_MULT = 1.5; // 擊中敵人頭部要害傷害倍率

export const COMBO_STEP = 10; // 每 10 連擊提升一階暴擊率
export const COMBO_CRIT_PER_STEP = 0.15; // 每階 +15% 暴擊率
export const CRIT_DAMAGE_MULT = 1.8; // 暴擊傷害倍率

export const BOSS_CORE_WINDUP_SEC = 0.78; // 魔王蓄力／魔核暴露視窗（秒）
export const BOSS_CORE_DAMAGE_MULT = 3.0; // 擊中魔王暴露魔核傷害倍率

export const BUNKER_BREAK_VULN_SEC = 3.0; // 秘境全破陣易傷持續時間（秒）
export const BUNKER_BREAK_VULN_MULT = 1.2; // 秘境全破陣額外 +20% 易傷倍率

export function computeComboCritChance(combo: number): number {
  if (combo < COMBO_STEP) return 0;
  return Math.min(1, Math.floor(combo / COMBO_STEP) * COMBO_CRIT_PER_STEP);
}


