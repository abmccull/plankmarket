"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ConnectComponentsProvider } from "@stripe/react-connect-js";
import { loadConnectAndInitialize } from "@stripe/connect-js";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { AlertCircle, RefreshCw, ShieldCheck } from "lucide-react";
import { getErrorMessage } from "@/lib/utils";

export function StripeConnectProvider({
  children,
}: {
  children: React.ReactNode;
}) {
  const createAccountSession = trpc.payment.createAccountSession.useMutation();
  const [sessionError, setSessionError] = useState<string | null>(null);
  const [retryNonce, setRetryNonce] = useState(0);

  const publishableKey = process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY;

  const stripeConnectInstance = useMemo(() => {
    if (!publishableKey) return null;

    return loadConnectAndInitialize({
      publishableKey,
      fetchClientSecret: async () => {
        try {
          setSessionError(null);
          const { clientSecret } = await createAccountSession.mutateAsync();
          return clientSecret;
        } catch (error) {
          const message = getErrorMessage(
            error,
            "Unable to start a Stripe Connect session."
          );
          setSessionError(message);
          throw error;
        }
      },
      appearance: {
        variables: {
          colorPrimary: "#16a34a",
          fontFamily: "inherit",
        },
      },
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [publishableKey, retryNonce]);

  if (!publishableKey || !stripeConnectInstance) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm"
      >
        <div className="flex items-start gap-3">
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
            aria-hidden="true"
          />
          <div>
            <p className="font-medium text-destructive">
              Stripe Connect is not configured
            </p>
            <p className="mt-1 text-muted-foreground">
              The Stripe publishable key is missing in this environment. Contact
              support if this persists.
            </p>
          </div>
        </div>
      </div>
    );
  }

  const requiresMfa =
    sessionError != null &&
    /mfa|two-factor|2fa|step-up|aal2|authentication|verify/i.test(sessionError);

  return (
    <div className="space-y-4">
      {sessionError && (
        <div
          role="alert"
          className="rounded-lg border border-destructive/40 bg-destructive/5 p-4 text-sm"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="flex items-start gap-3">
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-destructive"
                aria-hidden="true"
              />
              <div>
                <p className="font-medium text-destructive">
                  {requiresMfa
                    ? "Additional security verification required"
                    : "Couldn't load Stripe Connect session"}
                </p>
                <p className="mt-1 text-muted-foreground">{sessionError}</p>
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              {requiresMfa && (
                <Button asChild size="sm">
                  <Link href="/mfa?next=/seller/payments">
                    <ShieldCheck className="mr-1.5 h-4 w-4" aria-hidden="true" />
                    Verify MFA
                  </Link>
                </Button>
              )}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => {
                  setSessionError(null);
                  setRetryNonce((n) => n + 1);
                }}
              >
                <RefreshCw className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
                Retry
              </Button>
            </div>
          </div>
        </div>
      )}
      <ConnectComponentsProvider connectInstance={stripeConnectInstance}>
        {children}
      </ConnectComponentsProvider>
    </div>
  );
}
