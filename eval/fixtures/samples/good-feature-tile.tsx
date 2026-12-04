import { Button, Card } from '@example/ds';

export default function Solution() {
  return (
    <Card
      title="Smart sync"
      description="Keep local drafts aligned with the cloud."
      actions={<Button emphasis="primary">Enable feature</Button>}
    />
  );
}
