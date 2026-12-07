import { useRef } from 'react';

type AutoFocusHandlers<E extends Event> = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onInteractOutside?: (event: E) => void;
};

// Radix returns focus only to a Dialog's Trigger, so one opened from state would leave it on the body
export const useFocusReturn = <E extends Event>({
  onOpenAutoFocus,
  onCloseAutoFocus,
  onInteractOutside,
}: AutoFocusHandlers<E>) => {
  const returnTargetsRef = useRef<HTMLElement[]>([]);
  const interactedOutsideRef = useRef(false);

  return {
    onOpenAutoFocus: (event: Event) => {
      returnTargetsRef.current = focusReturnTargets(document.activeElement);
      interactedOutsideRef.current = false;
      onOpenAutoFocus?.(event);
    },
    // Outside a non-modal overlay the page stays live, so focus stays wherever the user took it
    onInteractOutside: (event: E) => {
      onInteractOutside?.(event);
      if (!event.defaultPrevented && document.body.style.pointerEvents !== 'none') {
        interactedOutsideRef.current = true;
      }
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented || interactedOutsideRef.current) return;
      const target = returnTargetsRef.current.find((element) => element.isConnected);
      if (!target) return;
      target.focus();
      // A disabled opener refuses focus, which Radix's own return then handles
      if (document.activeElement === target) event.preventDefault();
    },
  };
};

// The opener, then the control of each overlay it sat in, to stand in once the one before it has
// closed. Without the visited check a menu labelled by its own contents loops forever
const focusReturnTargets = (active: Element | null): HTMLElement[] => {
  const targets: HTMLElement[] = [];
  const visited = new Set<Element>();
  let target = active;
  while (target instanceof HTMLElement && target !== document.body && !visited.has(target)) {
    visited.add(target);
    targets.push(target);
    target = controlOf(target);
  }
  return targets;
};

// A menu names its trigger only by aria-labelledby, as the trigger drops aria-controls once it closes
const controlOf = (element: Element): Element | null => {
  const menu = element.closest('[role="menu"][aria-labelledby]');
  if (menu) {
    const label = document.getElementById(menu.getAttribute('aria-labelledby') ?? '');
    return label && !menu.contains(label) ? label : null;
  }
  const controls = [...document.querySelectorAll('[aria-controls]')];
  for (
    let owner = element.closest('[id]');
    owner;
    owner = owner.parentElement?.closest('[id]') ?? null
  ) {
    const { id } = owner;
    const control = controls.find(
      (candidate) =>
        !owner.contains(candidate) &&
        (candidate.getAttribute('aria-controls') ?? '').split(/\s+/).includes(id)
    );
    if (control) return control;
  }
  return null;
};
