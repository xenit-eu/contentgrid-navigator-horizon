import type { Meta, StoryObj } from "@storybook/react";
import { ErrorPage } from "./error-page";
import { NotAvailablePage } from "./not-available-page";
import { NotFoundPage } from "./not-found-page";
import { StartFailedPage } from "./start-failed-page";

const meta = {
  title: "Features/AppInfoPages/SystemPages",
  decorators: [
    (Story) => (
      <div style={{ height: 400, width: 700 }}>
        <Story />
      </div>
    ),
  ],
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

export const PageNotFound: Story = {
  render: () => <NotFoundPage onBackHome={() => {}} />,
};

export const ItemNotAvailable: Story = {
  render: () => <NotAvailablePage name="invoice" backLabel="Back to invoices" onBack={() => {}} />,
};

export const PageFailedToLoad: Story = {
  render: () => <ErrorPage onRetry={() => {}} />,
};

export const NavigatorCantStart: Story = {
  render: () => <StartFailedPage onReload={() => {}} />,
};
