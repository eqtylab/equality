import { useEffect, useId, useRef, type ReactNode } from 'react';
import { CircleAlert, FolderOpen, Upload } from 'lucide-react';

import { Button } from '@/components/button/button';
import styles from '@/components/drop-zone/drop-zone.module.css';
import { useFileDrop } from '@/hooks/use-file-drop';
import {
  carriesFiles,
  IDLE,
  sortFiles,
  type DropZoneDragStatus,
  type FileAcceptOptions,
  type FilesHandler,
} from '@/lib/file-accept';
import { cn } from '@/lib/utils';

export interface DropZoneProps extends FileAcceptOptions {
  /** Called once per drop or pick, with the files that match `accept` and, if any don't, a reason to show the user */
  onFiles: FilesHandler;
  /** The main prompt, such as "Drag a file here". Screen readers read it as the picker button's description */
  title: ReactNode;
  /** Supporting text below the prompt, such as the file types or sizes taken */
  description?: ReactNode;
  /** Show a button that opens the file picker; the whole zone becomes clickable too. Without it the zone can't be used from the keyboard */
  showUploadButton?: boolean;
  /** The picker button's label, which is also its accessible name. @default "Choose File", or "Choose Folder" with `directory` */
  uploadButtonLabel?: string;
  /** Drive the drag state from outside, when something larger than the zone, such as the whole page, takes the drop. Left unset, the zone tracks and takes drags over itself */
  dragStatus?: DropZoneDragStatus;
  /** Block drags and drops, ignore clicks and dim the zone, such as while an upload is in progress. With `dragStatus` set, drops are still left to whoever drives it */
  disabled?: boolean;
  className?: string;
}

const INTERACTIVE = 'a[href], button, input, select, textarea, label, summary, [role="button"]';

const DropZone = ({
  onFiles,
  accept,
  multiple = false,
  directory = false,
  typeErrorMessage,
  title,
  description,
  showUploadButton = true,
  uploadButtonLabel = directory ? 'Choose Folder' : 'Choose File',
  dragStatus: controlledStatus,
  disabled = false,
  className,
}: DropZoneProps) => {
  const zone = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const titleId = `${id}-title`;
  const descriptionId = `${id}-description`;
  const options = { accept, multiple, directory, typeErrorMessage };
  const ownStatus = useFileDrop(
    zone,
    options,
    onFiles,
    controlledStatus === undefined && !disabled
  );
  const blocksDrops = disabled && controlledStatus === undefined;
  useEffect(() => {
    const element = zone.current;
    if (!element || !blocksDrops) return;

    // Left alone, the browser opens a file dropped here, which can replace the app mid-upload
    const block = (event: DragEvent) => {
      if (!carriesFiles(event.dataTransfer) || event.defaultPrevented) return;
      event.preventDefault();
      event.dataTransfer!.dropEffect = 'none';
    };
    // Not React's onDragOver and so on: those run after a target the zone sits in has taken the drag
    const types = ['dragenter', 'dragover', 'drop'] as const;
    for (const type of types) element.addEventListener(type, block);
    return () => {
      for (const type of types) element.removeEventListener(type, block);
    };
  }, [blocksDrops]);

  const status = disabled ? IDLE : (controlledStatus ?? ownStatus);
  const PickerIcon = directory ? FolderOpen : Upload;

  const rejection = status.kind === 'reject' ? status.reason : null;

  return (
    <div
      ref={zone}
      className={cn(
        styles['drop-zone'],
        showUploadButton && styles['drop-zone--picker'],
        className
      )}
      data-drag-status={status.kind}
      data-disabled={disabled ? '' : undefined}
      data-slot="drop-zone"
      onClick={(event) => {
        if (disabled || !showUploadButton) return;
        if ((event.target as Element).closest(INTERACTIVE)) return;
        input.current?.click();
      }}
    >
      <svg className={styles['active-border']} aria-hidden="true">
        {/* rx: the zone's 8px radius less 1px, as the stroke's centre line sits 1px inside it */}
        <rect width="100%" height="100%" rx="7" />
      </svg>

      <div className={styles['prompt']}>
        <div className={styles['icon']}>
          {rejection ? <CircleAlert aria-hidden="true" /> : <PickerIcon aria-hidden="true" />}
        </div>
        <p id={titleId} className={styles['title']}>
          {rejection ?? title}
        </p>
      </div>
      {/* Its own region, not aria-live on the title: that announced the title again each time a refused drag left */}
      <span className={styles['announcement']} aria-live="polite">
        {rejection}
      </span>

      {showUploadButton && (
        <div className={styles['picker']}>
          <span className={styles['or']}>or</span>
          <Button
            type="button"
            variant="primary"
            size="sm"
            prefix={<PickerIcon />}
            disabled={disabled}
            aria-describedby={description ? `${titleId} ${descriptionId}` : titleId}
            onClick={() => input.current?.click()}
          >
            {uploadButtonLabel}
          </Button>
          {/* The button stands in for this: a file input's own name and "No file chosen" can't be styled or relabelled */}
          <input
            ref={input}
            type="file"
            accept={accept}
            // Safari's folder chooser takes several folders when this is set
            multiple={multiple && !directory}
            // Spread, as React's types don't have it
            {...(directory && { webkitdirectory: '' })}
            disabled={disabled}
            className={styles['input']}
            tabIndex={-1}
            aria-hidden="true"
            onChange={(event) => {
              const files = Array.from(event.target.files ?? []);
              // A change with no files is an empty folder, which needs its message
              if (files.length > 0 || directory) onFiles(sortFiles(files, options));
              // Without this, picking the same file again fires no change event
              event.target.value = '';
            }}
          />
        </div>
      )}

      {description && (
        <p id={descriptionId} className={styles['description']}>
          {description}
        </p>
      )}
    </div>
  );
};

export { DropZone };
