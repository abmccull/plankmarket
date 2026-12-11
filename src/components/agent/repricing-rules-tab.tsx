"use client";

import { useState } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";
import { getErrorMessage } from "@/lib/utils";
import type { AgentConfig } from "@/server/db/schema";

interface RepricingRulesTabProps {
  config: AgentConfig | null;
}

interface RepricingRulesDraft {
  source: AgentConfig | null;
  enabled: boolean;
  staleAfterDays: string;
  dropPercent: string;
  floorPercent: string;
}

function fromConfig(config: AgentConfig | null): RepricingRulesDraft {
  return {
    source: config,
    enabled: config?.repricingEnabled ?? false,
    staleAfterDays: config?.repricingStaleAfterDays?.toString() ?? "",
    dropPercent: config?.repricingDropPercent?.toString() ?? "",
    floorPercent: config?.repricingFloorPercent?.toString() ?? "",
  };
}

export function RepricingRulesTab({ config }: RepricingRulesTabProps) {
  const [draft, setDraft] = useState<RepricingRulesDraft | null>(null);

  const active = draft && draft.source === config ? draft : fromConfig(config);
  const { enabled, staleAfterDays, dropPercent, floorPercent } = active;

  const updateDraft = (
    patch: Partial<Omit<RepricingRulesDraft, "source">>,
  ) => {
    setDraft({ ...active, ...patch, source: config });
  };

  // Validate that drop percent + floor percent don't exceed 100%
  // E.g., if floor is 70%, max drop per cycle must be < 30%
  const dropNum = dropPercent ? parseFloat(dropPercent) : 0;
  const floorNum = floorPercent ? parseFloat(floorPercent) : 0;
  const maxAllowedDrop = floorNum > 0 ? 100 - floorNum : 100;
  const hasConflict =
    enabled && dropNum > 0 && floorNum > 0 && dropNum >= maxAllowedDrop;

  const utils = trpc.useUtils();
  const mutation = trpc.agent.updateRepricingRules.useMutation({
    onSuccess: () => {
      toast.success("Repricing rules saved successfully.");
      utils.agent.getConfig.invalidate();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const handleSave = () => {
    mutation.mutate({
      repricingEnabled: enabled,
      repricingStaleAfterDays: staleAfterDays
        ? parseInt(staleAfterDays, 10)
        : undefined,
      repricingDropPercent: dropPercent ? parseFloat(dropPercent) : undefined,
      repricingFloorPercent: floorPercent ? parseFloat(floorPercent) : undefined,
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg">Smart Repricing</CardTitle>
            <CardDescription>
              Automatically adjust prices on listings that have not received offers.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="repricing-toggle" className="text-sm">
              {enabled ? "Enabled" : "Disabled"}
            </Label>
            <Switch
              id="repricing-toggle"
              checked={enabled}
              onCheckedChange={(checked) => updateDraft({ enabled: checked })}
              aria-label="Auto-reprice stale listings"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="rounded-md border bg-muted/40 p-3 text-xs text-muted-foreground">
          Note: Smart Repricing applies account-wide to stale listings without
          offers. If you also configure listing-level Automatic Markdown defaults
          in{" "}
          <Link href="/preferences" className="font-medium text-primary underline">
            Preferences
          </Link>
          , both schedules can reduce prices independently down to each
          listing&apos;s floor price. Choose one strategy per lot to avoid
          compounding drops.
        </div>

        {enabled ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label htmlFor="stale-days">Days before repricing</Label>
              <Input
                id="stale-days"
                type="number"
                min={1}
                max={90}
                placeholder="14"
                value={staleAfterDays}
                onChange={(e) =>
                  updateDraft({ staleAfterDays: e.target.value })
                }
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="drop-percent">Drop price by (%)</Label>
              <Input
                id="drop-percent"
                type="number"
                min={1}
                max={50}
                placeholder="5"
                value={dropPercent}
                onChange={(e) => updateDraft({ dropPercent: e.target.value })}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="floor-percent">Price floor (%)</Label>
              <Input
                id="floor-percent"
                type="number"
                min={10}
                max={100}
                placeholder="70"
                value={floorPercent}
                onChange={(e) => updateDraft({ floorPercent: e.target.value })}
              />
              <p className="text-xs text-muted-foreground">
                Never drop below this % of original price.
              </p>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Smart repricing is disabled. Save changes to stop automated price
            adjustments on stale listings.
          </p>
        )}

        {hasConflict && (
          <p className="text-sm text-destructive" role="alert">
            Drop percentage ({dropNum}%) must be less than {maxAllowedDrop}%
            (100% minus the {floorNum}% price floor). These settings would allow
            prices to drop below your floor.
          </p>
        )}

        <Button
          type="button"
          onClick={handleSave}
          disabled={mutation.isPending || hasConflict}
        >
          {mutation.isPending && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          Save Repricing Rules
        </Button>
      </CardContent>
    </Card>
  );
}

