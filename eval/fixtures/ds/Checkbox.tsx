import type { InputHTMLAttributes } from 'react';
import { tokens } from './tokens.js';

export type CheckboxProps = {
  checked?: boolean | 'indeterminate';
  defaultChecked?: boolean;
  disabled?: boolean;
  required?: boolean;
  name?: string;
  value?: string;
  label: string;
  onChange?: (checked: boolean | 'indeterminate') => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'checked' | 'onChange' | 'size'>;

export function Checkbox({
  checked,
  defaultChecked,
  disabled,
  required,
  name,
  value,
  label,
  onChange,
  id,
  ...rest
}: CheckboxProps) {
  const inputId = id || `checkbox-${name || label}`.replace(/\s+/g, '-').toLowerCase();
  const isIndeterminate = checked === 'indeterminate';
  return (
    <label
      htmlFor={inputId}
      style={{
        display: 'inline-flex',
        alignItems: 'center',
        gap: tokens.space[200],
        color: disabled ? tokens.color.disabled.foreground : tokens.color.text.default,
      }}
    >
      <input
        id={inputId}
        type="checkbox"
        name={name}
        value={value}
        disabled={disabled}
        required={required}
        checked={typeof checked === 'boolean' ? checked : isIndeterminate ? false : undefined}
        defaultChecked={defaultChecked}
        aria-checked={isIndeterminate ? 'mixed' : checked === true ? 'true' : checked === false ? 'false' : undefined}
        ref={(el) => {
          if (el) el.indeterminate = isIndeterminate;
        }}
        onChange={(e) => onChange?.(e.target.checked)}
        style={{ width: tokens.size.icon.lg, height: tokens.size.icon.lg }}
        {...rest}
      />
      <span>{label}</span>
    </label>
  );
}
