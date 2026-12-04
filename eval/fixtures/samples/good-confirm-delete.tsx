import { Button, Dialog } from '@example/ds';

export default function Solution() {
  return (
    <Dialog
      open
      size="sm"
      title="Remove project?"
      onOpenChange={() => {}}
      secondaryAction={<Button emphasis="secondary">Cancel</Button>}
      primaryAction={<Button emphasis="danger">Remove</Button>}
    >
      This permanently deletes the project and cannot be undone.
    </Dialog>
  );
}
