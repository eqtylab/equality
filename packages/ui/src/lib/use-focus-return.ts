import { useRef } from 'react';

type AutoFocusHandlers = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
};

// Radix returns focus only to a Dialog's Trigger, so one opened from state would leave it on the body
export const useFocusReturn = ({ onOpenAutoFocus, onCloseAutoFocus }: AutoFocusHandlers) => {
  const openerRef = useRef<HTMLElement | null>(null);

  return {
    onOpenAutoFocus: (event: Event) => {
      openerRef.current = focusReturnTarget(document.activeElement);
      onOpenAutoFocus?.(event);
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      const opener = openerRef.current;
      if (event.defaultPrevented || !opener?.isConnected) return;
      event.preventDefault();
      opener.focus();
    },
  };
};

// A menu item unmounts with its menu, so focus goes back to the trigger of the outermost menu
const focusReturnTarget = (active: Element | null): HTMLElement | null => {
  let target = active;
  let menu = target?.closest('[role="menu"][aria-labelledby]');
  while (menu) {
    target = document.getElementById(menu.getAttribute('aria-labelledby') ?? '');
    menu = target?.closest('[role="menu"][aria-labelledby]');
  }
  return target instanceof HTMLElement && target !== document.body ? target : null;
};
