import {
  useId,
  type FocusEvent,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode,
} from 'react';

type Props = {
  label: ReactNode;
  hideLabel?: boolean;
  value: string;
  onChange: (value: string) => void;
  error?: string | null;
  hint?: string;
  /** For words, labels and names of states. */
  math?: boolean;
  multiline?: boolean;
  /** Of a field with several lines. */
  rows?: number;
  /** Typing replaces what is there. */
  selectOnFocus?: boolean;
} & Pick<
  InputHTMLAttributes<HTMLInputElement>,
  'id' | 'disabled' | 'autoFocus' | 'onBlur' | 'onKeyDown' | 'inputMode'
>;

export function Field({
  label,
  hideLabel,
  value,
  onChange,
  error,
  hint,
  math,
  multiline,
  rows = 6,
  selectOnFocus,
  id,
  onBlur,
  onKeyDown,
  ...rest
}: Props): ReactElement {
  const ownId = useId();
  const fieldId = id ?? ownId;
  const describedBy = [error && `${fieldId}-error`, hint && `${fieldId}-hint`]
    .filter(Boolean)
    .join(' ');
  const shared = {
    ...rest,
    id: fieldId,
    value,
    onFocus: (event: FocusEvent<HTMLInputElement | HTMLTextAreaElement>) => {
      if (selectOnFocus) event.target.select();
    },
    spellCheck: false,
    autoComplete: 'off',
    autoCapitalize: 'off',
    'aria-invalid': error ? true : undefined,
    'aria-describedby': describedBy || undefined,
    className: `w-full rounded bg-paper px-3 text-ink disabled:opacity-60 ${
      error ? 'border-2 border-no' : 'border border-edge'
    } ${math ? 'font-math text-xl' : 'font-ui text-base'}`,
  };
  return (
    <div>
      <label htmlFor={fieldId} className={hideLabel ? 'sr-only' : 'mb-1 block'}>
        {label}
      </label>
      {multiline ? (
        <textarea
          {...shared}
          rows={rows}
          className={`${shared.className} block py-2`}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      ) : (
        <input
          {...shared}
          onBlur={onBlur}
          onKeyDown={onKeyDown}
          className={`${shared.className} h-10 pointer-coarse:h-11`}
          onChange={(event) => {
            onChange(event.target.value);
          }}
        />
      )}
      {error && (
        <p id={`${fieldId}-error`} className="mt-1 text-sm text-no">
          {error}
        </p>
      )}
      {hint && (
        <p id={`${fieldId}-hint`} className="mt-1 text-sm text-soft">
          {hint}
        </p>
      )}
    </div>
  );
}
