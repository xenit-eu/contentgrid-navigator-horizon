import { Button } from "@contentgrid/ui";
import { SYSTEM_PAGE_BUTTON_CLASS, SystemPageLayout } from "./system-page-layout";

interface NotAvailablePageProps {
  /** What isn't available, as the user knows it: the entity's singular name, e.g. "invoice". */
  readonly name: string;
  /** The button's label, e.g. "Back to invoices". */
  readonly backLabel: string;
  readonly onBack: () => void;
}

/**
 * Shown when an item or an entity can't be shown. The API answers the same for a deleted item and
 * one the user may not read, so one text covers both.
 */
export function NotAvailablePage({ name, backLabel, onBack }: Readonly<NotAvailablePageProps>) {
  return (
    <SystemPageLayout
      title={`This ${name} isn't available`}
      description="It was deleted, or you don't have access to it."
    >
      <Button variant="outline" className={SYSTEM_PAGE_BUTTON_CLASS} onClick={onBack}>
        {backLabel}
      </Button>
    </SystemPageLayout>
  );
}
