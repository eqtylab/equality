import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { DateRangePicker } from '@/components/date-range-picker/date-range-picker';

const ZONE = 'Pacific/Auckland';

describe('DateRangePicker', () => {
  beforeEach(() => {
    vi.stubEnv('TZ', 'Asia/Kolkata');
    vi.useFakeTimers({ shouldAdvanceTime: true, now: new Date('2026-03-15T12:00:00Z') });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it('hands back a range cut at the zone’s midnights', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '10' }));
    const from = new Date('2026-03-09T11:00:00.000Z');
    expect(onSelect).toHaveBeenLastCalledWith({ from, to: undefined });

    rerender(<DateRangePicker dateRange={{ from }} onSelect={onSelect} timeZone={ZONE} />);
    await user.click(screen.getByRole('button', { name: '12' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from,
      to: new Date('2026-03-12T10:59:59.999Z'),
    });
  });

  it('finishes a range after remounting between its two picks', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const from = new Date('2026-03-04T11:00:00.000Z');
    const { unmount } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    expect(screen.queryByText('Select end date')).toBeNull();
    await user.click(await screen.findByRole('button', { name: '5' }));
    expect(onSelect).toHaveBeenLastCalledWith({ from, to: undefined });
    unmount();

    const to = new Date('2026-03-10T10:59:59.999Z');
    const { rerender } = render(
      <DateRangePicker dateRange={{ from }} onSelect={onSelect} timeZone={ZONE} />
    );
    await user.click(screen.getByRole('button', { name: 'From 03/05/2026' }));
    expect(await screen.findByText('Select end date')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({ from, to });

    rerender(<DateRangePicker dateRange={{ from, to }} onSelect={onSelect} timeZone={ZONE} />);
    expect(screen.queryByText('Select end date')).toBeNull();
  });

  it('starts a new range from a start-only range set while it is mounted', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    rerender(
      <DateRangePicker
        dateRange={{ from: new Date('2026-03-04T11:00:00.000Z') }}
        onSelect={onSelect}
        timeZone={ZONE}
      />
    );
    await user.click(screen.getByRole('button', { name: 'From 03/05/2026' }));
    await user.click(await screen.findByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from: new Date('2026-03-09T11:00:00.000Z'),
      to: undefined,
    });
  });

  it('starts over when the app swaps in a complete range while it waits for the end', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '5' }));
    rerender(
      <DateRangePicker
        dateRange={{
          from: new Date('2026-03-01T11:00:00.000Z'),
          to: new Date('2026-03-03T10:59:59.999Z'),
        }}
        onSelect={onSelect}
        timeZone={ZONE}
      />
    );
    expect(screen.queryByText('Select end date')).toBeNull();
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from: new Date('2026-03-09T11:00:00.000Z'),
      to: undefined,
    });
  });

  it('treats a start set after a swapped-in range as open-ended', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const { rerender } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '5' }));
    rerender(
      <DateRangePicker
        dateRange={{
          from: new Date('2026-03-01T11:00:00.000Z'),
          to: new Date('2026-03-03T10:59:59.999Z'),
        }}
        onSelect={onSelect}
        timeZone={ZONE}
      />
    );
    rerender(
      <DateRangePicker
        dateRange={{ from: new Date('2026-03-01T11:00:00.000Z') }}
        onSelect={onSelect}
        timeZone={ZONE}
      />
    );
    expect(screen.queryByText('Select end date')).toBeNull();
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from: new Date('2026-03-09T11:00:00.000Z'),
      to: undefined,
    });
  });

  it('completes a start the app stores a render late', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const from = new Date('2026-03-04T11:00:00.000Z');
    const { rerender } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '5' }));
    rerender(<DateRangePicker dateRange={{ from }} onSelect={onSelect} timeZone={ZONE} />);
    expect(screen.getByText('Select end date')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({ from, to: new Date('2026-03-10T10:59:59.999Z') });
  });

  it("doesn't wait for the end when the app doesn't store the start", async () => {
    const user = userEvent.setup();
    render(<DateRangePicker dateRange={{}} onSelect={vi.fn()} timeZone={ZONE} />);

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '5' }));
    expect(screen.queryByText('Select end date')).toBeNull();
  });

  it('labels the range with its days in the zone', () => {
    render(
      <DateRangePicker
        dateRange={{
          from: new Date('2026-03-09T11:00:00.000Z'),
          to: new Date('2026-03-12T10:59:59.999Z'),
        }}
        onSelect={vi.fn()}
        timeZone={ZONE}
      />
    );

    expect(screen.getByText('03/10/2026 - 03/12/2026')).toBeTruthy();
  });

  it('swaps the ends when the second day comes before the first', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    const from = new Date('2026-03-11T11:00:00.000Z');
    const { rerender } = render(
      <DateRangePicker dateRange={{}} onSelect={onSelect} timeZone={ZONE} />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '12' }));
    rerender(<DateRangePicker dateRange={{ from }} onSelect={onSelect} timeZone={ZONE} />);
    await user.click(screen.getByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from: new Date('2026-03-09T11:00:00.000Z'),
      to: new Date('2026-03-12T10:59:59.999Z'),
    });
  });

  it('marks today in the zone, a day ahead of UTC', async () => {
    const user = userEvent.setup();
    render(<DateRangePicker dateRange={{}} onSelect={vi.fn()} timeZone={ZONE} />);

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    expect(screen.getByRole('button', { current: 'date' }).textContent).toBe('16');
  });

  it('cuts days at the browser’s midnights without a zone', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(<DateRangePicker dateRange={{}} onSelect={onSelect} />);

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from: new Date('2026-03-09T18:30:00.000Z'),
      to: undefined,
    });
  });

  it('throws on an unknown zone, as Intl does', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(() =>
      render(<DateRangePicker dateRange={{}} onSelect={vi.fn()} timeZone="Mars/Olympus_Mons" />)
    ).toThrow(RangeError);
  });

  it('treats an invalid date as unset', async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();
    render(
      <DateRangePicker
        dateRange={{ from: new Date(''), to: new Date('') }}
        onSelect={onSelect}
        timeZone={ZONE}
      />
    );

    await user.click(screen.getByRole('button', { name: 'Select Date Range' }));
    await user.click(await screen.findByRole('button', { name: '10' }));
    expect(onSelect).toHaveBeenLastCalledWith({
      from: new Date('2026-03-09T11:00:00.000Z'),
      to: undefined,
    });
  });
});
