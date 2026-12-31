import type { ButtonHTMLAttributes, ReactElement } from 'react';
import { Icon, type IconName } from './Icon';

const VARIANTS = {
  primary:
    'border-transparent bg-spot font-bold text-on-spot enabled:hover:bg-[color-mix(in_srgb,var(--spot)_90%,black)]',
  outline: 'border-edge enabled:hover:bg-wash',
  plain: 'border-transparent enabled:hover:bg-wash',
  tool: 'border-transparent enabled:hover:bg-wash aria-pressed:bg-ink aria-pressed:text-paper enabled:aria-pressed:hover:bg-ink',
};

type Props = {
  variant?: keyof typeof VARIANTS;
  icon?: IconName;
  /** The name of a button that shows only an icon. */
  label?: string;
  pressed?: boolean;
} & ButtonHTMLAttributes<HTMLButtonElement>;

export function Button({
  variant = 'plain',
  icon,
  label,
  pressed,
  className = '',
  children,
  ...rest
}: Props): ReactElement {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      aria-pressed={pressed}
      className={`inline-flex h-10 min-w-10 items-center justify-center gap-2 rounded border font-ui text-[15px] whitespace-nowrap transition-colors duration-120 ease-out enabled:cursor-pointer disabled:opacity-60 pointer-coarse:h-11 pointer-coarse:min-w-11 ${children ? 'px-3' : 'px-2'} ${VARIANTS[variant]} ${className}`}
      {...rest}
    >
      {icon && <Icon name={icon} />}
      {children}
    </button>
  );
}
