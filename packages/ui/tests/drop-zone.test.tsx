import { act, createEvent, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { DropZone } from '@/components/drop-zone/drop-zone';

const json = (name: string) => new File(['{}'], name, { type: 'application/json' });
const png = (name: string) => new File(['x'], name, { type: 'image/png' });

// jsdom has no DataTransfer, so the drag events carry a stand-in with what the zone reads
const dragOf = (...files: File[]) => ({
  types: ['Files'],
  files,
  items: files.map((file) => ({ kind: 'file', type: file.type })),
});

const zoneOf = (container: HTMLElement) =>
  container.querySelector<HTMLElement>('[data-slot="drop-zone"]')!;

describe('DropZone', () => {
  it('names its picker by the visible button label and describes it with the title and description', () => {
    render(<DropZone title="Drag an image here" description="PNG or JPEG" onFiles={() => {}} />);

    const button = screen.getByRole('button', { name: 'Choose File' });
    const described = button.getAttribute('aria-describedby')!.split(' ');
    expect(described.map((id) => document.getElementById(id)?.textContent)).toEqual([
      'Drag an image here',
      'PNG or JPEG',
    ]);
  });

  it('keeps the file input out of the tab order and the accessibility tree, and passes it accept and multiple', () => {
    const { container } = render(
      <DropZone title="Drag a file here" accept=".json" multiple onFiles={() => {}} />
    );

    const input = container.querySelector('input')!;
    expect(input.type).toBe('file');
    expect(input.accept).toBe('.json');
    expect(input.multiple).toBe(true);
    expect(input.tabIndex).toBe(-1);
    expect(input.getAttribute('aria-hidden')).toBe('true');
  });

  it('opens the picker from the button, and from a click on the zone but not on a link inside it', async () => {
    const { container } = render(
      <DropZone
        title="Drag a file here"
        description={<a href="#formats">Supported formats</a>}
        onFiles={() => {}}
      />
    );
    const opened = vi.fn();
    container.querySelector('input')!.addEventListener('click', opened);
    const user = userEvent.setup();

    await user.click(screen.getByRole('button', { name: 'Choose File' }));
    expect(opened).toHaveBeenCalledTimes(1);

    await user.click(screen.getByText('Drag a file here'));
    expect(opened).toHaveBeenCalledTimes(2);

    await user.click(screen.getByRole('link', { name: 'Supported formats' }));
    expect(opened).toHaveBeenCalledTimes(2);
  });

  it('renders no picker without the upload button, and a click does nothing', async () => {
    const { container } = render(
      <DropZone title="Drop to open" showUploadButton={false} onFiles={() => {}} />
    );

    expect(container.querySelector('input')).toBeNull();
    expect(screen.queryByRole('button')).toBeNull();
    await userEvent.click(screen.getByText('Drop to open'));
  });

  it('hands picked files to onFiles, sorted by accept', async () => {
    const onFiles = vi.fn();
    const { container } = render(
      <DropZone
        title="Drag a file here"
        accept=".json"
        multiple
        typeErrorMessage="JSON only."
        onFiles={onFiles}
      />
    );

    const a = json('a.json');
    // applyAccept off: the picker's own filter would drop the PNG before the zone saw it
    await userEvent
      .setup({ applyAccept: false })
      .upload(container.querySelector('input')!, [a, png('x.png')]);

    expect(onFiles).toHaveBeenCalledTimes(1);
    expect(onFiles).toHaveBeenCalledWith({ accepted: [a], rejection: 'JSON only.' });
  });

  it('tracks a drag over itself and takes the drop', () => {
    const onFiles = vi.fn();
    const { container } = render(
      <DropZone title="Drag a file here" accept=".json" onFiles={onFiles} />
    );
    const zone = zoneOf(container);
    const a = json('a.json');

    fireEvent.dragEnter(zone, { dataTransfer: dragOf(a) });
    expect(zone.dataset.dragStatus).toBe('accept');

    const over = createEvent.dragOver(zone, { dataTransfer: dragOf(a) });
    fireEvent(zone, over);
    expect(over.defaultPrevented).toBe(true);

    fireEvent.drop(zone, { dataTransfer: dragOf(a) });
    expect(zone.dataset.dragStatus).toBe('idle');
    expect(onFiles).toHaveBeenCalledWith({ accepted: [a], rejection: null });
  });

  it('shows why a drag would be refused in place of the title, and goes back when it leaves', () => {
    const { container } = render(
      <DropZone
        title="Drag a file here"
        accept="application/json"
        typeErrorMessage="JSON only."
        onFiles={() => {}}
      />
    );
    const zone = zoneOf(container);

    fireEvent.dragEnter(zone, { dataTransfer: dragOf(png('x.png')) });
    const live = zone.querySelector('[aria-live="polite"]')!;
    expect(zone.dataset.dragStatus).toBe('reject');
    expect(screen.getByText('JSON only.', { selector: 'p' })).toBeTruthy();
    expect(live.textContent).toBe('JSON only.');
    expect(screen.queryByText('Drag a file here')).toBeNull();

    fireEvent.dragLeave(zone, { dataTransfer: dragOf(png('x.png')) });
    expect(zone.dataset.dragStatus).toBe('idle');
    expect(screen.getByText('Drag a file here')).toBeTruthy();
    // Emptied, not given the title back: the title returning would be announced as news
    expect(live.textContent).toBe('');
  });

  it('ignores a drag that carries no files', () => {
    const { container } = render(<DropZone title="Drag a file here" onFiles={() => {}} />);
    const zone = zoneOf(container);

    fireEvent.dragEnter(zone, { dataTransfer: { types: ['text/plain'], items: [], files: [] } });
    expect(zone.dataset.dragStatus).toBe('idle');
  });

  it('shows a dragStatus from outside and leaves the drop to whoever drives it', () => {
    const onFiles = vi.fn();
    const { container } = render(
      <DropZone
        title="Drop to open"
        dragStatus={{ kind: 'reject', reason: 'Drop one file at a time.' }}
        onFiles={onFiles}
      />
    );
    const zone = zoneOf(container);

    expect(zone.dataset.dragStatus).toBe('reject');
    expect(screen.getByText('Drop one file at a time.', { selector: 'p' })).toBeTruthy();

    act(() => {
      fireEvent.drop(zone, { dataTransfer: dragOf(json('a.json')) });
    });
    expect(onFiles).not.toHaveBeenCalled();
  });

  it('opens a folder chooser with `directory`, and takes the files picked from it', async () => {
    const onFiles = vi.fn();
    const { container } = render(
      <DropZone title="Drag a folder here" directory multiple onFiles={onFiles} />
    );

    const input = container.querySelector('input')!;
    expect(input.hasAttribute('webkitdirectory')).toBe(true);
    // Safari's folder chooser would take several folders
    expect(input.multiple).toBe(false);
    expect(screen.getByRole('button', { name: 'Choose Folder' })).toBeTruthy();

    const file = Object.defineProperty(json('a.json'), 'webkitRelativePath', {
      value: 'folder/a.json',
    });
    await userEvent.upload(input, file);
    expect(onFiles).toHaveBeenCalledWith({ accepted: [file], rejection: null });

    fireEvent.change(input, { target: { files: [] } });
    expect(onFiles).toHaveBeenLastCalledWith({ accepted: [], rejection: 'This folder is empty.' });
  });

  it('opens a file chooser without `directory`', () => {
    const { container } = render(<DropZone title="Drag a file here" multiple onFiles={() => {}} />);
    expect(container.querySelector('input')!.hasAttribute('webkitdirectory')).toBe(false);
  });

  it('blocks a drag while disabled, so the browser does not open the file', () => {
    const props = { title: 'Drag a file here', onFiles: () => {} };
    const { container, rerender } = render(<DropZone {...props} disabled />);
    const zone = zoneOf(container);
    const fire = (type: 'dragEnter' | 'dragOver' | 'drop', dataTransfer: object) => {
      const event = createEvent[type](zone, { dataTransfer });
      fireEvent(zone, event);
      return event as DragEvent;
    };

    for (const type of ['dragEnter', 'dragOver', 'drop'] as const) {
      expect(fire(type, dragOf(json('a.json'))).defaultPrevented).toBe(true);
    }
    const files = { ...dragOf(json('a.json')), dropEffect: 'copy' };
    expect(fire('dragOver', files).dataTransfer!.dropEffect).toBe('none');

    const text = { types: ['text/plain'], items: [], files: [] };
    expect(fire('dragOver', text).defaultPrevented).toBe(false);

    // Whoever drives dragStatus takes the drop, so the zone must not block it
    rerender(<DropZone {...props} disabled dragStatus={{ kind: 'idle' }} />);
    expect(fire('dragOver', dragOf(json('a.json'))).defaultPrevented).toBe(false);
  });

  it('ignores clicks, drags and drops while disabled', async () => {
    const onFiles = vi.fn();
    const { container, rerender } = render(
      <DropZone title="Drag a file here" disabled onFiles={onFiles} />
    );
    const zone = zoneOf(container);
    const opened = vi.fn();
    container.querySelector('input')!.addEventListener('click', opened);

    expect(zone.hasAttribute('data-disabled')).toBe(true);
    expect(screen.getByRole<HTMLButtonElement>('button').disabled).toBe(true);

    await userEvent.click(screen.getByText('Drag a file here'));
    expect(opened).not.toHaveBeenCalled();

    const dataTransfer = dragOf(json('a.json'));
    fireEvent.dragEnter(zone, { dataTransfer });
    expect(zone.dataset.dragStatus).toBe('idle');
    fireEvent.drop(zone, { dataTransfer });
    expect(onFiles).not.toHaveBeenCalled();

    rerender(
      <DropZone
        title="Drag a file here"
        disabled
        dragStatus={{ kind: 'accept' }}
        onFiles={onFiles}
      />
    );
    expect(zone.dataset.dragStatus).toBe('idle');

    rerender(<DropZone title="Drag a file here" onFiles={onFiles} />);
    expect(zone.hasAttribute('data-disabled')).toBe(false);
    fireEvent.drop(zone, { dataTransfer });
    expect(onFiles).toHaveBeenCalledTimes(1);
  });
});
