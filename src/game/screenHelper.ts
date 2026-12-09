/**
 * 全螢幕控制、行動裝置橫屏方向鎖定與螢幕恆亮（Wake Lock）工具模組。
 * 完全靜默降級，不於不支持的瀏覽器拋出例外。
 */

interface FullscreenDocument extends Document {
  webkitFullscreenElement?: Element | null;
  webkitExitFullscreen?: () => Promise<void> | void;
}

interface FullscreenElement extends HTMLElement {
  webkitRequestFullscreen?: () => Promise<void> | void;
}

interface LockableScreenOrientation {
  lock?: (
    orientation: 'landscape' | 'portrait' | 'natural' | 'any',
  ) => Promise<void>;
}

/** 判斷目前是否處於全螢幕狀態 */
export function isFullscreenActive(): boolean {
  if (typeof document === 'undefined') return false;
  const doc = document as FullscreenDocument;
  return Boolean(doc.fullscreenElement || doc.webkitFullscreenElement);
}

/** 判斷是否為觸控行動裝置（手機／平板） */
export function isMobileTouchDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  const maxTouch = navigator.maxTouchPoints ?? 0;
  const ua = navigator.userAgent || '';
  const mobileUa = /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini/i.test(
    ua,
  );
  return mobileUa || (hasCoarsePointer && maxTouch > 0 && Math.min(window.innerWidth, window.innerHeight) <= 920);
}

/** 判斷是否為觸控裝置（手機或平板：navigator.maxTouchPoints > 0 或 pointer: coarse） */
export function isTouchCapableDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const maxTouch =
    typeof navigator !== 'undefined' ? (navigator.maxTouchPoints ?? 0) : 0;
  const hasCoarsePointer =
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(pointer: coarse)').matches;
  return maxTouch > 0 || hasCoarsePointer;
}

/** 判斷目前視窗是否為直屏（寬度小於高度） */
export function isPortraitViewport(): boolean {
  if (typeof window === 'undefined') return false;
  return window.innerHeight > window.innerWidth;
}

/** 嘗試鎖定為橫屏（僅支援 Fullscreen API / Screen Orientation API 的行動瀏覽器生效，iOS 靜默忽略） */
export async function tryLockLandscapeOrientation(): Promise<void> {
  if (typeof screen === 'undefined' || !screen.orientation) return;
  const orientation = screen.orientation as unknown as LockableScreenOrientation;
  if (typeof orientation.lock !== 'function') return;
  try {
    await orientation.lock('landscape');
  } catch {
    // 部分桌機或 iOS Safari 不允許程式鎖定方向，靜默忽略
  }
}

/** 進入全螢幕；若為行動裝置並嘗試鎖定橫屏 */
export async function enterFullscreen(lockLandscape = true): Promise<boolean> {
  if (typeof document === 'undefined') return false;
  const root = document.documentElement as FullscreenElement;
  try {
    if (!isFullscreenActive()) {
      if (typeof root.requestFullscreen === 'function') {
        await root.requestFullscreen({ navigationUI: 'hide' }).catch(() =>
          root.requestFullscreen(),
        );
      } else if (typeof root.webkitRequestFullscreen === 'function') {
        await Promise.resolve(root.webkitRequestFullscreen());
      }
    }
    if (lockLandscape && isMobileTouchDevice()) {
      await tryLockLandscapeOrientation();
    }
    return isFullscreenActive();
  } catch {
    return false;
  }
}

/** 退出全螢幕 */
export async function exitFullscreen(): Promise<void> {
  if (typeof document === 'undefined') return;
  const doc = document as FullscreenDocument;
  try {
    if (!isFullscreenActive()) return;
    if (typeof doc.exitFullscreen === 'function') {
      await doc.exitFullscreen();
    } else if (typeof doc.webkitExitFullscreen === 'function') {
      await Promise.resolve(doc.webkitExitFullscreen());
    }
  } catch {
    // 靜默忽略
  }
}

/** 切換全螢幕開關 */
export async function toggleFullscreen(lockLandscapeOnMobile = true): Promise<boolean> {
  if (isFullscreenActive()) {
    await exitFullscreen();
    return false;
  }
  return enterFullscreen(lockLandscapeOnMobile);
}

interface WakeLockSentinelLike {
  released?: boolean;
  release: () => Promise<void>;
}

interface NavigatorWithWakeLock {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>;
  };
}

let activeWakeLock: WakeLockSentinelLike | null = null;

/** 請求螢幕恆亮（戰鬥進行中呼叫，不支援時靜默忽略） */
export async function acquireScreenWakeLock(): Promise<void> {
  if (typeof navigator === 'undefined') return;
  const nav = navigator as unknown as NavigatorWithWakeLock;
  if (!nav.wakeLock || typeof nav.wakeLock.request !== 'function') return;
  if (activeWakeLock && !activeWakeLock.released) return;
  try {
    activeWakeLock = await nav.wakeLock.request('screen');
  } catch {
    activeWakeLock = null;
  }
}

/** 釋放螢幕恆亮 */
export async function releaseScreenWakeLock(): Promise<void> {
  if (!activeWakeLock) return;
  try {
    await activeWakeLock.release();
  } catch {
    // 靜默忽略
  } finally {
    activeWakeLock = null;
  }
}
