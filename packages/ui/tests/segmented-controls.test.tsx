import { render, screen } from '@testing-library/react';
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

  it('shows the full label on hover, since it may be cut off', () => {
    renderControls({ fullWidth: true });
    expect(screen.getByText('Satisfied').getAttribute('title')).toBe('Satisfied');
  });

  // A title on the button becomes its accessible description, so a segment with a suffix
  // would read its label twice
  it('keeps the hover title off the buttons, even beside a suffix', () => {
    renderControls({ fullWidth: true });
    for (const button of screen.getAllByRole('button')) {
      expect(button.getAttribute('title')).toBeNull();
    }
    expect(screen.getByRole('button', { name: /^All/ })).toBeTruthy();
  });

  it('adds no hover title to labels that are not full width', () => {
    renderControls();
    expect(screen.getByText('Satisfied').getAttribute('title')).toBeNull();
  });

  it('keeps icon-only segments named and titled by their label when full width', () => {
    renderControls({ fullWidth: true, display: 'icon-only' });
    expect(screen.getByRole('button', { name: 'Satisfied' }).getAttribute('title')).toBe(
      'Satisfied'
    );
  });
});
