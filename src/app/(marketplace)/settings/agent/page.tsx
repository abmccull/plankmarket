"use client";

import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { ProGate } from "@/components/pro-gate";
import { Sidebar } from "@/components/layout/sidebar";
import { VerificationGate } from "@/components/dashboard/verification-gate";
import { AgentSettingsNav } from "@/components/agent/agent-settings-nav";
import { OfferRulesTab } from "@/components/agent/offer-rules-tab";
import { MonitorRulesTab } from "@/components/agent/monitor-rules-tab";
import { RepricingRulesTab } from "@/components/agent/repricing-rules-tab";
import { QueryErrorState } from "@/components/ui/state-panel";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Handshake, Eye, TrendingDown } from "lucide-react";

function AgentSettingsContent() {
  const { user } = useAuthStore();
  const { data, isLoading, isError, isFetching, refetch } =
    trpc.agent.getConfig.useQuery();

  if (isLoading) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-10 w-80" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    );
  }

  if (isError) {
    return (
      <QueryErrorState
        title="We couldn't load your AI agent settings"
        description="Your automation rules couldn't be retrieved right now. Try again in a moment."
        onRetry={() => refetch()}
        isRetrying={isFetching}
      />
    );
  }

  const config = data?.config ?? null;
  const role = user?.role;
  const showSellerTabs = role === "seller" || role === "admin";
  const showBuyerTabs = role === "buyer" || role === "admin";
  const defaultTab = showSellerTabs ? "offers" : "monitor";

  return (
    <Tabs key={defaultTab} defaultValue={defaultTab}>
      <TabsList className="mb-4 flex-wrap h-auto">
        {showSellerTabs && (
          <TabsTrigger value="offers" className="gap-1.5">
            <Handshake className="h-4 w-4" aria-hidden="true" />
            Offer Rules
          </TabsTrigger>
        )}
        {showBuyerTabs && (
          <TabsTrigger value="monitor" className="gap-1.5">
            <Eye className="h-4 w-4" aria-hidden="true" />
            Listing Monitor
          </TabsTrigger>
        )}
        {showSellerTabs && (
          <TabsTrigger value="repricing" className="gap-1.5">
            <TrendingDown className="h-4 w-4" aria-hidden="true" />
            Smart Repricing
          </TabsTrigger>
        )}
      </TabsList>

      {showSellerTabs && (
        <TabsContent value="offers">
          <OfferRulesTab config={config} />
        </TabsContent>
      )}
      {showBuyerTabs && (
        <TabsContent value="monitor">
          <MonitorRulesTab config={config} />
        </TabsContent>
      )}
      {showSellerTabs && (
        <TabsContent value="repricing">
          <RepricingRulesTab config={config} />
        </TabsContent>
      )}
    </Tabs>
  );
}

export default function AgentSettingsPage() {
  return (
    <div className="flex flex-1">
      <Sidebar />
      <div className="min-w-0 flex-1 p-6 lg:p-8">
        <VerificationGate>
          <div className="mx-auto max-w-2xl space-y-6">
            <div>
              <h1 className="text-2xl font-bold">AI Agent</h1>
              <p className="mt-1 text-muted-foreground">
                Configure your AI agent to automate offers, monitor listings, or
                reprice inventory based on your role.
              </p>
            </div>

            <AgentSettingsNav />

            <ProGate feature="AI Agent">
              <AgentSettingsContent />
            </ProGate>
          </div>
        </VerificationGate>
      </div>
    </div>
  );
}
