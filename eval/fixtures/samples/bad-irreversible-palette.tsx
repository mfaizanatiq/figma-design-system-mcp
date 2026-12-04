import { Button } from '@example/ds';

export default function Solution() {
  return (
    <div>
      <p style={{ color: 'tokens.color.red.500' as unknown as string }}>
        Deleting this record is irreversible.
      </p>
      <Button emphasis="primary">Delete record</Button>
    </div>
  );
}
