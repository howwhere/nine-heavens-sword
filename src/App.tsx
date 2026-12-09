import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { STAGES, type GameMode, type GameState } from './data/stages';
import {
  BUNKER_THUNDER_MAX,
  BUNKER_THUNDER_SHOP_COST,
  RESPEC_COST,
  applyExpGain,
  clampBunkerCoverHits,
  computeDerivedStats,
  getArmorDef,
  getPotionDef,
  getWeaponDef,
  type ArmorId,
  type BattleRuntimeSettings,
  type BunkerCoverMode,
  type HealPotionId,
  type PotionId,
  type SwordQiColorId,
  type WeaponId,
} from './data/rpg';
import { ScrollMap } from './components/ScrollMap';
import { BunkerStageMenu } from './components/BunkerStageMenu';
import { BattleView, type LevelUpNotice } from './components/BattleView';
import { CharacterHub, type LastClearReward } from './components/CharacterHub';
import { ControlsGuideModal } from './components/ControlsGuideModal';
import { SettingsModal } from './components/SettingsModal';
import { TransferModal } from './components/TransferModal';
import { soundEngine } from './game/audio';
import { saveManager, type SaveData } from './game/saveManager';
import type {
  BattlePlayerLoadout,
  StageClearResult,
} from './game/battleEngine';

function buildBattleLoadout(data: SaveData): BattlePlayerLoadout {
  const derived = computeDerivedStats({
    hpPoints: data.hpPoints,
    spiritPoints: data.spiritPoints,
    equippedWeapon: data.equippedWeapon,
    equippedArmor: data.equippedArmor,
  });
  return {
    maxHp: derived.maxHp,
    attack: derived.attack,
    damageReduction: derived.damageReduction,
    weapon: derived.weapon,
    armor: derived.armor,
    qiWidthLevel: derived.qiWidthLevel,
    potions: { ...data.potions },
    selectedHealPotion: data.selectedHealPotion,
    thunderTalismans: data.thunderTalismans,
    runtimeSettings: {
      screenShake: data.screenShake,
      autoFireToggle: data.autoFireToggle,
      doubleTapRoll: data.doubleTapRoll,
      swordQiColorId: data.swordQiColorId,
    },
  };
}

export default function App() {
  const [saveData, setSaveData] = useState<SaveData>(() => saveManager.load());
  const saveDataRef = useRef<SaveData>(saveData);
  saveDataRef.current = saveData;

  const [gameState, setGameState] = useState<GameState>('MAP_SCREEN');
  const [activeMode, setActiveMode] = useState<GameMode>('tower');
  const [selectedStage, setSelectedStage] = useState<number>(
    () => saveData.unlockedStage,
  );
  const [selectedBunkerStage, setSelectedBunkerStage] = useState<number>(
    () => saveData.bunkerUnlockedStage,
  );
  const [activeBattleStageId, setActiveBattleStageId] = useState<number>(
    () => saveData.unlockedStage,
  );
  const [battleKey, setBattleKey] = useState<number>(1);
  const [battleLoadout, setBattleLoadout] = useState<BattlePlayerLoadout>(() =>
    buildBattleLoadout(saveData),
  );
  const [ascendFromStage, setAscendFromStage] = useState<number | null>(null);
  const [pendingAscendFrom, setPendingAscendFrom] = useState<number | null>(null);
  const [lastClearReward, setLastClearReward] = useState<LastClearReward | null>(
    null,
  );
  const [levelUpNotice, setLevelUpNotice] = useState<LevelUpNotice | null>(null);
  const [transferOpen, setTransferOpen] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [controlsGuideOpen, setControlsGuideOpen] = useState<boolean>(false);

  const clearTimerRef = useRef<number | null>(null);
  const levelUpTimerRef = useRef<number | null>(null);
  const battleLevelsGainedRef = useRef<number>(0);

  // Persist v2 save data via abstracted SaveManager
  useEffect(() => {
    saveManager.save(saveData);
  }, [saveData]);

  // Keep Web Audio mute state in lockstep with persisted saveData.soundEnabled
  useEffect(() => {
    soundEngine.setMuted(!saveData.soundEnabled);
  }, [saveData.soundEnabled]);

  // PC shortcut: ESC toggles SettingsModal (or closes ControlsGuideModal) during BATTLE_SCREEN
  useEffect(() => {
    if (gameState !== 'BATTLE_SCREEN') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.repeat) return;
      if (transferOpen) return;
      if (controlsGuideOpen) {
        e.preventDefault();
        setControlsGuideOpen(false);
        return;
      }
      e.preventDefault();
      setSettingsOpen((prev) => !prev);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [gameState, transferOpen, controlsGuideOpen]);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
      if (levelUpTimerRef.current !== null) {
        window.clearTimeout(levelUpTimerRef.current);
      }
    };
  }, []);

  const cancelClearTimer = useCallback(() => {
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
  }, []);

  const clearedStagesSet = useMemo(
    () => new Set<number>(saveData.clearedStages),
    [saveData.clearedStages],
  );

  const runtimeSettings = useMemo<BattleRuntimeSettings>(
    () => ({
      screenShake: saveData.screenShake,
      autoFireToggle: saveData.autoFireToggle,
      doubleTapRoll: saveData.doubleTapRoll,
      swordQiColorId: saveData.swordQiColorId,
    }),
    [
      saveData.screenShake,
      saveData.autoFireToggle,
      saveData.doubleTapRoll,
      saveData.swordQiColorId,
    ],
  );

  const handleOpenSettings = useCallback(() => {
    setSettingsOpen(true);
  }, []);

  const handleOpenControlsGuide = useCallback(() => {
    setControlsGuideOpen(true);
  }, []);

  const handleChangeSoundEnabled = useCallback((enabled: boolean) => {
    soundEngine.setMuted(!enabled);
    setSaveData((prev) =>
      prev.soundEnabled === enabled ? prev : { ...prev, soundEnabled: enabled },
    );
  }, []);

  const handleChangeScreenShake = useCallback((enabled: boolean) => {
    setSaveData((prev) =>
      prev.screenShake === enabled ? prev : { ...prev, screenShake: enabled },
    );
  }, []);

  const handleChangeAutoFireToggle = useCallback((enabled: boolean) => {
    setSaveData((prev) =>
      prev.autoFireToggle === enabled
        ? prev
        : { ...prev, autoFireToggle: enabled },
    );
  }, []);

  const handleChangeDoubleTapRoll = useCallback((enabled: boolean) => {
    setSaveData((prev) =>
      prev.doubleTapRoll === enabled ? prev : { ...prev, doubleTapRoll: enabled },
    );
  }, []);

  const handleChangeSwordQiColor = useCallback((colorId: SwordQiColorId) => {
    setSaveData((prev) =>
      prev.swordQiColorId === colorId
        ? prev
        : { ...prev, swordQiColorId: colorId },
    );
  }, []);

  const handleEnterStage = useCallback(
    (stageId: number) => {
      cancelClearTimer();
      battleLevelsGainedRef.current = 0;
      setLevelUpNotice(null);
      setAscendFromStage(null);
      setPendingAscendFrom(null);
      setLastClearReward(null);
      setActiveMode('tower');
      setSelectedStage(stageId);
      setActiveBattleStageId(stageId);
      setBattleLoadout(buildBattleLoadout(saveDataRef.current));
      setBattleKey((k) => k + 1);
      setGameState('BATTLE_SCREEN');
      soundEngine.playSwordSlash();
    },
    [cancelClearTimer],
  );

  const handleEnterBunkerStage = useCallback(
    (stageId: number) => {
      cancelClearTimer();
      battleLevelsGainedRef.current = 0;
      setLevelUpNotice(null);
      setAscendFromStage(null);
      setPendingAscendFrom(null);
      setLastClearReward(null);
      setActiveMode('bunker');
      setSelectedBunkerStage(stageId);
      setActiveBattleStageId(stageId);
      setBattleLoadout(buildBattleLoadout(saveDataRef.current));
      setBattleKey((k) => k + 1);
      setGameState('BATTLE_SCREEN');
      soundEngine.playSwordSlash();
    },
    [cancelClearTimer],
  );

  const handleOpenBunkerMenu = useCallback(() => {
    cancelClearTimer();
    setAscendFromStage(null);
    setPendingAscendFrom(null);
    setLastClearReward(null);
    setActiveMode('bunker');
    setGameState('BUNKER_MENU');
  }, [cancelClearTimer]);

  const handleReturnMap = useCallback(() => {
    cancelClearTimer();
    setAscendFromStage(null);
    setPendingAscendFrom(null);
    setLastClearReward(null);
    setActiveMode('tower');
    setGameState('MAP_SCREEN');
  }, [cancelClearTimer]);

  const handleOpenHubFromMap = useCallback(() => {
    cancelClearTimer();
    setPendingAscendFrom(null);
    setLastClearReward(null);
    setGameState('CHARACTER_HUB');
  }, [cancelClearTimer]);

  const handleContinueAscend = useCallback(() => {
    cancelClearTimer();
    const from = pendingAscendFrom;
    setPendingAscendFrom(null);
    setLastClearReward(null);
    if (activeMode === 'bunker') {
      if (from !== null && from < STAGES.length) {
        setSelectedBunkerStage(from + 1);
      }
      setGameState('BUNKER_MENU');
      return;
    }
    if (from !== null && from < STAGES.length) {
      setAscendFromStage(from);
      setSelectedStage(from + 1);
    }
    setGameState('MAP_SCREEN');
  }, [activeMode, cancelClearTimer, pendingAscendFrom]);

  const handleRetryStage = useCallback(() => {
    cancelClearTimer();
    battleLevelsGainedRef.current = 0;
    setLevelUpNotice(null);
    setBattleLoadout(buildBattleLoadout(saveDataRef.current));
    setBattleKey((k) => k + 1);
    setGameState('BATTLE_SCREEN');
    soundEngine.playSwordSlash();
  }, [cancelClearTimer]);

  const handleExpGain = useCallback((amount: number) => {
    if (amount <= 0) return;
    let leveledInfo: { level: number; levelsGained: number } | null = null;
    setSaveData((prev) => {
      const res = applyExpGain(prev.level, prev.exp, prev.statPoints, amount);
      if (res.levelsGained > 0) {
        leveledInfo = { level: res.level, levelsGained: res.levelsGained };
      }
      return {
        ...prev,
        level: res.level,
        exp: res.exp,
        statPoints: res.statPoints,
      };
    });

    // Defer side-effect sound/banner safely so React strict updater stays pure
    window.setTimeout(() => {
      if (leveledInfo) {
        battleLevelsGainedRef.current += leveledInfo.levelsGained;
        soundEngine.playLevelUp();
        setLevelUpNotice({
          level: leveledInfo.level,
          levelsGained: leveledInfo.levelsGained,
          key: Date.now(),
        });
        if (levelUpTimerRef.current !== null) {
          window.clearTimeout(levelUpTimerRef.current);
        }
        levelUpTimerRef.current = window.setTimeout(() => {
          setLevelUpNotice(null);
          levelUpTimerRef.current = null;
        }, 2400);
      }
    }, 0);
  }, []);

  const handlePotionConsumed = useCallback((potionId: PotionId) => {
    setSaveData((prev) => ({
      ...prev,
      potions: {
        ...prev.potions,
        [potionId]: Math.max(0, prev.potions[potionId] - 1),
      },
    }));
  }, []);

  const handleThunderTalismanChange = useCallback((remaining: number) => {
    const clamped = Math.max(
      0,
      Math.min(BUNKER_THUNDER_MAX, Math.floor(remaining)),
    );
    setSaveData((prev) =>
      prev.thunderTalismans === clamped
        ? prev
        : { ...prev, thunderTalismans: clamped },
    );
  }, []);

  const handleStageClear = useCallback(
    (result: StageClearResult) => {
      cancelClearTimer();
      const stageId = activeBattleStageId;
      const stageInfo = STAGES.find((s) => s.id === stageId) ?? STAGES[0];
      const isFinalStage = stageId >= STAGES.length;
      const modeSnapshot = activeMode;

      setSaveData((prev) => {
        if (modeSnapshot === 'bunker') {
          const cleared = new Set(prev.bunkerClearedStages);
          cleared.add(stageId);
          return {
            ...prev,
            totalSlain: prev.totalSlain + result.killed,
            spiritStones: prev.spiritStones + result.stonesEarned,
            bunkerClearedStages: Array.from(cleared).sort((a, b) => a - b),
            bunkerUnlockedStage: isFinalStage
              ? prev.bunkerUnlockedStage
              : Math.max(prev.bunkerUnlockedStage, stageId + 1),
          };
        }
        const cleared = new Set(prev.clearedStages);
        cleared.add(stageId);
        return {
          ...prev,
          totalSlain: prev.totalSlain + result.killed,
          spiritStones: prev.spiritStones + result.stonesEarned,
          clearedStages: Array.from(cleared).sort((a, b) => a - b),
          unlockedStage: isFinalStage
            ? prev.unlockedStage
            : Math.max(prev.unlockedStage, stageId + 1),
        };
      });

      // Slam the 2×2「斬妖成功」vermilion seal + ancient bronze temple bell (while stones vacuum in!)
      setSettingsOpen(false);
      setGameState('STAGE_CLEAR');
      soundEngine.playStamp();
      window.setTimeout(() => soundEngine.playClearBell(isFinalStage), 120);

      // Hold the seal stamp for 2000ms:
      // Stages 1–8 -> enter shared CHARACTER_HUB (洞府整備); Stage 9 -> ALL_CLEAR scroll
      clearTimerRef.current = window.setTimeout(() => {
        clearTimerRef.current = null;
        if (isFinalStage) {
          setGameState('ALL_CLEAR');
        } else {
          setLastClearReward({
            stageId,
            stageName: stageInfo.name,
            stonesEarned: result.stonesEarned,
            expEarned: result.expEarned,
            levelsGained: battleLevelsGainedRef.current,
            demolitionRate: result.demolitionRate,
            demolitionBonus: result.demolitionBonus,
            fullClearBonus: result.fullClearBonus,
          });
          setPendingAscendFrom(stageId);
          if (modeSnapshot === 'bunker') {
            setSelectedBunkerStage(stageId + 1);
          } else {
            setSelectedStage(stageId + 1);
          }
          setGameState('CHARACTER_HUB');
        }
      }, 2000);
    },
    [activeBattleStageId, activeMode, cancelClearTimer],
  );

  const handleGameOver = useCallback(
    (killed: number) => {
      cancelClearTimer();
      setSaveData((prev) => ({
        ...prev,
        totalSlain: prev.totalSlain + killed,
      }));
      setSettingsOpen(false);
      setGameState('GAME_OVER');
    },
    [cancelClearTimer],
  );

  const handleAscendComplete = useCallback(() => {
    setAscendFromStage(null);
  }, []);

  /** NG+ 「重頭再戰」：僅重置當前模式關卡進度，完整保留等級、屬性、靈石、裝備與丹藥 */
  const handleRestartStagesOnly = useCallback(() => {
    cancelClearTimer();
    if (activeMode === 'bunker') {
      setSaveData((prev) => saveManager.resetBunkerStagesOnly(prev));
      setSelectedBunkerStage(1);
      setActiveBattleStageId(1);
      setPendingAscendFrom(null);
      setLastClearReward(null);
      setGameState('BUNKER_MENU');
      return;
    }
    setSaveData((prev) => saveManager.resetStagesOnly(prev));
    setSelectedStage(1);
    setActiveBattleStageId(1);
    setAscendFromStage(null);
    setPendingAscendFrom(null);
    setLastClearReward(null);
    setGameState('MAP_SCREEN');
  }, [activeMode, cancelClearTimer]);

  /** 秘境選單內「重戰秘境九重」：僅重置秘境伏魔關卡進度 */
  const handleResetBunkerStages = useCallback(() => {
    cancelClearTimer();
    setSaveData((prev) => saveManager.resetBunkerStagesOnly(prev));
    setSelectedBunkerStage(1);
  }, [cancelClearTimer]);

  const handleChangeBunkerCoverMode = useCallback((mode: BunkerCoverMode) => {
    setSaveData((prev) =>
      prev.bunkerCoverMode === mode ? prev : { ...prev, bunkerCoverMode: mode },
    );
  }, []);

  const handleChangeBunkerCoverHits = useCallback((hits: number) => {
    const clamped = clampBunkerCoverHits(hits);
    setSaveData((prev) =>
      prev.bunkerCoverHits === clamped
        ? prev
        : { ...prev, bunkerCoverHits: clamped },
    );
  }, []);

  /** 獨立「徹底洗髓」：清空全部存檔回到 Lv.1 初始狀態 */
  const handleHardReset = useCallback(() => {
    cancelClearTimer();
    const fresh = saveManager.hardReset();
    setSaveData(fresh);
    setActiveMode('tower');
    setSelectedStage(1);
    setSelectedBunkerStage(1);
    setActiveBattleStageId(1);
    setAscendFromStage(null);
    setPendingAscendFrom(null);
    setLastClearReward(null);
    setGameState('MAP_SCREEN');
  }, [cancelClearTimer]);

  // === CharacterHub Mutations ===
  const handleAllocateStat = useCallback((stat: 'hp' | 'spirit', amount: number) => {
    setSaveData((prev) => {
      const spend = Math.min(prev.statPoints, Math.max(0, Math.floor(amount)));
      if (spend <= 0) return prev;
      return {
        ...prev,
        statPoints: prev.statPoints - spend,
        hpPoints: stat === 'hp' ? prev.hpPoints + spend : prev.hpPoints,
        spiritPoints:
          stat === 'spirit' ? prev.spiritPoints + spend : prev.spiritPoints,
      };
    });
  }, []);

  const handleRespecStats = useCallback(() => {
    setSaveData((prev) => {
      const invested = prev.hpPoints + prev.spiritPoints;
      if (invested <= 0 || prev.spiritStones < RESPEC_COST) return prev;
      return {
        ...prev,
        spiritStones: prev.spiritStones - RESPEC_COST,
        statPoints: prev.statPoints + invested,
        hpPoints: 0,
        spiritPoints: 0,
      };
    });
  }, []);

  const handleEquipWeapon = useCallback((id: WeaponId) => {
    setSaveData((prev) =>
      prev.ownedWeapons.includes(id) ? { ...prev, equippedWeapon: id } : prev,
    );
  }, []);

  const handleEquipArmor = useCallback((id: ArmorId) => {
    setSaveData((prev) =>
      prev.ownedArmors.includes(id) ? { ...prev, equippedArmor: id } : prev,
    );
  }, []);

  const handleSelectHealPotion = useCallback((id: HealPotionId) => {
    setSaveData((prev) => ({ ...prev, selectedHealPotion: id }));
  }, []);

  const handleBuyWeapon = useCallback((id: WeaponId) => {
    const def = getWeaponDef(id);
    setSaveData((prev) => {
      if (prev.ownedWeapons.includes(id)) return { ...prev, equippedWeapon: id };
      if (prev.spiritStones < def.cost) return prev;
      return {
        ...prev,
        spiritStones: prev.spiritStones - def.cost,
        ownedWeapons: [...prev.ownedWeapons, id],
        equippedWeapon: id,
      };
    });
  }, []);

  const handleBuyArmor = useCallback((id: ArmorId) => {
    const def = getArmorDef(id);
    setSaveData((prev) => {
      if (prev.ownedArmors.includes(id)) return { ...prev, equippedArmor: id };
      if (prev.spiritStones < def.cost) return prev;
      return {
        ...prev,
        spiritStones: prev.spiritStones - def.cost,
        ownedArmors: [...prev.ownedArmors, id],
        equippedArmor: id,
      };
    });
  }, []);

  const handleBuyPotion = useCallback((id: PotionId, qty: number) => {
    const count = Math.max(1, Math.floor(qty));
    const def = getPotionDef(id);
    const totalCost = def.cost * count;
    setSaveData((prev) => {
      if (prev.spiritStones < totalCost) return prev;
      return {
        ...prev,
        spiritStones: prev.spiritStones - totalCost,
        potions: {
          ...prev.potions,
          [id]: Math.min(999, prev.potions[id] + count),
        },
      };
    });
  }, []);

  const handleBuyThunderTalisman = useCallback(() => {
    setSaveData((prev) => {
      if (prev.thunderTalismans >= BUNKER_THUNDER_MAX) return prev;
      if (prev.spiritStones < BUNKER_THUNDER_SHOP_COST) return prev;
      return {
        ...prev,
        spiritStones: prev.spiritStones - BUNKER_THUNDER_SHOP_COST,
        thunderTalismans: Math.min(
          BUNKER_THUNDER_MAX,
          prev.thunderTalismans + 1,
        ),
      };
    });
  }, []);

  const handleImportSave = useCallback((imported: SaveData) => {
    cancelClearTimer();
    saveManager.save(imported);
    setSaveData(imported);
    setSelectedStage(imported.unlockedStage);
    setSelectedBunkerStage(imported.bunkerUnlockedStage);
    setActiveBattleStageId(
      activeMode === 'bunker' ? imported.bunkerUnlockedStage : imported.unlockedStage,
    );
    setAscendFromStage(null);
    setPendingAscendFrom(null);
    setLastClearReward(null);
  }, [activeMode, cancelClearTimer]);

  const activeStage =
    STAGES.find((s) => s.id === activeBattleStageId) ?? STAGES[0];

  return (
    <main className="w-screen h-screen overflow-hidden relative bg-[#1d1814]">
      {gameState === 'MAP_SCREEN' && (
        <ScrollMap
          unlockedStage={saveData.unlockedStage}
          clearedStages={clearedStagesSet}
          selectedStage={selectedStage}
          ascendFromStage={ascendFromStage}
          playerLevel={saveData.level}
          spiritStones={saveData.spiritStones}
          statPoints={saveData.statPoints}
          bunkerClearedCount={saveData.bunkerClearedStages.length}
          onAscendComplete={handleAscendComplete}
          onSelectStage={setSelectedStage}
          onEnterStage={handleEnterStage}
          onOpenBunkerMenu={handleOpenBunkerMenu}
          onOpenHub={() => {
            setActiveMode('tower');
            handleOpenHubFromMap();
          }}
          onOpenTransfer={() => setTransferOpen(true)}
          onOpenSettings={handleOpenSettings}
          onOpenControlsGuide={handleOpenControlsGuide}
          onHardReset={handleHardReset}
        />
      )}

      {gameState === 'BUNKER_MENU' && (
        <BunkerStageMenu
          saveData={saveData}
          selectedBunkerStage={selectedBunkerStage}
          onOpenSettings={handleOpenSettings}
          onOpenControlsGuide={handleOpenControlsGuide}
          onSelectBunkerStage={setSelectedBunkerStage}
          onEnterBunkerStage={handleEnterBunkerStage}
          onOpenHub={() => {
            setActiveMode('bunker');
            handleOpenHubFromMap();
          }}
          onOpenTransfer={() => setTransferOpen(true)}
          onReturnTowerMap={handleReturnMap}
          onResetBunkerStages={handleResetBunkerStages}
          onChangeCoverMode={handleChangeBunkerCoverMode}
          onChangeCoverHits={handleChangeBunkerCoverHits}
        />
      )}

      {gameState === 'CHARACTER_HUB' && (
        <CharacterHub
          saveData={saveData}
          activeMode={activeMode}
          selectedStage={
            activeMode === 'bunker' ? selectedBunkerStage : selectedStage
          }
          pendingAscendFrom={pendingAscendFrom}
          lastClearReward={lastClearReward}
          onOpenSettings={handleOpenSettings}
          onContinueAscend={handleContinueAscend}
          onReturnMap={
            activeMode === 'bunker' ? handleOpenBunkerMenu : handleReturnMap
          }
          onEnterStage={
            activeMode === 'bunker' ? handleEnterBunkerStage : handleEnterStage
          }
          onAllocateStat={handleAllocateStat}
          onRespecStats={handleRespecStats}
          onEquipWeapon={handleEquipWeapon}
          onEquipArmor={handleEquipArmor}
          onSelectHealPotion={handleSelectHealPotion}
          onBuyWeapon={handleBuyWeapon}
          onBuyArmor={handleBuyArmor}
          onBuyPotion={handleBuyPotion}
          onBuyThunderTalisman={handleBuyThunderTalisman}
          onOpenTransfer={() => setTransferOpen(true)}
        />
      )}

      {(gameState === 'BATTLE_SCREEN' ||
        gameState === 'STAGE_CLEAR' ||
        gameState === 'GAME_OVER' ||
        gameState === 'ALL_CLEAR') && (
        <BattleView
          mode={activeMode}
          stage={activeStage}
          battleKey={battleKey}
          gameState={gameState}
          paused={settingsOpen || transferOpen || controlsGuideOpen}
          runtimeSettings={runtimeSettings}
          loadout={battleLoadout}
          hpPoints={saveData.hpPoints}
          spiritPoints={saveData.spiritPoints}
          bunkerCoverMode={saveData.bunkerCoverMode}
          bunkerCoverHits={saveData.bunkerCoverHits}
          playerLevel={saveData.level}
          levelUpNotice={levelUpNotice}
          onOpenSettings={handleOpenSettings}
          onReturnMap={handleReturnMap}
          onReturnBunkerMenu={handleOpenBunkerMenu}
          onOpenHub={handleOpenHubFromMap}
          onStageClear={handleStageClear}
          onGameOver={handleGameOver}
          onExpGain={handleExpGain}
          onPotionConsumed={handlePotionConsumed}
          onThunderTalismanChange={handleThunderTalismanChange}
          onRetryStage={handleRetryStage}
          onRestartAll={handleRestartStagesOnly}
          totalSlainAllStages={saveData.totalSlain}
        />
      )}

      <SettingsModal
        open={settingsOpen}
        isBattleContext={gameState === 'BATTLE_SCREEN'}
        saveData={saveData}
        onClose={() => setSettingsOpen(false)}
        onChangeSoundEnabled={handleChangeSoundEnabled}
        onChangeScreenShake={handleChangeScreenShake}
        onChangeAutoFireToggle={handleChangeAutoFireToggle}
        onChangeDoubleTapRoll={handleChangeDoubleTapRoll}
        onChangeSwordQiColor={handleChangeSwordQiColor}
        onChangeCoverMode={handleChangeBunkerCoverMode}
        onChangeCoverHits={handleChangeBunkerCoverHits}
      />

      <ControlsGuideModal
        open={controlsGuideOpen}
        onClose={() => setControlsGuideOpen(false)}
      />

      <TransferModal
        open={transferOpen}
        saveData={saveData}
        onClose={() => setTransferOpen(false)}
        onImportSave={handleImportSave}
      />
    </main>
  );
}
