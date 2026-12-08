import { Button } from "@contentgrid/ui";
import { SYSTEM_PAGE_BUTTON_CLASS, SystemPageLayout } from "./system-page-layout";

/** Rendered when no route matches the current URL; `onBackHome` is wired by the view that shows it. */
export function NotFoundPage({ onBackHome }: Readonly<{ onBackHome: () => void }>) {
  return (
    <SystemPageLayout title="Page not found" description="This page doesn't exist or was moved.">
      <Button variant="outline" className={SYSTEM_PAGE_BUTTON_CLASS} onClick={onBackHome}>
        Back to home
      </Button>
    </SystemPageLayout>
  );
}
