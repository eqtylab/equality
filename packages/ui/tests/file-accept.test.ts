import { expect, test, vi } from 'vitest';

import { carriesFiles, dragStatusFor, sortFiles } from '@/lib/file-accept';

const json = (name: string) => new File(['{}'], name, { type: 'application/json' });
const png = (name: string) => new File(['x'], name, { type: 'image/png' });
const options = { accept: '.json,application/json', typeErrorMessage: 'JSON only.' };

// jsdom has no DataTransfer. Mid-drag, only each item's kind and MIME type are readable,
// and that's all `dragStatusFor` looks at.
const dragOf = (...files: File[]) =>
  ({ items: files.map((file) => ({ kind: 'file', type: file.type })) }) as unknown as DataTransfer;

test('without `multiple`, several files are refused', () => {
  expect(sortFiles([json('a.json'), json('b.json')], options)).toEqual({
    accepted: [],
    rejection: 'Drop one file at a time.',
  });
});

test('with `multiple`, every matching file is accepted', () => {
  const files = [json('a.json'), json('b.json')];
  expect(sortFiles(files, { ...options, multiple: true })).toEqual({
    accepted: files,
    rejection: null,
  });
});

test('a mixed drop keeps the matches and explains the rest', () => {
  const a = json('a.json');
  expect(sortFiles([a, png('x.png')], { ...options, multiple: true })).toEqual({
    accepted: [a],
    rejection: 'JSON only.',
  });
});

// A `.json` file with no MIME type, as macOS reports it, still counts by its name.
test('matches by extension when the type is blank', () => {
  const untyped = new File(['{}'], 'a.json');
  expect(sortFiles([untyped], options).accepted).toEqual([untyped]);
});

test('a drag is accepted while any of its files might match', () => {
  expect(
    dragStatusFor(dragOf(json('a.json'), png('x.png')), { ...options, multiple: true }).kind
  ).toBe('accept');
  expect(
    dragStatusFor(dragOf(png('x.png'), png('y.png')), { ...options, multiple: true }).kind
  ).toBe('reject');
  expect(dragStatusFor(dragOf(json('a.json'), json('b.json')), options).kind).toBe('reject');
});

// Windows can report a `.json` file as text/plain, and the drop still has its name to judge.
test("a drag isn't refused for a type the platform reports when it doesn't know one", () => {
  const typed = (type: string) => new File(['{}'], 'a.json', { type });
  expect(dragStatusFor(dragOf(typed('text/plain')), options).kind).toBe('accept');
  expect(dragStatusFor(dragOf(typed('application/octet-stream')), options).kind).toBe('accept');
  expect(dragStatusFor(dragOf(typed('')), options).kind).toBe('accept');
});

test("a drag that started on the page doesn't count as files", () => {
  const drag = { types: ['Files', 'text/uri-list'] } as unknown as DataTransfer;
  expect(carriesFiles(drag)).toBe(true);

  window.dispatchEvent(new Event('dragstart'));
  expect(carriesFiles(drag)).toBe(false);
  window.dispatchEvent(new Event('dragend'));
  expect(carriesFiles(drag)).toBe(true);
});

const fileDrag = { types: ['Files'] } as unknown as DataTransfer;

test('a dragstart that the page cancels leaves later file drags counting', () => {
  vi.useFakeTimers();
  const image = document.body.appendChild(document.createElement('img'));
  image.addEventListener('dragstart', (event) => event.preventDefault());

  image.dispatchEvent(new Event('dragstart', { bubbles: true, cancelable: true }));
  vi.runAllTimers();
  expect(carriesFiles(fileDrag)).toBe(true);

  image.remove();
  vi.useRealTimers();
});

// The dragend of an element removed mid-drag never reaches the window
test('a press after a drag with no dragend leaves later file drags counting', () => {
  window.dispatchEvent(new Event('dragstart'));
  expect(carriesFiles(fileDrag)).toBe(false);
  window.dispatchEvent(new Event('pointerdown'));
  expect(carriesFiles(fileDrag)).toBe(true);
});
