import { Button } from "@contentgrid/ui";
import { SYSTEM_PAGE_BUTTON_CLASS, SystemPageLayout } from "./system-page-layout";

/** Shown instead of the app when its settings couldn't be loaded at start-up. */
export function StartFailedPage({ onReload }: Readonly<{ onReload: () => void }>) {
  return (
    <SystemPageLayout
      title="Navigator can't start"
      description="The application settings couldn't be loaded. Reload the page, or contact an administrator."
    >
      <Button variant="outline" className={SYSTEM_PAGE_BUTTON_CLASS} onClick={onReload}>
        Reload
      </Button>
    </SystemPageLayout>
  );
}
