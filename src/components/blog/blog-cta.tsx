import Link from "next/link";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

const CTA_CONFIG = {
  Sellers: {
    heading: "Ready to move surplus inventory?",
    description:
      "List your closeout flooring on PlankMarket and reach verified buyers in supported markets.",
    href: "/for-sellers",
    label: "Start Selling",
  },
  Buyers: {
    heading: "Find closeout flooring deals",
    description:
      "Browse current closeout lots with visible seller verification and save searches for future matches.",
    href: "/listings",
    label: "Browse Listings",
  },
  Both: {
    heading: "Join the B2B flooring marketplace",
    description:
      "PlankMarket connects flooring professionals through transparent pricing, business verification, and tracked transactions.",
    href: "/register",
    label: "Get Started Free",
  },
};

export function BlogCta({ audience }: { audience: "Sellers" | "Buyers" | "Both" }) {
  const config = CTA_CONFIG[audience];

  return (
    <section className="rounded-2xl bg-gradient-to-br from-primary/5 via-secondary/5 to-accent/10 border border-border p-8 md:p-12 text-center">
      <h2 className="font-display text-2xl sm:text-3xl mb-3">
        {config.heading}
      </h2>
      <p className="text-muted-foreground max-w-lg mx-auto mb-6">
        {config.description}
      </p>
      <Button asChild size="lg" className="gap-2">
        <Link href={config.href}>
          {config.label}
          <ArrowRight className="h-4 w-4" aria-hidden="true" />
        </Link>
      </Button>
    </section>
  );
}
