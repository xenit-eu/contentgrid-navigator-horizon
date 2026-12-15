import { act, renderHook } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { useWindowWidthAtLeast } from "./use-window-width-at-least";

const originalWidth = window.innerWidth;

afterEach(() => {
  window.innerWidth = originalWidth;
  vi.restoreAllMocks();
});

function resizeTo(width: number) {
  window.innerWidth = width;
  act(() => {
    window.dispatchEvent(new Event("resize"));
  });
}

describe("useWindowWidthAtLeast", () => {
  it("is true at and above the width, false below", () => {
    window.innerWidth = 1200;
    expect(renderHook(() => useWindowWidthAtLeast(1200)).result.current).toBe(true);
    window.innerWidth = 1500;
    expect(renderHook(() => useWindowWidthAtLeast(1200)).result.current).toBe(true);
    window.innerWidth = 1199;
    expect(renderHook(() => useWindowWidthAtLeast(1200)).result.current).toBe(false);
  });

  it("follows the window as it is resized", () => {
    window.innerWidth = 1199;
    const { result } = renderHook(() => useWindowWidthAtLeast(1200));
    expect(result.current).toBe(false);

    resizeTo(1200);
    expect(result.current).toBe(true);

    resizeTo(640);
    expect(result.current).toBe(false);
  });

  it("stops listening when unmounted", () => {
    const remove = vi.spyOn(window, "removeEventListener");
    const { unmount } = renderHook(() => useWindowWidthAtLeast(1200));
    unmount();
    expect(remove).toHaveBeenCalledWith("resize", expect.any(Function));
  });
});
