"use client";

import { useEffect } from "react";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { StripeConnectProvider } from "@/components/stripe/stripe-connect-provider";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QueryErrorState } from "@/components/ui/state-panel";
import { toast } from "sonner";
import { Loader2, CreditCard } from "lucide-react";
import {
  ConnectAccountOnboarding,
  ConnectPayouts,
  ConnectPayments,
  ConnectAccountManagement,
  ConnectNotificationBanner,
} from "@stripe/react-connect-js";
import { PUBLIC_COMMERCIAL_COPY } from "@/lib/public-commercial-copy";

export default function SellerPaymentsPage() {
  const { user, setUser } = useAuthStore();
  const utils = trpc.useUtils();

  const {
    data: status,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = trpc.payment.getConnectStatus.useQuery();
  const createAccount = trpc.payment.createConnectAccount.useMutation();

  useEffect(() => {
    if (
      status &&
      user &&
      Boolean(status.onboardingComplete) !== Boolean(user.stripeOnboardingComplete)
    ) {
      setUser({
        ...user,
        stripeOnboardingComplete: Boolean(status.onboardingComplete),
      });
    }
  }, [status, user, setUser]);

  const handleCreateAccount = async () => {
    try {
      await createAccount.mutateAsync();
      await Promise.all([
        refetch(),
        utils.auth.getOnboardingProgress.invalidate(),
      ]);
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Failed to create account";
      toast.error(message);
    }
  };

  const handleOnboardingExit = async () => {
    const result = await refetch();
    await Promise.all([
      utils.auth.getOnboardingProgress.invalidate(),
      utils.auth.getSession.invalidate(),
    ]);
    if (result.data && user) {
      setUser({
        ...user,
        stripeOnboardingComplete: Boolean(result.data.onboardingComplete),
      });
    }
  };

  if (isLoading) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError || !status) {
    return (
      <div className="max-w-xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Payments</h1>
          <p className="mt-1 text-muted-foreground">
            Manage your payouts, transactions, and Stripe Connect account
          </p>
        </div>
        <QueryErrorState
          title="We couldn't check your Stripe Connect status"
          description="Your payment account is unchanged. Retry loading your connection status before taking action."
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      </div>
    );
  }

  // State A: No Stripe account yet
  if (!status.connected) {
    return (
      <div className="max-w-xl space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Payments</h1>
          <p className="mt-1 text-muted-foreground">
            Set up payments to start selling on PlankMarket
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CreditCard className="h-5 w-5" aria-hidden="true" />
              Connect Stripe Account
            </CardTitle>
            <CardDescription>
              Stripe processes the buyer&apos;s platform charge at checkout.
              After live pickup and the configured delay, PlankMarket initiates
              a separate Connect transfer if payment, shipment, refund, and
              dispute checks still pass.{" "}
              {PUBLIC_COMMERCIAL_COPY.sellerTransferWithhold} Sellers pay a{" "}
              {PUBLIC_COMMERCIAL_COPY.sellerMarketplaceFeeLabel} on inventory
              subtotal plus {PUBLIC_COMMERCIAL_COPY.sellerProcessingLabel}{" "}
              payment processing on inventory subtotal only. Each order shows
              the buyer shipping charge, any seller shipping contribution, and
              the resulting net payout.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              type="button"
              onClick={handleCreateAccount}
              disabled={createAccount.isPending}
              className="w-full"
            >
              {createAccount.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Connect Stripe Account
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // State B: Account exists but onboarding incomplete
  if (!status.onboardingComplete) {
    return (
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Payments</h1>
          <p className="mt-1 text-muted-foreground">
            Complete your account setup so later Connect transfers can reach your bank
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Complete Account Setup</CardTitle>
            <CardDescription>
              Fill in your business details, verify your identity, and connect a
              bank account so PlankMarket can send the later Connect transfer
              after pickup and transaction-state checks.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <StripeConnectProvider>
              <ConnectAccountOnboarding
                onExit={() => {
                  void handleOnboardingExit();
                }}
              />
            </StripeConnectProvider>
          </CardContent>
        </Card>
      </div>
    );
  }

  // State C: Fully onboarded
  return (
    <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold">Payments</h1>
          <p className="text-muted-foreground mt-1">
            Manage your payouts, transactions, and account settings
          </p>
        </div>

      <StripeConnectProvider>
        <ConnectNotificationBanner />

        <Tabs defaultValue="payouts" className="mt-4">
          <TabsList>
            <TabsTrigger value="payouts">Payouts</TabsTrigger>
            <TabsTrigger value="payments">Payments</TabsTrigger>
            <TabsTrigger value="account">Account</TabsTrigger>
          </TabsList>
          <TabsContent value="payouts">
            <Card>
              <CardContent className="pt-6">
                <ConnectPayouts />
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="payments">
            <Card>
              <CardContent className="pt-6">
                <ConnectPayments />
              </CardContent>
            </Card>
          </TabsContent>
          <TabsContent value="account">
            <Card>
              <CardContent className="pt-6">
                <ConnectAccountManagement />
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </StripeConnectProvider>
    </div>
  );
}
