import { useState } from 'react';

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
import { ToasterToast, useToast } from '@/hooks/use-toast';

interface ToastProps {
  toast: ToasterToast;
}

const Toast = ({ toast }: ToastProps) => {
  const { title, description, action, icon, variant, updateCount, ...props } = toast;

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
    <ToastContainer {...props} variant={variant} countdownKey={updateCount}>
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
  const isShowingToasts = toasts.some((toast) => toast.open);
  const [wasShowingToasts, setWasShowingToasts] = useState(isShowingToasts);
  const [providerKey, setProviderKey] = useState(toasts[0]?.id);

  if (isShowingToasts !== wasShowingToasts) {
    setWasShowingToasts(isShowingToasts);
    if (isShowingToasts) setProviderKey(toasts[0]?.id);
  }

  return (
    // Radix's shared pause flag sticks on if the last toast closes while hovered, so later toasts
    // ignore hover. Remount only when nothing shows, or a showing toast's countdown starts over.
    <ToastProvider key={providerKey}>
      <Toaster />
      <ToastViewport />
    </ToastProvider>
  );
};

export { Toast, Toaster, ToastRoot };
