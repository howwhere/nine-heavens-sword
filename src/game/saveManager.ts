import {
  ARMORS,
  BUNKER_COVER_DEFAULT_HITS,
  BUNKER_COVER_MAX_HITS,
  BUNKER_COVER_MIN_HITS,
  BUNKER_THUNDER_INIT,
  BUNKER_THUNDER_MAX,
  VALID_SWORD_QI_COLOR_IDS,
  WEAPONS,
  type ArmorId,
  type BunkerCoverMode,
  type HealPotionId,
  type PotionId,
  type SwordQiColorId,
  type WeaponId,
} from '../data/rpg';

export const STORAGE_KEY_V2 = 'three_realms_sword_progress_v2';
export const STORAGE_KEY_V1 = 'three_realms_sword_progress_v1';
const TRANSFER_PREFIX = 'SJYJ2:';

export interface SaveData {
  version: 2;
  unlockedStage: number; // 1..9（九天登仙模式）
  clearedStages: number[];
  bunkerUnlockedStage: number; // 1..9（秘境伏魔模式）
  bunkerClearedStages: number[];
  bunkerCoverMode: BunkerCoverMode; // 'hits' 受打擊次數 | 'hp' 動態血量
  bunkerCoverHits: number; // 1..99（受打擊次數模式每座掩體耐打次數）
  totalSlain: number;
  level: number;
  exp: number;
  statPoints: number;
  hpPoints: number;
  spiritPoints: number;
  spiritStones: number;
  ownedWeapons: WeaponId[];
  ownedArmors: ArmorId[];
  equippedWeapon: WeaponId;
  equippedArmor: ArmorId;
  potions: Record<PotionId, number>;
  selectedHealPotion: HealPotionId;
  thunderTalismans: number; // 五雷轟頂符全局持久化庫存（初始 2 張、上限 5 張）
  soundEnabled: boolean; // 全域音效開關（預設開啟）
  screenShake: boolean; // 受擊鏡頭震動開關（預設開啟）
  autoFireToggle: boolean; // 單擊切換自動連發（預設關閉）
  doubleTapRoll: boolean; // 秘境模式雙擊 A/D 觸發禦風翻滾（預設開啟）
  swordQiColorId: SwordQiColorId; // 劍氣色彩自訂（預設青金靈芒）
  updatedAt: number;
}

/**
 * Storage adapter interface so SaveManager can seamlessly plug into
 * cloud databases (e.g., Firestore / Cloud SQL) in future expansions.
 */
export interface SaveStorageAdapter {
  read(key: string): string | null;
  write(key: string, value: string): void;
  remove(key: string): void;
}

class LocalStorageAdapter implements SaveStorageAdapter {
  read(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  }
  write(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // Ignore file:// privacy / quota / sandbox restrictions gracefully
    }
  }
  remove(key: string): void {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore gracefully
    }
  }
}

const VALID_WEAPON_IDS = new Set<string>(WEAPONS.map((w) => w.id));
const VALID_ARMOR_IDS = new Set<string>(ARMORS.map((a) => a.id));

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.max(min, Math.min(max, Math.floor(value)));
}

export function createDefaultSave(): SaveData {
  return {
    version: 2,
    unlockedStage: 1,
    clearedStages: [],
    bunkerUnlockedStage: 1,
    bunkerClearedStages: [],
    bunkerCoverMode: 'hits',
    bunkerCoverHits: BUNKER_COVER_DEFAULT_HITS,
    totalSlain: 0,
    level: 1,
    exp: 0,
    statPoints: 0,
    hpPoints: 0,
    spiritPoints: 0,
    spiritStones: 0,
    ownedWeapons: ['qingfeng'],
    ownedArmors: ['buyi'],
    equippedWeapon: 'qingfeng',
    equippedArmor: 'buyi',
    potions: {
      small_heal: 0,
      great_heal: 0,
      fury_powder: 0,
    },
    selectedHealPotion: 'small_heal',
    thunderTalismans: BUNKER_THUNDER_INIT,
    soundEnabled: true,
    screenShake: true,
    autoFireToggle: false,
    doubleTapRoll: true,
    swordQiColorId: 'cyan_gold',
    updatedAt: Date.now(),
  };
}

export function sanitizeSaveData(raw: unknown): SaveData {
  const base = createDefaultSave();
  if (!raw || typeof raw !== 'object') return base;
  const obj = raw as Record<string, unknown>;

  const unlockedStage = clampInt(obj.unlockedStage, 1, 9, 1);
  const clearedSet = new Set<number>();
  if (Array.isArray(obj.clearedStages)) {
    for (const item of obj.clearedStages) {
      if (typeof item === 'number' && Number.isFinite(item)) {
        const n = Math.floor(item);
        if (n >= 1 && n <= 9) clearedSet.add(n);
      }
    }
  }

  const bunkerUnlockedStage = clampInt(obj.bunkerUnlockedStage, 1, 9, 1);
  const bunkerClearedSet = new Set<number>();
  if (Array.isArray(obj.bunkerClearedStages)) {
    for (const item of obj.bunkerClearedStages) {
      if (typeof item === 'number' && Number.isFinite(item)) {
        const n = Math.floor(item);
        if (n >= 1 && n <= 9) bunkerClearedSet.add(n);
      }
    }
  }

  const bunkerCoverMode: BunkerCoverMode =
    obj.bunkerCoverMode === 'hp' ? 'hp' : 'hits';
  const bunkerCoverHits = clampInt(
    obj.bunkerCoverHits,
    BUNKER_COVER_MIN_HITS,
    BUNKER_COVER_MAX_HITS,
    BUNKER_COVER_DEFAULT_HITS,
  );

  const ownedWeaponsSet = new Set<WeaponId>(['qingfeng']);
  if (Array.isArray(obj.ownedWeapons)) {
    for (const id of obj.ownedWeapons) {
      if (typeof id === 'string' && VALID_WEAPON_IDS.has(id)) {
        ownedWeaponsSet.add(id as WeaponId);
      }
    }
  }
  const equippedWeapon: WeaponId =
    typeof obj.equippedWeapon === 'string' &&
    ownedWeaponsSet.has(obj.equippedWeapon as WeaponId)
      ? (obj.equippedWeapon as WeaponId)
      : 'qingfeng';

  const ownedArmorsSet = new Set<ArmorId>(['buyi']);
  if (Array.isArray(obj.ownedArmors)) {
    for (const id of obj.ownedArmors) {
      if (typeof id === 'string' && VALID_ARMOR_IDS.has(id)) {
        ownedArmorsSet.add(id as ArmorId);
      }
    }
  }
  const equippedArmor: ArmorId =
    typeof obj.equippedArmor === 'string' &&
    ownedArmorsSet.has(obj.equippedArmor as ArmorId)
      ? (obj.equippedArmor as ArmorId)
      : 'buyi';

  const rawPotions =
    obj.potions && typeof obj.potions === 'object'
      ? (obj.potions as Record<string, unknown>)
      : {};

  const selectedHealPotion: HealPotionId =
    obj.selectedHealPotion === 'great_heal' ? 'great_heal' : 'small_heal';

  const soundEnabled =
    typeof obj.soundEnabled === 'boolean' ? obj.soundEnabled : true;
  const screenShake =
    typeof obj.screenShake === 'boolean' ? obj.screenShake : true;
  const autoFireToggle =
    typeof obj.autoFireToggle === 'boolean' ? obj.autoFireToggle : false;
  const doubleTapRoll =
    typeof obj.doubleTapRoll === 'boolean' ? obj.doubleTapRoll : true;
  const swordQiColorId: SwordQiColorId =
    typeof obj.swordQiColorId === 'string' &&
    VALID_SWORD_QI_COLOR_IDS.has(obj.swordQiColorId)
      ? (obj.swordQiColorId as SwordQiColorId)
      : 'cyan_gold';

  return {
    version: 2,
    unlockedStage,
    clearedStages: Array.from(clearedSet).sort((a, b) => a - b),
    bunkerUnlockedStage,
    bunkerClearedStages: Array.from(bunkerClearedSet).sort((a, b) => a - b),
    bunkerCoverMode,
    bunkerCoverHits,
    totalSlain: clampInt(obj.totalSlain, 0, 99_999_999, 0),
    level: clampInt(obj.level, 1, 999, 1),
    exp: clampInt(obj.exp, 0, 99_999_999, 0),
    statPoints: clampInt(obj.statPoints, 0, 99_999, 0),
    hpPoints: clampInt(obj.hpPoints, 0, 99_999, 0),
    spiritPoints: clampInt(obj.spiritPoints, 0, 99_999, 0),
    spiritStones: clampInt(obj.spiritStones, 0, 99_999_999, 0),
    ownedWeapons: Array.from(ownedWeaponsSet),
    ownedArmors: Array.from(ownedArmorsSet),
    equippedWeapon,
    equippedArmor,
    potions: {
      small_heal: clampInt(rawPotions.small_heal, 0, 999, 0),
      great_heal: clampInt(rawPotions.great_heal, 0, 999, 0),
      fury_powder: clampInt(rawPotions.fury_powder, 0, 999, 0),
    },
    selectedHealPotion,
    thunderTalismans: clampInt(
      obj.thunderTalismans,
      0,
      BUNKER_THUNDER_MAX,
      BUNKER_THUNDER_INIT,
    ),
    soundEnabled,
    screenShake,
    autoFireToggle,
    doubleTapRoll,
    swordQiColorId,
    updatedAt: clampInt(obj.updatedAt, 0, 9_999_999_999_999, Date.now()),
  };
}

/** Lightweight FNV-1a 32-bit checksum for transfer code integrity validation. */
function fnv1aHex(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(36).toUpperCase().padStart(7, '0');
}

function utf8ToBase64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function base64ToUtf8(b64: string): string {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export class SaveManager {
  private adapter: SaveStorageAdapter;

  constructor(adapter: SaveStorageAdapter = new LocalStorageAdapter()) {
    this.adapter = adapter;
  }

  public setAdapter(adapter: SaveStorageAdapter): void {
    this.adapter = adapter;
  }

  /** 載入 v2 存檔；若不存在則自動向下相容遷移 v1 存檔。 */
  public load(): SaveData {
    const rawV2 = this.adapter.read(STORAGE_KEY_V2);
    if (rawV2) {
      try {
        return sanitizeSaveData(JSON.parse(rawV2));
      } catch {
        // Fall through to v1 or fresh save
      }
    }

    const rawV1 = this.adapter.read(STORAGE_KEY_V1);
    if (rawV1) {
      try {
        const parsedV1 = JSON.parse(rawV1) as Record<string, unknown>;
        const migrated = sanitizeSaveData({
          ...createDefaultSave(),
          unlockedStage: parsedV1.unlockedStage,
          clearedStages: parsedV1.clearedStages,
          totalSlain: parsedV1.totalSlain,
        });
        this.save(migrated);
        return migrated;
      } catch {
        return createDefaultSave();
      }
    }

    return createDefaultSave();
  }

  public save(data: SaveData): void {
    const payload: SaveData = {
      ...sanitizeSaveData(data),
      updatedAt: Date.now(),
    };
    this.adapter.write(STORAGE_KEY_V2, JSON.stringify(payload));
  }

  /**
   * 「重頭再戰」：僅重置關卡進度回第 1 層，
   * 完整保留等級、經驗、潛能點、屬性加點、靈石、已購與穿戴裝備、丹藥與累計斬妖數。
   */
  public resetStagesOnly(current: SaveData): SaveData {
    const next: SaveData = {
      ...sanitizeSaveData(current),
      unlockedStage: 1,
      clearedStages: [],
      updatedAt: Date.now(),
    };
    this.save(next);
    return next;
  }

  /**
   * 秘境伏魔「重頭再戰」：僅重置秘境伏魔關卡進度回第 1 關，
   * 完整保留九天登仙進度與所有等級、屬性、靈石、裝備與丹藥。
   */
  public resetBunkerStagesOnly(current: SaveData): SaveData {
    const next: SaveData = {
      ...sanitizeSaveData(current),
      bunkerUnlockedStage: 1,
      bunkerClearedStages: [],
      updatedAt: Date.now(),
    };
    this.save(next);
    return next;
  }

  /** 「徹底洗髓」：清空全部存檔回到 Lv.1 初始狀態。 */
  public hardReset(): SaveData {
    this.adapter.remove(STORAGE_KEY_V2);
    this.adapter.remove(STORAGE_KEY_V1);
    const fresh = createDefaultSave();
    this.save(fresh);
    return fresh;
  }

  /** 匯出跨裝置「引魂玉簡碼」（含前綴與校驗碼）。 */
  public exportTransferCode(data: SaveData): string {
    const clean = sanitizeSaveData(data);
    const json = JSON.stringify(clean);
    const b64 = utf8ToBase64(json);
    const check = fnv1aHex(b64);
    return `${TRANSFER_PREFIX}${check}:${b64}`;
  }

  /** 驗證並解析跨裝置「引魂玉簡碼」。 */
  public importTransferCode(
    rawInput: string,
  ): { ok: true; data: SaveData } | { ok: false; error: string } {
    const trimmed = rawInput.replace(/\s+/g, '');
    if (!trimmed) {
      return { ok: false, error: '請先貼上引魂玉簡碼。' };
    }
    if (trimmed.length > 12_000) {
      return { ok: false, error: '玉簡碼長度異常，請確認是否複製正確。' };
    }

    try {
      let b64 = trimmed;
      if (trimmed.startsWith(TRANSFER_PREFIX)) {
        const rest = trimmed.slice(TRANSFER_PREFIX.length);
        const sep = rest.indexOf(':');
        if (sep === -1) {
          return { ok: false, error: '玉簡碼格式不完整，請重新複製整段文字。' };
        }
        const check = rest.slice(0, sep).toUpperCase();
        b64 = rest.slice(sep + 1);
        if (fnv1aHex(b64) !== check) {
          return { ok: false, error: '玉簡碼校驗失敗，可能有缺字或誤改字元。' };
        }
      }

      const json = base64ToUtf8(b64);
      const parsed: unknown = JSON.parse(json);
      if (
        !parsed ||
        typeof parsed !== 'object' ||
        typeof (parsed as Record<string, unknown>).unlockedStage !== 'number'
      ) {
        return { ok: false, error: '玉簡內容無效，非《三界御劍行》存檔格式。' };
      }

      const data = sanitizeSaveData(parsed);
      return { ok: true, data };
    } catch {
      return { ok: false, error: '無法解析此引魂玉簡碼，請確認是否完整複製。' };
    }
  }
}

export const saveManager = new SaveManager();
