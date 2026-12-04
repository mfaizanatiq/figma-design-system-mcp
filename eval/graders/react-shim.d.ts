declare namespace React {
  type ReactNode = unknown;
  type ReactElement = { type: unknown; props: unknown; key?: React.Key | null };
  type Key = string | number;
  type Ref<T> = ((instance: T | null) => void) | { current: T | null } | null;
  interface CSSProperties {
    [key: string]: string | number | undefined;
  }
  interface HTMLAttributes<T> {
    children?: ReactNode;
    className?: string;
    style?: CSSProperties;
    id?: string;
    role?: string;
    tabIndex?: number;
    onClick?: (event: unknown) => void;
    dangerouslySetInnerHTML?: { __html: string };
    [key: `aria-${string}`]: unknown;
    [key: `data-${string}`]: unknown;
  }
  type ButtonHTMLAttributes<T> = HTMLAttributes<T> & {
    type?: 'button' | 'submit' | 'reset';
    disabled?: boolean;
    name?: string;
  };
  type InputHTMLAttributes<T> = HTMLAttributes<T> & {
    type?: string;
    name?: string;
    value?: string;
    defaultValue?: string;
    placeholder?: string;
    disabled?: boolean;
    required?: boolean;
    checked?: boolean;
    defaultChecked?: boolean;
    onChange?: (event: unknown) => void;
  };
  function createElement(type: unknown, props?: unknown, ...children: unknown[]): ReactElement;
}
declare module 'react' {
  export = React;
  export as namespace React;
}
declare module 'react/jsx-runtime' {
  export function jsx(type: unknown, props: unknown, key?: unknown): React.ReactElement;
  export function jsxs(type: unknown, props: unknown, key?: unknown): React.ReactElement;
  export function Fragment(props: { children?: React.ReactNode }): React.ReactElement;
}
declare namespace JSX {
  interface IntrinsicElements {
    [elemName: string]: React.HTMLAttributes<unknown> & Record<string, unknown>;
  }
  type Element = React.ReactElement;
  interface ElementChildrenAttribute {
    children: {};
  }
}
