import { render, screen } from "@testing-library/react";
import { FeaturedBadgeStrip } from "../featured-badge-strip";
import { featuredBadges } from "@/config/featured-badges";

describe("FeaturedBadgeStrip", () => {
  it("renders a followed link for every configured directory", () => {
    render(<FeaturedBadgeStrip />);

    expect(screen.getByRole("navigation", { name: "Featured on" })).toBeInTheDocument();
    expect(featuredBadges).toHaveLength(28);

    for (const badge of featuredBadges) {
      const link = screen.getByRole("link", {
        name: badge.alt ?? badge.name,
      });
      expect(link).toHaveAttribute("href", badge.href);
      expect(link.getAttribute("rel") ?? "").not.toMatch(/nofollow|ugc|sponsored/);
    }
  });

  it("links CurlShip to PlankMarket's listing and uses the official badge", () => {
    render(<FeaturedBadgeStrip />);

    const link = screen.getByRole("link", { name: "Listed on CurlShip" });
    expect(link).toHaveAttribute("href", "https://curlship.com/l/22430");
    expect(link.querySelector("img")).toHaveAttribute(
      "src",
      "https://curlship.com/badge.svg",
    );
  });

  it("keeps lazy badge images while they are still unloaded", () => {
    vi.useFakeTimers();
    render(<FeaturedBadgeStrip />);

    vi.advanceTimersByTime(10_000);

    expect(
      screen.getByRole("link", { name: "Listed on CurlShip" }).querySelector("img"),
    ).toHaveAttribute("src", "https://curlship.com/badge.svg");
    vi.useRealTimers();
  });
});
