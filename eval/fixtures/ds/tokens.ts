/**
 * Typed token accessors derived from tokens/base.json.
 * Prefer CSS variables (`var(--color-…)`) in styles; this object is for typed lookups.
 */
export const tokens = {
  color: {
    action: {
      primary: {
        background: 'var(--color-action-primary-background)',
        backgroundHover: 'var(--color-action-primary-background-hover)',
        backgroundPressed: 'var(--color-action-primary-background-pressed)',
        foreground: 'var(--color-action-primary-foreground)',
      },
      secondary: {
        background: 'var(--color-action-secondary-background)',
        backgroundHover: 'var(--color-action-secondary-background-hover)',
        foreground: 'var(--color-action-secondary-foreground)',
        border: 'var(--color-action-secondary-border)',
      },
      danger: {
        background: 'var(--color-action-danger-background)',
        foreground: 'var(--color-action-danger-foreground)',
      },
    },
    text: {
      default: 'var(--color-text-default)',
      muted: 'var(--color-text-muted)',
      inverse: 'var(--color-text-inverse)',
      danger: 'var(--color-text-danger)',
    },
    surface: {
      default: 'var(--color-surface-default)',
      subtle: 'var(--color-surface-subtle)',
      overlay: 'var(--color-surface-overlay)',
    },
    border: {
      default: 'var(--color-border-default)',
      strong: 'var(--color-border-strong)',
      focus: 'var(--color-border-focus)',
    },
    feedback: {
      success: 'var(--color-feedback-success)',
      warning: 'var(--color-feedback-warning)',
      error: 'var(--color-feedback-error)',
    },
    disabled: {
      background: 'var(--color-disabled-background)',
      foreground: 'var(--color-disabled-foreground)',
    },
  },
  space: {
    200: 'var(--space-200)',
    300: 'var(--space-300)',
    400: 'var(--space-400)',
    500: 'var(--space-500)',
    600: 'var(--space-600)',
  },
  radius: {
    sm: 'var(--radius-sm)',
    md: 'var(--radius-md)',
    lg: 'var(--radius-lg)',
  },
  size: {
    control: {
      sm: 'var(--size-control-sm)',
      md: 'var(--size-control-md)',
      lg: 'var(--size-control-lg)',
    },
    icon: {
      sm: 'var(--size-icon-sm)',
      md: 'var(--size-icon-md)',
      lg: 'var(--size-icon-lg)',
    },
  },
} as const;

export type Tokens = typeof tokens;
