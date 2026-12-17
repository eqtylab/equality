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

// What a picked or dropped folder gives each file. jsdom's File has no webkitRelativePath
const inFolder = (path: string) =>
  Object.defineProperty(new File(['x'], path.split('/').pop()!), 'webkitRelativePath', {
    value: path,
  });

const NO_FOLDERS = { accepted: [], rejection: 'Drop a file, not a folder.' };
const EMPTY = { accepted: [], rejection: 'This folder is empty.' };

test('a single-file zone refuses a folder, whatever it holds', () => {
  expect(sortFiles([inFolder('a/one.json')], options)).toEqual(NO_FOLDERS);
  expect(sortFiles([inFolder('a/one.json'), inFolder('a/two.json')], options)).toEqual(NO_FOLDERS);
  expect(sortFiles([inFolder('a/.DS_Store')], options)).toEqual(NO_FOLDERS);
});

test('a `multiple` zone takes any mix of files and folders', () => {
  const files = [json('loose.json'), inFolder('a/one.json'), inFolder('b/sub/two.json')];
  expect(sortFiles(files, { ...options, multiple: true })).toEqual({
    accepted: files,
    rejection: null,
  });
});

test('a `directory` zone takes one folder and nothing else', () => {
  const files = [inFolder('a/one.json'), inFolder('a/sub/two.json')];
  expect(sortFiles(files, { directory: true })).toEqual({ accepted: files, rejection: null });

  expect(sortFiles([json('a.json')], { directory: true })).toEqual({
    accepted: [],
    rejection: 'Drop a folder, not separate files.',
  });
  expect(sortFiles([...files, json('a.json')], { directory: true })).toEqual({
    accepted: [],
    rejection: 'Drop a folder, not separate files.',
  });
  expect(sortFiles([...files, inFolder('b/three.json')], { directory: true })).toEqual({
    accepted: [],
    rejection: 'Drop one folder at a time.',
  });
});

test('`accept` is checked against every file in a folder', () => {
  const match = inFolder('a/sub/one.json');
  expect(sortFiles([match, inFolder('a/x.png')], { ...options, directory: true })).toEqual({
    accepted: [match],
    rejection: 'JSON only.',
  });
});

test('system files are left out without a rejection, with and without `accept`', () => {
  const match = inFolder('a/one.json');
  const files = [
    match,
    ...['.DS_Store', '._one.json', 'sub/Thumbs.db', 'desktop.ini'].map((name) =>
      inFolder(`a/${name}`)
    ),
  ];
  const sorted = { accepted: [match], rejection: null };
  expect(sortFiles(files, { directory: true })).toEqual(sorted);
  expect(sortFiles(files, { ...options, directory: true })).toEqual(sorted);

  const loose = json('a.json');
  expect(sortFiles([loose, new File(['x'], '.DS_Store')], options)).toEqual({
    accepted: [loose],
    rejection: null,
  });
});

test('a folder holding only system files counts as empty', () => {
  expect(sortFiles([inFolder('a/.DS_Store')], { directory: true })).toEqual(EMPTY);
  expect(sortFiles([inFolder('a/.DS_Store')], { multiple: true })).toEqual(EMPTY);

  const loose = json('a.json');
  expect(sortFiles([loose, inFolder('a/.DS_Store')], { multiple: true })).toEqual({
    accepted: [loose],
    rejection: 'This folder is empty.',
  });
});

test('a `directory` zone given no files, as from an empty folder in the picker, says so', () => {
  expect(sortFiles([], { directory: true })).toEqual(EMPTY);
});

test('hidden files and folders are kept, and checked against `accept` like any other', () => {
  const files = [
    inFolder('skill/.claude/settings.json'),
    inFolder('skill/.env.example'),
    inFolder('skill/.git/HEAD'),
    // Only the exact names are system files
    inFolder('skill/.my_DS_Store'),
    inFolder('skill/.DS_Store.json'),
    inFolder('skill/.DS_Store/notes.md'),
  ];
  expect(sortFiles(files, { directory: true })).toEqual({ accepted: files, rejection: null });

  const agents = [inFolder('.agents/skills/a/SKILL.md')];
  expect(sortFiles(agents, { directory: true })).toEqual({ accepted: agents, rejection: null });

  const env = inFolder('skill/.env.example');
  expect(sortFiles([env, inFolder('skill/.env')], { accept: '.example', directory: true })).toEqual(
    { accepted: [env], rejection: "This file type isn't supported." }
  );
});

test('a drag over a `directory` zone is refused only for carrying several things', () => {
  const directory = { ...options, directory: true };
  // A folder named site.js is reported as text/javascript
  const folder = new File([], 'site.js', { type: 'text/javascript' });
  expect(dragStatusFor(dragOf(folder), directory)).toEqual({ kind: 'accept' });
  expect(dragStatusFor(dragOf(folder, folder), directory)).toEqual({
    kind: 'reject',
    reason: 'Drop one folder at a time.',
  });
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
