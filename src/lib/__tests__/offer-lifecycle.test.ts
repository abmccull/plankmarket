import { describe, expect, it } from "vitest";
import {
  OFFER_RESPONSE_DEADLINE_EVENT,
  OFFER_RESPONSE_WINDOW_MS,
  buildOfferResponseDeadlineEvent,
} from "@/lib/offer-lifecycle";

describe("offer response lifecycle", () => {
  it("uses a 48-hour response window", () => {
    expect(OFFER_RESPONSE_WINDOW_MS).toBe(48 * 60 * 60 * 1000);
  });

  it("builds an idempotent deadline event keyed by offer and expiry", () => {
    const expiresAt = new Date("2026-12-31T15:00:00.000Z");
    const event = buildOfferResponseDeadlineEvent("offer-1", expiresAt);

    expect(event).toEqual({
      id: `offer-response-deadline:offer-1:${expiresAt.getTime()}`,
      name: OFFER_RESPONSE_DEADLINE_EVENT,
      data: {
        offerId: "offer-1",
        expiresAt: "2026-12-31T15:00:00.000Z",
      },
    });
    expect(buildOfferResponseDeadlineEvent("offer-1", expiresAt).id).toBe(
      event.id,
    );
    expect(
      buildOfferResponseDeadlineEvent(
        "offer-1",
        new Date("2026-12-31T16:00:00.000Z"),
      ).id,
    ).not.toBe(event.id);
  });
});
