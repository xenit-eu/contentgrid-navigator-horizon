import { LockIcon } from "@phosphor-icons/react";
import type { ProblemDisplayModel, ProfileEntity } from "@contentgrid/navigator-data";
import { ProblemAlertFrame } from "./problem-alert-frame";

/** What the user tried to do; names the refused action in the 403 message. */
export type ProblemAction = "view" | "create" | "edit" | "delete";

export interface PermissionAlertProps {
  /** The refused request's problem, for the technical details; absent when nothing was sent. */
  readonly model?: ProblemDisplayModel;
  /** The entity the refused request was about; its plural name goes in the sentence. */
  readonly profile?: ProfileEntity;
  readonly action?: ProblemAction;
  readonly className?: string;
  /** Renders a dismiss button and fires this when clicked. */
  readonly onClose?: () => void;
}

/**
 * A refused action (HTTP 403), or one the profile doesn't offer: "You don't have permission to do
 * this", and who can change that. Orange, since nothing broke; the user needs access instead.
 */
export function PermissionAlert({
  model,
  profile,
  action,
  className,
  onClose,
}: Readonly<PermissionAlertProps>) {
  const description =
    profile && action
      ? `Ask an administrator if you need to ${action} ${profile.pluralName}.`
      : "Ask an administrator if you need access.";

  return (
    <ProblemAlertFrame
      tone="warning"
      icon={<LockIcon aria-hidden />}
      title="You don't have permission to do this"
      description={description}
      problem={model}
      onClose={onClose}
      className={className}
    />
  );
}
