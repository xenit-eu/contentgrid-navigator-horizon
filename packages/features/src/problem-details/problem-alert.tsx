import type { ProblemDisplayModel, ProfileEntity } from "@contentgrid/navigator-data";
import { GenericProblemAlert } from "./generic-problem-alert";
import { PermissionAlert, type ProblemAction } from "./permission-alert";
import { RelationConflictAlert } from "./relation-conflict-alert";
import type { RelationConflictAlertProps } from "./relation-conflict-alert";
import { RelationVersionConflictAlert } from "./relation-version-conflict-alert";
import { ValidationAlert, type ValidationAlertProps } from "./validation-alert";
import { VersionConflictAlert } from "./version-conflict-alert";

/**
 * Props for {@link ProblemAlert}. Every `on*Click` callback is optional — when
 * omitted, the corresponding action button simply isn't rendered. Only the
 * callbacks relevant to `model.kind` are ever used.
 */
export interface ProblemAlertProps
  extends
    Pick<
      ValidationAlertProps,
      | "fieldLink"
      | "onConflictingItemClick"
      | "onMissingRelationTargetClick"
      | "onAllowedValuesClick"
      | "onExpectedTypeClick"
    >,
    Pick<RelationConflictAlertProps, "relation" | "onViewLinkedItem" | "onRequiredRelationClick"> {
  /** Build with `toProblemDisplayModel(error)` from `@contentgrid/navigator-data`. */
  readonly model: ProblemDisplayModel;
  /** The entity the failed request was about; names it in the "no permission" and "changed by
   * someone else" messages. */
  readonly profile?: ProfileEntity;
  /** What the user tried to do; names the action in the "no permission" message. */
  readonly action?: ProblemAction;
  readonly className?: string;
  /** Fires when the alert's dismiss button closes it. */
  readonly onClose?: () => void;
  /** On an `unsatisfiedVersion` (HTTP 412) problem: shows "Keep my text to copy it" in place of the
   * dismiss button, and fires once it has closed the alert. Pass it only where the user's input
   * stays on screen to copy, e.g. the edit form. */
  readonly onKeepMyText?: () => void;
  /** "Reload latest" on an `unsatisfiedVersion` (HTTP 412) problem: the caller reloads the item. */
  readonly onReloadLatest?: () => void;
  /** Repeats a failed load ("Try again"); never pass it for a failed save or delete. */
  readonly onTryAgain?: () => void;
}

/**
 * Generic RFC 9457 problem-detail dispatcher. Feed it
 * `toProblemDisplayModel(error)` from `@contentgrid/navigator-data` — it
 * picks the right kind-specific alert component and forwards the matching
 * callbacks. A refused request (HTTP 403) gets the "no permission" message whatever its kind.
 * Render a specific alert directly (`ValidationAlert`, `RelationConflictAlert`,
 * `VersionConflictAlert`, `PermissionAlert`, `GenericProblemAlert`) instead when the call site
 * already knows its problem kind.
 */
export function ProblemAlert({
  model,
  profile,
  action,
  relation,
  className,
  onClose,
  fieldLink,
  onConflictingItemClick,
  onMissingRelationTargetClick,
  onAllowedValuesClick,
  onExpectedTypeClick,
  onViewLinkedItem,
  onRequiredRelationClick,
  onKeepMyText,
  onReloadLatest,
  onTryAgain,
}: Readonly<ProblemAlertProps>) {
  if (model.status === 403) {
    return (
      <PermissionAlert
        model={model}
        profile={profile}
        action={action}
        className={className}
        onClose={onClose}
      />
    );
  }
  switch (model.kind) {
    case "validation":
      return (
        <ValidationAlert
          model={model}
          className={className}
          onClose={onClose}
          fieldLink={fieldLink}
          onConflictingItemClick={onConflictingItemClick}
          onMissingRelationTargetClick={onMissingRelationTargetClick}
          onAllowedValuesClick={onAllowedValuesClick}
          onExpectedTypeClick={onExpectedTypeClick}
        />
      );
    case "blindRelationOverwrite":
    case "requiredRelation":
      return (
        <RelationConflictAlert
          model={model}
          relation={relation}
          className={className}
          onClose={onClose}
          onViewLinkedItem={onViewLinkedItem}
          onRequiredRelationClick={onRequiredRelationClick}
        />
      );
    case "unsatisfiedVersion":
      // With a relation, the request was a set/clear of that relation: the link changed, not an item.
      if (relation) {
        return (
          <RelationVersionConflictAlert
            model={model}
            relation={relation}
            className={className}
            onClose={onClose}
          />
        );
      }
      return (
        <VersionConflictAlert
          model={model}
          profile={profile}
          className={className}
          onClose={onClose}
          onKeepMyText={onKeepMyText}
          onReloadLatest={onReloadLatest}
        />
      );
    default:
      return (
        <GenericProblemAlert
          model={model}
          className={className}
          onClose={onClose}
          onTryAgain={onTryAgain}
        />
      );
  }
}
