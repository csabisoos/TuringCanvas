import { useEffect } from 'react';
import { useSettings } from '../../store/settingsStore';

/** Goes on by itself; `shown` is the step on screen. Pauses while the page is hidden. */
export function usePlayback(
  isPlaying: boolean,
  shown: number | undefined,
  playOn: () => void,
  pause: () => void,
): void {
  const playbackMs = useSettings((s) => s.playbackMs);
  useEffect(() => {
    if (!isPlaying) return;
    const timer = setTimeout(playOn, playbackMs);
    const onHide = (): void => {
      if (document.hidden) pause();
    };
    document.addEventListener('visibilitychange', onHide);
    return (): void => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [isPlaying, shown, playbackMs, playOn, pause]);
}
