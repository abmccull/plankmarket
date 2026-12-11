"use client";

import Link from "next/link";
import { Check, Lock, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

const DEFAULT_PRO_HIGHLIGHTS = [
  "AI Offer Negotiation Rules & Smart Repricing automation",
  "Bulk CSV inventory & photo uploads with inventory API sync",
  "Buyer CRM notes, tags, scheduled follow-ups & CSV export",
  "Market Intelligence, demand signals & unlimited saved searches",
];

interface UpgradePromptProps {
  feature: string;
  description?: string;
  highlights?: string[];
}

export function UpgradePrompt({
  feature,
  description,
  highlights = DEFAULT_PRO_HIGHLIGHTS,
}: UpgradePromptProps) {
  return (
    <Card elevation="flat" className="border-dashed bg-muted/20">
      <CardContent className="flex flex-col items-center gap-4 p-6 sm:p-8 text-center">
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-secondary/15 text-secondary">
          <Lock className="h-5 w-5" aria-hidden="true" />
        </div>
        <div className="max-w-lg space-y-1.5">
          <p className="text-base font-semibold">{feature} requires Pro</p>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>

        {highlights.length > 0 && (
          <ul className="w-full max-w-md space-y-2 rounded-lg border bg-background/80 p-4 text-left text-sm">
            {highlights.map((item) => (
              <li key={item} className="flex items-start gap-2.5">
                <Check
                  className="mt-0.5 h-4 w-4 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="text-muted-foreground">{item}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          <Button asChild variant="gold" size="sm">
            <Link href="/pro">
              <Sparkles className="mr-1.5 h-4 w-4" aria-hidden="true" />
              Upgrade to Pro
            </Link>
          </Button>
          <Button asChild variant="ghost" size="sm">
            <Link href="/settings/subscription">View plan details</Link>
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}

