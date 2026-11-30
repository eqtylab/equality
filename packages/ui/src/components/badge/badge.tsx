import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { X } from 'lucide-react';

import styles from '@/components/badge/badge.module.css';
import { Button } from '@/components/button/button';
import { Icon } from '@/components/icon/icon';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/tooltip/tooltip';
import { cn } from '@/lib/utils';

const XIcon = X as React.ComponentType<{ className?: string }>;

const badgeVariants = cva(styles['badge'], {
  variants: {
    variant: {
      primary: styles['badge--primary'],
      secondary: styles['badge--secondary'],
      danger: styles['badge--danger'],
      neutral: styles['badge--neutral'],
      warning: styles['badge--warning'],
      success: styles['badge--success'],
    },
    size: {
      sm: styles['badge--sm'],
      md: styles['badge--md'],
    },
  },
  defaultVariants: {
    variant: 'primary',
    size: 'md',
  },
});

export type BadgeDisplayMode = 'both' | 'text-only' | 'icon-only';

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {
  closeable?: boolean;
  handleClosable?: () => void;
  closeLabel?: string;
  truncate?: boolean;
  truncateLength?: number;
  icon?: React.ReactElement | string;
  display?: BadgeDisplayMode;
  monospace?: boolean;
  pill?: boolean;
  /** Shows the status as a coloured dot before a grey label with no fill, for a status in a table row or list. Keep the filled badge for categories. */
  dot?: boolean;
}

// Default icons for variants
const defaultVariantIcons: Record<string, string> = {
  success: 'Check',
  warning: 'OctagonAlert',
  danger: 'TriangleAlert',
};

function Badge({
  className,
  variant,
  size,
  closeable,
  handleClosable,
  closeLabel = 'Remove',
  truncate = false,
  truncateLength = 50,
  icon,
  display = 'both',
  monospace = false,
  pill = true,
  dot = false,
  ...props
}: BadgeProps) {
  // Use default icon for variant if no icon is provided
  const effectiveIcon = icon ?? (variant ? defaultVariantIcons[variant] : undefined);

  const renderClosable = () => {
    if (closeable && handleClosable) {
      return (
        <Button
          type="button"
          variant="tertiary"
          size="sm"
          onPointerDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            handleClosable();
          }}
          aria-label={closeLabel}
          className={styles['closable-btn']}
        >
          <XIcon />
        </Button>
      );
    }
    return null;
  };

  const renderChildren = () => {
    const children = props.children;

    if (truncate && typeof children === 'string' && children.length > truncateLength) {
      const displayLabel = children.slice(0, truncateLength) + '...';
      return (
        <TooltipProvider>
          <Tooltip>
            <TooltipTrigger>{displayLabel}</TooltipTrigger>
            <TooltipContent className={styles['tooltip']}>{children}</TooltipContent>
          </Tooltip>
        </TooltipProvider>
      );
    }

    return children;
  };

  const renderIcon = () => {
    if (dot) {
      return <span aria-hidden className={styles['dot']} />;
    }
    if (effectiveIcon && display !== 'text-only') {
      return <Icon icon={effectiveIcon} size="xs" className={styles['icon']} />;
    }
    return null;
  };

  // Validate icon-only mode requires an icon
  // If icon-only is set without an icon, fallback to showing both
  const effectiveDisplay = dot || (display === 'icon-only' && !effectiveIcon) ? 'both' : display;
  const shouldShowChildren = effectiveDisplay !== 'icon-only';
  const isIconOnly = effectiveDisplay === 'icon-only' && effectiveIcon;

  return (
    <span
      className={cn(
        variant !== null && badgeVariants({ variant, size }),
        variant === null && styles['badge'],
        variant === null && styles[`badge--${size ?? 'md'}`],
        monospace && styles['badge--monospace'],
        !pill && styles['badge--square'],
        dot && styles['badge--dot'],
        isIconOnly && styles['badge--icon-only'],
        className
      )}
      {...props}
      // data-slot: table rows select this to leave a badge's close button its own colour
      data-slot="badge"
    >
      {renderIcon()}
      {shouldShowChildren && renderChildren()}
      {renderClosable()}
    </span>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export { Badge, badgeVariants };
