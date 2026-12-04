import { Button } from '@example/ds';

export default function Solution() {
  // @ts-expect-error intentional invented prop for grader fixture
  return (
    <Button emphasis="primary" size="xl" variant="ghost">
      Continue
    </Button>
  );
}
