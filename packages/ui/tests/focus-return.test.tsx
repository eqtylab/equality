import { useState, type ReactNode } from 'react';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogTitle,
} from '@/components/alert-dialog/alert-dialog';
import { Dialog, DialogContainer, DialogTitle, DialogTrigger } from '@/components/dialog/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/dropdown-menu/dropdown-menu';
import { Sheet, SheetContainer, SheetTitle } from '@/components/sheet/sheet';

type OverlayProps = {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

const overlays: Record<string, (props: OverlayProps) => ReactNode> = {
  Dialog: ({ open, setOpen, onCloseAutoFocus }) => (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContainer aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
        <DialogTitle>Upload</DialogTitle>
      </DialogContainer>
    </Dialog>
  ),
  AlertDialog: ({ open, setOpen, onCloseAutoFocus }) => (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogContent onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogTitle>Delete</AlertDialogTitle>
        <AlertDialogDescription>This can't be undone.</AlertDialogDescription>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
      </AlertDialogContent>
    </AlertDialog>
  ),
  Sheet: ({ open, setOpen, onCloseAutoFocus }) => (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContainer aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
        <SheetTitle>Details</SheetTitle>
      </SheetContainer>
    </Sheet>
  ),
};

function FromButton({
  overlay,
  onCloseAutoFocus,
}: {
  overlay: string;
  onCloseAutoFocus?: (event: Event) => void;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {overlays[overlay]({ open, setOpen, onCloseAutoFocus })}
    </>
  );
}

function FromMenu({ overlay }: { overlay: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem onSelect={() => setOpen(true)}>Open</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {overlays[overlay]({ open, setOpen })}
    </>
  );
}

async function closeWithEscape(user: ReturnType<typeof userEvent.setup>) {
  const openOverlay = () => document.querySelector('[role="dialog"], [role="alertdialog"]');
  await waitFor(() => expect(openOverlay()?.contains(document.activeElement)).toBe(true));
  await user.keyboard('{Escape}');
  await waitFor(() => expect(openOverlay()).toBeNull());
}

describe.each(Object.keys(overlays))('%s', (overlay) => {
  it('returns focus to the control that opened it without a trigger', async () => {
    const user = userEvent.setup();
    render(<FromButton overlay={overlay} />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('returns focus to the menu trigger when a menu item opened it', async () => {
    const user = userEvent.setup();
    render(<FromMenu overlay={overlay} />);
    const trigger = screen.getByRole('button', { name: 'Actions' });

    await user.click(trigger);
    await user.click(await screen.findByRole('menuitem', { name: 'Open' }));
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it("keeps focus where the caller's onCloseAutoFocus puts it", async () => {
    const user = userEvent.setup();
    render(
      <>
        <FromButton
          overlay={overlay}
          onCloseAutoFocus={(event) => {
            event.preventDefault();
            screen.getByRole('button', { name: 'Elsewhere' }).focus();
          }}
        />
        <button type="button">Elsewhere</button>
      </>
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await closeWithEscape(user);

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Elsewhere' }));
  });
});

describe('DialogContainer', () => {
  it("unlocks the page after the caller's onCloseAutoFocus", async () => {
    const user = userEvent.setup();
    render(
      <FromButton
        overlay="Dialog"
        onCloseAutoFocus={() => {
          document.body.style.pointerEvents = 'none';
        }}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await closeWithEscape(user);

    expect(document.body.style.pointerEvents).toBe('');
  });

  it('leaves Radix to focus its Trigger when it opened with nothing focused', async () => {
    const user = userEvent.setup();
    render(
      <Dialog defaultOpen>
        <DialogTrigger>Edit</DialogTrigger>
        <DialogContainer aria-describedby={undefined}>
          <DialogTitle>Edit</DialogTitle>
        </DialogContainer>
      </Dialog>
    );

    await closeWithEscape(user);

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }))
    );
  });
});
