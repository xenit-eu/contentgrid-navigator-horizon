import * as React from "react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CloudArrowUpIcon as CloudArrowUp,
  EyeIcon as Eye,
  FileTextIcon as FileText,
  UploadSimpleIcon as UploadSimple,
  XIcon as X,
} from "@phosphor-icons/react";
import { cn } from "../../lib/utils";
import { Badge } from "../../primitives/badge";
import { Button, buttonVariants } from "../../primitives/button";
import { TooltipProvider } from "../../primitives/tooltip";
import { ToolbarIconButton } from "../toolbar-icon-button";

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  const size = bytes / Math.pow(1024, i);
  return `${size.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function dropZoneStateClassName(isDragActive: boolean, previewed: boolean): string {
  if (isDragActive) return "border-primary bg-primary/10";
  if (previewed) return "border-solid border-primary bg-selected";
  return "border-primary/40 bg-primary/[0.03] hover:border-primary hover:bg-primary/5 aria-invalid:border-destructive";
}

// ---------------------------------------------------------------------------
// Selected file
// ---------------------------------------------------------------------------

/** What the zone shows of a file: a picked `File`, or a file already stored on the server. */
export interface FileSummary {
  readonly name: string;
  /** Size in bytes. */
  readonly size: number;
  /** Media type; empty when unknown. */
  readonly type: string;
}

interface SelectedFileProps {
  file: FileSummary;
  disabled: boolean;
  previewed: boolean;
  compact: boolean;
  uploadProgress?: number;
  onPreview?: () => void;
  onFileClick?: () => void;
  onRemove: () => void;
  onReplace: () => void;
  textActions: boolean;
  previewedCaption?: string;
}

function SelectedFile({
  file,
  disabled,
  previewed,
  compact,
  uploadProgress,
  onPreview,
  onFileClick,
  onRemove,
  onReplace,
  textActions,
  previewedCaption,
}: Readonly<SelectedFileProps>) {
  const isUploading = uploadProgress !== undefined;
  // Stops at 99% until the server has confirmed the upload.
  const shownPercentage = isUploading ? Math.min(uploadProgress, 99) : 0;
  const uploadingCaption = isUploading && `Uploading… ${shownPercentage}%`;
  // The caption doubles as a progress bar for assistive technology.
  const progressbarProps = {
    role: "progressbar",
    "aria-valuemin": 0,
    "aria-valuemax": 100,
    "aria-valuenow": shownPercentage,
    "aria-label": `Uploading ${file.name}`,
  } as const;
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  // A thumbnail only for a picked image in the full card: a stored file's bytes are not loaded
  // here, and the compact card shows an icon.
  useEffect(() => {
    if (compact || !(file instanceof Blob) || !file.type.startsWith("image/")) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, compact]);

  const canChangeFile = !disabled && !isUploading;
  // Each name starts with the visible word and adds the file, so a screen reader can tell the
  // buttons of several file fields apart.
  const textButtons = (
    <>
      {onPreview && (
        <Button
          type="button"
          variant="outline"
          size="xs"
          aria-label={`Preview ${file.name}`}
          onClick={onPreview}
        >
          Preview
        </Button>
      )}
      {canChangeFile && (
        <>
          <Button
            type="button"
            variant="outline"
            size="xs"
            aria-label={`Replace ${file.name}`}
            onClick={onReplace}
          >
            Replace
          </Button>
          <Button
            type="button"
            variant="destructive-outline"
            size="xs"
            aria-label={`Remove ${file.name}`}
            onClick={onRemove}
          >
            Remove
          </Button>
        </>
      )}
    </>
  );
  const iconButtons = (
    <TooltipProvider>
      {onPreview && (
        <ToolbarIconButton label="Preview file" onClick={onPreview}>
          <Eye className="h-4 w-4" />
        </ToolbarIconButton>
      )}
      {canChangeFile && (
        <ToolbarIconButton label="Remove file" onClick={onRemove}>
          <X className="h-4 w-4" />
        </ToolbarIconButton>
      )}
    </TooltipProvider>
  );
  // The text buttons are one group, so they stay together when the card wraps them.
  const actions = textActions ? (
    <span className="ml-auto flex shrink-0 items-center gap-1.5">{textButtons}</span>
  ) : (
    iconButtons
  );

  // The file's details are a button when `onFileClick` is given, else plain content. Next to text
  // actions they keep at least 12rem, and on a narrower card the actions wrap onto their own line.
  const detailsWidth = textActions ? "flex-[1_1_12rem]" : "flex-1";
  const withClick = (details: React.ReactNode) =>
    onFileClick ? (
      <button
        type="button"
        aria-current={previewed || undefined}
        onClick={onFileClick}
        className={cn(
          "flex min-w-0 cursor-pointer items-center gap-3 rounded-sm text-left outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
          detailsWidth,
        )}
      >
        {details}
      </button>
    ) : (
      <div className={cn("flex min-w-0 items-center gap-3", detailsWidth)}>{details}</div>
    );

  // Two short lines next to a small icon tile: roomier than one line, far smaller than the full card.
  if (compact) {
    return (
      <div
        className={cn(
          "flex items-center gap-3 rounded-lg border bg-card py-2 pr-1.5 pl-2",
          textActions && "flex-wrap",
          previewed && "border-primary bg-selected",
        )}
      >
        {withClick(
          <>
            <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
              <FileText className="size-5" aria-hidden />
            </span>
            <span className="block min-w-0 flex-1">
              <span className="block truncate text-sm leading-5 font-medium" title={file.name}>
                {file.name}
              </span>
              <span className="flex min-w-0 items-center gap-1 text-xs leading-4 text-muted-foreground">
                {uploadingCaption ? (
                  <span className="tabular-nums" {...progressbarProps}>
                    {uploadingCaption}
                  </span>
                ) : (
                  <>
                    <span className="shrink-0 tabular-nums">{formatFileSize(file.size)}</span>
                    {previewed && previewedCaption ? (
                      <span className="truncate">· {previewedCaption}</span>
                    ) : (
                      file.type && <span className="truncate">· {file.type}</span>
                    )}
                  </>
                )}
              </span>
            </span>
          </>,
        )}
        {actions}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "flex items-center gap-3 rounded-md border p-3",
        textActions && "flex-wrap",
        previewed && "border-primary bg-selected",
      )}
    >
      {withClick(
        <>
          {previewUrl ? (
            <img
              src={previewUrl}
              alt="Preview"
              className="h-20 w-20 shrink-0 rounded object-cover"
            />
          ) : (
            <UploadSimple className="h-5 w-5 text-muted-foreground" />
          )}
          <span className="block min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{file.name}</span>
            <span className="mt-0.5 flex items-center gap-2">
              {uploadingCaption ? (
                <span className="text-xs text-muted-foreground tabular-nums" {...progressbarProps}>
                  {uploadingCaption}
                </span>
              ) : (
                <>
                  <span className="text-xs whitespace-nowrap text-muted-foreground">
                    {formatFileSize(file.size)}
                  </span>
                  {file.type && (
                    <Badge variant="outline" className="text-xs shrink-0">
                      {file.type}
                    </Badge>
                  )}
                </>
              )}
            </span>
          </span>
        </>,
      )}
      {actions}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Public types
// ---------------------------------------------------------------------------

export interface FileUploadZoneProps {
  /** The picked or stored file, or null when there is none. */
  file: FileSummary | null;
  /** Called when the user selects or removes a file */
  onFileChange: (file: File | null) => void;
  /**
   * Optional MIME type accept filter, e.g. `{ "application/pdf": [".pdf"] }`.
   * Passed to the hidden `<input>` accept attribute (only keys are used).
   */
  accept?: Record<string, string[]>;
  /** Set on the drop-zone button, so a surrounding `<label htmlFor>` targets it. */
  id?: string;
  /** Blocks picking, dropping and removing a file. */
  disabled?: boolean;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  onFocus?: () => void;
  onBlur?: () => void;
  /** Opens the file's preview; a selected file gets a "Preview file" button that calls it. */
  onPreview?: () => void;
  /** Called when the user clicks the picked file; makes the file a button. */
  onFileClick?: () => void;
  /** Marks the zone as the selected one of several, e.g. the one whose file is shown elsewhere. */
  previewed?: boolean;
  /** Said in place of the file's type on the previewed compact card, e.g. "shown on the right". */
  previewedCaption?: string;
  /** Shows the file's actions as text buttons (Preview, Replace, Remove) instead of icons. Replace
   * picks another file in place of this one. */
  textActions?: boolean;
  /** Shrinks the empty drop zone to a single line as tall as a text input, and the selected file
   * to a two-line card. */
  compact?: boolean;
  /** Makes the empty drop zone fill its container. */
  fill?: boolean;
  /** While the file is being uploaded, its progress (0–100): shown in place of its size and type,
   * and the file can't be removed. */
  uploadProgress?: number;
}

// ---------------------------------------------------------------------------
// Main export
// ---------------------------------------------------------------------------

export function FileUploadZone({
  file,
  onFileChange,
  accept,
  id,
  disabled = false,
  "aria-invalid": ariaInvalid,
  "aria-describedby": ariaDescribedBy,
  onFocus,
  onBlur,
  onPreview,
  onFileClick,
  previewed = false,
  previewedCaption,
  textActions = false,
  compact = false,
  fill = false,
  uploadProgress,
}: Readonly<FileUploadZoneProps>) {
  const inputRef = useRef<HTMLInputElement>(null);
  const dropZoneRef = useRef<HTMLButtonElement>(null);
  const focusDropZoneRef = useRef(false);
  const [isDragActive, setIsDragActive] = useState(false);

  // Build the accept string for the hidden file input
  const acceptString = accept ? Object.keys(accept).join(",") : undefined;

  // The remove button unmounts with the file, so hand its focus to the drop zone that replaces it.
  useEffect(() => {
    const shouldFocus = focusDropZoneRef.current;
    focusDropZoneRef.current = false;
    if (!file && shouldFocus) dropZoneRef.current?.focus();
  }, [file]);

  const handleDragOver = useCallback((e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragActive(true);
  }, []);

  const handleDragLeave = useCallback(() => {
    setIsDragActive(false);
  }, []);

  const handleDrop = useCallback(
    (e: React.DragEvent<HTMLButtonElement>) => {
      e.preventDefault();
      setIsDragActive(false);
      const dropped = e.dataTransfer.files[0];
      if (dropped) onFileChange(dropped);
    },
    [onFileChange],
  );

  const handleInputChange = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = e.target.files?.[0];
      if (selected) onFileChange(selected);
      // Reset the input value so the same file can be re-selected
      e.target.value = "";
    },
    [onFileChange],
  );

  // -------------------------------------------------------------------------
  // File selected view
  // -------------------------------------------------------------------------
  const fileInput = (
    <input
      ref={inputRef}
      type="file"
      className="sr-only"
      accept={acceptString}
      onChange={handleInputChange}
      tabIndex={-1}
      aria-hidden="true"
    />
  );

  if (file) {
    return (
      <>
        {fileInput}
        <SelectedFile
          file={file}
          disabled={disabled}
          previewed={previewed}
          compact={compact}
          uploadProgress={uploadProgress}
          onPreview={onPreview}
          onFileClick={onFileClick}
          onRemove={() => {
            focusDropZoneRef.current = true;
            onFileChange(null);
          }}
          onReplace={() => inputRef.current?.click()}
          textActions={textActions}
          previewedCaption={previewedCaption}
        />
      </>
    );
  }

  // -------------------------------------------------------------------------
  // Drop-zone view
  // -------------------------------------------------------------------------
  return (
    <>
      {fileInput}
      <button
        ref={dropZoneRef}
        id={id}
        type="button"
        disabled={disabled}
        aria-invalid={ariaInvalid}
        aria-describedby={ariaDescribedBy}
        aria-current={previewed || undefined}
        // Without a preventDefault'ed dragover the browser refuses the drop.
        onDragOver={disabled ? undefined : handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={disabled ? undefined : handleDrop}
        onClick={() => inputRef.current?.click()}
        onFocus={onFocus}
        onBlur={onBlur}
        className={cn(
          "flex w-full flex-col disabled:cursor-not-allowed disabled:opacity-50 items-center gap-1 rounded-lg border border-dashed px-6 py-7 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2",
          dropZoneStateClassName(isDragActive, previewed),
          compact && "h-9 flex-row gap-2 rounded-md py-0 pr-1.5 pl-3",
          fill && "h-full justify-center border-2",
        )}
      >
        <CloudArrowUp
          className={cn("mb-1 size-7 text-primary", fill && "size-10", compact && "mb-0 size-4")}
          aria-hidden
        />
        {compact ? (
          <>
            <span className="text-sm text-muted-foreground">
              {isDragActive ? "Release to attach" : "No file chosen"}
            </span>
            {/* Looks like a button; the whole field is the real button. */}
            <span className={cn(buttonVariants({ variant: "outline", size: "xs" }), "ml-auto")}>
              Choose file
            </span>
          </>
        ) : (
          <>
            <p className="text-sm font-semibold text-foreground">
              {isDragActive ? "Release to attach" : "Drop a file here"}
            </p>
            <p className="text-xs text-muted-foreground">
              or{" "}
              <span className="font-medium text-primary underline underline-offset-2">
                choose one from your device
              </span>
            </p>
          </>
        )}
      </button>
    </>
  );
}
