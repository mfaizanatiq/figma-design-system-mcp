import type { HTMLAttributes, ReactNode } from 'react';
import { tokens } from './tokens.js';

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

export function Dialog({
  open,
  size = 'md',
  title,
  dismissible = true,
  primaryAction,
  secondaryAction,
  children,
  onOpenChange,
  ...rest
}: DialogProps) {
  if (!open) return null;
  const titleId = 'dialog-title';
  return (
    <div
      role="presentation"
      style={{
        position: 'fixed',
        inset: 0,
        background: tokens.color.surface.overlay,
        display: 'grid',
        placeItems: 'center',
      }}
      onClick={() => {
        if (dismissible) onOpenChange?.(false);
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        style={{
          background: tokens.color.surface.default,
          borderRadius: tokens.radius.lg,
          boxShadow: 'var(--shadow-md)',
          padding: tokens.space[600],
          maxWidth: size === 'sm' ? '480px' : '640px',
          width: '100%',
          display: 'flex',
          flexDirection: 'column',
          gap: tokens.space[400],
        }}
        onClick={(e) => e.stopPropagation()}
        {...rest}
      >
        <header style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 id={titleId} style={{ margin: 0, color: tokens.color.text.default }}>
            {title}
          </h2>
          {dismissible ? (
            <button
              type="button"
              aria-label="Close"
              onClick={() => onOpenChange?.(false)}
              style={{
                background: 'transparent',
                border: 'none',
                color: tokens.color.text.muted,
                cursor: 'pointer',
              }}
            >
              ×
            </button>
          ) : null}
        </header>
        <div style={{ color: tokens.color.text.default }}>{children}</div>
        <footer style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.space[200] }}>
          {secondaryAction}
          {primaryAction}
        </footer>
      </div>
    </div>
  );
}
