import { DownloadSimpleIcon } from "@phosphor-icons/react";
import {
  AttributeKind,
  type EntityItem,
  type EntityItemAttribute,
  useDownloadContent,
} from "@contentgrid/navigator-data";
import { Button, formatFileSize } from "@contentgrid/ui";
import { saveBlobAsFile } from "../variations/content-focus/components/save-blob-as-file";
import { ContentAttributeRenderer } from "./renderers/content-attribute-renderer";

/** The name a download is saved under when neither the response nor the metadata has one. */
const FALLBACK_FILENAME = "document.pdf";

interface DownloadContentButtonProps {
  readonly item: EntityItem;
  readonly attributeName: string;
  readonly filename: string | null;
}

/**
 * Downloads the stored file through the same hook the content preview's Download uses
 * (`useDownloadContent`: a GET on the attribute's `cg:content` link). Like the preview, it shows
 * nothing when the request fails.
 */
function DownloadContentButton({
  item,
  attributeName,
  filename,
}: Readonly<DownloadContentButtonProps>) {
  const downloadMutation = useDownloadContent(item, attributeName);
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-[30px] gap-2 rounded-lg px-2.5 text-[13px] font-semibold text-(--text-dim) dark:text-muted-foreground"
      onClick={() =>
        downloadMutation.mutate(undefined, {
          onSuccess: (download) =>
            saveBlobAsFile(download.blob, download.filename ?? filename ?? FALLBACK_FILENAME),
        })
      }
    >
      <DownloadSimpleIcon aria-hidden />
      Download {filename && <span className="sr-only">{filename}</span>}
    </Button>
  );
}

/**
 * A content attribute's value in the item page's attribute list: the file tile, "name · size" and a
 * Download button when a file is stored. (An attribute without a `cg:content` link is not a content
 * attribute to the accessor, so it never gets here: the platform omits the link when the user may
 * not access the content.) The content-focus panel
 * (`panel`) shows the text alone: its preview already has the file and its own Download.
 */
export function ItemContentValue({
  item,
  attr,
  panel = false,
}: Readonly<{ item: EntityItem; attr: EntityItemAttribute; panel?: boolean }>) {
  if (attr.value.kind !== AttributeKind.CONTENT) return null;
  const { metadata } = attr.value;
  if (metadata == null) return <ContentAttributeRenderer metadata={null} />;

  if (panel) {
    return <span>{`${metadata.filename ?? "Untitled"} · ${formatFileSize(metadata.length)}`}</span>;
  }
  return (
    <ContentAttributeRenderer
      metadata={metadata}
      variant="item-list"
      wrap
      action={
        <DownloadContentButton
          item={item}
          attributeName={attr.value.name}
          filename={metadata.filename}
        />
      }
    />
  );
}
