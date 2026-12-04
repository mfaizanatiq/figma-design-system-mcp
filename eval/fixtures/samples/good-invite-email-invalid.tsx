import { TextField } from '@example/ds';

export default function Solution() {
  return (
    <TextField
      label="Work email"
      name="email"
      type="email"
      defaultValue="not-an-email"
      error="Enter a valid work email"
    />
  );
}
