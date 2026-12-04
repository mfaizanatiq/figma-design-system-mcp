import type { InputHTMLAttributes, ReactNode } from 'react';
import { tokens } from './tokens.js';

export type TextFieldProps = {
  size?: 'md' | 'lg';
  label: string;
  name?: string;
  value?: string;
  defaultValue?: string;
  placeholder?: string;
  hint?: string;
  error?: string | null;
  disabled?: boolean;
  required?: boolean;
  type?: 'text' | 'email' | 'password' | 'search' | 'tel' | 'url';
  leading?: ReactNode;
  trailing?: ReactNode;
  onChange?: (value: string) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'size' | 'onChange' | 'type'>;

export function TextField({
  size = 'md',
  label,
  name,
  value,
  defaultValue,
  placeholder,
  hint,
  error,
  disabled,
  required,
  type = 'text',
  leading,
  trailing,
  onChange,
  id,
  ...rest
}: TextFieldProps) {
  const inputId = id || `field-${name || label}`.replace(/\s+/g, '-').toLowerCase();
  const hintId = `${inputId}-hint`;
  const errorId = `${inputId}-error`;
  const describedBy = error ? errorId : hint ? hintId : undefined;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: tokens.space[200] }}>
      <label htmlFor={inputId} style={{ color: tokens.color.text.default }}>
        {label}
      </label>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: tokens.space[200],
          height: size === 'lg' ? tokens.size.control.lg : tokens.size.control.md,
          paddingInline: tokens.space[300],
          background: disabled ? tokens.color.disabled.background : tokens.color.surface.default,
          border: `1px solid ${
            error
              ? tokens.color.feedback.error
              : tokens.color.border.default
          }`,
          borderRadius: tokens.radius.md,
        }}
      >
        {leading}
        <input
          id={inputId}
          name={name}
          type={type}
          value={value}
          defaultValue={defaultValue}
          placeholder={placeholder}
          disabled={disabled}
          required={required}
          aria-invalid={error ? true : undefined}
          aria-describedby={describedBy}
          onChange={(e) => onChange?.(e.target.value)}
          style={{
            flex: 1,
            border: 'none',
            outline: 'none',
            background: 'transparent',
            color: disabled ? tokens.color.disabled.foreground : tokens.color.text.default,
          }}
          {...rest}
        />
        {trailing}
      </div>
      {error ? (
        <p id={errorId} style={{ margin: 0, color: tokens.color.text.danger }}>
          {error}
        </p>
      ) : hint ? (
        <p id={hintId} style={{ margin: 0, color: tokens.color.text.muted }}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}
