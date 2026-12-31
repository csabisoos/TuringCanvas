import { useEffect, useRef, type ReactElement, type ReactNode } from 'react';
import { useSettings } from '../../store/settingsStore';
import { Button } from '../components/Button';
import { isForThePage, isShortcut } from '../shell/shortcuts';

interface Props {
  isFirst: boolean;
  isOver: boolean;
  isPlaying: boolean;
  onStart: () => void;
  onBack: () => void;
  onNext: () => void;
  onPlay: (isPlaying: boolean) => void;
  onSkip: () => void;
  children?: ReactNode;
}

/** The buttons and keys that lead through a computation. Left and Right step, Space plays. */
export function StepButtons({
  isFirst,
  isOver,
  isPlaying,
  onStart,
  onBack,
  onNext,
  onPlay,
  onSkip,
  children,
}: Props): ReactElement {
  const buttons = useRef<HTMLDivElement>(null);

  // The button that was just used may be off now, and with it the keyboard would be lost.
  useEffect(() => {
    const { activeElement } = document;
    if (activeElement?.matches('body, :disabled') !== false) {
      buttons.current?.querySelector<HTMLElement>(isOver ? '[data-back]' : '[data-next]')?.focus();
    }
  }, [isOver]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      if (!isForThePage(event)) return;
      const target = event.target instanceof Element ? event.target : null;
      // These have their own use for the arrow keys.
      if (!isShortcut(event, 'play') && target?.closest('[role=tab]')) return;
      if (isShortcut(event, 'back')) onBack();
      else if (isShortcut(event, 'next')) {
        if (!isOver) onNext();
      } else if (isShortcut(event, 'play')) {
        // On a button the key presses the button.
        if (target?.closest('button, summary')) return;
        if (!isOver) onPlay(!isPlaying);
      } else return;
      event.preventDefault();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOver, isPlaying, onBack, onNext, onPlay]);

  return (
    <div
      ref={buttons}
      role="toolbar"
      aria-label="Steps"
      className="flex flex-wrap items-center gap-2.5 max-[699px]:w-full max-[699px]:gap-1.5"
    >
      {children}
      <Button icon="first" disabled={isFirst} onClick={onStart}>
        <span className="max-[699px]:sr-only">Start</span>
      </Button>
      <Button data-back variant="outline" icon="back" disabled={isFirst} onClick={onBack}>
        <span className="max-[699px]:sr-only">Back</span>
      </Button>
      <Button data-next variant="primary" icon="step" disabled={isOver} onClick={onNext}>
        Next step
      </Button>
      <Button
        variant="outline"
        icon={isPlaying ? 'pause' : 'play'}
        disabled={isOver}
        onClick={() => {
          onPlay(!isPlaying);
        }}
      >
        {isPlaying ? 'Pause' : 'Play'}
      </Button>
      <Button disabled={isOver} onClick={onSkip}>
        Skip to result
      </Button>
    </div>
  );
}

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
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [isPlaying, shown, playbackMs, playOn, pause]);
}
