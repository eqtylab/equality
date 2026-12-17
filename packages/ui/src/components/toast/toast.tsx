import { useCallback, useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/icon/icon';
import {
  ToastClose,
  ToastContainer,
  ToastDescription,
  ToastProvider,
  ToastTitle,
  ToastViewport,
} from '@/components/toast/toast-components';
import styles from '@/components/toast/toast.module.css';
import { removeToast, ToasterToast, useToast } from '@/hooks/use-toast';

interface ToastProps {
  toast: ToasterToast;
}

const Toast = ({ toast }: ToastProps) => {
  const { title, description, action, icon, variant, updateCount, ...props } = toast;
  const { id, open } = toast;
  const isElementMountedRef = useRef(false);

  // ToastRoot resets Radix only once the list is empty; a closed toast left in it blocks the reset.
  // Radix detaches and reattaches this ref on every render, so removing on the detach alone would
  // cut every exit animation: only a ref still detached once the commit is done means it's gone.
  const removeOnceGone = useCallback(
    (element: HTMLLIElement | null) => {
      isElementMountedRef.current = element !== null;
      if (element || open) return;
      queueMicrotask(() => {
        if (!isElementMountedRef.current) removeToast(id);
      });
    },
    [id, open]
  );

  useEffect(() => {
    if (!open && !isElementMountedRef.current) removeToast(id);
  }, [id, open]);

  // Default icons based on variant
  const getDefaultIcon = () => {
    switch (variant) {
      case 'success':
        return 'Check';
      case 'warning':
        return 'AlertOctagon';
      case 'danger':
        return 'AlertTriangle';
      default:
        return 'Info';
    }
  };

  const displayIcon = icon !== undefined ? icon : getDefaultIcon();

  return (
    <ToastContainer {...props} ref={removeOnceGone} variant={variant} countdownKey={updateCount}>
      <div className={styles['toast-copy']}>
        {title && (
          <div className={styles['toast-title-container']}>
            {displayIcon && <Icon icon={displayIcon} size="sm" background="transparent" />}
            <ToastTitle>{title}</ToastTitle>
          </div>
        )}
        {description && <ToastDescription>{description}</ToastDescription>}
      </div>
      {action && <div className={styles['toast-action']}>{action}</div>}
      <ToastClose />
    </ToastContainer>
  );
};

const Toaster = () => {
  const { toasts } = useToast();

  return toasts.map(function (toast) {
    return <Toast key={toast.id} toast={toast} />;
  });
};

const ToastRoot = () => {
  const { toasts } = useToast();
  const hasToasts = toasts.length > 0;
  const [hadToasts, setHadToasts] = useState(hasToasts);
  const [providerKey, setProviderKey] = useState(toasts[0]?.id);

  if (hasToasts !== hadToasts) {
    setHadToasts(hasToasts);
    if (hasToasts) setProviderKey(toasts[0]?.id);
  }

  return (
    // Radix's shared pause flag sticks on if the last toast closes while hovered, so later toasts
    // ignore hover. Remount only when no toast is mounted, or a toast's countdown or exit is cut.
    <ToastProvider key={providerKey}>
      <Toaster />
      <ToastViewport />
    </ToastProvider>
  );
};

export { Toast, Toaster, ToastRoot };
