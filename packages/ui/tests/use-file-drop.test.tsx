import { useRef } from 'react';
import { createEvent, fireEvent, render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DropZone } from '@/components/drop-zone/drop-zone';
import { useFileDrop } from '@/hooks/use-file-drop';
import type { FilesHandler } from '@/lib/file-accept';

const json = new File(['{}'], 'a.json', { type: 'application/json' });
const png = new File(['x'], 'x.png', { type: 'image/png' });

// jsdom has no DataTransfer, so the drag events carry a stand-in with what the hook reads
const dragOf = (file: File) => ({
  dataTransfer: {
    types: ['Files'],
    files: [file],
    items: [{ kind: 'file', type: file.type }],
    dropEffect: 'copy',
  },
});

const dragOver = (element: Element | Window, file: File) => {
  const event = createEvent.dragOver(element, dragOf(file));
  fireEvent(element, event);
  return event as DragEvent;
};

describe('useFileDrop around a DropZone', () => {
  const Panel = ({ onPanel, onZone }: { onPanel: FilesHandler; onZone: FilesHandler }) => {
    const panel = useRef<HTMLDivElement>(null);
    const status = useFileDrop(panel, { accept: 'application/json' }, onPanel);
    return (
      <div ref={panel} data-testid="panel" data-status={status.kind}>
        <DropZone title="Drag an image here" accept="image/*" onFiles={onZone} />
      </div>
    );
  };

  const setup = () => {
    const onPanel = vi.fn();
    const onZone = vi.fn();
    const { container, getByTestId } = render(<Panel onPanel={onPanel} onZone={onZone} />);
    const zone = container.querySelector<HTMLElement>('[data-slot="drop-zone"]')!;
    return { onPanel, onZone, panel: getByTestId('panel'), zone };
  };

  it('lets the zone decide whether a drag over it can be dropped', () => {
    const { panel, zone } = setup();

    fireEvent.dragEnter(zone, dragOf(png));
    expect(zone.dataset.dragStatus).toBe('accept');
    expect(panel.dataset.status).toBe('idle');
    expect(dragOver(zone, png).dataTransfer!.dropEffect).toBe('copy');

    expect(dragOver(zone, json).dataTransfer!.dropEffect).toBe('none');
  });

  it('hands a drop on the zone to the zone alone', () => {
    const { onPanel, onZone, zone } = setup();

    fireEvent.drop(zone, dragOf(png));
    expect(onZone).toHaveBeenCalledWith({ accepted: [png], rejection: null });
    expect(onPanel).not.toHaveBeenCalled();
  });

  it('passes the status between them as a drag moves in, out and away', () => {
    const { panel, zone } = setup();
    const statuses = () => [panel.dataset.status, zone.dataset.dragStatus];

    fireEvent.dragEnter(panel, dragOf(json));
    expect(statuses()).toEqual(['accept', 'idle']);

    fireEvent.dragEnter(zone, dragOf(json));
    fireEvent.dragLeave(panel, dragOf(json));
    expect(statuses()).toEqual(['idle', 'reject']);

    fireEvent.dragEnter(panel, dragOf(json));
    fireEvent.dragLeave(zone, dragOf(json));
    expect(statuses()).toEqual(['accept', 'idle']);

    fireEvent.dragLeave(panel, dragOf(json));
    expect(statuses()).toEqual(['idle', 'idle']);
  });
});

describe('useFileDrop on the window', () => {
  const setup = (enabled?: boolean) => {
    const onFiles = vi.fn();
    const target = { current: window };
    const options = { accept: '.json,application/json' };
    const { result } = renderHook(() => useFileDrop(target, options, onFiles, enabled));
    return { onFiles, result };
  };

  it('takes a drop anywhere on the page', () => {
    const { onFiles, result } = setup();

    fireEvent.dragEnter(document.body, dragOf(json));
    expect(result.current.kind).toBe('accept');

    fireEvent.drop(document.body, dragOf(json));
    expect(result.current.kind).toBe('idle');
    expect(onFiles).toHaveBeenCalledWith({ accepted: [json], rejection: null });
  });

  it('leaves drags alone when not enabled', () => {
    const { onFiles, result } = setup(false);

    fireEvent.dragEnter(document.body, dragOf(json));
    expect(result.current.kind).toBe('idle');
    expect(dragOver(document.body, json).defaultPrevented).toBe(false);

    fireEvent.drop(document.body, dragOf(json));
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('ignores an image dragged from the page itself', () => {
    const { onFiles, result } = setup();

    fireEvent.dragStart(document.body);
    fireEvent.dragEnter(document.body, dragOf(png));
    expect(result.current.kind).toBe('idle');
    fireEvent.drop(document.body, dragOf(png));
    expect(onFiles).not.toHaveBeenCalled();
    fireEvent.dragEnd(document.body);
  });
});
