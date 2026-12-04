import { Checkbox } from '@example/ds';

export default function Solution() {
  // @ts-expect-error missing required label
  return <Checkbox name="notify" />;
}
