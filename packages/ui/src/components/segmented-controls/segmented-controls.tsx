import * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { Icon } from '@/components/icon/icon';
import styles from '@/components/segmented-controls/segmented-controls.module.css';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/tooltip/tooltip';
import { useIsomorphicLayoutEffect } from '@/lib/use-isomorphic-layout-effect';
import { cn } from '@/lib/utils';

// Must not read the segment's own width: it differs between crowded and uncrowded layouts, and
// measuring it would flip the control between them on every resize.
const naturalWidth = (segment: HTMLElement) => {
  const style = getComputedStyle(segment);
  const children = Array.from(segment.children);
  const content = children.reduce(
    (sum, child) => sum + Math.max(child.scrollWidth, child.getBoundingClientRect().width),
    0
  );
  const gaps = (parseFloat(style.columnGap) || 0) * Math.max(children.length - 1, 0);
  const padding = (parseFloat(style.paddingLeft) || 0) + (parseFloat(style.paddingRight) || 0);
  return content + gaps + padding;
};

const SegmentTooltip = ({
  label,
  shouldOpen,
  children,
}: {
  label: string;
  shouldOpen: () => boolean;
  children: React.ReactElement;
}) => {
  const [open, setOpen] = useState(false);

  return (
    <Tooltip open={open} onOpenChange={(next) => setOpen(next && shouldOpen())}>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
};

const isTruncated = (element: HTMLElement | null | undefined) =>
  !!element && element.scrollWidth > element.clientWidth;

export type SegmentedControlsDisplay = 'both' | 'text-only' | 'icon-only';
export type SegmentedControlsSize = 'sm' | 'md' | 'lg';
export type SegmentedControlVariant = 'primary' | 'neutral' | 'success' | 'warning' | 'danger';

export interface SegmentedControlOption {
  /** Unique value used to identify the option. */
  value: string;
  /** Text label. Mandatory — used as the visible text and as the accessible label when `display="icon-only"`. */
  label: string;
  /** Optional prefix icon: a Lucide icon name or a React element. */
  icon?: React.ReactElement | string;
  /** Optional content rendered after the label. */
  suffix?: React.ReactNode;
  /** Colour of the indicator while this option is selected. */
  variant?: SegmentedControlVariant;
}

export interface SegmentedControlsProps {
  options: SegmentedControlOption[];
  value: string;
  onValueChange: (value: string) => void;
  /**
   * Controls what is rendered inside each segment.
   * `icon-only` requires every option to define an `icon` and falls back to `both` otherwise.
   */
  display?: SegmentedControlsDisplay;
  /** Matches the height of a `Button` of the same size. */
  size?: SegmentedControlsSize;
  /** Fills the container and splits its width evenly between the segments, giving a label that needs more its full width. Once the labels need more room than the control has, the longest segments shrink first, and a label that doesn't fit ends in an ellipsis and shows in full in a tooltip on hover and keyboard focus. */
  fullWidth?: boolean;
  /** Accessible name for the group. Provide this or `aria-labelledby`. */
  'aria-label'?: string;
  /** Id of a visible element that names the group. */
  'aria-labelledby'?: string;
  className?: string;
}

const SegmentedControls = ({
  options,
  value,
  onValueChange,
  display = 'both',
  size = 'md',
  fullWidth = false,
  'aria-label': ariaLabel,
  'aria-labelledby': ariaLabelledBy,
  className,
}: SegmentedControlsProps) => {
  const allHaveIcons = options.every((option) => option.icon != null);
  // icon-only is only valid when every option has an icon, otherwise fall back to showing both.
  const effectiveDisplay = display === 'icon-only' && !allHaveIcons ? 'both' : display;
  const isIconOnly = effectiveDisplay === 'icon-only';

  const activeVariant = options.find((option) => option.value === value)?.variant ?? 'primary';

  const containerRef = useRef<HTMLDivElement>(null);
  const segmentRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const labelRefs = useRef<Record<string, HTMLSpanElement | null>>({});
  const [indicator, setIndicator] = useState<{ left: number; width: number }>({
    left: 0,
    width: 0,
  });
  const [animateIndicator, setAnimateIndicator] = useState(false);

  const [crowded, setCrowded] = useState(false);
  const optionValues = options.map((option) => option.value).join('\0');

  const updateIndicator = useCallback(() => {
    const activeSegment = segmentRefs.current[value];
    if (activeSegment) {
      const left = activeSegment.offsetLeft;
      const width = activeSegment.offsetWidth;
      setIndicator((previous) =>
        previous.left === left && previous.width === width ? previous : { left, width }
      );
    }
  }, [value]);

  const updateCrowded = useCallback(() => {
    const container = containerRef.current;
    if (!fullWidth || !container) {
      setCrowded(false);
      return;
    }
    const segments = Object.values(segmentRefs.current).filter(
      (segment): segment is HTMLButtonElement => segment != null
    );
    const needed = segments.reduce((sum, segment) => sum + naturalWidth(segment), 0);
    setCrowded(needed > container.clientWidth);
  }, [fullWidth]);

  useIsomorphicLayoutEffect(() => {
    updateCrowded();
  }, [updateCrowded, optionValues, effectiveDisplay, size]);

  // Reposition the indicator whenever the active value, options, display mode or crowding change.
  useIsomorphicLayoutEffect(() => {
    updateIndicator();
  }, [updateIndicator, optionValues, effectiveDisplay, size, crowded]);

  // Enabling the transition in the same frame as the first measurement makes the indicator slide in from the left edge on mount.
  useEffect(() => {
    const frame = requestAnimationFrame(() => setAnimateIndicator(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  // Segments are observed too, since a web font loading changes a label's width but not the control's.
  useIsomorphicLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(() => {
      updateCrowded();
      updateIndicator();
    });
    observer.observe(container);
    for (const segment of Object.values(segmentRefs.current)) {
      if (segment) observer.observe(segment);
    }
    return () => observer.disconnect();
  }, [updateCrowded, updateIndicator, optionValues]);

  return (
    <TooltipProvider>
      <div
        ref={containerRef}
        role="group"
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          styles['segmented-controls'],
          styles[`size--${size}`],
          styles[`variant--${activeVariant}`],
          fullWidth && styles['segmented-controls--full-width'],
          fullWidth && crowded && styles['segmented-controls--crowded'],
          className
        )}
        // data-slot: table cells select this; renaming it changes row heights
        data-slot="segmented-controls"
      >
        {options.map((option) => {
          const currentlyActive = option.value === value;
          const showIcon = option.icon != null && effectiveDisplay !== 'text-only';
          const showLabel = effectiveDisplay !== 'icon-only';

          const segment = (
            <button
              key={option.value}
              ref={(el) => {
                segmentRefs.current[option.value] = el;
              }}
              type="button"
              aria-pressed={currentlyActive}
              aria-label={isIconOnly ? option.label : undefined}
              // The tooltip repeats the accessible name; described by it, the button reads its label twice
              aria-describedby={undefined}
              className={cn(
                styles['segment'],
                isIconOnly && styles['segment--icon-only'],
                currentlyActive ? styles['segment--active'] : styles['segment--inactive']
              )}
              onClick={() => onValueChange(option.value)}
            >
              {showIcon && (
                <Icon icon={option.icon!} size="xs" className={styles['segment-icon']} />
              )}
              {showLabel && (
                <span
                  ref={(el) => {
                    labelRefs.current[option.value] = el;
                  }}
                  className={styles['segment-label']}
                >
                  {option.label}
                </span>
              )}
              {!isIconOnly && option.suffix && (
                <span className={styles['segment-suffix']}>{option.suffix}</span>
              )}
            </button>
          );

          if (isIconOnly) {
            return (
              <SegmentTooltip key={option.value} label={option.label} shouldOpen={() => true}>
                {segment}
              </SegmentTooltip>
            );
          }

          return fullWidth ? (
            <SegmentTooltip
              key={option.value}
              label={option.label}
              shouldOpen={() => isTruncated(labelRefs.current[option.value])}
            >
              {segment}
            </SegmentTooltip>
          ) : (
            segment
          );
        })}
        <div
          className={cn(
            styles['active-segment-indicator'],
            animateIndicator && styles['active-segment-indicator--animated']
          )}
          style={
            {
              transform: `translateX(${indicator.left}px)`,
              '--indicator-width': `${indicator.width}px`,
            } as React.CSSProperties
          }
        />
      </div>
    </TooltipProvider>
  );
};

export { SegmentedControls };
