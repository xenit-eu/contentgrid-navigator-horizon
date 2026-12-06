import { WarningIcon } from "@phosphor-icons/react";
import { Button } from "@contentgrid/ui";
import { SYSTEM_PAGE_BUTTON_CLASS, SystemPageLayout } from "./system-page-layout";

/** Full-page error state — rendered when a page's data couldn't be loaded; Try again loads it again. */
export function ErrorPage({ onRetry }: Readonly<{ onRetry: () => void }>) {
  return (
    <SystemPageLayout
      icon={<WarningIcon className="text-destructive" aria-hidden />}
      title="Something went wrong"
      description="The page couldn't be loaded."
    >
      <Button className={SYSTEM_PAGE_BUTTON_CLASS} onClick={onRetry}>
        Try again
      </Button>
    </SystemPageLayout>
  );
}
