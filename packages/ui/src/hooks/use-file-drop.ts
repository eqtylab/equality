import { useEffect, useRef, useState, type RefObject } from 'react';

import {
  carriesFiles,
  dragStatusFor,
  IDLE,
  sortDrop,
  type DropZoneDragStatus,
  type FileAcceptOptions,
  type FilesHandler,
  type SortedFiles,
} from '@/lib/file-accept';

/**
 * Makes `target` a drop target for files, handing each drop to `onFiles` in one go, once any folder
 * in it has been read. Returns what the file being dragged over it would do if dropped. Pass
 * `enabled: false` to leave drags to something else, such as a larger target the element sits in.
 */
export const useFileDrop = (
  target: RefObject<EventTarget | null>,
  { accept, multiple = false, directory = false, typeErrorMessage }: FileAcceptOptions,
  onFiles: FilesHandler,
  enabled = true
): DropZoneDragStatus => {
  const [status, setStatus] = useState<DropZoneDragStatus>(IDLE);
  // Read when a drop lands: a handler in the effect's dependencies would re-subscribe mid-drag
  const onFilesRef = useRef(onFiles);
  useEffect(() => {
    onFilesRef.current = onFiles;
  });

  useEffect(() => {
    const element = target.current;
    if (!element || !enabled) return;

    const options = { accept, multiple, directory, typeErrorMessage };
    // Enter and leave fire for every element crossed; without the count the status flickers
    let depth = 0;
    // A folder takes time to read, so its files can arrive after a newer drop or after the cleanup
    let latestDrop = 0;

    const handlers: Record<string, (event: DragEvent) => void> = {
      dragenter: (event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        depth += 1;
        // Over a target nested inside this one, which the drop would go to
        if (event.defaultPrevented) {
          setStatus(IDLE);
          return;
        }
        event.preventDefault();
        setStatus(dragStatusFor(event.dataTransfer!, options));
      },
      dragover: (event) => {
        // Setting dropEffect over a nested target would overrule it, and 'none' blocks its drop
        if (!carriesFiles(event.dataTransfer) || event.defaultPrevented) return;
        // Without this the browser opens the file in place of the app
        event.preventDefault();
        const { kind } = dragStatusFor(event.dataTransfer!, options);
        event.dataTransfer!.dropEffect = kind === 'accept' ? 'copy' : 'none';
      },
      dragleave: (event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        depth = Math.max(0, depth - 1);
        if (depth === 0) setStatus(IDLE);
      },
      drop: (event) => {
        if (!carriesFiles(event.dataTransfer)) return;
        depth = 0;
        setStatus(IDLE);
        // A target nested inside this one already took it
        if (event.defaultPrevented) return;

        // Also tells any target this one is nested in that the drop has been dealt with
        event.preventDefault();
        const drop = ++latestDrop;
        const deliver = (files: SortedFiles) => {
          if (drop === latestDrop) onFilesRef.current(files);
        };
        const sorted = sortDrop(event.dataTransfer!, options);
        if (sorted instanceof Promise) void sorted.then(deliver);
        else deliver(sorted);
      },
    };

    for (const [type, handler] of Object.entries(handlers))
      element.addEventListener(type, handler as EventListener);
    return () => {
      latestDrop += 1;
      setStatus(IDLE);
      for (const [type, handler] of Object.entries(handlers)) {
        element.removeEventListener(type, handler as EventListener);
      }
    };
  }, [target, enabled, accept, multiple, directory, typeErrorMessage]);

  return status;
};
