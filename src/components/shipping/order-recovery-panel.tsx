"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import {
  QueryErrorState,
  StatePanelLoading,
} from "@/components/ui/state-panel";

const TERMINAL_ORDER_STATUSES = new Set([
  "delivered",
  "cancelled",
  "refunded",
]);

export function OrderRecoveryPanel({
  orderId,
  orderStatus,
}: {
  orderId: string;
  orderStatus?: string;
}) {
  const utils = trpc.useUtils();
  const isTerminal = Boolean(
    orderStatus && TERMINAL_ORDER_STATUSES.has(orderStatus),
  );

  const query = trpc.shipping.getRecovery.useQuery(
    { orderId },
    { refetchInterval: isTerminal ? false : 30000 },
  );

  const prevStateSignatureRef = useRef<string | null>(null);
  const stateSignature = query.data
    ? `${query.data.title}|${query.data.description}|${query.data.action?.href ?? ""}`
    : null;

  useEffect(() => {
    if (!stateSignature) return;
    if (
      prevStateSignatureRef.current !== null &&
      prevStateSignatureRef.current !== stateSignature
    ) {
      void utils.order.getById.invalidate({ id: orderId });
    }
    prevStateSignatureRef.current = stateSignature;
  }, [stateSignature, orderId, utils]);

  if (query.isLoading) {
    return <StatePanelLoading label="Loading payment and freight status" />;
  }
  if (query.isError || !query.data) {
    return (
      <QueryErrorState
        title="Order status unavailable"
        description="We cannot confirm the latest payment or freight state. Refresh before taking another action."
        onRetry={() => void query.refetch()}
        isRetrying={query.isFetching}
      />
    );
  }
  const state = query.data;
  return (
    <section
      aria-label="Payment and freight status"
      className="space-y-3 rounded-md border p-4"
    >
      <h2 className="font-semibold">{state.title}</h2>
      <p className="text-sm text-muted-foreground">{state.description}</p>
      <div className="flex flex-wrap gap-2">
        <Button
          type="button"
          variant="outline"
          disabled={query.isFetching}
          onClick={() => void query.refetch()}
        >
          Refresh status
        </Button>
        {state.action && (
          <Button variant="outline" asChild>
            <Link href={state.action.href}>{state.action.label}</Link>
          </Button>
        )}
      </div>
    </section>
  );
}

