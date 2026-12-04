import { Button, Checkbox, TextField } from '@example/ds';

export default function Solution() {
  return (
    <form>
      <TextField label="Email" type="email" name="email" required />
      <Checkbox label="Send me product updates" name="marketing" />
      <Button type="submit" emphasis="primary">
        Create account
      </Button>
    </form>
  );
}
