import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { useProfileEntity } from "@contentgrid/navigator-data";
import { EntityProfileGate } from "./entity-profile-gate";

vi.mock("@contentgrid/navigator-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@contentgrid/navigator-data")>();
  return { ...actual, useProfileEntity: vi.fn() };
});

function mockProfile(result: {
  data?: unknown;
  isPending?: boolean;
  isError?: boolean;
  error?: unknown;
  refetch?: () => unknown;
}) {
  vi.mocked(useProfileEntity).mockReturnValue({
    data: undefined,
    isPending: false,
    isError: false,
    error: null,
    ...result,
  } as unknown as ReturnType<typeof useProfileEntity>);
}

describe("EntityProfileGate", () => {
  it("renders its children once the profile has loaded", () => {
    mockProfile({ data: { name: "invoice" } });
    render(
      <EntityProfileGate entityName="invoice" backLabel="Back to home" onBack={vi.fn()}>
        <div>page</div>
      </EntityProfileGate>,
    );

    expect(screen.getByText("page")).toBeInTheDocument();
  });

  it("does not render its children while the profile is loading", () => {
    mockProfile({ isPending: true });
    render(
      <EntityProfileGate entityName="invoice" backLabel="Back to home" onBack={vi.fn()}>
        <div>page</div>
      </EntityProfileGate>,
    );

    expect(screen.queryByText("page")).not.toBeInTheDocument();
  });

  it("shows the error page for a failed fetch, without a way back home; Try again refetches", async () => {
    const refetch = vi.fn();
    mockProfile({ isError: true, error: new Error("boom"), refetch });
    render(
      <EntityProfileGate entityName="invoice" backLabel="Back to home" onBack={vi.fn()}>
        <div>page</div>
      </EntityProfileGate>,
    );

    expect(screen.queryByText("page")).not.toBeInTheDocument();
    expect(screen.getByText("Something went wrong")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Back to home" })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("shows an unknown entity as not available, with the route's way back", () => {
    mockProfile({ data: null });
    render(
      <EntityProfileGate entityName="ghost" backLabel="Back to settings" onBack={vi.fn()}>
        <div>page</div>
      </EntityProfileGate>,
    );

    expect(screen.getByText("This ghost isn't available")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Back to settings" })).toBeInTheDocument();
  });
});
