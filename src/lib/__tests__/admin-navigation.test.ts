import { expect, it } from "vitest";
import { adminItems } from "../admin-navigation";

it("keeps exception management, moderation, audit, and shipment routes in the shared admin menu", () => {
  const paths = adminItems.map((item) => item.href);
  expect(new Set(paths).size).toBe(paths.length);
  for (const path of [
    "/admin/finance",
    "/admin/disputes",
    "/admin/reconciliation",
    "/admin/users",
    "/admin/inventory",
    "/admin/orders",
    "/admin/shipments",
    "/admin/moderation",
    "/admin/audit",
  ]) {
    expect(paths).toContain(path);
  }

  const ordersItem = adminItems.find((item) => item.href === "/admin/orders");
  const shipmentsItem = adminItems.find(
    (item) => item.href === "/admin/shipments",
  );
  expect(ordersItem?.icon).toBeDefined();
  expect(shipmentsItem?.icon).toBeDefined();
  expect(ordersItem?.icon).not.toBe(shipmentsItem?.icon);
});
