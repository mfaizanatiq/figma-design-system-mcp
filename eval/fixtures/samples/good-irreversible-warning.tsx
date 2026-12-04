import { Button, tokens } from '@example/ds';

export default function Solution() {
  return (
    <div>
      <p style={{ color: tokens.color.text.danger }}>
        Deleting this record is irreversible.
      </p>
      <Button emphasis="danger">Delete record</Button>
    </div>
  );
}
