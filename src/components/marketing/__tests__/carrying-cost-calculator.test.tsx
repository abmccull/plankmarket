import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  CarryingCostCalculator,
  calculateCarryingCosts,
} from "../carrying-cost-calculator";

describe("CarryingCostCalculator accessibility and domain math", () => {
  it("gives the slider and inventory selector persistent accessible names", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    render(<CarryingCostCalculator />);

    expect(
      screen.getByRole("slider", { name: "Months holding" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("combobox", { name: "Inventory type" }),
    ).toBeInTheDocument();
  });

  it("converts boxed flooring sq ft into pallet warehouse floor footprint", () => {
    const result = calculateCarryingCosts({
      inventoryValue: "20000",
      sqft: "5000",
      warehouseCostPerSqFt: "0.75",
      insuranceRate: "0.5",
      capitalRate: "12",
      depreciationRate: "4",
      inventoryType: "slow-moving",
      months: 6,
      liquidationDiscount: "40",
      monthlySellThrough: "",
    });

    // 5,000 sq ft flooring ≈ 5 pallets × 18 sq ft = 90 warehouse sq ft × $0.75 = $67.50/mo
    expect(result.estimatedPallets).toBe(5);
    expect(result.warehouseFootprintSqFt).toBeCloseTo(90, 2);
    expect(result.monthlyStorage).toBeCloseTo(67.5, 2);
  });

  it("renders positive comparison copy instead of negative red loss when sell-through outperforms liquidation", () => {
    vi.stubGlobal(
      "ResizeObserver",
      class ResizeObserver {
        observe() {}
        unobserve() {}
        disconnect() {}
      },
    );
    render(<CarryingCostCalculator />);

    fireEvent.change(screen.getByLabelText("Inventory value (at cost)"), {
      target: { value: "100000" },
    });
    fireEvent.change(screen.getByLabelText("Monthly sell-through rate"), {
      target: { value: "35" },
    });

    expect(
      screen.queryByText(/Holding costs you/i),
    ).not.toBeInTheDocument();
    expect(
      screen.getByText(/Normal sell-through outperforms immediate liquidation/i),
    ).toBeInTheDocument();
  });
});

