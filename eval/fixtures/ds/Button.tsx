import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { tokens } from './tokens.js';

export type ButtonProps = {
  emphasis?: 'primary' | 'secondary' | 'danger';
  size?: 'sm' | 'md' | 'lg';
  type?: 'button' | 'submit' | 'reset';
  disabled?: boolean;
  loading?: boolean;
  leadingIcon?: ReactNode;
  trailingIcon?: ReactNode;
  children: ReactNode;
  'aria-label'?: string;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'type' | 'children'>;

const sizeHeight = {
  sm: tokens.size.control.sm,
  md: tokens.size.control.md,
  lg: tokens.size.control.lg,
} as const;

export function Button({
  emphasis = 'primary',
  size = 'md',
  type = 'button',
  disabled,
  loading,
  leadingIcon,
  trailingIcon,
  children,
  style,
  ...rest
}: ButtonProps) {
  const fill =
    emphasis === 'danger'
      ? tokens.color.action.danger.background
      : emphasis === 'secondary'
        ? tokens.color.action.secondary.background
        : tokens.color.action.primary.background;
  const fg =
    emphasis === 'secondary'
      ? tokens.color.action.secondary.foreground
      : emphasis === 'danger'
        ? tokens.color.action.danger.foreground
        : tokens.color.action.primary.foreground;

  return (
    <button
      type={type}
      disabled={disabled}
      aria-busy={loading || undefined}
      style={{
        height: sizeHeight[size],
        background: disabled ? tokens.color.disabled.background : fill,
        color: disabled ? tokens.color.disabled.foreground : fg,
        borderRadius: tokens.radius.md,
        border:
          emphasis === 'secondary'
            ? `1px solid ${tokens.color.action.secondary.border}`
            : 'none',
        paddingInline: size === 'sm' ? tokens.space[300] : size === 'lg' ? tokens.space[500] : tokens.space[400],
        display: 'inline-flex',
        alignItems: 'center',
        gap: tokens.space[200],
        ...style,
      }}
      {...rest}
    >
      {leadingIcon}
      {children}
      {trailingIcon}
    </button>
  );
}
