import { type ReactNode, useId, useState } from "react";
import { CONTENTGRID_PROBLEM_PREFIX, type ProblemDisplayModel } from "@contentgrid/navigator-data";
import {
  Alert,
  AlertActionSection,
  AlertButton,
  AlertDescription,
  AlertTitle,
} from "@contentgrid/ui";

/**
 * Shared alert shell for every problem-detail variant: a title that names what happened, one
 * sentence on what to do next, a `children` slot for kind-specific content, and the actions —
 * "Try again" when the caller can repeat a failed load, and "Show technical details", which
 * reveals the status, the problem type with its documentation link, and the server's own text
 * (its `detail`, else its `title`). Used by the `*-alert` components in this directory, and by a
 * feature whose load error needs its own title.
 */
export function ProblemAlertFrame({
  tone = "error",
  icon,
  title,
  description,
  problem,
  onTryAgain,
  actions,
  onClose,
  className,
  children,
}: Readonly<{
  /** `"error"` (red) when something failed, `"warning"` (orange) when the user can fix it. */
  tone?: "error" | "warning";
  icon?: ReactNode;
  title: string;
  description?: ReactNode;
  /** The failed request's problem, shown in the technical details; leave out when there is none. */
  problem?: Pick<ProblemDisplayModel, "status" | "type" | "title" | "detail">;
  /** Repeats the failed request; only pass it for a load, never for a save or delete. */
  onTryAgain?: () => void;
  /** Kind-specific buttons (e.g. Refresh), drawn in the same row as the other actions. */
  actions?: ReactNode;
  onClose?: () => void;
  className?: string;
  children?: ReactNode;
}>) {
  const status = problem?.status;
  const type = problem?.type;
  const serverText = problem && (problem.detail || problem.title);
  // Dismissing and opening the details both belong to one problem: a new problem shows again,
  // with its details closed.
  const identity = `${status ?? ""}|${title}|${serverText ?? ""}`;
  const [dismissedIdentity, setDismissedIdentity] = useState<string | null>(null);
  const [detailsShownFor, setDetailsShownFor] = useState<string | null>(null);
  const showDetails = detailsShownFor === identity;
  const detailsId = useId();
  const hasDetails = problem !== undefined;

  if (dismissedIdentity === identity) {
    return null;
  }

  function handleClose() {
    setDismissedIdentity(identity);
    onClose?.();
  }

  return (
    <Alert tone={tone} icon={icon} onClose={handleClose} className={className}>
      <AlertTitle>{title}</AlertTitle>
      {description && <AlertDescription>{description}</AlertDescription>}
      {children}
      {(onTryAgain || actions || hasDetails) && (
        <AlertActionSection>
          {onTryAgain && <AlertButton onClick={onTryAgain}>Try again</AlertButton>}
          {actions}
          {hasDetails && (
            <AlertButton
              aria-expanded={showDetails}
              aria-controls={detailsId}
              onClick={() => setDetailsShownFor(showDetails ? null : identity)}
            >
              {showDetails ? "Hide technical details" : "Show technical details"}
            </AlertButton>
          )}
        </AlertActionSection>
      )}
      {showDetails && (
        <TechnicalDetails id={detailsId} status={status} type={type} serverText={serverText} />
      )}
    </Alert>
  );
}

/** "409 · integrity/blind-relation-overwrite · problem type documentation", then the server text. */
function TechnicalDetails({
  id,
  status,
  type,
  serverText,
}: Readonly<{ id: string; status?: number; type?: string; serverText?: string }>) {
  // A ContentGrid type is shown by its path under the shared prefix; any other type in full.
  const typeLabel = type?.startsWith(CONTENTGRID_PROBLEM_PREFIX)
    ? type.slice(CONTENTGRID_PROBLEM_PREFIX.length)
    : type;
  // The type comes from the server: link it only when it is a web address.
  const typeHref = type && /^https?:\/\//i.test(type) ? type : undefined;

  const statusAndType = [status, typeLabel].filter((part) => part !== undefined).join(" · ");

  return (
    <div id={id} className="space-y-1 font-mono text-xs text-dim">
      {statusAndType && (
        <p>
          {statusAndType}
          {typeHref && (
            <>
              {" · "}
              <a href={typeHref} target="_blank" rel="noopener noreferrer" className="underline">
                problem type documentation
              </a>
            </>
          )}
        </p>
      )}
      {serverText && <p className="break-words">{serverText}</p>}
    </div>
  );
}
