import type { Meta, StoryObj } from "@storybook/react";
import { EntityItemSkeleton } from "./entity-item-skeleton";

const meta = {
  title: "Features/EntityItem/ItemSkeleton",
  tags: ["autodocs"],
  parameters: { layout: "centered" },
} satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/**
 * The item page while it loads: bars for the eyebrow and title, and a box with four attribute
 * rows. It is permanently busy for assistive tech, so the story is not an `async-content` one.
 */
export const Default: Story = {
  render: () => (
    <div className="bg-background p-6" style={{ width: 1000 }}>
      <EntityItemSkeleton />
    </div>
  ),
};

/** On a phone: the bars wrap rather than overflow. */
export const Narrow: Story = {
  render: () => (
    <div className="bg-background p-4" style={{ width: 390 }}>
      <EntityItemSkeleton />
    </div>
  ),
};
