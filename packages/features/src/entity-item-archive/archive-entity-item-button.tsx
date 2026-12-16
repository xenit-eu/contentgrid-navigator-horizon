import { useId, useState } from "react";
import { ArchiveIcon, CircleNotchIcon } from "@phosphor-icons/react";
import { toast } from "sonner";
import {
  type EntityItem,
  isProblemWithStatus,
  toProblemDisplayModel,
  useUpdateEntityItem,
} from "@contentgrid/navigator-data";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@contentgrid/ui";
import { ProblemAlert } from "../problem-details";

/** One retention period: a bordered row, highlighted while checked, ringed while focused. */
const RETENTION_OPTION_CLASS = [
  "flex cursor-pointer items-center gap-3 rounded-md border px-3 py-2 text-sm",
  "has-[:checked]:border-primary has-[:checked]:bg-primary/5",
  "has-[:focus-visible]:ring-ring/50 has-[:focus-visible]:ring-[3px]",
  "has-[:disabled]:cursor-not-allowed has-[:disabled]:opacity-60",
].join(" ");

export interface ArchiveEntityItemButtonProps {
  readonly item: EntityItem;
  /** Reloads the item: after a version conflict (412), so the user can archive the latest one. */
  readonly onRefresh: () => void;
  /** Hears the archive succeed (the item and its lists are reloaded already). */
  readonly onArchived?: () => void;
  /** The button's text; "Mark as archived" by default. The dialog keeps its own title. */
  readonly label?: string;
  /** Draws the button in the destructive colour, like Delete (e.g. where it takes Delete's place). */
  readonly destructive?: boolean;
  readonly className?: string;
}

/**
 * "Mark as archived" for an active record: a dialog where the user picks a retention period, then
 * an update that sets `archived` to `true` and `retention_period` to the chosen value.
 *
 * Hidden when the item may not be archived (`item.canArchive`): an entity without archiving, an
 * item already archived, a read-only copy, or a user without update permission. Nothing is sent
 * until a retention period is chosen and confirmed; Cancel and Escape change nothing.
 */
export function ArchiveEntityItemButton({
  item,
  onRefresh,
  onArchived,
  label = "Mark as archived",
  destructive = false,
  className,
}: Readonly<ArchiveEntityItemButtonProps>) {
  const [open, setOpen] = useState(false);
  const [retentionPeriod, setRetentionPeriod] = useState<string | null>(null);
  const groupName = useId();
  const singularName = item.profileEntity.title.toLowerCase();

  const mutation = useUpdateEntityItem(item, {
    mutationOptions: {
      onSuccess: () => {
        setOpen(false);
        toast.success(`The ${singularName} has been archived.`, {
          description: retentionPeriod ? `Retention period: ${retentionPeriod}` : undefined,
        });
        onArchived?.();
      },
      onError: (error) => {
        if (!isProblemWithStatus(error, 412)) return;
        setOpen(false);
        onRefresh();
        toast.warning(`This ${singularName} was changed by someone else.`, {
          description: "Check the latest version and archive again.",
        });
      },
    },
  });
  const isBusy = mutation.isPending;

  // Project policy: hide operations the user may not perform, don't disable them.
  if (!item.canArchive) return null;

  const options = item.retentionPeriodOptions;

  function handleOpenChange(shouldOpen: boolean) {
    // Escape and Cancel can't close the dialog while the update runs.
    if (isBusy) return;
    if (shouldOpen) {
      // Each opening starts afresh: no period chosen, no previous problem.
      mutation.reset();
      setRetentionPeriod(null);
    }
    setOpen(shouldOpen);
  }

  function confirm() {
    if (retentionPeriod === null || isBusy) return;
    mutation.mutate(item.archiveFormValues(retentionPeriod));
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button
          type="button"
          variant={destructive ? "destructive-outline" : "outline"}
          size="default"
          className={className}
        >
          <ArchiveIcon />
          {label}
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md" showCloseButton={!isBusy}>
        <form
          className="flex flex-col gap-4"
          onSubmit={(event) => {
            event.preventDefault();
            confirm();
          }}
        >
          <DialogHeader>
            <DialogTitle>Mark as archived</DialogTitle>
            <DialogDescription>
              An archived {singularName} stays readable but can no longer be changed. Choose how
              long it must be kept.
            </DialogDescription>
          </DialogHeader>

          <fieldset disabled={isBusy} className="flex flex-col gap-2">
            <legend className="mb-2 text-sm font-medium">
              Retention period <span aria-hidden>*</span>
            </legend>
            {options.map((option) => (
              <label key={option} className={RETENTION_OPTION_CLASS}>
                <input
                  type="radio"
                  name={groupName}
                  value={option}
                  required
                  checked={retentionPeriod === option}
                  onChange={() => setRetentionPeriod(option)}
                  className="accent-primary size-4"
                />
                {capitalize(option)}
              </label>
            ))}
          </fieldset>

          {mutation.isError && !isProblemWithStatus(mutation.error, 412) && (
            <ProblemAlert
              model={toProblemDisplayModel(mutation.error)}
              profile={item.profileEntity}
              action="edit"
            />
          )}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isBusy}
              onClick={() => handleOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={retentionPeriod === null || isBusy}>
              {isBusy && <CircleNotchIcon className="size-4 animate-spin" aria-hidden />}
              {isBusy ? "Archiving…" : "Archive"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
