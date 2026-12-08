import type { ReactNode } from "react";

/** The buttons of the whole-page states, over the shared Button: 36px high, 14px sides, 8px radius, 13.5px semibold, the strong border. */
export const SYSTEM_PAGE_BUTTON_CLASS =
  "h-9 rounded-sm border-input px-3.5 text-[13.5px] font-semibold shadow-none";

interface SystemPageLayoutProps {
  /** An optional icon above the title, drawn 28px. */
  readonly icon?: ReactNode;
  readonly title: string;
  readonly description: string;
  /** The one button under the text. */
  readonly children: ReactNode;
}

/**
 * A whole-page state (not found, not available, failed to load, can't start): a bold title, one
 * line saying what to do, and one button, centred in the page area without a frame around them.
 */
export function SystemPageLayout({
  icon,
  title,
  description,
  children,
}: Readonly<SystemPageLayoutProps>) {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center gap-2.5 p-6 text-center text-[13.5px] text-(--text-dim) dark:text-muted-foreground [&>svg]:size-7">
      {icon}
      <h1 className="wrap-anywhere text-[17px] font-bold text-foreground">{title}</h1>
      <p className="max-w-[44ch]">{description}</p>
      {children}
    </div>
  );
}
