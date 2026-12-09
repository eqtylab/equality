import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it } from 'vitest';

import { SegmentedControls } from '@/components/segmented-controls/segmented-controls';

const OPTIONS = [
  { value: 'satisfied', label: 'Satisfied', icon: 'Check' },
  { value: 'all', label: 'All', icon: 'List', suffix: <span>42</span> },
];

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

describe('SegmentedControls fullWidth', () => {
  it('marks the group full width when asked', () => {
    renderControls({ fullWidth: true });
    expect(screen.getByRole('group', { name: 'Outcome' }).className).toMatch(/full-width/);
  });

  it('leaves the group at its content width by default', () => {
    renderControls();
    expect(screen.getByRole('group', { name: 'Outcome' }).className).not.toMatch(/full-width/);
  });

  // jsdom has no layout, so a label is cut off only when a test says so
  const cutOff = (label: string) => {
    const span = screen.getByText(label);
    Object.defineProperty(span, 'scrollWidth', { configurable: true, value: 120 });
    Object.defineProperty(span, 'clientWidth', { configurable: true, value: 60 });
  };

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
    expect(screen.getByRole('group', { name: 'Outcome' }).className).not.toMatch(/crowded/);
  });

  it('is crowded once the labels need more room than the control has', () => {
    const scrollWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'scrollWidth')!;
    const clientWidth = Object.getOwnPropertyDescriptor(Element.prototype, 'clientWidth')!;
    Object.defineProperty(Element.prototype, 'scrollWidth', { configurable: true, value: 200 });
    Object.defineProperty(Element.prototype, 'clientWidth', { configurable: true, value: 300 });
    try {
      renderControls({ fullWidth: true });
      expect(screen.getByRole('group', { name: 'Outcome' }).className).toMatch(/crowded/);
    } finally {
      Object.defineProperty(Element.prototype, 'scrollWidth', scrollWidth);
      Object.defineProperty(Element.prototype, 'clientWidth', clientWidth);
    }
  });

  it('keeps icon-only segments named and titled by their label when full width', () => {
    renderControls({ fullWidth: true, display: 'icon-only' });
    expect(screen.getByRole('button', { name: 'Satisfied' }).getAttribute('title')).toBe(
      'Satisfied'
    );
  });
});
