import type { HTMLAttributes, ReactNode } from 'react';
import { tokens } from './tokens.js';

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

export function Card({
  elevation = 'flat',
  interactive = false,
  href,
  media,
  title,
  description,
  actions,
  children,
  onClick,
  style,
  ...rest
}: CardProps) {
  const Tag = href ? 'a' : interactive ? 'button' : 'section';
  return (
    <Tag
      href={href}
      type={Tag === 'button' ? 'button' : undefined}
      onClick={onClick}
      style={{
        background: tokens.color.surface.default,
        border:
          elevation === 'flat' ? `1px solid ${tokens.color.border.default}` : 'none',
        boxShadow: elevation === 'raised' ? 'var(--shadow-md)' : 'var(--shadow-sm)',
        borderRadius: tokens.radius.lg,
        padding: tokens.space[400],
        display: 'flex',
        flexDirection: 'column',
        gap: tokens.space[300],
        color: tokens.color.text.default,
        textAlign: 'start',
        cursor: interactive || href ? 'pointer' : undefined,
        ...style,
      }}
      {...rest}
    >
      {media}
      <header>
        <h3 style={{ margin: 0, color: tokens.color.text.default }}>{title}</h3>
        {description ? (
          <p style={{ margin: 0, color: tokens.color.text.muted }}>{description}</p>
        ) : null}
      </header>
      {children}
      {actions ? <div style={{ display: 'flex', justifyContent: 'flex-end', gap: tokens.space[200] }}>{actions}</div> : null}
    </Tag>
  );
}
