import * as React from 'react';
import * as ToastPrimitives from '@radix-ui/react-toast';
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';

import { buttonVariants } from '@/components/button/button';
import styles from '@/components/toast/toast-components.module.css';
import { cn } from '@/lib/utils';

const XIcon = X as React.ComponentType<{ className?: string }>;

const TOAST_DURATION = 5000;

const ToastDurationContext = React.createContext(TOAST_DURATION);

let lastPointerType = 'mouse';
const trackPointerType = (event: PointerEvent) => {
  lastPointerType = event.pointerType;
};

// :hover sticks after a tap, and no pointerleave follows to end a pause it started
const isRegionInUse = (region: HTMLElement) =>
  (lastPointerType !== 'touch' && region.matches(':hover')) ||
  region.contains(document.activeElement);

const ToastProvider = ({
  duration = TOAST_DURATION,
  ...props
}: React.ComponentProps<typeof ToastPrimitives.Provider>) => {
  React.useEffect(() => {
    document.addEventListener('pointerdown', trackPointerType, true);
    document.addEventListener('pointermove', trackPointerType, true);
    return () => {
      document.removeEventListener('pointerdown', trackPointerType, true);
      document.removeEventListener('pointermove', trackPointerType, true);
    };
  }, []);

  return (
    <ToastDurationContext.Provider value={duration}>
      <ToastPrimitives.Provider duration={duration} {...props} />
    </ToastDurationContext.Provider>
  );
};

const ToastViewport = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Viewport>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Viewport>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Viewport
    ref={ref}
    className={cn(styles['toast-viewport'], className)}
    {...props}
  />
));
ToastViewport.displayName = ToastPrimitives.Viewport.displayName;

const toastVariants = cva(styles['toast'], {
  variants: {
    variant: {
      default: styles['toast--default'],
      danger: styles['toast--danger'],
      warning: styles['toast--warning'],
      success: styles['toast--success'],
    },
  },
  defaultVariants: {
    variant: 'default',
  },
});

interface ToastContainerProps
  extends
    React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root>,
    VariantProps<typeof toastVariants> {
  /** Restarts the countdown, and its bar, whenever this value changes */
  countdownKey?: React.Key;
}

const ToastContainer = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>,
  ToastContainerProps
>(
  (
    {
      className,
      variant,
      style,
      duration,
      open,
      defaultOpen = true,
      onOpenChange,
      onPause,
      onResume,
      countdownKey,
      children,
      ...props
    },
    ref
  ) => {
    const providerDuration = React.useContext(ToastDurationContext);
    // 0 falls back to the provider's duration, as it did when Radix ran the timer
    const countdownDuration = duration || providerDuration;
    const hasCountdown = countdownDuration !== Infinity;

    const [uncontrolledOpen, setUncontrolledOpen] = React.useState(defaultOpen);
    const isOpen = open ?? uncontrolledOpen;
    const handleOpenChange = (nextOpen: boolean) => {
      if (open === undefined) setUncontrolledOpen(nextOpen);
      onOpenChange?.(nextOpen);
    };
    const closeRef = React.useRef(() => handleOpenChange(false));
    React.useEffect(() => {
      closeRef.current = () => handleOpenChange(false);
    });

    const [isPausedByRadix, setIsPausedByRadix] = React.useState(false);
    // Radix pauses only the toasts showing when the pointer or focus arrives, so a toast that
    // appears while the region is in use would run out under the pointer
    const [isPausedOnArrival, setIsPausedOnArrival] = React.useState(false);
    const regionRef = React.useRef<HTMLElement | null>(null);
    const pauseIfRegionInUse = React.useCallback((countdownBar: HTMLDivElement | null) => {
      const region = countdownBar?.closest<HTMLElement>('[role="region"]');
      if (!region) return;
      regionRef.current = region;
      if (isRegionInUse(region)) setIsPausedOnArrival(true);
    }, []);

    React.useEffect(() => {
      const region = regionRef.current;
      if (!isPausedOnArrival || !region) return;
      const resumeOnceLeft = () => {
        if (!isRegionInUse(region)) setIsPausedOnArrival(false);
      };
      region.addEventListener('pointerleave', resumeOnceLeft);
      region.addEventListener('focusout', resumeOnceLeft);
      return () => {
        region.removeEventListener('pointerleave', resumeOnceLeft);
        region.removeEventListener('focusout', resumeOnceLeft);
      };
    }, [isPausedOnArrival]);

    // A blur pauses only a toast already showing; one shown in a background tab would run out unseen
    // Not hasFocus(), which is false in a visible iframe and would hold toasts there open forever
    const [isWaitingUntilVisible, setIsWaitingUntilVisible] = React.useState(
      () => typeof document !== 'undefined' && document.visibilityState === 'hidden'
    );
    const isPaused = isPausedByRadix || isPausedOnArrival || isWaitingUntilVisible;

    React.useEffect(() => {
      if (!isWaitingUntilVisible) return;
      const handleVisibilityChange = () => {
        if (document.visibilityState === 'visible') setIsWaitingUntilVisible(false);
      };
      document.addEventListener('visibilitychange', handleVisibilityChange);
      return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    }, [isWaitingUntilVisible]);

    const remainingRef = React.useRef(countdownDuration);

    // Must stay above the countdown effect: its cleanup spends the elapsed time, which this overwrites
    React.useEffect(() => {
      remainingRef.current = countdownDuration;
    }, [countdownDuration, countdownKey]);

    React.useEffect(() => {
      if (!isOpen || isPaused || !hasCountdown) return;
      const startedAt = Date.now();
      const timeout = window.setTimeout(() => closeRef.current(), remainingRef.current);
      return () => {
        window.clearTimeout(timeout);
        remainingRef.current -= Date.now() - startedAt;
      };
    }, [isOpen, isPaused, hasCountdown, countdownDuration, countdownKey]);

    return (
      <ToastPrimitives.Root
        ref={ref}
        className={cn(toastVariants({ variant }), className)}
        // Radix disables toasts mounted before a modal Dialog or Sheet opened
        style={{ pointerEvents: 'auto', ...style }}
        // Radix's timer keeps the remaining time of the first duration it sees, so it can't restart
        duration={Infinity}
        open={isOpen}
        onOpenChange={handleOpenChange}
        onPause={() => {
          setIsPausedByRadix(true);
          onPause?.();
        }}
        onResume={() => {
          setIsPausedByRadix(false);
          setIsPausedOnArrival(false);
          onResume?.();
        }}
        {...props}
      >
        {hasCountdown && (
          <div
            // A CSS animation only rescales when its duration changes, so it remounts with the timer
            key={`${countdownDuration}:${countdownKey ?? ''}`}
            ref={pauseIfRegionInUse}
            aria-hidden
            data-paused={isPaused || undefined}
            className={styles['toast-countdown']}
            style={{ '--toast-duration': `${countdownDuration}ms` } as React.CSSProperties}
          />
        )}
        {children}
      </ToastPrimitives.Root>
    );
  }
);
ToastContainer.displayName = ToastPrimitives.Root.displayName;

// Without it, a toast closed with the mouse leaves focus on the viewport, and every other toast
// stays paused until focus moves elsewhere
const keepFocusOnMouseDown =
  (onMouseDown?: React.MouseEventHandler<HTMLButtonElement>) =>
  (event: React.MouseEvent<HTMLButtonElement>) => {
    onMouseDown?.(event);
    event.preventDefault();
  };

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, onMouseDown, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
    onMouseDown={keepFocusOnMouseDown(onMouseDown)}
    className={cn(
      buttonVariants({ variant: 'secondary', size: 'sm' }),
      styles['toast-action'],
      className
    )}
    {...props}
  />
));
ToastAction.displayName = ToastPrimitives.Action.displayName;

const ToastClose = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Close>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Close>
>(({ className, onMouseDown, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    aria-label="Close"
    onMouseDown={keepFocusOnMouseDown(onMouseDown)}
    className={cn(styles['toast-close'], className)}
    {...props}
  >
    <XIcon className={styles['toast-close-icon']} />
  </ToastPrimitives.Close>
));
ToastClose.displayName = ToastPrimitives.Close.displayName;

const ToastTitle = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Title>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Title>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Title ref={ref} className={cn(styles['toast-title'], className)} {...props} />
));
ToastTitle.displayName = ToastPrimitives.Title.displayName;

const ToastDescription = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Description>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Description>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Description
    ref={ref}
    className={cn(styles['toast-description'], className)}
    {...props}
  />
));
ToastDescription.displayName = ToastPrimitives.Description.displayName;

type ToastProps = React.ComponentPropsWithoutRef<typeof ToastContainer>;

type ToastActionElement = React.ReactElement<typeof ToastAction>;

export {
  ToastAction,
  ToastClose,
  ToastContainer,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
  type ToastActionElement,
  type ToastProps,
};
