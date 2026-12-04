import { Button, Dialog } from '@example/ds';

export default function Solution() {
  return (
    <Dialog
      open
      title="Revoke access?"
      onOpenChange={() => {}}
      secondaryAction={<Button emphasis="secondary">Cancel</Button>}
      primaryAction={<Button emphasis="danger">Revoke access</Button>}
    >
      This permanently removes the teammate&apos;s access and cannot be undone.
    </Dialog>
  );
}
