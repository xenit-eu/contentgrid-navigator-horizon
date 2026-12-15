import { useState } from "react";
import { ArrowCounterClockwiseIcon, CircleNotchIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  type EntityItem,
  isProblemWithStatus,
  toProblemDisplayModel,
  useUnarchiveEntityItem,
} from "@contentgrid/navigator-data";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
  Button,
} from "@contentgrid/ui";
import { ProblemAlert } from "../problem-details";

export interface UnarchiveEntityItemButtonProps {
  readonly item: EntityItem;
  /** Reloads the item: after a version conflict (412), so the user sees the latest version. */
  readonly onRefresh: () => void;
  /** Hears the unarchive succeed (the item and its lists are reloaded already). */
  readonly onUnarchived?: () => void;
  readonly className?: string;
}

/**
 * "Unarchive" for an archived record, after a confirmation: sets `archived` back to `false` and
 * clears the retention period, so the record can be changed again.
 *
 * Shown only when `item.canUnarchive`: the server still offers this archived item an update form,
 * which under the archiving policies only admins get. Hidden otherwise, never disabled.
 */
export function UnarchiveEntityItemButton({
  item,
  onRefresh,
  onUnarchived,
  className,
}: Readonly<UnarchiveEntityItemButtonProps>) {
  const [open, setOpen] = useState(false);
  const singularName = item.profileEntity.title.toLowerCase();
  const mutation = useUnarchiveEntityItem(item, {
    mutationOptions: {
      onSuccess: () => {
        setOpen(false);
        toast.success(`The ${singularName} has been unarchived.`);
        onUnarchived?.();
      },
      onError: (error) => {
        if (!isProblemWithStatus(error, 412)) return;
        setOpen(false);
        onRefresh();
        toast.warning(`This ${singularName} was changed by someone else.`, {
          description: "Check the latest version and unarchive again.",
        });
      },
    },
  });
  const isBusy = mutation.isPending;

  if (!item.canUnarchive) return null;

  function handleOpenChange(shouldOpen: boolean) {
    // Escape and Cancel can't close the dialog while the update runs.
    if (isBusy) return;
    // A reopened dialog shouldn't show the previous attempt's problem.
    if (shouldOpen) mutation.reset();
    setOpen(shouldOpen);
  }

  return (
    <AlertDialog open={open} onOpenChange={handleOpenChange}>
      <AlertDialogTrigger asChild>
        <Button type="button" variant="outline" size="default" className={className}>
          <ArrowCounterClockwiseIcon />
          Unarchive
        </Button>
      </AlertDialogTrigger>
      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Unarchive {singularName}</AlertDialogTitle>
          <AlertDialogDescription>
            The {singularName} becomes active again and can be changed. Its retention period
            {item.retentionPeriod ? ` (${item.retentionPeriod})` : ""} is cleared.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {mutation.isError && !isProblemWithStatus(mutation.error, 412) && (
          <ProblemAlert
            model={toProblemDisplayModel(mutation.error)}
            profile={item.profileEntity}
            action="edit"
          />
        )}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isBusy}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            disabled={isBusy}
            onClick={(event) => {
              // Keep the dialog open until the update settles.
              event.preventDefault();
              mutation.mutate();
            }}
          >
            {isBusy && <CircleNotchIcon className="size-4 animate-spin" aria-hidden />}
            {isBusy ? "Unarchiving…" : "Unarchive"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
