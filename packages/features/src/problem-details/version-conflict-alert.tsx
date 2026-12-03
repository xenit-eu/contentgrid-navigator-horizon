import type { ProblemDisplayModel, ProfileEntity } from "@contentgrid/navigator-data";
import { AlertButton } from "@contentgrid/ui";
import { ProblemAlertFrame } from "./problem-alert-frame";

export interface VersionConflictAlertProps {
  readonly model: Extract<ProblemDisplayModel, { kind: "unsatisfiedVersion" }>;
  /** The entity of the item that was changed; its singular name goes in the title. */
  readonly profile?: ProfileEntity;
  readonly className?: string;
  /** Fires once "Keep my text to copy it" has closed the alert. */
  readonly onClose?: () => void;
  /** Fires from "Reload latest": the caller reloads the latest version of the item. */
  readonly onReloadLatest?: () => void;
}

/**
 * Renders an `unsatisfied-version` problem (HTTP 412) — an `If-Match` ETag
 * mismatch, or an `If-None-Match: *` create on a resource that already exists — as "this invoice
 * was changed by someone else". The user either reloads the latest version, or keeps their input
 * to copy it first: "Keep my text to copy it" closes the alert in place of a dismiss button.
 */
export function VersionConflictAlert({
  model,
  profile,
  className,
  onClose,
  onReloadLatest,
}: Readonly<VersionConflictAlertProps>) {
  const itemName = profile?.singularName.toLowerCase() ?? "item";

  return (
    <ProblemAlertFrame
      title={`This ${itemName} was changed by someone else`}
      description="Your changes weren't saved. Reload to see the latest version, then make your changes again."
      problem={model}
      dismissLabel="Keep my text to copy it"
      onClose={onClose}
      className={className}
      actions={onReloadLatest && <AlertButton onClick={onReloadLatest}>Reload latest</AlertButton>}
    />
  );
}
