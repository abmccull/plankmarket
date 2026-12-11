"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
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

interface MonitorRulesTabProps {
  config: AgentConfig | null;
}

export function MonitorRulesTab({ config }: MonitorRulesTabProps) {
  const [draft, setDraft] = useState<{
    source: AgentConfig | null;
    enabled: boolean;
  } | null>(null);

  const enabled =
    draft && draft.source === config
      ? draft.enabled
      : (config?.monitorEnabled ?? false);

  const utils = trpc.useUtils();
  const mutation = trpc.agent.updateMonitorRules.useMutation({
    onSuccess: () => {
      toast.success("Monitor rules saved successfully.");
      utils.agent.getConfig.invalidate();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error));
    },
  });

  const handleSave = () => {
    mutation.mutate({
      monitorEnabled: enabled,
    });
  };

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-4">
          <div>
            <CardTitle className="text-lg">Listing Monitor</CardTitle>
            <CardDescription>
              Monitor saved searches and get notified when new matches appear.
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Label htmlFor="monitor-toggle" className="text-sm">
              {enabled ? "Enabled" : "Disabled"}
            </Label>
            <Switch
              id="monitor-toggle"
              checked={enabled}
              onCheckedChange={(checked) =>
                setDraft({ source: config, enabled: checked })
              }
              aria-label="Monitor saved searches for new matches"
            />
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-4">
        {enabled ? (
          <div className="rounded-md border bg-muted/40 p-3 text-sm text-muted-foreground">
            Matching uses the filters and alert settings from your saved
            searches. The monitor sends notifications only; it never places an
            offer or spends money for you.
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Listing monitoring is disabled. Save changes to stop automated saved
            search alerts from your AI agent.
          </p>
        )}

        <Button type="button" onClick={handleSave} disabled={mutation.isPending}>
          {mutation.isPending && (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          )}
          Save Monitor Rules
        </Button>
      </CardContent>
    </Card>
  );
}
