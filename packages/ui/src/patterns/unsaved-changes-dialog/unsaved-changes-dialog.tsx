import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "../../primitives/alert-dialog";

export interface UnsavedChangesDialogProps {
  /** Renders the dialog when true — e.g. a route navigation was blocked by a dirty form. */
  readonly open: boolean;
  /** Called when the user confirms leaving. */
  readonly onConfirm: () => void;
  /** Called when the user cancels — the Stay button, overlay click, or Escape. */
  readonly onCancel: () => void;
  /**
   * Called once the dialog has closed, before focus returns to where it was before it opened.
   * Call `event.preventDefault()` to move focus somewhere else, e.g. when that place is gone.
   */
  readonly onCloseAutoFocus?: (event: Event) => void;
}

/**
 * Confirmation dialog for leaving a page with unsaved changes. Pure presentation — no
 * router or form-state knowledge — so it stays reusable outside its current caller
 * (`useUnsavedChangesGuard` in packages/features, which owns deciding *when* to open it).
 */
export function UnsavedChangesDialog({
  open,
  onConfirm,
  onCancel,
  onCloseAutoFocus,
}: Readonly<UnsavedChangesDialogProps>) {
  return (
    <AlertDialog open={open} onOpenChange={(nextOpen) => !nextOpen && onCancel()}>
      <AlertDialogContent size="sm" onCloseAutoFocus={onCloseAutoFocus}>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving?</AlertDialogTitle>
          <AlertDialogDescription>
            You have unsaved changes. If you leave this page now, they will be lost.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Stay</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={(event) => {
              // The caller closes the dialog through `open`; closing it here as well would report
              // a cancel right after the confirm.
              event.preventDefault();
              onConfirm();
            }}
          >
            Leave
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
