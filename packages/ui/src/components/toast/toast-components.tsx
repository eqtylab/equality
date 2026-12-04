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

const ToastProvider = ({
  duration = TOAST_DURATION,
  ...props
}: React.ComponentProps<typeof ToastPrimitives.Provider>) => (
  <ToastDurationContext.Provider value={duration}>
    <ToastPrimitives.Provider duration={duration} {...props} />
  </ToastDurationContext.Provider>
);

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

const ToastContainer = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Root>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Root> & VariantProps<typeof toastVariants>
>(({ className, variant, style, duration, onPause, onResume, children, ...props }, ref) => {
  const providerDuration = React.useContext(ToastDurationContext);
  // Radix pauses only on blurs it sees, so a toast shown in a background tab would run out unseen
  const [isWaitingForFocus, setIsWaitingForFocus] = React.useState(
    () => typeof document !== 'undefined' && !document.hasFocus()
  );
  // Radix falls back to the provider's duration for 0 as well as undefined; the bar must match
  const timerDuration = isWaitingForFocus ? Infinity : duration || providerDuration;
  const [isPaused, setIsPaused] = React.useState(false);

  React.useEffect(() => {
    if (!isWaitingForFocus) return;
    const handleFocus = () => setIsWaitingForFocus(false);
    window.addEventListener('focus', handleFocus);
    return () => window.removeEventListener('focus', handleFocus);
  }, [isWaitingForFocus]);

  return (
    <ToastPrimitives.Root
      ref={ref}
      className={cn(toastVariants({ variant }), className)}
      // Radix disables toasts mounted before a modal Dialog or Sheet opened
      style={{ pointerEvents: 'auto', ...style }}
      duration={timerDuration}
      onPause={() => {
        setIsPaused(true);
        onPause?.();
      }}
      onResume={() => {
        setIsPaused(false);
        onResume?.();
      }}
      {...props}
    >
      {timerDuration !== Infinity && (
        <div
          // Radix restarts its timer on a new duration, but a CSS animation only rescales
          key={timerDuration}
          aria-hidden
          data-paused={isPaused || undefined}
          className={styles['toast-countdown']}
          style={{ '--toast-duration': `${timerDuration}ms` } as React.CSSProperties}
        />
      )}
      {children}
    </ToastPrimitives.Root>
  );
});
ToastContainer.displayName = ToastPrimitives.Root.displayName;

const ToastAction = React.forwardRef<
  React.ElementRef<typeof ToastPrimitives.Action>,
  React.ComponentPropsWithoutRef<typeof ToastPrimitives.Action>
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Action
    ref={ref}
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
>(({ className, ...props }, ref) => (
  <ToastPrimitives.Close
    ref={ref}
    aria-label="Close"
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
