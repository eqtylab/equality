import { useRef } from 'react';
import { act, createEvent, fireEvent, render, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { DropZone } from '@/components/drop-zone/drop-zone';
import { useFileDrop } from '@/hooks/use-file-drop';
import type { FileAcceptOptions, FilesHandler } from '@/lib/file-accept';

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
  type PanelProps = { onPanel: FilesHandler; onZone: FilesHandler; disabled?: boolean };
  const Panel = ({ onPanel, onZone, disabled }: PanelProps) => {
    const panel = useRef<HTMLDivElement>(null);
    const status = useFileDrop(panel, { accept: 'application/json' }, onPanel);
    return (
      <div ref={panel} data-testid="panel" data-status={status.kind}>
        <DropZone
          title="Drag an image here"
          accept="image/*"
          onFiles={onZone}
          disabled={disabled}
        />
      </div>
    );
  };

  const setup = (disabled?: boolean) => {
    const onPanel = vi.fn();
    const onZone = vi.fn();
    const { container, getByTestId } = render(
      <Panel onPanel={onPanel} onZone={onZone} disabled={disabled} />
    );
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

  it('gives a drop on a disabled zone to neither', () => {
    const { onPanel, onZone, panel, zone } = setup(true);

    fireEvent.dragEnter(zone, dragOf(json));
    expect(panel.dataset.status).toBe('idle');
    expect(dragOver(zone, json).dataTransfer!.dropEffect).toBe('none');

    fireEvent.drop(zone, dragOf(json));
    expect(onPanel).not.toHaveBeenCalled();
    expect(onZone).not.toHaveBeenCalled();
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

type Tree = { [name: string]: string | Tree };

const unreadable = (_: unknown, reject: (error: Error) => void) => reject(new Error('NotFound'));

// As the browser does: a new File on every read, and a directory's entries over several calls
const entryOf = (name: string, node: string | Tree, parent = ''): FileSystemEntry => {
  const fullPath = `${parent}/${name}`;
  if (typeof node === 'string') {
    const file = (resolve: (file: File) => void) => resolve(new File([node], name));
    return {
      isFile: true,
      isDirectory: false,
      name,
      fullPath,
      file: node === 'unreadable' ? unreadable : file,
    } as unknown as FileSystemEntry;
  }
  const children = Object.entries(node).map(([child, value]) => entryOf(child, value, fullPath));
  const createReader = () => {
    const batches = [children.slice(0, 2), children.slice(2)].filter((batch) => batch.length > 0);
    return {
      readEntries: (resolve: (entries: FileSystemEntry[]) => void) =>
        setTimeout(() => resolve(batches.shift() ?? [])),
    };
  };
  return {
    isFile: false,
    isDirectory: true,
    name,
    fullPath,
    createReader,
  } as unknown as FileSystemEntry;
};

// A string at the top level is a loose file
const dropOf = (tree: Tree) => {
  const dropped = Object.entries(tree).map(([name, node]) => ({
    entry: entryOf(name, node),
    // A folder is listed as one entry under its own name
    file: new File(typeof node === 'string' ? [node] : [], name),
  }));
  const dataTransfer = {
    types: ['Files'],
    files: dropped.map(({ file }) => file),
    items: dropped.map(({ entry, file }) => ({
      kind: 'file',
      type: '',
      webkitGetAsEntry: () => entry,
      getAsFile: () => file,
    })),
  };
  return { dataTransfer };
};

describe('useFileDrop with folders', () => {
  const setup = (options: FileAcceptOptions) => {
    const onFiles = vi.fn<FilesHandler>();
    const target = { current: window };
    const hook = renderHook(
      ({ enabled }: { enabled: boolean }) => useFileDrop(target, options, onFiles, enabled),
      { initialProps: { enabled: true } }
    );
    return { onFiles, ...hook };
  };

  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 50)));

  const drop = (tree: Tree) => {
    const dropped = dropOf(tree);
    const event = createEvent.drop(document.body, dropped);
    fireEvent(document.body, event);
    // The browser empties the DataTransfer once the event is over
    dropped.dataTransfer.items.length = 0;
    dropped.dataTransfer.files.length = 0;
    return event;
  };

  const pathsFrom = (onFiles: ReturnType<typeof vi.fn<FilesHandler>>) =>
    onFiles.mock.calls[0]![0].accepted.map((file) => file.webkitRelativePath || file.name);

  it('hands over the files in a folder with the paths the picker would give, over several batches', async () => {
    const { onFiles, result } = setup({ directory: true });

    const event = drop({
      skill: {
        'SKILL.md': 'x',
        '.DS_Store': 'x',
        '.claude': { 'settings.json': '{}' },
        docs: { deep: { 'a.md': 'x' }, 'b.md': 'x', 'c.md': 'x' },
      },
    });
    expect(event.defaultPrevented).toBe(true);
    expect(result.current.kind).toBe('idle');

    await settle();
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles.mock.calls[0]![0].rejection).toBeNull();
    expect(pathsFrom(onFiles)).toEqual([
      'skill/SKILL.md',
      'skill/.DS_Store',
      'skill/.claude/settings.json',
      'skill/docs/deep/a.md',
      'skill/docs/b.md',
      'skill/docs/c.md',
    ]);
  });

  it('takes a mix of files and folders with `multiple`', async () => {
    const { onFiles } = setup({ multiple: true });

    drop({ 'loose.md': 'x', a: { 'one.md': 'x' }, b: { 'two.md': 'x' } });
    await settle();
    expect(pathsFrom(onFiles)).toEqual(['loose.md', 'a/one.md', 'b/two.md']);
  });

  it.each<[string, FileAcceptOptions, Tree, string]>([
    ['a folder on a single-file zone', {}, { a: { b: 'x' } }, 'Drop a file, not a folder.'],
    ['an empty one on a single-file zone', {}, { a: {} }, 'Drop a file, not a folder.'],
    ['two folders', { directory: true }, { a: { b: 'x' }, c: {} }, 'Drop one folder at a time.'],
    [
      'a folder with a loose file',
      { directory: true },
      { a: { b: 'x' }, c: 'x' },
      'Drop a folder, not separate files.',
    ],
    ['an empty folder', { directory: true }, { a: {} }, 'This folder is empty.'],
    ['only empty subfolders', { multiple: true }, { a: { b: {} } }, 'This folder is empty.'],
    [
      'a file that cannot be read',
      { directory: true },
      { a: { b: 'x', c: { d: 'unreadable' } } },
      "Some files in this folder couldn't be read.",
    ],
  ])('refuses %s', async (_, options, tree, rejection) => {
    const { onFiles } = setup(options);

    drop(tree);
    await settle();
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles).toHaveBeenCalledWith({ accepted: [], rejection });
  });

  it('keeps the rest of a `multiple` drop when one folder in it is empty', async () => {
    const { onFiles } = setup({ multiple: true });

    drop({ 'loose.md': 'x', a: {} });
    await settle();
    expect(pathsFrom(onFiles)).toEqual(['loose.md']);
    expect(onFiles.mock.calls[0]![0].rejection).toBe('This folder is empty.');
  });

  it('drops the result when unmounted or turned off before the folder is read', async () => {
    const unmounted = setup({ directory: true });
    drop({ a: { b: 'x' } });
    unmounted.unmount();
    await settle();
    expect(unmounted.onFiles).not.toHaveBeenCalled();

    const turnedOff = setup({ directory: true });
    drop({ a: { b: 'x' } });
    turnedOff.rerender({ enabled: false });
    await settle();
    expect(turnedOff.onFiles).not.toHaveBeenCalled();
  });

  it('delivers only the newer of two overlapping drops', async () => {
    const { onFiles } = setup({ multiple: true });

    drop({ slow: { a: { b: { c: 'x' } } } });
    drop({ fast: { d: 'x' } });
    await settle();
    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(pathsFrom(onFiles)).toEqual(['fast/d']);
  });

  it('hands over loose files at once, and drops a folder still being read', async () => {
    const { onFiles } = setup({ multiple: true });

    drop({ slow: { a: 'x' } });
    drop({ 'loose.md': 'x' });
    expect(pathsFrom(onFiles)).toEqual(['loose.md']);
    await settle();
    expect(onFiles).toHaveBeenCalledTimes(1);
  });
});
