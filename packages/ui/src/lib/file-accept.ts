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
  /** Take several files at once, like `<input multiple>`. Otherwise more than one is refused */
  multiple?: boolean;
  /** Shown when a file doesn't match `accept` */
  typeErrorMessage?: string;
}

const ONE_FILE_MESSAGE = 'Drop one file at a time.';
const DEFAULT_TYPE_MESSAGE = "This file type isn't supported.";

// What a platform reports for a type it doesn't know: Windows can call a .json file text/plain.
// Ruling a drag out on one of these refuses files whose names match
const UNKNOWN_TYPES = new Set(['', 'text/plain', 'application/octet-stream']);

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

/**
 * Splits dropped, picked or pasted files into those that match `accept` and, if any don't, the
 * reason to show for them. Several files are refused outright unless `multiple` is set.
 */
export const sortFiles = (
  files: File[],
  { accept, multiple = false, typeErrorMessage }: FileAcceptOptions
): SortedFiles => {
  if (!multiple && files.length > 1) return { accepted: [], rejection: ONE_FILE_MESSAGE };

  const accepted = files.filter((file) => fileMatchesAccept(file, accept));
  const rejection =
    accepted.length < files.length ? (typeErrorMessage ?? DEFAULT_TYPE_MESSAGE) : null;
  return { accepted, rejection };
};

// Mid-drag the browser reveals each file's MIME type but not its name, so a file is ruled out
// only by a type the platform knows; the drop checks names too
export const dragStatusFor = (
  dataTransfer: DataTransfer,
  { accept, multiple = false, typeErrorMessage }: FileAcceptOptions
): DropZoneDragStatus => {
  const files = Array.from(dataTransfer.items).filter((item) => item.kind === 'file');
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
