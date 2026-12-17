import { Badge } from "@contentgrid/ui";
import { ContentPreviewFrame, FilePreview } from "../entity-item";

interface CreateEntityItemFilePreviewProps {
  /** Label of the file field being previewed. */
  readonly fieldLabel: string;
  /** The file picked in that field, if any. */
  readonly file: File | undefined;
  /** Puts a file dropped on the empty preview into the field. Absent for a read-only field. */
  readonly onFileChange?: (file: File | null) => void;
  /**
   * Tells screen readers which field is previewed, for a preview that stays open while the user
   * switches fields in the form. A preview that opens with its content, as a dialog does, leaves
   * it out: a live region that mounts already filled is usually not announced.
   */
  readonly announcesField?: boolean;
}

/**
 * Previews the file picked in one of the create form's file fields, before anything is uploaded.
 * The toolbar starts with the file's name and says the file is not uploaded yet. With no file
 * picked, the preview is a drop zone and the toolbar names the field a dropped file goes into.
 * With `announcesField`, screen readers are told which field is previewed when the user switches
 * fields in the form.
 */
export function CreateEntityItemFilePreview({
  fieldLabel,
  file,
  onFileChange,
  announcesField = false,
}: Readonly<CreateEntityItemFilePreviewProps>) {
  const title = file ? file.name : fieldLabel;
  const toolbarTitle = (
    <span className="min-w-0 truncate px-1 text-sm font-semibold" title={title}>
      {title}
    </span>
  );

  return (
    <>
      {announcesField && (
        <p role="status" className="sr-only">
          Previewing {fieldLabel}
        </p>
      )}
      {file ? (
        <FilePreview
          file={file}
          toolbarStart={toolbarTitle}
          toolbarEnd={<Badge variant="secondary">Not uploaded yet</Badge>}
        />
      ) : (
        <ContentPreviewFrame
          state="noFile"
          onFileChange={onFileChange}
          fill
          toolbarStart={toolbarTitle}
        />
      )}
    </>
  );
}
