import { useEffect, useState } from 'react';

import type { ToastActionElement, ToastProps } from '../components/toast/toast-components';

const TOAST_LIMIT = 3;
const TOAST_REMOVE_DELAY = 1000000;

export type ToasterToast = ToastProps & {
  id: string;
  title?: React.ReactNode;
  description?: React.ReactNode;
  action?: ToastActionElement;
  icon?: string | React.ReactElement;
  /** How many times `update` has changed this toast; each change restarts its countdown */
  updateCount?: number;
};

// eslint-disable-next-line @typescript-eslint/no-unused-vars
const actionTypes = {
  ADD_TOAST: 'ADD_TOAST',
  UPDATE_TOAST: 'UPDATE_TOAST',
  DISMISS_TOAST: 'DISMISS_TOAST',
  REMOVE_TOAST: 'REMOVE_TOAST',
} as const;

let count = 0;

function genId() {
  count = (count + 1) % Number.MAX_SAFE_INTEGER;
  return count.toString();
}

type ActionType = typeof actionTypes;

type Action =
  | {
      type: ActionType['ADD_TOAST'];
      toast: ToasterToast;
    }
  | {
      type: ActionType['UPDATE_TOAST'];
      toast: Partial<ToasterToast>;
    }
  | {
      type: ActionType['DISMISS_TOAST'];
      toastId?: ToasterToast['id'];
    }
  | {
      type: ActionType['REMOVE_TOAST'];
      toastId?: ToasterToast['id'];
    };

interface State {
  toasts: ToasterToast[];
}

const toastTimeouts = new Map<string, ReturnType<typeof setTimeout>>();

const addToRemoveQueue = (toastId: string) => {
  if (toastTimeouts.has(toastId)) {
    return;
  }

  const timeout = setTimeout(() => {
    toastTimeouts.delete(toastId);
    dispatch({
      type: 'REMOVE_TOAST',
      toastId: toastId,
    });
  }, TOAST_REMOVE_DELAY);

  toastTimeouts.set(toastId, timeout);
};

const cancelRemoval = (toastId: string) => {
  clearTimeout(toastTimeouts.get(toastId));
  toastTimeouts.delete(toastId);
};

export const reducer = (state: State, action: Action): State => {
  switch (action.type) {
    case 'ADD_TOAST': {
      const replaced = state.toasts.find((t) => t.id === action.toast.id);
      // The replaced toast's element is reused, so without a new updateCount the new toast keeps
      // the countdown the old one spent, and closes at once if that one had run out
      const added = replaced
        ? { ...action.toast, updateCount: (replaced.updateCount ?? 0) + 1 }
        : action.toast;

      if (replaced?.open) {
        return {
          ...state,
          toasts: state.toasts.map((t) => (t.id === added.id ? added : t)),
        };
      }

      // A closing toast with this id is replaced, so its pending removal would remove the new one
      cancelRemoval(added.id);
      let openCount = 0;
      let closedCount = 0;

      return {
        ...state,
        toasts: [added, ...state.toasts.filter((t) => t.id !== added.id)]
          .map((t) => {
            if (!t.open) return t;
            openCount += 1;
            if (openCount <= TOAST_LIMIT) return t;
            addToRemoveQueue(t.id);
            return { ...t, open: false };
          })
          .filter((t) => {
            if (t.open) return true;
            closedCount += 1;
            return closedCount <= TOAST_LIMIT;
          }),
      };
    }

    case 'UPDATE_TOAST':
      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === action.toast.id
            ? { ...t, ...action.toast, updateCount: (t.updateCount ?? 0) + 1 }
            : t
        ),
      };

    case 'DISMISS_TOAST': {
      const { toastId } = action;

      // ! Side effects ! - This could be extracted into a dismissToast() action,
      // but I'll keep it here for simplicity
      if (toastId) {
        addToRemoveQueue(toastId);
      } else {
        state.toasts.forEach((toast) => {
          addToRemoveQueue(toast.id);
        });
      }

      return {
        ...state,
        toasts: state.toasts.map((t) =>
          t.id === toastId || toastId === undefined
            ? {
                ...t,
                open: false,
              }
            : t
        ),
      };
    }
    case 'REMOVE_TOAST':
      if (action.toastId === undefined) {
        return {
          ...state,
          toasts: [],
        };
      }
      return {
        ...state,
        toasts: state.toasts.filter((t) => t.id !== action.toastId),
      };
  }
};

const listeners: Array<(state: State) => void> = [];

let memoryState: State = { toasts: [] };

function dispatch(action: Action) {
  memoryState = reducer(memoryState, action);
  listeners.forEach((listener) => {
    listener(memoryState);
  });
}

type Toast = Omit<ToasterToast, 'id'> & {
  /** Replaces the toast with this id rather than adding another */
  id?: string;
};

function toast({ id: givenId, ...props }: Toast) {
  const id = givenId ?? genId();

  const update = (props: ToasterToast) =>
    dispatch({
      type: 'UPDATE_TOAST',
      toast: { ...props, id },
    });
  const dismiss = () => dispatch({ type: 'DISMISS_TOAST', toastId: id });

  dispatch({
    type: 'ADD_TOAST',
    toast: {
      ...props,
      id,
      open: true,
      onOpenChange: (open) => {
        if (!open) dismiss();
      },
    },
  });

  return {
    id: id,
    dismiss,
    update,
  };
}

function removeToast(toastId: string) {
  dispatch({ type: 'REMOVE_TOAST', toastId });
}

function useToast() {
  const [state, setState] = useState<State>(memoryState);

  useEffect(() => {
    listeners.push(setState);
    return () => {
      const index = listeners.indexOf(setState);
      if (index > -1) {
        listeners.splice(index, 1);
      }
    };
  }, []);

  return {
    ...state,
    toast,
    dismiss: (toastId?: string) => dispatch({ type: 'DISMISS_TOAST', toastId }),
  };
}

export { removeToast, toast, useToast };
