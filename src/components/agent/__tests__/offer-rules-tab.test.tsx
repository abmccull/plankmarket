import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { OfferRulesTab } from "../offer-rules-tab";
import type { AgentConfig } from "@/server/db/schema";

const mockMutate = vi.fn();
const mockInvalidate = vi.fn();

vi.mock("@/lib/trpc/client", () => ({
  trpc: {
    useUtils: () => ({
      agent: {
        getConfig: {
          invalidate: mockInvalidate,
        },
      },
    }),
    agent: {
      updateOfferRules: {
        useMutation: () => ({
          mutate: mockMutate,
          isPending: false,
        }),
      },
    },
  },
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
  },
}));

describe("OfferRulesTab", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("allows saving after toggling offer automation OFF", async () => {
    const user = userEvent.setup();
    const initialConfig = {
      id: "cfg-1",
      userId: "seller-1",
      offerAutoEnabled: true,
      offerAcceptAbove: 90,
      offerCounterAt: 80,
      offerRejectBelow: 70,
      offerCounterMessage: "Countering",
      offerRejectMessage: "Declined",
    } as unknown as AgentConfig;

    render(<OfferRulesTab config={initialConfig} />);

    const toggle = screen.getByRole("switch");
    expect(toggle).toHaveAttribute("aria-checked", "true");

    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-checked", "false");

    const saveButton = screen.getByRole("button", { name: /save offer rules/i });
    expect(saveButton).toBeInTheDocument();

    await user.click(saveButton);

    expect(mockMutate).toHaveBeenCalledWith(
      expect.objectContaining({
        offerAutoEnabled: false,
      }),
    );
  });
});
