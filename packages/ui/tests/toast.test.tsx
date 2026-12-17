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
import { ToastContainer, ToastProvider, ToastViewport } from '@/components/toast/toast-components';
import { toast, useToast } from '@/hooks/use-toast';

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

  describe('two toasts at once', () => {
    const getCountdownBars = () =>
      Array.from(getToastRegion().querySelectorAll<HTMLElement>('[class*="toast-countdown"]'));

    it('shows the two newest toasts', () => {
      render(<ToastRoot />);

      showToast('First');
      showToast('Second');
      showToast('Third');

      const region = getToastRegion();
      expect(within(region).queryByText('First')).toBeNull();
      expect(within(region).getByText('Second')).toBeTruthy();
      expect(within(region).getByText('Third')).toBeTruthy();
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
