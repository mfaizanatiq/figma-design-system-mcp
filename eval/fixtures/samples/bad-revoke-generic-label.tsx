import { Button, Dialog } from '@example/ds';

export default function Solution() {
  return (
    <Dialog
      open
      title="Revoke access?"
      dismissible={false}
      primaryAction={<Button emphasis="danger" autoFocus>OK</Button>}
    >
      This permanently removes access.
    </Dialog>
  );
}
