import { useCallback, useEffect, useRef, useState } from 'react';
import { STAGES, type GameState } from './data/stages';
import { ScrollMap } from './components/ScrollMap';
import { BattleView } from './components/BattleView';
import { soundEngine } from './game/audio';

const STORAGE_KEY = 'three_realms_sword_progress_v1';

interface SavedProgress {
  unlockedStage: number;
  clearedStages: number[];
  totalSlain: number;
}

function loadProgress(): SavedProgress {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return { unlockedStage: 1, clearedStages: [], totalSlain: 0 };
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    const unlockedStage =
      typeof parsed.unlockedStage === 'number' &&
      parsed.unlockedStage >= 1 &&
      parsed.unlockedStage <= 9
        ? Math.floor(parsed.unlockedStage)
        : 1;
    const clearedStages = Array.isArray(parsed.clearedStages)
      ? parsed.clearedStages.filter(
          (n): n is number => typeof n === 'number' && n >= 1 && n <= 9,
        )
      : [];
    const totalSlain =
      typeof parsed.totalSlain === 'number' && parsed.totalSlain >= 0
        ? Math.floor(parsed.totalSlain)
        : 0;
    return { unlockedStage, clearedStages, totalSlain };
  } catch {
    return { unlockedStage: 1, clearedStages: [], totalSlain: 0 };
  }
}

export default function App() {
  const initial = useRef<SavedProgress | null>(null);
  if (initial.current === null) {
    initial.current = loadProgress();
  }

  const [gameState, setGameState] = useState<GameState>('MAP_SCREEN');
  const [unlockedStage, setUnlockedStage] = useState<number>(
    initial.current.unlockedStage,
  );
  const [clearedStages, setClearedStages] = useState<Set<number>>(
    () => new Set(initial.current?.clearedStages ?? []),
  );
  const [selectedStage, setSelectedStage] = useState<number>(
    initial.current.unlockedStage,
  );
  const [activeBattleStageId, setActiveBattleStageId] = useState<number>(
    initial.current.unlockedStage,
  );
  const [battleKey, setBattleKey] = useState<number>(1);
  const [ascendFromStage, setAscendFromStage] = useState<number | null>(null);
  const [totalSlain, setTotalSlain] = useState<number>(
    initial.current.totalSlain,
  );
  const [isMuted, setIsMuted] = useState<boolean>(false);

  const clearTimerRef = useRef<number | null>(null);

  // Persist progress gracefully
  useEffect(() => {
    try {
      const payload: SavedProgress = {
        unlockedStage,
        clearedStages: Array.from(clearedStages).sort((a, b) => a - b),
        totalSlain,
      };
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch {
      // Ignore storage quota or sandboxed iframe restrictions
    }
  }, [unlockedStage, clearedStages, totalSlain]);

  useEffect(() => {
    return () => {
      if (clearTimerRef.current !== null) {
        window.clearTimeout(clearTimerRef.current);
      }
    };
  }, []);

  const cancelClearTimer = useCallback(() => {
    if (clearTimerRef.current !== null) {
      window.clearTimeout(clearTimerRef.current);
      clearTimerRef.current = null;
    }
  }, []);

  const handleToggleMute = useCallback(() => {
    const next = soundEngine.toggleMute();
    setIsMuted(next);
  }, []);

  const handleEnterStage = useCallback(
    (stageId: number) => {
      cancelClearTimer();
      setAscendFromStage(null);
      setSelectedStage(stageId);
      setActiveBattleStageId(stageId);
      setBattleKey((k) => k + 1);
      setGameState('BATTLE_SCREEN');
      soundEngine.playSwordSlash();
    },
    [cancelClearTimer],
  );

  const handleReturnMap = useCallback(() => {
    cancelClearTimer();
    setAscendFromStage(null);
    setGameState('MAP_SCREEN');
  }, [cancelClearTimer]);

  const handleRetryStage = useCallback(() => {
    cancelClearTimer();
    setBattleKey((k) => k + 1);
    setGameState('BATTLE_SCREEN');
    soundEngine.playSwordSlash();
  }, [cancelClearTimer]);

  const handleStageClear = useCallback(
    (killed: number) => {
      cancelClearTimer();
      setTotalSlain((prev) => prev + killed);

      const stageId = activeBattleStageId;
      const isFinalStage = stageId >= STAGES.length;

      setClearedStages((prev) => {
        const next = new Set(prev);
        next.add(stageId);
        return next;
      });

      if (!isFinalStage) {
        setUnlockedStage((prev) => Math.max(prev, stageId + 1));
      }

      // Slam the「斬妖成功」vermilion seal + ancient bronze temple bell!
      setGameState('STAGE_CLEAR');
      soundEngine.playStamp();
      window.setTimeout(() => soundEngine.playClearBell(isFinalStage), 120);

      // Hold the seal stamp for 2 seconds, then either trigger vertical climb or All Clear scroll
      clearTimerRef.current = window.setTimeout(() => {
        clearTimerRef.current = null;
        if (isFinalStage) {
          setGameState('ALL_CLEAR');
        } else {
          setAscendFromStage(stageId);
          setSelectedStage(stageId + 1);
          setGameState('MAP_SCREEN');
        }
      }, 2000);
    },
    [activeBattleStageId, cancelClearTimer],
  );

  const handleGameOver = useCallback(
    (killed: number) => {
      cancelClearTimer();
      setTotalSlain((prev) => prev + killed);
      setGameState('GAME_OVER');
    },
    [cancelClearTimer],
  );

  const handleAscendComplete = useCallback(() => {
    setAscendFromStage(null);
  }, []);

  const handleResetProgress = useCallback(() => {
    cancelClearTimer();
    setUnlockedStage(1);
    setClearedStages(new Set());
    setSelectedStage(1);
    setActiveBattleStageId(1);
    setAscendFromStage(null);
    setTotalSlain(0);
    setGameState('MAP_SCREEN');
  }, [cancelClearTimer]);

  const activeStage =
    STAGES.find((s) => s.id === activeBattleStageId) ?? STAGES[0];

  return (
    <main className="w-screen h-screen overflow-hidden relative bg-[#1d1814]">
      {gameState === 'MAP_SCREEN' ? (
        <ScrollMap
          unlockedStage={unlockedStage}
          clearedStages={clearedStages}
          selectedStage={selectedStage}
          ascendFromStage={ascendFromStage}
          onAscendComplete={handleAscendComplete}
          onSelectStage={setSelectedStage}
          onEnterStage={handleEnterStage}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onResetProgress={handleResetProgress}
        />
      ) : (
        <BattleView
          stage={activeStage}
          battleKey={battleKey}
          gameState={gameState}
          isMuted={isMuted}
          onToggleMute={handleToggleMute}
          onReturnMap={handleReturnMap}
          onStageClear={handleStageClear}
          onGameOver={handleGameOver}
          onRetryStage={handleRetryStage}
          onRestartAll={handleResetProgress}
          totalSlainAllStages={totalSlain}
        />
      )}
    </main>
  );
}
