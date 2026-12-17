import type { ProblemDisplayModel, ProfileRelation } from "@contentgrid/navigator-data";
import { ProblemAlertFrame } from "./problem-alert-frame";

export interface RelationVersionConflictAlertProps {
  readonly model: Extract<ProblemDisplayModel, { kind: "unsatisfiedVersion" }>;
  /** The relation the user was changing; its title names the link in the title. */
  readonly relation?: ProfileRelation;
  readonly className?: string;
  /** Renders a dismiss button and fires this when clicked. */
  readonly onClose?: () => void;
}

/**
 * Renders an `unsatisfied-version` problem (HTTP 412) on a relation set/clear: someone else changed
 * the link since it was read. Unlike {@link VersionConflictAlert} there is nothing to reload — the
 * relation read refetches after the failed mutation, so the current link is already on screen.
 */
export function RelationVersionConflictAlert({
  model,
  relation,
  className,
  onClose,
}: Readonly<RelationVersionConflictAlertProps>) {
  const name = relation ? (relation.title ?? relation.name).toLowerCase() : undefined;

  return (
    <ProblemAlertFrame
      title={
        name
          ? `The ${name} link was changed by someone else`
          : "This link was changed by someone else"
      }
      description="Your change wasn't saved. Check the current link and try again."
      problem={model}
      onClose={onClose}
      className={className}
    />
  );
}
