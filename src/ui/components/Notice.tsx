import { useEffect, useState, type ReactElement } from 'react';
import { Button } from './Button';
import { Icon } from './Icon';
import { dismiss, useNotices, type Notice } from './notices';

const SUCCESS_MS = 6000;
const LOOK = {
  info: { icon: 'alert', box: 'border-edge bg-paper', color: 'text-spot' },
  error: { icon: 'alert', box: 'border-no bg-no-wash', color: 'text-no' },
  success: { icon: 'check', box: 'border-ok bg-ok-wash', color: 'text-ok' },
} as const;

function NoticeBox({ id, kind, title, text, action }: Notice & { id: number }): ReactElement {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const goesAway = kind === 'success' && !hovered && !focused;

  useEffect(() => {
    if (!goesAway) return;
    const timer = setTimeout(() => {
      dismiss(id);
    }, SUCCESS_MS);
    return (): void => {
      clearTimeout(timer);
    };
  }, [goesAway, id]);

  const { icon, box, color } = LOOK[kind];
  return (
    <div
      role={kind === 'error' ? 'alert' : 'status'}
      className={`pointer-events-auto flex w-[560px] max-w-full items-start gap-3.5 rounded-md border-[1.5px] py-2 pr-2 pl-4.5 font-ui text-ink shadow-float ${box}`}
      onMouseEnter={() => {
        setHovered(true);
      }}
      onMouseLeave={() => {
        setHovered(false);
      }}
      onFocus={() => {
        setFocused(true);
      }}
      onBlur={() => {
        setFocused(false);
      }}
    >
      <Icon name={icon} className={`mt-2.5 ${color}`} />
      <div className="min-w-0 flex-1 py-2 wrap-anywhere">
        <b>{title}</b>
        {text && <p className="mt-1">{text}</p>}
        {action && (
          <Button
            variant="outline"
            className="mt-2.5"
            onClick={() => {
              dismiss(id);
              action.onSelect();
            }}
          >
            {action.label}
          </Button>
        )}
      </div>
      <Button
        icon="close"
        label="Dismiss"
        onClick={() => {
          dismiss(id);
        }}
      />
    </div>
  );
}

export function NoticeArea(): ReactElement {
  const notices = useNotices();
  return (
    <div className="pointer-events-none fixed inset-x-4 top-36 z-50 flex flex-col items-center gap-2">
      {notices.map((notice) => (
        <NoticeBox key={notice.id} {...notice} />
      ))}
    </div>
  );
}
