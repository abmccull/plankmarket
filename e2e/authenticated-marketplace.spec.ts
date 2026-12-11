import { expect, test } from "playwright/test";

const buyerStorageState = process.env.E2E_BUYER_STORAGE_STATE?.trim();
const sellerStorageState = process.env.E2E_SELLER_STORAGE_STATE?.trim();

test.describe("authenticated buyer journey", () => {
  test.skip(
    !buyerStorageState,
    "Set E2E_BUYER_STORAGE_STATE to a Playwright storage-state file.",
  );
  test.use({ storageState: buyerStorageState });

  test("buyer can open core buyer workspaces and settings", async ({ page }) => {
    const buyerScreens = [
      { path: "/buyer", heading: /buyer|dashboard/i },
      { path: "/buyer/orders", heading: /orders/i },
      { path: "/buyer/requests", heading: /buyer requests/i },
      { path: "/offers", heading: /offers/i },
      { path: "/messages", heading: /messages/i },
      { path: "/preferences", heading: /preferences/i },
      { path: "/settings/subscription", heading: /subscription|pro/i },
    ] as const;

    for (const screen of buyerScreens) {
      const response = await page.goto(screen.path);
      expect(response?.status(), `${screen.path} failed`).toBeLessThan(400);
      await expect(page).not.toHaveURL(/\/login(?:[/?]|$)/);
      await expect(
        page.getByRole("heading", { name: screen.heading }).first(),
      ).toBeVisible();
    }
  });
});

test.describe("authenticated seller journey", () => {
  test.skip(
    !sellerStorageState,
    "Set E2E_SELLER_STORAGE_STATE to a Playwright storage-state file.",
  );
  test.use({ storageState: sellerStorageState });

  test("seller can open core seller workspaces and AI agent settings", async ({
    page,
  }) => {
    const sellerScreens = [
      { path: "/seller", heading: /seller dashboard/i },
      { path: "/seller/listings", heading: /listings/i },
      { path: "/seller/orders", heading: /orders/i },
      { path: "/seller/crm", heading: /crm|buyers/i },
      { path: "/seller/request-board", heading: /request/i },
      { path: "/seller/payments", heading: /payments|payouts|stripe/i },
      { path: "/settings/agent", heading: /agent|automation/i },
    ] as const;

    for (const screen of sellerScreens) {
      const response = await page.goto(screen.path);
      expect(response?.status(), `${screen.path} failed`).toBeLessThan(400);
      await expect(page).not.toHaveURL(/\/login(?:[/?]|$)/);
      await expect(
        page.getByRole("heading", { name: screen.heading }).first(),
      ).toBeVisible();
    }
  });
});

const adminStorageState = process.env.E2E_ADMIN_STORAGE_STATE?.trim();
test.describe("authenticated admin journey", () => {
  test.skip(!adminStorageState, "Set E2E_ADMIN_STORAGE_STATE to a dedicated admin session.");
  test.use({ storageState: adminStorageState });
  test("admin can open operations, moderation, audit, and settings consoles", async ({
    page,
  }) => {
    const adminScreens = [
      { path: "/admin", heading: /admin|overview|dashboard/i },
      { path: "/admin/orders", heading: /orders/i },
      { path: "/admin/users", heading: /users/i },
      { path: "/admin/reconciliation", heading: /reconciliation/i },
      { path: "/admin/moderation", heading: /moderation|content/i },
      { path: "/admin/audit", heading: /audit/i },
      { path: "/admin/settings", heading: /settings/i },
    ] as const;

    for (const screen of adminScreens) {
      const response = await page.goto(screen.path);
      expect(response?.status(), `${screen.path} failed`).toBeLessThan(400);
      await expect(page).not.toHaveURL(/\/login(?:[/?]|$)/);
      await expect(
        page.getByRole("heading", { name: screen.heading }).first(),
      ).toBeVisible();
    }
  });
});
