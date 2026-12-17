/** What a file dragged over a drop target would do if dropped */
export type DropZoneDragStatus =
  | { kind: 'idle' }
  | { kind: 'accept' }
  | { kind: 'reject'; reason: string };

export const IDLE: DropZoneDragStatus = { kind: 'idle' };

/** Dropped, picked or pasted files, split into those that can be used and why any others can't */
export type SortedFiles = { accepted: File[]; rejection: string | null };

/** Takes one drop, pick or paste at a time, so all its files can be dealt with together */
export type FilesHandler = (files: SortedFiles) => void;

export interface FileAcceptOptions {
  /** Extensions and MIME types to take, as on `<input type="file">`. List both for each format, such as `.json,application/json` */
  accept?: string;
  /** Take several files at once, like `<input multiple>`, and the files inside any folder dropped. Otherwise folders, and more than one file, are refused */
  multiple?: boolean;
  /** Take one folder and hand over the files inside it. The picker opens a folder chooser, and loose files are refused. Implies `multiple` */
  directory?: boolean;
  /** Shown when a file doesn't match `accept` */
  typeErrorMessage?: string;
}

const ONE_FILE_MESSAGE = 'Drop one file at a time.';
const NO_FOLDERS_MESSAGE = 'Drop a file, not a folder.';
const ONE_FOLDER_MESSAGE = 'Drop one folder at a time.';
const FOLDER_ONLY_MESSAGE = 'Drop a folder, not separate files.';
const EMPTY_FOLDER_MESSAGE = 'This folder is empty.';
const UNREADABLE_FOLDER_MESSAGE = "Some files in this folder couldn't be read.";
const DEFAULT_TYPE_MESSAGE = "This file type isn't supported.";

// What a platform reports for a type it doesn't know: Windows can call a .json file text/plain.
// Ruling a drag out on one of these refuses files whose names match
const UNKNOWN_TYPES = new Set(['', 'text/plain', 'application/octet-stream']);

// Files the operating system writes by itself. Don't widen this to every name starting with a dot:
// uploading .claude, .agents or .env.example is a real use, and they would vanish with no message
const SYSTEM_FILE = /^(\.DS_Store|\._.*|Thumbs\.db|desktop\.ini)$/;

const isSystemFile = ({ name }: { name: string }) => SYSTEM_FILE.test(name);

const acceptList = (accept: string | undefined) =>
  (accept ?? '')
    .split(',')
    .map((entry) => entry.trim().toLowerCase())
    .filter(Boolean);

const matchesMimeType = (type: string, pattern: string) =>
  pattern.endsWith('/*') ? type.startsWith(pattern.slice(0, -1)) : type === pattern;

const fileMatchesAccept = (file: File, accept?: string) => {
  const patterns = acceptList(accept);
  if (patterns.length === 0) return true;

  const name = file.name.toLowerCase();
  const type = file.type.toLowerCase();
  return patterns.some((pattern) =>
    pattern.startsWith('.') ? name.endsWith(pattern) : matchesMimeType(type, pattern)
  );
};

const refuse = (rejection: string): SortedFiles => ({ accepted: [], rejection });

const refusalFor = (
  looseFiles: number,
  folders: number,
  { multiple, directory }: FileAcceptOptions
) => {
  if (directory) {
    if (looseFiles > 0) return FOLDER_ONLY_MESSAGE;
    return folders > 1 ? ONE_FOLDER_MESSAGE : null;
  }
  if (multiple) return null;
  if (folders > 0) return NO_FOLDERS_MESSAGE;
  return looseFiles > 1 ? ONE_FILE_MESSAGE : null;
};

// Optional, as jsdom's File has no webkitRelativePath and apps test their uploads there
const folderOf = (file: File) => file.webkitRelativePath?.split('/')[0] ?? '';

const foldersOf = (files: File[]) => new Set(files.map(folderOf).filter(Boolean));

/**
 * Splits dropped, picked or pasted files into those that match `accept` and, if any don't, the
 * reason to show for them. Several files are refused outright unless `multiple` is set, and files
 * from a folder, which have a `webkitRelativePath`, unless `multiple` or `directory` is. System
 * files such as `.DS_Store` are left out without a reason.
 */
export const sortFiles = (files: File[], options: FileAcceptOptions): SortedFiles => {
  const { accept, directory = false, typeErrorMessage } = options;
  const kept = files.filter((file) => !isSystemFile(file));
  const folders = foldersOf(files);

  const refusal = refusalFor(kept.filter((file) => !folderOf(file)).length, folders.size, options);
  if (refusal) return refuse(refusal);

  const accepted = kept.filter((file) => fileMatchesAccept(file, accept));
  if (accepted.length < kept.length) {
    return { accepted, rejection: typeErrorMessage ?? DEFAULT_TYPE_MESSAGE };
  }
  const hasEmptyFolder = foldersOf(kept).size < folders.size || (directory && kept.length === 0);
  return { accepted, rejection: hasEmptyFolder ? EMPTY_FOLDER_MESSAGE : null };
};

const readDirectory = async (directory: FileSystemDirectoryEntry) => {
  const reader = directory.createReader();
  const entries: FileSystemEntry[] = [];
  // Each call returns only the next batch, 100 in Chrome, and an empty one marks the end
  for (;;) {
    const batch = await new Promise<FileSystemEntry[]>((resolve, reject) =>
      reader.readEntries(resolve, reject)
    );
    if (batch.length === 0) return entries;
    entries.push(...batch);
  }
};

const filesIn = async (entry: FileSystemEntry): Promise<File[]> => {
  if (entry.isDirectory) {
    const entries = await readDirectory(entry as FileSystemDirectoryEntry);
    return (await Promise.all(entries.map(filesIn))).flat();
  }
  const file = await new Promise<File>((resolve, reject) =>
    (entry as FileSystemFileEntry).file(resolve, reject)
  );
  // The path the folder picker would give it; File has only a getter, so it can't be assigned
  Object.defineProperty(file, 'webkitRelativePath', { value: entry.fullPath.slice(1) });
  return [file];
};

/**
 * Sorts a drop as `sortFiles` does, with each folder in it replaced by the files inside. Call it
 * in the `drop` handler itself, as the browser empties `dataTransfer` once the event is over. Only
 * a drop with a folder in it returns a promise, which never rejects.
 */
export const sortDrop = (
  dataTransfer: DataTransfer,
  options: FileAcceptOptions
): SortedFiles | Promise<SortedFiles> => {
  const folders: FileSystemEntry[] = [];
  const looseItems: DataTransferItem[] = [];
  for (const item of Array.from(dataTransfer.items)) {
    if (item.kind !== 'file') continue;
    // Optional, as the DataTransfer stand-ins apps test with may not have it
    const entry = item.webkitGetAsEntry?.();
    if (entry?.isDirectory) folders.push(entry);
    else looseItems.push(item);
  }
  if (folders.length === 0) return sortFiles(Array.from(dataTransfer.files), options);

  const loose = looseItems.flatMap((item) => item.getAsFile() ?? []);

  // Checked before the walk too: an empty folder has no files for sortFiles to count it by
  const refusal = refusalFor(
    loose.filter((file) => !isSystemFile(file)).length,
    folders.length,
    options
  );
  if (refusal) return refuse(refusal);

  return Promise.all(folders.map(filesIn)).then(
    (contents) => {
      const { accepted, rejection } = sortFiles([...loose, ...contents.flat()], options);
      const hasEmptyFolder = contents.some((files) => files.length === 0);
      return {
        accepted,
        rejection: rejection ?? (hasEmptyFolder ? EMPTY_FOLDER_MESSAGE : null),
      };
    },
    () => refuse(UNREADABLE_FOLDER_MESSAGE)
  );
};

// Mid-drag the browser reveals each file's MIME type but not its name, so a file is ruled out
// only by a type the platform knows; the drop checks names too
export const dragStatusFor = (
  dataTransfer: DataTransfer,
  { accept, multiple = false, directory = false, typeErrorMessage }: FileAcceptOptions
): DropZoneDragStatus => {
  const files = Array.from(dataTransfer.items).filter((item) => item.kind === 'file');
  if (directory) {
    // Nothing tells a folder from a file until the drop, and a folder named site.js is reported as
    // text/javascript, so only the count can rule a drag out
    return files.length > 1 ? { kind: 'reject', reason: ONE_FOLDER_MESSAGE } : { kind: 'accept' };
  }
  if (!multiple && files.length > 1) return { kind: 'reject', reason: ONE_FILE_MESSAGE };

  const types = acceptList(accept).filter((pattern) => !pattern.startsWith('.'));
  const mayMatch = (type: string) => {
    const known = type.toLowerCase();
    return (
      UNKNOWN_TYPES.has(known) ||
      types.length === 0 ||
      types.some((pattern) => matchesMimeType(known, pattern))
    );
  };
  // Some browsers list no files mid-drag; refusing then would refuse every drag in them
  return files.length === 0 || files.some((file) => mayMatch(file.type))
    ? { kind: 'accept' }
    : { kind: 'reject', reason: typeErrorMessage ?? DEFAULT_TYPE_MESSAGE };
};

// Dragging an image on the page lists "Files" too, so a drag that started here isn't one.
// At load, not on mount, as a target mounted mid-drag has already missed dragstart
let dragStartedOnPage = false;
if (typeof window !== 'undefined') {
  const endPageDrag = () => (dragStartedOnPage = false);
  window.addEventListener(
    'dragstart',
    (event) => {
      dragStartedOnPage = true;
      // No dragend follows a cancelled dragstart; left set, the flag turns every drop target off.
      // Deferred, as the handler that cancels it runs after this one
      setTimeout(() => event.defaultPrevented && endPageDrag());
    },
    true
  );
  window.addEventListener('dragend', endPageDrag, true);
  // Nor does dragend reach the window if the dragged element was removed. No pointer events fire
  // during a drag, so a new press means the last one is over
  window.addEventListener('pointerdown', endPageDrag, true);
}

export const carriesFiles = (dataTransfer: DataTransfer | null) =>
  !dragStartedOnPage && (dataTransfer?.types.includes('Files') ?? false);
