import type { ProblemDisplayModel } from "@contentgrid/navigator-data";
import { ProblemAlertFrame } from "./problem-alert-frame";

export interface GenericProblemAlertProps {
  readonly model: Extract<
    ProblemDisplayModel,
    { kind: "queryParameter" | "requestBody" | "header" | "notFound" | "network" | "unknown" }
  >;
  readonly className?: string;
  /** Renders a dismiss button and fires this when clicked. */
  readonly onClose?: () => void;
  /** Repeats the failed request; only pass it for a load, never for a save or delete. */
  readonly onTryAgain?: () => void;
}

/**
 * Fallback renderer for problems with nothing to act on beyond trying again: malformed query
 * parameters, request-body and header problems, not-found responses, server errors, and a
 * request that got no answer. Says what happened in plain words; the server's own text and the
 * problem type are in the technical details. An error raised by the app itself (no status) shows
 * its own message, which is already in the user's words.
 */
export function GenericProblemAlert({
  model,
  className,
  onClose,
  onTryAgain,
}: Readonly<GenericProblemAlertProps>) {
  const { title, description } = plainWords(model);
  return (
    <ProblemAlertFrame
      title={title}
      description={description}
      problem={technicalDetails(model)}
      onTryAgain={onTryAgain}
      onClose={onClose}
      className={className}
    />
  );
}

function plainWords(model: GenericProblemAlertProps["model"]) {
  if (model.kind === "network") {
    return { title: "Something went wrong", description: "Check your connection and try again." };
  }
  if (model.status === undefined) {
    return { title: "Something went wrong", description: model.detail };
  }
  if (model.kind === "notFound") {
    return {
      title: "Not found",
      description: "It may have been deleted, or you don't have access to it.",
    };
  }
  if (model.status >= 500) {
    return {
      title: "Something went wrong",
      description: `The server couldn't complete the request (${model.status}). Try again in a moment.`,
    };
  }
  return {
    title: "Something went wrong",
    description: `The request wasn't accepted (${model.status}).`,
  };
}

/** What goes in the technical details; the app's own error has none beyond its message. */
function technicalDetails(model: GenericProblemAlertProps["model"]) {
  switch (model.kind) {
    case "queryParameter":
      return { ...model, detail: `${model.parameter}: ${model.message}` };
    case "header":
      return { ...model, detail: `${model.header}: ${model.detail || model.title}` };
    case "unknown":
      return model.status === undefined ? undefined : model;
    default:
      return model;
  }
}
