import { useState, type ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import {
  AlertDialog,
  AlertDialogAction,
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
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/dropdown-menu/dropdown-menu';
import { Label } from '@/components/label/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/popover/popover';
import { Sheet, SheetContainer, SheetTitle } from '@/components/sheet/sheet';
import { Switch } from '@/components/switch/switch';
import { Tabs } from '@/components/tabs/tabs';

type OverlayProps = {
  open: boolean;
  setOpen: (open: boolean) => void;
  onCloseAutoFocus?: (event: Event) => void;
  modal?: boolean;
};

const overlays: Record<string, (props: OverlayProps) => ReactNode> = {
  Dialog: ({ open, setOpen, onCloseAutoFocus, modal }) => (
    <Dialog open={open} onOpenChange={setOpen} modal={modal}>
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
  Sheet: ({ open, setOpen, onCloseAutoFocus, modal }) => (
    <Sheet open={open} onOpenChange={setOpen} modal={modal}>
      <SheetContainer aria-describedby={undefined} onCloseAutoFocus={onCloseAutoFocus}>
        <SheetTitle>Details</SheetTitle>
      </SheetContainer>
    </Sheet>
  ),
};

function FromButton({
  overlay,
  onCloseAutoFocus,
  modal,
}: {
  overlay: string;
  onCloseAutoFocus?: (event: Event) => void;
  modal?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button type="button" onClick={() => setOpen(true)}>
        Open
      </button>
      {overlays[overlay]({ open, setOpen, onCloseAutoFocus, modal })}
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

// As Safari clicks: the control takes no focus
function clickWithoutFocus(element: HTMLElement) {
  fireEvent.pointerDown(element);
  fireEvent.click(element);
}

describe.each(Object.keys(overlays))('%s', (overlay) => {
  it('returns focus to a button a click left unfocused, as Safari does', async () => {
    const user = userEvent.setup();
    render(<FromButton overlay={overlay} />);
    const opener = screen.getByRole('button', { name: 'Open' });

    clickWithoutFocus(opener);
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('returns focus to the clicked button, not the focusable container Safari focused', async () => {
    const user = userEvent.setup();
    render(
      <main tabIndex={-1}>
        <FromButton overlay={overlay} />
      </main>
    );
    const opener = screen.getByRole('button', { name: 'Open' });

    screen.getByRole('main').focus();
    clickWithoutFocus(opener);
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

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

  it('returns focus to the outermost trigger when a submenu item opened it', async () => {
    const user = userEvent.setup();
    function FromSubmenu() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuSub>
                <DropdownMenuSubTrigger>More</DropdownMenuSubTrigger>
                <DropdownMenuSubContent>
                  <DropdownMenuItem onSelect={() => setOpen(true)}>Open</DropdownMenuItem>
                </DropdownMenuSubContent>
              </DropdownMenuSub>
            </DropdownMenuContent>
          </DropdownMenu>
          {overlays[overlay]({ open, setOpen })}
        </>
      );
    }
    render(<FromSubmenu />);
    const trigger = screen.getByRole('button', { name: 'Actions' });

    await user.click(trigger);
    (await screen.findByRole('menuitem', { name: 'More' })).focus();
    await user.keyboard('{ArrowRight}');
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'Open' }))
    );
    await user.keyboard('{Enter}');
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(trigger));
  });

  it('returns focus to the popover trigger when a button in the popover opened it', async () => {
    const user = userEvent.setup();
    function FromPopover() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Popover>
            <PopoverTrigger>Filters</PopoverTrigger>
            <PopoverContent>
              <button type="button" onClick={() => setOpen(true)}>
                Open
              </button>
            </PopoverContent>
          </Popover>
          {overlays[overlay]({ open, setOpen })}
        </>
      );
    }
    render(<FromPopover />);
    const trigger = screen.getByRole('button', { name: 'Filters' });

    await user.click(trigger);
    await user.click(await screen.findByRole('button', { name: 'Open' }));
    await closeWithEscape(user);

    await waitFor(() => expect(screen.queryByRole('button', { name: 'Open' })).toBeNull());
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

describe.each(['Dialog', 'Sheet'])('non-modal %s', (overlay) => {
  it('leaves focus where the user clicked outside it', async () => {
    const user = userEvent.setup();
    render(
      <>
        <FromButton overlay={overlay} modal={false} />
        <input aria-label="Other" />
      </>
    );

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('dialog');
    await user.click(screen.getByRole('textbox', { name: 'Other' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Other' }));
  });
});

function RemovableRow({ onRemove }: { onRemove: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <button type="button" onClick={() => setOpen(true)}>
        Revoke
      </button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogTitle>Revoke</AlertDialogTitle>
          <AlertDialogDescription>This can't be undone.</AlertDialogDescription>
          <AlertDialogAction onClick={onRemove}>Confirm</AlertDialogAction>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

describe('an opener its own action removes', () => {
  async function revoke(user: ReturnType<typeof userEvent.setup>) {
    await user.click(screen.getByRole('button', { name: 'Revoke' }));
    await user.click(await screen.findByRole('button', { name: 'Confirm' }));
    await waitFor(() => expect(screen.queryByRole('alertdialog')).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 0));
  }

  it('leaves focus to Radix, not the tab whose panel it sat in', async () => {
    const user = userEvent.setup();
    function InTab() {
      const [removed, setRemoved] = useState(false);
      return (
        <Tabs
          items={[
            {
              label: 'One',
              value: 'one',
              content: removed ? null : <RemovableRow onRemove={() => setRemoved(true)} />,
            },
            { label: 'Two', value: 'two', content: null },
          ]}
        />
      );
    }
    render(<InTab />);

    await revoke(user);

    expect(document.activeElement).not.toBe(screen.getByRole('tab', { name: 'One' }));
  });

  it('leaves focus to Radix, not the Trigger of the dialog it sat in, which stays open', async () => {
    const user = userEvent.setup();
    function InDialog() {
      const [removed, setRemoved] = useState(false);
      return (
        <Dialog defaultOpen>
          <DialogTrigger>Members</DialogTrigger>
          <DialogContainer aria-describedby={undefined}>
            <DialogTitle>Members</DialogTitle>
            {!removed && <RemovableRow onRemove={() => setRemoved(true)} />}
          </DialogContainer>
        </Dialog>
      );
    }
    render(<InDialog />);

    await revoke(user);

    expect(screen.getByRole('dialog', { name: 'Members' })).toBeTruthy();
    expect(document.activeElement).not.toBe(
      screen.getByRole('button', { name: 'Members', hidden: true })
    );
  });
});

describe('a non-modal Sheet inside a modal Dialog', () => {
  it('leaves focus where the user clicked in the dialog', async () => {
    const user = userEvent.setup();
    function SheetInDialog() {
      const [open, setOpen] = useState(false);
      return (
        <Dialog defaultOpen>
          <DialogContainer aria-describedby={undefined}>
            <DialogTitle>Edit</DialogTitle>
            <button type="button" onClick={() => setOpen(true)}>
              Open
            </button>
            <input aria-label="Other" />
            <Sheet open={open} onOpenChange={setOpen} modal={false}>
              <SheetContainer aria-describedby={undefined}>
                <SheetTitle>Details</SheetTitle>
              </SheetContainer>
            </Sheet>
          </DialogContainer>
        </Dialog>
      );
    }
    render(<SheetInDialog />);

    await user.click(screen.getByRole('button', { name: 'Open' }));
    await screen.findByRole('dialog', { name: 'Details' });
    await user.click(screen.getByRole('textbox', { name: 'Other' }));

    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Details' })).toBeNull());
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: 'Other' }));
  });
});

describe('a click that leaves focus where it was', () => {
  it("returns focus to a label's control", async () => {
    const user = userEvent.setup();
    function FromLabel() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <Switch id="lock" checked={open} onCheckedChange={setOpen} />
          <Label htmlFor="lock">Lock</Label>
          {overlays.AlertDialog({ open, setOpen })}
        </>
      );
    }
    render(<FromLabel />);

    clickWithoutFocus(screen.getByText('Lock'));
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('switch')));
  });

  it('forgets the pressed control once focus moves elsewhere', async () => {
    const user = userEvent.setup();
    let openLater = () => {};
    let removeField = () => {};
    function Later() {
      const [open, setOpen] = useState(false);
      const [field, setField] = useState(true);
      openLater = () => setOpen(true);
      removeField = () => setField(false);
      return (
        <>
          <button type="button">Other</button>
          {field && <input aria-label="Name" />}
          {overlays.Dialog({ open, setOpen })}
        </>
      );
    }
    render(<Later />);

    clickWithoutFocus(screen.getByRole('button', { name: 'Other' }));
    screen.getByRole('textbox', { name: 'Name' }).focus();
    act(() => removeField());
    act(() => openLater());
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(document.body));
  });

  it('falls back to what has focus when the pressed control is gone', async () => {
    const user = userEvent.setup();
    function SelfRemoving() {
      const [open, setOpen] = useState(false);
      return (
        <main tabIndex={-1}>
          {!open && (
            <button type="button" onClick={() => setOpen(true)}>
              Open
            </button>
          )}
          {overlays.Dialog({ open, setOpen })}
        </main>
      );
    }
    render(<SelfRemoving />);
    const main = screen.getByRole('main');

    main.focus();
    clickWithoutFocus(screen.getByRole('button', { name: 'Open' }));
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(main));
  });

  it('returns focus to a composite, not its child that takes no focus', async () => {
    const user = userEvent.setup();
    function FromListbox() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <div role="listbox" tabIndex={0} aria-label="Fruits" aria-activedescendant="apple">
            <div role="option" id="apple" aria-selected onClick={() => setOpen(true)}>
              Apple
            </div>
          </div>
          {overlays.Dialog({ open, setOpen })}
        </>
      );
    }
    render(<FromListbox />);
    const listbox = screen.getByRole('listbox');

    listbox.focus();
    clickWithoutFocus(screen.getByRole('option'));
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(listbox));
  });
});

describe('DialogContainer', () => {
  it('forgets a pressed control once a key is pressed', async () => {
    const user = userEvent.setup();
    function FromShortcut() {
      const [open, setOpen] = useState(false);
      return (
        <main tabIndex={-1} onKeyDown={(event) => event.key === 'k' && setOpen(true)}>
          <button type="button">Other</button>
          {overlays.Dialog({ open, setOpen })}
        </main>
      );
    }
    render(<FromShortcut />);
    const main = screen.getByRole('main');

    main.focus();
    clickWithoutFocus(screen.getByRole('button', { name: 'Other' }));
    await user.keyboard('k');
    await closeWithEscape(user);

    await waitFor(() => expect(document.activeElement).toBe(main));
  });

  it('returns focus to the opener when a click outside closes it', async () => {
    const user = userEvent.setup({ pointerEventsCheck: 0 });
    render(<FromButton overlay="Dialog" />);
    const opener = screen.getByRole('button', { name: 'Open' });

    await user.click(opener);
    await screen.findByRole('dialog');
    await user.click(document.body);

    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await waitFor(() => expect(document.activeElement).toBe(opener));
  });

  it('leaves Radix to focus its Trigger when the opener left the page or turned disabled', async () => {
    const user = userEvent.setup();
    function OpenerChanges() {
      const [open, setOpen] = useState(false);
      const [opener, setOpener] = useState<'shown' | 'hidden' | 'disabled'>('shown');
      return (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger>Edit</DialogTrigger>
          {opener !== 'hidden' && (
            <button type="button" disabled={opener === 'disabled'} onClick={() => setOpen(true)}>
              Open
            </button>
          )}
          <DialogContainer aria-describedby={undefined}>
            <DialogTitle>Edit</DialogTitle>
            <button type="button" onClick={() => setOpener('hidden')}>
              Hide opener
            </button>
            <button type="button" onClick={() => setOpener('disabled')}>
              Disable opener
            </button>
          </DialogContainer>
        </Dialog>
      );
    }

    for (const change of ['Hide opener', 'Disable opener']) {
      const { unmount } = render(<OpenerChanges />);
      await user.click(screen.getByRole('button', { name: 'Open' }));
      await user.click(await screen.findByRole('button', { name: change }));
      await closeWithEscape(user);

      await waitFor(() =>
        expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }))
      );
      unmount();
    }
  });

  it('leaves Radix to focus its Trigger when the menu trigger standing in turned disabled', async () => {
    const user = userEvent.setup();
    function TriggerDisables() {
      const [open, setOpen] = useState(false);
      const [disabled, setDisabled] = useState(false);
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger disabled={disabled}>Actions</DropdownMenuTrigger>
            <DropdownMenuContent>
              <DropdownMenuItem onSelect={() => setOpen(true)}>Open</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger>Edit</DialogTrigger>
            <DialogContainer aria-describedby={undefined}>
              <DialogTitle>Edit</DialogTitle>
              <button type="button" onClick={() => setDisabled(true)}>
                Disable actions
              </button>
            </DialogContainer>
          </Dialog>
        </>
      );
    }
    render(<TriggerDisables />);

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Open' }));
    await user.click(await screen.findByRole('button', { name: 'Disable actions' }));
    await closeWithEscape(user);

    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edit' }))
    );
  });

  it('closes when a menu labelled by its own contents opened it', async () => {
    const user = userEvent.setup();
    function SelfLabelledMenu() {
      const [open, setOpen] = useState(false);
      return (
        <>
          <DropdownMenu>
            <DropdownMenuTrigger>Actions</DropdownMenuTrigger>
            <DropdownMenuContent aria-labelledby="menu-label">
              <DropdownMenuLabel id="menu-label">Actions</DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => setOpen(true)}>Open</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
          {overlays.Dialog({ open, setOpen })}
        </>
      );
    }
    render(<SelfLabelledMenu />);

    await user.click(screen.getByRole('button', { name: 'Actions' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Open' }));
    await closeWithEscape(user);

    expect(screen.queryByRole('dialog')).toBeNull();
  });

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
