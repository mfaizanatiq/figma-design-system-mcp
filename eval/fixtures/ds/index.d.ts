import type { ButtonHTMLAttributes, HTMLAttributes, InputHTMLAttributes, ReactNode } from 'react';

/** BENCH_TYPES_CANARY_a1b2c3d4e5f6 — leak-detection marker; do not remove. */

/** Literal token map — mirrors `tokens.ts` (`as const`) so nested access type-checks. */
export declare const tokens: {
  readonly color: {
    readonly action: {
      readonly primary: {
        readonly background: 'var(--color-action-primary-background)';
        readonly backgroundHover: 'var(--color-action-primary-background-hover)';
        readonly backgroundPressed: 'var(--color-action-primary-background-pressed)';
        readonly foreground: 'var(--color-action-primary-foreground)';
      };
      readonly secondary: {
        readonly background: 'var(--color-action-secondary-background)';
        readonly backgroundHover: 'var(--color-action-secondary-background-hover)';
        readonly foreground: 'var(--color-action-secondary-foreground)';
        readonly border: 'var(--color-action-secondary-border)';
      };
      readonly danger: {
        readonly background: 'var(--color-action-danger-background)';
        readonly foreground: 'var(--color-action-danger-foreground)';
      };
    };
    readonly text: {
      readonly default: 'var(--color-text-default)';
      readonly muted: 'var(--color-text-muted)';
      readonly inverse: 'var(--color-text-inverse)';
      readonly danger: 'var(--color-text-danger)';
    };
    readonly surface: {
      readonly default: 'var(--color-surface-default)';
      readonly subtle: 'var(--color-surface-subtle)';
      readonly overlay: 'var(--color-surface-overlay)';
    };
    readonly border: {
      readonly default: 'var(--color-border-default)';
      readonly strong: 'var(--color-border-strong)';
      readonly focus: 'var(--color-border-focus)';
    };
    readonly feedback: {
      readonly success: 'var(--color-feedback-success)';
      readonly warning: 'var(--color-feedback-warning)';
      readonly error: 'var(--color-feedback-error)';
    };
    readonly disabled: {
      readonly background: 'var(--color-disabled-background)';
      readonly foreground: 'var(--color-disabled-foreground)';
    };
  };
  readonly space: {
    readonly 200: 'var(--space-200)';
    readonly 300: 'var(--space-300)';
    readonly 400: 'var(--space-400)';
    readonly 500: 'var(--space-500)';
    readonly 600: 'var(--space-600)';
  };
  readonly radius: {
    readonly sm: 'var(--radius-sm)';
    readonly md: 'var(--radius-md)';
    readonly lg: 'var(--radius-lg)';
  };
  readonly size: {
    readonly control: {
      readonly sm: 'var(--size-control-sm)';
      readonly md: 'var(--size-control-md)';
      readonly lg: 'var(--size-control-lg)';
    };
    readonly icon: {
      readonly sm: 'var(--size-icon-sm)';
      readonly md: 'var(--size-icon-md)';
      readonly lg: 'var(--size-icon-lg)';
    };
  };
};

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

export declare function Button(props: ButtonProps): JSX.Element;

export type CardProps = {
  elevation?: 'flat' | 'raised';
  interactive?: boolean;
  href?: string;
  media?: ReactNode;
  title: string;
  description?: string;
  actions?: ReactNode;
  children?: ReactNode;
  onClick?: () => void;
} & Omit<HTMLAttributes<HTMLElement>, 'title' | 'onClick'>;

export declare function Card(props: CardProps): JSX.Element;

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

export declare function Checkbox(props: CheckboxProps): JSX.Element;

export type DialogProps = {
  open: boolean;
  size?: 'sm' | 'md';
  title: string;
  dismissible?: boolean;
  primaryAction: ReactNode;
  secondaryAction?: ReactNode;
  children?: ReactNode;
  onOpenChange?: (open: boolean) => void;
} & Omit<HTMLAttributes<HTMLDivElement>, 'title' | 'children'>;

export declare function Dialog(props: DialogProps): JSX.Element;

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

export declare function TextField(props: TextFieldProps): JSX.Element;

export declare const componentSchema: Record<
  string,
  { props: Record<string, { values?: unknown[]; type?: string; required?: boolean; default?: unknown }> }
>;
