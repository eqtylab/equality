import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { SegmentedControls } from '@/components/segmented-controls/segmented-controls';

const OPTIONS = [
  { value: 'satisfied', label: 'Satisfied', icon: 'Check' },
  { value: 'all', label: 'All', icon: 'List', suffix: <span>42</span> },
];

// jsdom has no layout, so every label needs LABEL_WIDTH and the control is CONTROL_WIDTH wide
const LABEL_WIDTH = 100;
let CONTROL_WIDTH: number;

const observed = new Set<Element>();
let resize: () => void = () => {};
let observersCreated = 0;

class RecordingResizeObserver {
  constructor(callback: () => void) {
    resize = callback;
    observersCreated += 1;
  }
  observe(element: Element) {
    observed.add(element);
  }
  unobserve() {}
  disconnect() {
    observed.clear();
  }
}

const isLabel = (element: HTMLElement) =>
  element.tagName === 'SPAN' && OPTIONS.some((option) => option.label === element.textContent);

const originalResizeObserver = globalThis.ResizeObserver;

beforeEach(() => {
  CONTROL_WIDTH = 600;
  observersCreated = 0;
  globalThis.ResizeObserver = RecordingResizeObserver as unknown as typeof ResizeObserver;
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', {
    configurable: true,
    get(this: HTMLElement) {
      return isLabel(this) ? LABEL_WIDTH : 0;
    },
  });
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
    configurable: true,
    get(this: HTMLElement) {
      if (this.getAttribute('role') === 'group') return CONTROL_WIDTH;
      return isLabel(this) ? LABEL_WIDTH : 0;
    },
  });
});

afterEach(() => {
  globalThis.ResizeObserver = originalResizeObserver;
  delete (HTMLElement.prototype as { scrollWidth?: number }).scrollWidth;
  delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
});

const renderControls = (props: Partial<React.ComponentProps<typeof SegmentedControls>> = {}) =>
  render(
    <SegmentedControls
      aria-label="Outcome"
      options={OPTIONS}
      value="satisfied"
      onValueChange={() => {}}
      {...props}
    />
  );

const cutOff = (label: string) => {
  Object.defineProperty(screen.getByText(label), 'clientWidth', {
    configurable: true,
    value: LABEL_WIDTH / 2,
  });
};

const group = () => screen.getByRole('group', { name: 'Outcome' });

describe('SegmentedControls fullWidth', () => {
  it('marks the group full width when asked', () => {
    renderControls({ fullWidth: true });
    expect(group().className).toMatch(/full-width/);
  });

  it('leaves the group at its content width by default', () => {
    renderControls();
    expect(group().className).not.toMatch(/full-width/);
  });

  it('shows a cut-off label in full when the segment gets keyboard focus', async () => {
    renderControls({ fullWidth: true });
    cutOff('Satisfied');
    await userEvent.tab();
    expect(screen.getByRole('tooltip').textContent).toBe('Satisfied');
  });

  it('shows no tooltip for a label that fits', async () => {
    renderControls({ fullWidth: true });
    await userEvent.tab();
    expect(screen.queryByRole('tooltip')).toBeNull();
  });

  // The tooltip repeats the accessible name, so describing the button by it reads the label twice
  it('keeps the tooltip out of the segment description', async () => {
    renderControls({ fullWidth: true });
    cutOff('Satisfied');
    await userEvent.tab();
    expect(screen.getByRole('tooltip')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Satisfied' }).getAttribute('aria-describedby')
    ).toBeNull();
  });

  it('puts no title on segments or their labels', () => {
    renderControls({ fullWidth: true });
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('title')).toBeNull();
    }
    expect(screen.getByText('Satisfied').getAttribute('title')).toBeNull();
    expect(screen.getByRole('button', { name: /^All/ })).toBeTruthy();
  });

  it('is not crowded while the labels fit', () => {
    renderControls({ fullWidth: true });
    expect(group().className).not.toMatch(/crowded/);
  });

  it('is crowded only while the labels need more room than the control has', () => {
    renderControls({ fullWidth: true });

    CONTROL_WIDTH = LABEL_WIDTH * OPTIONS.length - 1;
    act(() => resize());
    expect(group().className).toMatch(/crowded/);

    CONTROL_WIDTH = LABEL_WIDTH * OPTIONS.length;
    act(() => resize());
    expect(group().className).not.toMatch(/crowded/);
  });

  it('follows a segment that resizes while the control does not', () => {
    renderControls({ fullWidth: true });
    for (const button of screen.getAllByRole('button')) {
      expect(observed.has(button)).toBe(true);
    }
  });

  it('keeps its resize observer when re-rendered with equal options', () => {
    const { rerender } = renderControls({ fullWidth: true });
    const created = observersCreated;

    rerender(
      <SegmentedControls
        aria-label="Outcome"
        options={[...OPTIONS]}
        value="satisfied"
        onValueChange={() => {}}
        fullWidth
      />
    );

    expect(observersCreated).toBe(created);
  });
});

describe('SegmentedControls icon-only', () => {
  it('names each segment by its label', () => {
    renderControls({ display: 'icon-only' });
    expect(screen.getByRole('button', { name: 'Satisfied' })).toBeTruthy();
  });

  it('shows the label in a tooltip when the segment gets keyboard focus', async () => {
    renderControls({ display: 'icon-only' });
    await userEvent.tab();
    expect(screen.getByRole('tooltip').textContent).toBe('Satisfied');
    expect(
      screen.getByRole('button', { name: 'Satisfied' }).getAttribute('aria-describedby')
    ).toBeNull();
  });

  it('puts no title on segments', () => {
    renderControls({ display: 'icon-only', fullWidth: true });
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('title')).toBeNull();
    }
  });
});
