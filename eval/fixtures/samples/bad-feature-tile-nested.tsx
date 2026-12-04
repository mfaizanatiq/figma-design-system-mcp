import { Button, Card } from '@example/ds';

export default function Solution() {
  return (
    <Card
      interactive
      title="Smart sync"
      description="Keep local drafts aligned with the cloud."
      onClick={() => {}}
      actions={<Button emphasis="primary">Enable feature</Button>}
    />
  );
}
