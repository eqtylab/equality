import { useRef } from 'react';

type AutoFocusHandlers<E extends Event> = {
  onOpenAutoFocus?: (event: Event) => void;
  onCloseAutoFocus?: (event: Event) => void;
  onInteractOutside?: (event: E) => void;
  isModal?: () => boolean;
};

// Safari and Firefox on macOS don't focus a control on click, so the one a pointer pressed stands in
const POINTER_CONTROLS =
  'a[href], button, input, select, textarea, summary, label, [role="button"], [role="link"], [role="menuitem"], [role="menuitemcheckbox"], [role="menuitemradio"], [role="option"], [role="tab"], [role="switch"], [role="checkbox"], [role="radio"], [role="combobox"], [role="treeitem"], [tabindex]:not([tabindex="-1"])';

let pressedControl: HTMLElement | null = null;

// At load, not on mount, as an overlay rendered only while open mounts after the click
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      const match = event.target instanceof Element ? event.target.closest(POINTER_CONTROLS) : null;
      const control = match instanceof HTMLLabelElement ? match.control : match;
      pressedControl = control instanceof HTMLElement ? control : null;
    },
    true
  );
  // Focus that moves on, by key or by the app, makes whatever has focus the opener again
  document.addEventListener('keydown', () => (pressedControl = null), true);
  document.addEventListener(
    'focusin',
    (event) => {
      if (event.target instanceof Node && !event.target.contains(pressedControl)) {
        pressedControl = null;
      }
    },
    true
  );
}

type ReturnTarget = {
  element: HTMLElement;
  // The menu or popover the previous target sat in; its control stands in only once it has closed
  closedWith: Element | null;
};

// Radix returns focus only to a Dialog's Trigger, so one opened from state would leave it on the body
export const useFocusReturn = <E extends Event>({
  onOpenAutoFocus,
  onCloseAutoFocus,
  onInteractOutside,
  isModal = () => true,
}: AutoFocusHandlers<E>) => {
  const returnTargetsRef = useRef<ReturnTarget[]>([]);
  const interactedOutsideRef = useRef(false);

  return {
    onOpenAutoFocus: (event: Event) => {
      returnTargetsRef.current = focusReturnTargets(openerOf(document.activeElement));
      interactedOutsideRef.current = false;
      onOpenAutoFocus?.(event);
    },
    // Outside a non-modal overlay the page stays live, so focus stays wherever the user took it
    onInteractOutside: (event: E) => {
      onInteractOutside?.(event);
      if (!event.defaultPrevented && !isModal()) interactedOutsideRef.current = true;
    },
    onCloseAutoFocus: (event: Event) => {
      onCloseAutoFocus?.(event);
      if (event.defaultPrevented || interactedOutsideRef.current) return;
      for (const { element, closedWith } of returnTargetsRef.current) {
        // An opener gone from a list or tab that stays open leaves focus to Radix, not a far control
        if (closedWith?.isConnected) return;
        if (!element.isConnected) continue;
        element.focus();
        // A disabled element refuses focus, so the next one, or Radix's own return, takes over
        if (document.activeElement === element) {
          event.preventDefault();
          return;
        }
      }
    },
  };
};

// The pressed control only if it can take focus: a composite's child behind aria-activedescendant
// can't, and the composite itself is the opener
const openerOf = (active: Element | null) => {
  if (!pressedControl?.isConnected) pressedControl = null;
  const pressed = pressedControl;
  const focusable = pressed && (pressed.tabIndex >= 0 || pressed.hasAttribute('tabindex'));
  return focusable &&
    (!active || active === document.body || (active !== pressed && active.contains(pressed)))
    ? pressed
    : active;
};

// The opener, then the control of each menu or popover it sat in. Without the visited check a menu
// labelled by its own contents loops forever
const focusReturnTargets = (active: Element | null): ReturnTarget[] => {
  const targets: ReturnTarget[] = [];
  const visited = new Set<Element>();
  let target: ReturnTarget | null =
    active instanceof HTMLElement && active !== document.body
      ? { element: active, closedWith: null }
      : null;
  while (target && !visited.has(target.element)) {
    visited.add(target.element);
    targets.push(target);
    target = controlOf(target.element);
  }
  return targets;
};

// A menu names its trigger only by aria-labelledby, as the trigger drops aria-controls once it closes
const controlOf = (element: Element): ReturnTarget | null => {
  const menu = element.closest('[role="menu"][aria-labelledby]');
  if (menu) {
    const label = document.getElementById(menu.getAttribute('aria-labelledby') ?? '');
    return label instanceof HTMLElement && !menu.contains(label)
      ? { element: label, closedWith: menu }
      : null;
  }
  const popupTriggers = [...document.querySelectorAll('[aria-haspopup][aria-controls]')];
  for (
    let owner = element.closest('[id]');
    owner;
    owner = owner.parentElement?.closest('[id]') ?? null
  ) {
    const { id } = owner;
    const trigger = popupTriggers.find(
      (candidate) =>
        !owner.contains(candidate) &&
        (candidate.getAttribute('aria-controls') ?? '').split(/\s+/).includes(id)
    );
    if (trigger instanceof HTMLElement) return { element: trigger, closedWith: owner };
  }
  return null;
};
