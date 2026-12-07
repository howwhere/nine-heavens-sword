import { useCallback, useEffect, useRef, useState } from 'react';
import {
  IS_OFFLINE_BUILD,
  OFFLINE_DOWNLOAD_FILENAME,
  OFFLINE_DOWNLOAD_PATH,
} from '../data/stages';

export type OfflineDownloadState = 'idle' | 'downloading' | 'done' | 'error';

export function useOfflineDownload() {
  const [downloadState, setDownloadState] =
    useState<OfflineDownloadState>('idle');
  const resetTimerRef = useRef<number | null>(null);

  const showOfflineDownload =
    !IS_OFFLINE_BUILD &&
    typeof window !== 'undefined' &&
    window.location.protocol !== 'file:';

  useEffect(() => {
    return () => {
      if (resetTimerRef.current !== null) {
        window.clearTimeout(resetTimerRef.current);
      }
    };
  }, []);

  const handleDownloadOffline = useCallback(async () => {
    if (downloadState === 'downloading') return;
    if (resetTimerRef.current !== null) {
      window.clearTimeout(resetTimerRef.current);
      resetTimerRef.current = null;
    }

    setDownloadState('downloading');
    try {
      const res = await fetch(OFFLINE_DOWNLOAD_PATH, { cache: 'no-cache' });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const htmlText = await res.text();
      if (
        htmlText.length < 100_000 ||
        !htmlText.includes('name="offline-standalone"')
      ) {
        throw new Error('Invalid standalone bundle');
      }

      const blob = new Blob([htmlText], { type: 'text/html;charset=utf-8' });
      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = OFFLINE_DOWNLOAD_FILENAME;
      link.rel = 'noopener';
      link.className = 'hidden';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
      setDownloadState('done');
      resetTimerRef.current = window.setTimeout(() => {
        setDownloadState('idle');
        resetTimerRef.current = null;
      }, 3200);
    } catch {
      setDownloadState('error');
    }
  }, [downloadState]);

  return {
    showOfflineDownload,
    downloadState,
    handleDownloadOffline,
  };
}
