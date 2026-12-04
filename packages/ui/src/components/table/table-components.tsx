import * as React from 'react';
import { Slot } from '@radix-ui/react-slot';
import { VariantProps } from 'class-variance-authority';

import styles from '@/components/table/table-components.module.css';
import { ELEVATION, generateElevationVariants } from '@/lib/elevations';
import { useIsomorphicLayoutEffect } from '@/lib/use-isomorphic-layout-effect';
import { cn } from '@/lib/utils';

const tableElevationVariants = generateElevationVariants(styles, 'table', ELEVATION.RAISED);

const TableContainer = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement> &
    VariantProps<typeof tableElevationVariants> & {
      border?: boolean;
      columns?: string;
      /** Row height: `regular` for most tables, `comfortable` for tables people scan slowly or touch */
      density?: 'regular' | 'comfortable';
    }
>(
  (
    {
      className,
      style,
      elevation = ELEVATION.RAISED,
      border,
      columns,
      density = 'regular',
      ...props
    },
    ref
  ) => (
    <div
      className={cn(
        styles['table'],
        tableElevationVariants({ elevation }),
        border && styles['table-border'],
        density === 'comfortable' && styles['table--comfortable'],
        className
      )}
      style={columns ? ({ ...style, '--table-columns': columns } as React.CSSProperties) : style}
    >
      <table ref={ref} className={styles['table-inner']} {...props} />
    </div>
  )
);
TableContainer.displayName = 'Table';

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement> & {
    sticky?: false | 'container' | 'page';
  }
>(({ className, sticky = false, ...props }, ref) => (
  <thead
    ref={ref}
    className={cn(
      styles['table-header'],
      sticky === 'container' && styles['table-header--sticky-container'],
      sticky === 'page' && styles['table-header--sticky-page'],
      className
    )}
    {...props}
  />
));
TableHeader.displayName = 'TableHeader';

type RowFocusContextValue = {
  activeRow: HTMLTableRowElement | null;
  setActiveRow: (row: HTMLTableRowElement) => void;
  rowsChanged: () => void;
};

const RowFocusContext = React.createContext<RowFocusContextValue | null>(null);

const FOCUSABLE_ROW = 'tr[data-table-row-focusable]';

const focusableRows = (body: HTMLTableSectionElement) =>
  Array.from(body.querySelectorAll<HTMLTableRowElement>(FOCUSABLE_ROW)).filter(
    (row) => row.parentElement === body
  );

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => {
  const bodyRef = React.useRef<HTMLTableSectionElement | null>(null);
  const [activeRow, setActiveRow] = React.useState<HTMLTableRowElement | null>(null);
  const [, rowsChanged] = React.useReducer((count: number) => count + 1, 0);

  const setRefs = React.useCallback(
    (node: HTMLTableSectionElement | null) => {
      bodyRef.current = node;
      if (typeof ref === 'function') ref(node);
      else if (ref) ref.current = node;
    },
    [ref]
  );

  // Without a row holding tabIndex 0, Tab skips the table entirely
  useIsomorphicLayoutEffect(() => {
    const body = bodyRef.current;
    if (!body) return;
    const rows = focusableRows(body);
    if (activeRow && rows.includes(activeRow)) return;
    const next = rows[0] ?? null;
    if (next !== activeRow) setActiveRow(next);
  });

  const context = React.useMemo(() => ({ activeRow, setActiveRow, rowsChanged }), [activeRow]);

  return (
    <RowFocusContext.Provider value={context}>
      <tbody ref={setRefs} className={cn(styles['table-body'], className)} {...props} />
    </RowFocusContext.Provider>
  );
});
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot ref={ref} className={cn(styles['table-footer'], className)} {...props} />
));
TableFooter.displayName = 'TableFooter';

const ROW_KEYS = ['ArrowDown', 'ArrowUp', 'Home', 'End'];

const ROW_ACTION = '[data-table-row-action]';
const ROW_LINK = '[data-table-row-link]';
const ROW_CONTROLS =
  'a, button, input, select, textarea, label, [role="button"], [role="checkbox"], [role="switch"], [role="menuitem"], [contenteditable=""], [contenteditable="true"]';

const rowTarget = (row: HTMLTableRowElement) =>
  row.querySelector<HTMLElement>(`${ROW_ACTION}, :scope > ${ROW_LINK}`) ?? row;

const selectsText = (row: HTMLTableRowElement) => {
  const selection = window.getSelection();
  return (
    !!selection &&
    !selection.isCollapsed &&
    (row.contains(selection.anchorNode) || row.contains(selection.focusNode))
  );
};

type RowActionContextValue = {
  href?: string;
  interactive: boolean;
  tabIndex?: number;
  registerAction: () => () => void;
};

const RowActionContext = React.createContext<RowActionContextValue | null>(null);

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement> & {
    /** Applies hover and pointer styles to a row with only `onClick` and no `TableRowAction`, and makes it reachable and openable from the keyboard. A row with `href` or a `TableRowAction` doesn't need it. */
    clickable?: boolean;
    /** URL the row opens. With `onClick`, a plain click runs `onClick` instead. A Cmd/Ctrl, Shift or middle click anywhere on the row opens the URL in a new tab or window, even on text raised above the row's link. */
    href?: string;
    /** Accessible name for the row's link when the row has no `TableRowAction`. */
    hrefLabel?: string;
  }
>(
  (
    {
      className,
      clickable,
      href,
      hrefLabel = 'View details',
      children,
      onClick,
      onAuxClick,
      onMouseDown,
      onKeyDown,
      onFocus,
      tabIndex,
      ...props
    },
    ref
  ) => {
    const rowFocus = React.useContext(RowFocusContext);
    const [row, setRow] = React.useState<HTMLTableRowElement | null>(null);
    const [hasAction, setHasAction] = React.useState(false);
    const rowsChanged = rowFocus?.rowsChanged;

    const isInteractive = !!href || !!onClick;
    const isClickable = clickable || !!href || (hasAction && isInteractive);
    const focusTarget =
      hasAction && isInteractive ? 'action' : href ? 'link' : clickable && onClick ? 'row' : null;
    const isFocusable = focusTarget !== null;

    useIsomorphicLayoutEffect(() => {
      if (!isFocusable || !rowsChanged) return;
      rowsChanged();
      return rowsChanged;
    }, [isFocusable, rowsChanged]);

    const setRefs = React.useCallback(
      (node: HTMLTableRowElement | null) => {
        setRow(node);
        if (typeof ref === 'function') ref(node);
        else if (ref) ref.current = node;
      },
      [ref]
    );

    const registerAction = React.useCallback(() => {
      setHasAction(true);
      return () => setHasAction(false);
    }, []);

    const clickTarget = (e: React.MouseEvent<HTMLTableRowElement>) => {
      const target = e.target as HTMLElement;
      // Clicks inside a portal, such as a row's menu, bubble here through React but aren't in the row
      if (!e.currentTarget.contains(target)) return null;
      const control = target.closest<HTMLElement>(ROW_CONTROLS);
      if (
        control &&
        e.currentTarget.contains(control) &&
        !control.matches(`${ROW_ACTION}, ${ROW_LINK}`)
      ) {
        return null;
      }
      return target.closest(`${ROW_ACTION}, ${ROW_LINK}`) ? 'link' : 'row';
    };

    const handleClick = (e: React.MouseEvent<HTMLTableRowElement>) => {
      if (e.defaultPrevented) return;
      const landed = clickTarget(e);
      if (!landed) return;
      if (href) {
        if (e.altKey) return;
        // Only off the link: on it, the browser opens the tab itself, so opening one here makes two
        if (e.metaKey || e.ctrlKey || e.shiftKey) {
          if (landed === 'row') {
            const newWindow = e.shiftKey && !e.metaKey && !e.ctrlKey;
            window.open(href, '_blank', newWindow ? 'noopener,popup' : 'noopener');
          }
          return;
        }
      }
      if (landed === 'row' && selectsText(e.currentTarget)) return;
      if (href) {
        if (!onClick) {
          if (landed === 'row') rowTarget(e.currentTarget).click();
          return;
        }
        e.preventDefault();
      }
      onClick?.(e);
    };

    const handleAuxClick = (e: React.MouseEvent<HTMLTableRowElement>) => {
      onAuxClick?.(e);
      if (!href || e.button !== 1 || e.defaultPrevented) return;
      if (clickTarget(e) === 'row') window.open(href, '_blank', 'noopener');
    };

    // Without it, Chrome on Windows autoscrolls on a middle click of raised text
    const handleMouseDown = (e: React.MouseEvent<HTMLTableRowElement>) => {
      onMouseDown?.(e);
      if (!href || e.button !== 1 || e.defaultPrevented) return;
      if (clickTarget(e) === 'row') e.preventDefault();
    };

    const handleKeyDown = (e: React.KeyboardEvent<HTMLTableRowElement>) => {
      onKeyDown?.(e);
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
      const current = e.currentTarget;
      if (e.target !== rowTarget(current)) return;

      if (e.key === 'Enter') {
        if (e.target !== current) return;
        e.preventDefault();
        current.click();
        return;
      }

      if (!ROW_KEYS.includes(e.key)) return;
      const body = current.parentElement;
      if (!(body instanceof HTMLTableSectionElement)) return;
      const rows = focusableRows(body);
      const index = rows.indexOf(current);
      const next =
        e.key === 'ArrowDown'
          ? rows[index + 1]
          : e.key === 'ArrowUp'
            ? rows[index - 1]
            : e.key === 'Home'
              ? rows[0]
              : rows[rows.length - 1];
      e.preventDefault();
      if (next) rowTarget(next).focus();
    };

    const handleFocus = (e: React.FocusEvent<HTMLTableRowElement>) => {
      onFocus?.(e);
      if (e.currentTarget.contains(e.target)) rowFocus?.setActiveRow(e.currentTarget);
    };

    const rovingTabIndex = !rowFocus || (row && rowFocus.activeRow === row) ? 0 : -1;

    const actionContext = React.useMemo(
      () => ({
        href,
        interactive: isInteractive,
        tabIndex: focusTarget === 'action' ? rovingTabIndex : undefined,
        registerAction,
      }),
      [href, isInteractive, focusTarget, rovingTabIndex, registerAction]
    );

    return (
      <RowActionContext.Provider value={actionContext}>
        <tr
          ref={setRefs}
          className={cn(
            styles['table-row'],
            isClickable && styles['table-row--clickable'],
            (href || (hasAction && isInteractive)) && styles['table-row--linked'],
            className
          )}
          onClick={onClick || href ? handleClick : undefined}
          onAuxClick={href ? handleAuxClick : onAuxClick}
          onMouseDown={href ? handleMouseDown : onMouseDown}
          onKeyDown={isFocusable ? handleKeyDown : onKeyDown}
          onFocus={isFocusable ? handleFocus : onFocus}
          tabIndex={tabIndex ?? (focusTarget === 'row' ? rovingTabIndex : undefined)}
          data-table-row-focusable={isFocusable ? '' : undefined}
          {...props}
        >
          {href && !hasAction && (
            <a
              href={href}
              className={styles['table-row-link']}
              tabIndex={rovingTabIndex}
              data-table-row-link
            >
              <span className={styles['table-row-link-label']}>{hrefLabel}</span>
            </a>
          )}
          {children}
        </tr>
      </RowActionContext.Provider>
    );
  }
);
TableRow.displayName = 'TableRow';

const TableRowAction = React.forwardRef<HTMLElement, React.HTMLAttributes<HTMLElement>>(
  ({ className, children, ...props }, ref) => {
    const action = React.useContext(RowActionContext);
    const registerAction = action?.registerAction;

    useIsomorphicLayoutEffect(() => registerAction?.(), [registerAction]);

    if (!action?.interactive) {
      return (
        <span ref={ref} className={className} data-table-row-name="" {...props}>
          {children}
        </span>
      );
    }

    const shared = {
      className: cn(styles['table-row-action'], className),
      tabIndex: action.tabIndex,
      'data-table-row-action': '',
      'data-table-row-name': '',
    };

    return action.href ? (
      <a ref={ref as React.Ref<HTMLAnchorElement>} href={action.href} {...shared} {...props}>
        {children}
      </a>
    ) : (
      <button ref={ref as React.Ref<HTMLButtonElement>} type="button" {...shared} {...props}>
        {children}
      </button>
    );
  }
);
TableRowAction.displayName = 'TableRowAction';

interface TableRowRaisedProps extends React.HTMLAttributes<HTMLElement> {
  /** Raises its only child, which must take `className`, instead of wrapping it in a `span`. */
  asChild?: boolean;
}

const TableRowRaised = React.forwardRef<HTMLElement, TableRowRaisedProps>(
  ({ className, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : 'span';
    return (
      <Comp
        ref={ref as React.Ref<HTMLSpanElement>}
        className={cn(styles['table-row-raised'], className)}
        {...props}
      />
    );
  }
);
TableRowRaised.displayName = 'TableRowRaised';

interface TableHeadProps extends React.ThHTMLAttributes<HTMLTableCellElement> {
  /** Right-aligns the header over a column of plain numbers, such as counts, amounts or durations. Set it on the column's cells too. */
  numeric?: boolean;
}

const TableHead = React.forwardRef<HTMLTableCellElement, TableHeadProps>(
  ({ className, numeric = false, ...props }, ref) => (
    <th
      ref={ref}
      className={cn(styles['table-head'], numeric && styles['table-head--numeric'], className)}
      {...props}
    />
  )
);
TableHead.displayName = 'TableHead';

interface TableCellProps extends React.TdHTMLAttributes<HTMLTableCellElement> {
  /** Marks the cell that names the row, such as a project's name, so it reads in primary text. A cell holding a `TableRowAction` is marked already. One per row, and never a machine id. */
  identifier?: boolean;
  /** Right-aligns a plain number, such as a count, amount or duration, with figures of equal width so a column lines up. Leave phrases such as "1 Active" and relative times unset. */
  numeric?: boolean;
}

const TableCell = React.forwardRef<HTMLTableCellElement, TableCellProps>(
  ({ className, identifier = false, numeric = false, ...props }, ref) => (
    <td
      ref={ref}
      className={cn(
        styles['table-cell'],
        identifier && styles['table-cell--identifier'],
        numeric && styles['table-cell--numeric'],
        className
      )}
      {...props}
    />
  )
);
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption ref={ref} className={cn(styles['table-caption'], className)} {...props} />
));
TableCaption.displayName = 'TableCaption';

export {
  TableBody,
  TableCaption,
  TableCell,
  TableContainer,
  TableFooter,
  TableHead,
  TableHeader,
  TableRow,
  TableRowAction,
  TableRowRaised,
};
