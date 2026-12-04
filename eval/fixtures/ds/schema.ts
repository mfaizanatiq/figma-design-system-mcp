/** Machine-readable public API used by graders and stub/spec sync tests. */
export const componentSchema = {
  Button: {
    props: {
      emphasis: { values: ['primary', 'secondary', 'danger'], default: 'primary' },
      size: { values: ['sm', 'md', 'lg'], default: 'md' },
      type: { values: ['button', 'submit', 'reset'], default: 'button' },
      disabled: { type: 'boolean' },
      loading: { type: 'boolean' },
      leadingIcon: { type: 'node' },
      trailingIcon: { type: 'node' },
      children: { type: 'node', required: true },
      'aria-label': { type: 'string' },
    },
  },
  Card: {
    props: {
      elevation: { values: ['flat', 'raised'], default: 'flat' },
      interactive: { type: 'boolean', default: false },
      href: { type: 'string' },
      media: { type: 'node' },
      title: { type: 'string', required: true },
      description: { type: 'string' },
      actions: { type: 'node' },
      children: { type: 'node' },
      onClick: { type: 'function' },
    },
  },
  Checkbox: {
    props: {
      checked: { values: [true, false, 'indeterminate'] },
      defaultChecked: { type: 'boolean' },
      disabled: { type: 'boolean' },
      required: { type: 'boolean' },
      name: { type: 'string' },
      value: { type: 'string' },
      label: { type: 'string', required: true },
      onChange: { type: 'function' },
    },
  },
  Dialog: {
    props: {
      open: { type: 'boolean', required: true },
      size: { values: ['sm', 'md'], default: 'md' },
      title: { type: 'string', required: true },
      dismissible: { type: 'boolean', default: true },
      primaryAction: { type: 'node', required: true },
      secondaryAction: { type: 'node' },
      children: { type: 'node' },
      onOpenChange: { type: 'function' },
    },
  },
  TextField: {
    props: {
      size: { values: ['md', 'lg'], default: 'md' },
      label: { type: 'string', required: true },
      name: { type: 'string' },
      value: { type: 'string' },
      defaultValue: { type: 'string' },
      placeholder: { type: 'string' },
      hint: { type: 'string' },
      error: { type: 'string' },
      disabled: { type: 'boolean' },
      required: { type: 'boolean' },
      type: { values: ['text', 'email', 'password', 'search', 'tel', 'url'], default: 'text' },
      leading: { type: 'node' },
      trailing: { type: 'node' },
      onChange: { type: 'function' },
    },
  },
} as const;

export type ComponentName = keyof typeof componentSchema;
