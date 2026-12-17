import {
  act,
  fireEvent,
  render,
  renderHook,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Sheet, SheetContainer, SheetTitle } from '@/components/sheet/sheet';
import { ToastRoot } from '@/components/toast/toast';
import {
  ToastClose,
  ToastContainer,
  ToastProvider,
  ToastViewport,
} from '@/components/toast/toast-components';
import { reducer, toast, useToast } from '@/hooks/use-toast';

const SHORT_DURATION_MS = 50;
const LONGER_THAN_DURATION_MS = SHORT_DURATION_MS * 4;

const getToastRegion = () => screen.getByRole('region', { name: /notifications/i, hidden: true });

const getCountdownBar = () =>
  getToastRegion().querySelector<HTMLElement>('[class*="toast-countdown"]');

const showToast = (title: string, duration?: number) => {
  act(() => {
    toast({ title, duration });
  });
};

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

const mockExitAnimation = () => {
  const getComputedStyle = window.getComputedStyle.bind(window);
  vi.spyOn(window, 'getComputedStyle').mockImplementation((element, pseudo) => {
    const style = getComputedStyle(element, pseudo);
    const state = element.getAttribute('data-state');
    if (element.tagName !== 'LI' || !state) return style;
    return {
      animationName: state === 'closed' ? 'toast-out' : 'toast-in',
      display: 'flex',
    } as CSSStyleDeclaration;
  });
};

describe('ToastRoot', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    const { result, unmount } = renderHook(() => useToast());
    act(() => result.current.dismiss());
    unmount();
  });

  describe('shown while the page is in the background', () => {
    const setVisibility = (visibility: DocumentVisibilityState) =>
      vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(visibility);

    const showPage = () => {
      setVisibility('visible');
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    };

    it('waits for the page to be shown before counting down', async () => {
      setVisibility('hidden');
      render(<ToastRoot />);

      showToast('Saved', SHORT_DURATION_MS);
      const region = getToastRegion();
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(true);

      await act(() => sleep(LONGER_THAN_DURATION_MS));
      expect(within(region).getByText('Saved')).toBeTruthy();

      showPage();
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(false);

      await waitFor(() => expect(within(region).queryByText('Saved')).toBeNull());
    });

    it('still closes after the page is shown and the toast is hovered', async () => {
      setVisibility('hidden');
      render(<ToastRoot />);

      showToast('Saved', SHORT_DURATION_MS);
      showPage();
      const region = getToastRegion();
      fireEvent.pointerMove(within(region).getByText('Saved'));
      fireEvent.pointerLeave(region);

      await waitFor(() => expect(within(region).queryByText('Saved')).toBeNull());
    });
  });

  describe('ToastContainer without an open prop', () => {
    const renderContainer = (props: React.ComponentProps<typeof ToastContainer>) =>
      render(
        <ToastProvider>
          <ToastContainer {...props}>Saved</ToastContainer>
          <ToastViewport />
        </ToastProvider>
      );

    it('closes itself once its duration elapses', async () => {
      renderContainer({ duration: SHORT_DURATION_MS });
      expect(within(getToastRegion()).getByText('Saved')).toBeTruthy();

      await waitFor(() => expect(within(getToastRegion()).queryByText('Saved')).toBeNull());
    });

    it('starts closed when defaultOpen is false', () => {
      renderContainer({ defaultOpen: false });

      expect(within(getToastRegion()).queryByText('Saved')).toBeNull();
    });
  });

  describe('updating a toast', () => {
    it('restarts the countdown, so the new message gets its full time', async () => {
      render(<ToastRoot />);

      const durationMs = 600;
      let instance!: ReturnType<typeof toast>;
      act(() => {
        instance = toast({ title: 'Uploading', duration: durationMs });
      });
      const firstBar = getCountdownBar();
      await act(() => sleep(durationMs / 2));

      act(() => instance.update({ id: instance.id, title: 'Uploaded' }));
      expect(getCountdownBar()).not.toBe(firstBar);
      await act(() => sleep(durationMs * 0.75));

      const region = getToastRegion();
      expect(within(region).getByText('Uploaded')).toBeTruthy();
      await waitFor(() => expect(within(region).queryByText('Uploaded')).toBeNull());
    });

    it('closes on the new duration after being hovered', async () => {
      render(<ToastRoot />);

      let instance!: ReturnType<typeof toast>;
      act(() => {
        instance = toast({ title: 'Saved', duration: 60_000 });
      });
      act(() => instance.update({ id: instance.id, duration: SHORT_DURATION_MS }));
      const region = getToastRegion();
      fireEvent.pointerMove(within(region).getByText('Saved'));
      fireEvent.pointerLeave(region);

      await waitFor(() => expect(within(region).queryByText('Saved')).toBeNull());
    });
  });

  describe('a toast with an id', () => {
    it('replaces the toast showing with that id, restarting its countdown', () => {
      render(<ToastRoot />);

      act(() => {
        toast({ id: 'saved', title: 'Saving', duration: 60_000 });
      });
      const firstBar = getCountdownBar();
      act(() => {
        toast({ id: 'saved', title: 'Saved', duration: 60_000 });
      });

      const region = getToastRegion();
      expect(within(region).queryByText('Saving')).toBeNull();
      expect(within(region).getAllByText('Saved')).toHaveLength(1);
      expect(getCountdownBar()).not.toBe(firstBar);
    });

    it('keeps nothing of the toast it replaces', () => {
      const { result } = renderHook(() => useToast());
      act(() => {
        toast({
          id: 'sync',
          title: 'Sync Failed',
          description: 'The server did not respond',
          variant: 'danger',
          duration: Infinity,
        });
      });
      act(() => {
        toast({ id: 'sync', title: 'Synced' });
      });

      const synced = result.current.toasts.find((t) => t.id === 'sync');
      expect(synced).toMatchObject({ title: 'Synced', open: true });
      expect(synced?.description).toBeUndefined();
      expect(synced?.variant).toBeUndefined();
      expect(synced?.duration).toBeUndefined();
    });

    it('counts down in full after replacing a toast that ran out and is still closing', async () => {
      mockExitAnimation();
      render(<ToastRoot />);

      act(() => {
        toast({ id: 'sync', title: 'Sync Failed', duration: SHORT_DURATION_MS });
      });
      await waitFor(() =>
        expect(within(getToastRegion()).getByText('Sync Failed').closest('li')?.dataset.state).toBe(
          'closed'
        )
      );
      act(() => {
        toast({ id: 'sync', title: 'Sync Failed Again', duration: SHORT_DURATION_MS });
      });
      await act(() => sleep(SHORT_DURATION_MS / 2));

      const replacement = within(getToastRegion()).getByText('Sync Failed Again').closest('li');
      expect(replacement?.dataset.state).toBe('open');
    });

    it('keeps the replaced toast where it was among the others', () => {
      const { toasts } = reducer(
        {
          toasts: [
            { id: 'newer', open: true },
            { id: 'saved', open: true, title: 'Saving' },
          ],
        },
        { type: 'ADD_TOAST', toast: { id: 'saved', open: true, title: 'Saved' } }
      );

      expect(toasts.map((t) => [t.id, t.title])).toEqual([
        ['newer', undefined],
        ['saved', 'Saved'],
      ]);
    });

    it('takes the place of a closing toast with that id', () => {
      const { toasts } = reducer(
        { toasts: [{ id: 'saved', open: false, title: 'Saving' }] },
        { type: 'ADD_TOAST', toast: { id: 'saved', open: true, title: 'Saved' } }
      );

      expect(toasts.map((t) => [t.id, t.title, t.open])).toEqual([['saved', 'Saved', true]]);
    });

    it('stays after the closing toast it replaced would have been removed', () => {
      vi.useFakeTimers();
      try {
        const { result } = renderHook(() => useToast());
        act(() => toast({ id: 'uploaded', title: 'Uploading' }).dismiss());
        act(() => {
          toast({ id: 'uploaded', title: 'Uploaded' });
        });
        act(() => vi.advanceTimersByTime(1_000_000));

        const uploaded = result.current.toasts.filter((t) => t.id === 'uploaded');
        expect(uploaded.map((t) => [t.title, t.open])).toEqual([['Uploaded', true]]);
      } finally {
        vi.useRealTimers();
      }
    });
  });

  describe('auto-dismiss', () => {
    it('dismisses a toast once its duration elapses', async () => {
      render(<ToastRoot />);

      showToast('Saved', SHORT_DURATION_MS);
      expect(within(getToastRegion()).getByText('Saved')).toBeTruthy();

      await waitFor(() => expect(within(getToastRegion()).queryByText('Saved')).toBeNull());
    });

    it('keeps a hovered toast open until the pointer leaves', async () => {
      render(<ToastRoot />);

      showToast('Saved', SHORT_DURATION_MS);
      const region = getToastRegion();
      fireEvent.pointerMove(within(region).getByText('Saved'));

      await act(() => sleep(LONGER_THAN_DURATION_MS));
      expect(within(region).getByText('Saved')).toBeTruthy();

      fireEvent.pointerLeave(region);
      await waitFor(() => expect(within(region).queryByText('Saved')).toBeNull());
    });

    it('dismisses the next toast after one is closed while hovered', async () => {
      const user = userEvent.setup();
      render(<ToastRoot />);

      showToast('First', SHORT_DURATION_MS);
      fireEvent.pointerMove(within(getToastRegion()).getByText('First'));
      await user.click(within(getToastRegion()).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(within(getToastRegion()).queryByText('First')).toBeNull());

      showToast('Second', SHORT_DURATION_MS);
      expect(within(getToastRegion()).getByText('Second')).toBeTruthy();

      await waitFor(() => expect(within(getToastRegion()).queryByText('Second')).toBeNull());
    });

    it('pauses the next toast on hover after the last one is closed while hovered', async () => {
      const user = userEvent.setup();
      render(<ToastRoot />);

      showToast('First');
      fireEvent.pointerMove(within(getToastRegion()).getByText('First'));
      await user.click(within(getToastRegion()).getByRole('button', { name: 'Close' }));
      await waitFor(() => expect(within(getToastRegion()).queryByText('First')).toBeNull());

      showToast('Second');
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(false);

      fireEvent.pointerMove(within(getToastRegion()).getByText('Second'));
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(true);
    });
  });

  describe('several toasts at once', () => {
    const getCountdownBars = () =>
      Array.from(getToastRegion().querySelectorAll<HTMLElement>('[class*="toast-countdown"]'));

    it('shows the three newest toasts', () => {
      render(<ToastRoot />);

      showToast('First');
      showToast('Second');
      showToast('Third');
      showToast('Fourth');

      const region = getToastRegion();
      expect(within(region).queryByText('First')).toBeNull();
      expect(within(region).getByText('Second')).toBeTruthy();
      expect(within(region).getByText('Third')).toBeTruthy();
      expect(within(region).getByText('Fourth')).toBeTruthy();
    });

    it('lets a closing toast finish its exit animation', async () => {
      mockExitAnimation();
      render(<ToastRoot />);

      let instance!: ReturnType<typeof toast>;
      act(() => {
        instance = toast({ title: 'Saved', duration: 60_000 });
      });
      act(() => instance.dismiss());
      await act(() => sleep(10));

      const closingToast = within(getToastRegion()).getByText('Saved').closest('li')!;
      expect(closingToast.getAttribute('data-state')).toBe('closed');

      act(() => {
        closingToast.dispatchEvent(
          Object.assign(new Event('animationend', { bubbles: true }), {
            animationName: 'toast-out',
          })
        );
      });
      await waitFor(() => expect(within(getToastRegion()).queryByText('Saved')).toBeNull());
    });

    it('keeps a toast still showing when a newer one is closing', () => {
      render(<ToastRoot />);

      showToast('Oldest', 60_000);
      showToast('Middle', 60_000);
      let newest!: ReturnType<typeof toast>;
      act(() => {
        newest = toast({ title: 'Newest', duration: 60_000 });
      });
      act(() => {
        newest.dismiss();
        toast({ title: 'Fourth', duration: 60_000 });
      });

      const region = getToastRegion();
      expect(within(region).getByText('Oldest')).toBeTruthy();
      expect(within(region).getByText('Middle')).toBeTruthy();
      expect(within(region).getByText('Fourth')).toBeTruthy();
    });

    it('closes the oldest toast when a fourth arrives, rather than dropping it', () => {
      render(<ToastRoot />);

      showToast('First');
      showToast('Second');
      showToast('Third');
      showToast('Fourth');

      const { result, unmount } = renderHook(() => useToast());
      expect(result.current.toasts.filter((t) => t.open).map((t) => t.title)).toEqual([
        'Fourth',
        'Third',
        'Second',
      ]);
      unmount();
    });

    it('starts a toast paused when it arrives while focus is on the other', () => {
      render(<ToastRoot />);

      showToast('First');
      act(() => within(getToastRegion()).getByRole('button', { name: 'Close' }).focus());
      showToast('Second');

      expect(getCountdownBars().map((bar) => bar.hasAttribute('data-paused'))).toEqual([
        true,
        true,
      ]);

      act(() => (document.activeElement as HTMLElement).blur());
      expect(getCountdownBars().map((bar) => bar.hasAttribute('data-paused'))).toEqual([
        false,
        false,
      ]);
    });

    it('ignores the hover a tap leaves behind when a toast arrives', () => {
      const matches = Element.prototype.matches;
      vi.spyOn(Element.prototype, 'matches').mockImplementation(function (
        this: Element,
        selector: string
      ) {
        if (selector === ':hover') return this.getAttribute('role') === 'region';
        return matches.call(this, selector);
      });
      const pointer = (type: string, pointerType: string) =>
        act(() => {
          document.dispatchEvent(
            Object.assign(new Event(type, { bubbles: true }), { pointerType })
          );
        });
      render(<ToastRoot />);

      pointer('pointerdown', 'touch');
      showToast('First');
      showToast('Second');
      pointer('pointermove', 'mouse');
      showToast('Third');

      expect(getCountdownBars().map((bar) => bar.hasAttribute('data-paused'))).toEqual([
        false,
        false,
        true,
      ]);
    });

    it('keeps at most three closed toasts in the list', () => {
      const closedToasts = Array.from({ length: 5 }, (_, index) => ({
        id: `closed-${index}`,
        open: false,
      }));

      const { toasts } = reducer(
        { toasts: closedToasts },
        { type: 'ADD_TOAST', toast: { id: 'new', open: true } }
      );

      expect(toasts.map((t) => t.id)).toEqual(['new', 'closed-0', 'closed-1', 'closed-2']);
    });

    it('moves focus to the region and keeps the other paused when one is closed by keyboard', async () => {
      const user = userEvent.setup();
      render(<ToastRoot />);

      showToast('First');
      showToast('Second');
      const region = getToastRegion();
      const secondToast = within(region).getByText('Second').closest('li')!;
      act(() => within(secondToast).getByRole('button', { name: 'Close' }).focus());
      await user.keyboard('{Enter}');
      await waitFor(() => expect(within(region).queryByText('Second')).toBeNull());

      expect(region.contains(document.activeElement)).toBe(true);
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(true);
    });

    it('keeps focus where it was when Close is clicked, and still calls its onMouseDown', async () => {
      const user = userEvent.setup();
      const onMouseDown = vi.fn();
      render(
        <ToastProvider>
          <ToastContainer>
            Saved
            <ToastClose onMouseDown={onMouseDown} />
          </ToastContainer>
          <ToastViewport />
        </ToastProvider>
      );

      await user.click(within(getToastRegion()).getByRole('button', { name: 'Close' }));

      expect(onMouseDown).toHaveBeenCalledTimes(1);
      expect(document.activeElement).toBe(document.body);
    });

    it('keeps the first toast’s countdown running when a second arrives', async () => {
      render(<ToastRoot />);

      const durationMs = 400;
      showToast('First', durationMs);
      const firstBar = getCountdownBar();
      await act(() => sleep(durationMs / 2));

      showToast('Second', 60_000);
      expect(getCountdownBars()).toContain(firstBar);

      const region = getToastRegion();
      await act(() => sleep(durationMs * 0.75));
      expect(within(region).queryByText('First')).toBeNull();
      expect(within(region).getByText('Second')).toBeTruthy();
    });

    it('pauses both while either is hovered', () => {
      render(<ToastRoot />);

      showToast('First');
      showToast('Second');
      fireEvent.pointerMove(within(getToastRegion()).getByText('First'));

      expect(getCountdownBars().map((bar) => bar.hasAttribute('data-paused'))).toEqual([
        true,
        true,
      ]);
    });

    it('lets the other toast close on time after one is closed while hovered', async () => {
      const user = userEvent.setup();
      render(<ToastRoot />);

      showToast('First', SHORT_DURATION_MS);
      showToast('Second', 60_000);
      const region = getToastRegion();
      fireEvent.pointerMove(within(region).getByText('Second'));
      const secondToast = within(region).getByText('Second').closest('li')!;
      await user.click(within(secondToast).getByRole('button', { name: 'Close' }));
      fireEvent.pointerLeave(region);

      await waitFor(() => expect(within(region).queryByText('First')).toBeNull());
    });
  });

  describe('countdown bar', () => {
    it('runs for the toast’s duration', () => {
      render(<ToastRoot />);

      showToast('Saved', 8000);

      expect(getCountdownBar()?.style.getPropertyValue('--toast-duration')).toBe('8000ms');
    });

    it('runs for five seconds when no duration is given', () => {
      render(<ToastRoot />);

      showToast('Saved');

      expect(getCountdownBar()?.style.getPropertyValue('--toast-duration')).toBe('5000ms');
    });

    it('is left out of a toast that never closes on its own', () => {
      render(<ToastRoot />);

      showToast('Saved', Infinity);

      expect(within(getToastRegion()).getByText('Saved')).toBeTruthy();
      expect(getCountdownBar()).toBeNull();
    });

    it('is hidden from screen readers', () => {
      render(<ToastRoot />);

      showToast('Saved');

      expect(getCountdownBar()?.getAttribute('aria-hidden')).toBe('true');
    });

    it('pauses while hovered and resumes when the pointer leaves', () => {
      render(<ToastRoot />);

      showToast('Saved');
      const region = getToastRegion();
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(false);

      fireEvent.pointerMove(within(region).getByText('Saved'));
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(true);

      fireEvent.pointerLeave(region);
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(false);
    });

    it('starts over when the toast’s duration is changed', () => {
      render(<ToastRoot />);

      let instance!: ReturnType<typeof toast>;
      act(() => {
        instance = toast({ title: 'Saved', duration: 8000 });
      });
      const firstBar = getCountdownBar();

      act(() => instance.update({ id: instance.id, duration: 3000 }));

      const nextBar = getCountdownBar();
      expect(nextBar).not.toBe(firstBar);
      expect(nextBar?.style.getPropertyValue('--toast-duration')).toBe('3000ms');
    });

    it('still calls the toast’s own onPause and onResume', () => {
      const onPause = vi.fn();
      const onResume = vi.fn();
      render(<ToastRoot />);

      act(() => {
        toast({ title: 'Saved', onPause, onResume });
      });
      const region = getToastRegion();

      fireEvent.pointerMove(within(region).getByText('Saved'));
      expect(onPause).toHaveBeenCalledTimes(1);

      fireEvent.pointerLeave(region);
      expect(onResume).toHaveBeenCalledTimes(1);
    });

    it('pauses while focus is inside the toast and resumes when it leaves', () => {
      render(<ToastRoot />);

      showToast('Saved');
      const closeButton = within(getToastRegion()).getByRole('button', { name: 'Close' });

      act(() => closeButton.focus());
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(true);

      act(() => closeButton.blur());
      expect(getCountdownBar()?.hasAttribute('data-paused')).toBe(false);
    });
  });

  describe('inside a modal Sheet', () => {
    function ToastBehindSheet({
      isSheetOpen,
      onSheetOpenChange,
    }: {
      isSheetOpen: boolean;
      onSheetOpenChange: (open: boolean) => void;
    }) {
      return (
        <>
          <ToastRoot />
          <Sheet open={isSheetOpen} onOpenChange={onSheetOpenChange}>
            <SheetContainer aria-describedby={undefined}>
              <SheetTitle>Details</SheetTitle>
            </SheetContainer>
          </Sheet>
        </>
      );
    }

    it('closes a toast shown before the sheet opened, leaving the sheet open', async () => {
      const user = userEvent.setup();
      const onSheetOpenChange = vi.fn();
      const { rerender } = render(
        <ToastBehindSheet isSheetOpen={false} onSheetOpenChange={onSheetOpenChange} />
      );

      showToast('Saved');
      rerender(<ToastBehindSheet isSheetOpen onSheetOpenChange={onSheetOpenChange} />);
      await screen.findByRole('dialog');
      expect(document.body.style.pointerEvents).toBe('none');

      await user.click(
        within(getToastRegion()).getByRole('button', { name: 'Close', hidden: true })
      );

      await waitFor(() => expect(within(getToastRegion()).queryByText('Saved')).toBeNull());
      expect(onSheetOpenChange).not.toHaveBeenCalled();
      expect(screen.getByRole('dialog')).toBeTruthy();
    });

    it('closes a toast shown while the sheet is open', async () => {
      const user = userEvent.setup();
      render(<ToastBehindSheet isSheetOpen onSheetOpenChange={vi.fn()} />);
      await screen.findByRole('dialog');

      showToast('Saved');
      await user.click(
        within(getToastRegion()).getByRole('button', { name: 'Close', hidden: true })
      );

      await waitFor(() => expect(within(getToastRegion()).queryByText('Saved')).toBeNull());
    });
  });
});
