import { describe, expect, it } from "vitest";
import {
  buyerNavSections,
  flattenNavSections,
  isNavItemActive,
  sellerNavSections,
} from "../navigation";

describe("navigation", () => {
  const sellerItems = flattenNavSections(sellerNavSections);
  const buyerItems = flattenNavSections(buyerNavSections);

  it("includes all required seller sections and workspace routes", () => {
    expect(sellerNavSections.map((s) => s.label)).toEqual([
      "Overview",
      "Inventory",
      "Deals & Orders",
      "Growth & Pro",
      "Account",
    ]);

    const hrefs = sellerItems.map((item) => item.href);
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/seller",
        "/seller/listings",
        "/seller/listings/new",
        "/seller/listings/bulk-upload",
        "/seller/warehouses",
        "/seller/inventory",
        "/seller/orders",
        "/offers",
        "/messages",
        "/seller/samples",
        "/seller/request-board",
        "/seller/crm",
        "/seller/followups",
        "/seller/market",
        "/settings/agent",
        "/seller/payments",
        "/preferences",
        "/settings/subscription",
        "/seller/settings",
      ]),
    );
  });

  it("assigns distinct icons within seller navigation", () => {
    const iconSet = new Set(sellerItems.map((item) => item.icon));
    expect(iconSet.size).toBe(sellerItems.length);
  });

  it("includes all required buyer workspace routes", () => {
    const hrefs = buyerItems.map((item) => item.href);
    expect(hrefs).toEqual(
      expect.arrayContaining([
        "/buyer",
        "/buyer/orders",
        "/offers",
        "/messages",
        "/buyer/samples",
        "/buyer/requests",
        "/buyer/watchlist",
        "/buyer/saved-searches",
        "/settings/agent",
        "/preferences",
        "/settings/subscription",
        "/buyer/settings",
      ]),
    );
  });

  it("uses segment-boundary and most-specific active matching", () => {
    expect(isNavItemActive("/seller", "/seller", sellerItems)).toBe(true);
    expect(isNavItemActive("/seller/orders", "/seller", sellerItems)).toBe(false);
    expect(
      isNavItemActive("/seller/listings/new", "/seller/listings/new", sellerItems),
    ).toBe(true);
    expect(
      isNavItemActive("/seller/listings/new", "/seller/listings", sellerItems),
    ).toBe(false);
    expect(
      isNavItemActive(
        "/seller/listings/123/edit",
        "/seller/listings",
        sellerItems,
      ),
    ).toBe(true);
    expect(
      isNavItemActive("/settings/agent/dashboard", "/settings/agent", sellerItems),
    ).toBe(true);
    expect(
      isNavItemActive("/offers-archived", "/offers", sellerItems),
    ).toBe(false);
  });
});
