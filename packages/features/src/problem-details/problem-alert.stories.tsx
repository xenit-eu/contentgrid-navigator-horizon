import type { Meta, StoryObj } from "@storybook/react";
import type { ProfileRelation } from "@contentgrid/navigator-data";
import { makeProfileEntity } from "@contentgrid/navigator-data/test-fixtures/hal/profile-entity";
import { ProblemAlert } from "./problem-alert";

/**
 * The messages shown inside a page when a request fails: what happened in plain words, what to do
 * next, and the technical details behind a toggle. The "already linked" message loads the linked
 * item, so it needs a data provider and has no story here.
 */
const meta = {
  title: "Features/ProblemDetails/ProblemAlert",
  component: ProblemAlert,
  tags: ["autodocs"],
  render: (args) => (
    <div style={{ width: 560 }}>
      <ProblemAlert {...args} />
    </div>
  ),
} satisfies Meta<typeof ProblemAlert>;

export default meta;
type Story = StoryObj<typeof meta>;

const invoices = makeProfileEntity(
  { name: "invoice", title: "Invoice", description: "" },
  "https://example.com/profile/invoices",
  "invoice",
);

export const ServerError: Story = {
  args: {
    model: { kind: "unknown", status: 500, title: "Internal Server Error" },
    onTryAgain: () => {},
  },
};

export const NoAnswer: Story = {
  args: {
    model: { kind: "network", title: "Something went wrong", detail: "Failed to fetch" },
    onTryAgain: () => {},
  },
};

export const NoPermission: Story = {
  args: {
    model: { kind: "unknown", status: 403, title: "Forbidden" },
    profile: invoices,
    action: "edit",
  },
};

export const FieldsNeedAttention: Story = {
  args: {
    model: {
      kind: "validation",
      status: 400,
      title: "Validation failed",
      fields: [
        { kind: "required", field: "reference", message: "Reference is required" },
        {
          kind: "allowedValues",
          field: "currency",
          message: "Pick one of EUR, USD, GBP, CHF",
          allowedValues: ["EUR", "USD", "GBP", "CHF"],
        },
      ],
    },
  },
};

export const ChangedBySomeoneElse: Story = {
  args: {
    model: { kind: "unsatisfiedVersion", status: 412, title: "Precondition Failed" },
    profile: invoices,
    onKeepMyText: () => {},
    onReloadLatest: () => {},
  },
};

export const LinkChangedBySomeoneElse: Story = {
  args: {
    model: { kind: "unsatisfiedVersion", status: 412, title: "Precondition Failed" },
    relation: { name: "supplier", title: "Supplier" } as unknown as ProfileRelation,
  },
};
