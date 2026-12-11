import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { FEATURES } from "@/lib/feature-flags";
import { createServerCaller } from "@/lib/trpc/server";
import { Card, CardContent } from "@/components/ui/card";
import { ProSuccessStatus } from "@/components/subscription/pro-success-actions";

export const metadata: Metadata = {
  title: "PlankMarket Pro Confirmation",
  robots: {
    index: false,
    follow: false,
  },
};

const UNLOCKED_FEATURES = [
  "Unlimited active listings",
  "Unlimited saved searches",
  "Saved-search monitoring and seller repricing tools",
  "Market intelligence",
  "Seller CRM",
  "Bulk CSV import",
  ...(FEATURES.PROMOTIONS_ENABLED ? ["$15/month promotion credit"] : []),
  "Pro badge on profile",
] as const;

export default async function ProSuccessPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const sessionId =
    typeof params.session_id === "string" ? params.session_id.trim() : "";

  // Require a Stripe Checkout session ID prefix before entering confirmation flow
  if (!sessionId || !sessionId.startsWith("cs_")) {
    redirect("/pro");
  }

  const caller = await createServerCaller();
  const session = await caller.auth.getSession();
  if (!session.isAuthenticated) {
    redirect("/login?redirect=/pro");
  }

  return (
    <div className="container mx-auto max-w-2xl px-4 py-16">
      <Card>
        <CardContent className="flex flex-col items-center gap-6 p-8 text-center">
          <ProSuccessStatus unlockedFeatures={UNLOCKED_FEATURES} />
        </CardContent>
      </Card>
    </div>
  );
}

