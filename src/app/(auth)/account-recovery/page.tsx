"use client";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, LogOut, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
} from "@/components/ui/card";
import { createClient } from "@/lib/supabase/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { trpc } from "@/lib/trpc/client";

function AccountRecoveryContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const utils = trpc.useUtils();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const reason = searchParams.get("reason");
  const isMfaRecovery = reason === "mfa";

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      const supabase = createClient();
      await supabase.auth.signOut();
      useAuthStore.getState().logout();
      await utils.invalidate().catch(() => {});
      router.replace("/login");
      router.refresh();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <Card className="w-full max-w-md">
      <CardHeader className="text-center">
        <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-full bg-amber-100 text-amber-700">
          {isMfaRecovery ? (
            <ShieldAlert className="h-5 w-5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="h-5 w-5" aria-hidden="true" />
          )}
        </div>
        <h1 className="text-2xl font-semibold leading-none tracking-tight">
          {isMfaRecovery
            ? "Authenticator recovery needs attention"
            : "Account setup needs attention"}
        </h1>
        <CardDescription>
          {isMfaRecovery
            ? "We cannot bypass MFA in-app. Sign out, then contact support from your account email if you lost the authenticator tied to this account."
            : "Your sign-in is valid, but the marketplace profile was not completed. For security, we did not guess an account role."}
        </CardDescription>
      </CardHeader>
      <CardContent className="text-center text-sm text-muted-foreground">
        {isMfaRecovery ? (
          <>
            Sign out on this device, then contact{" "}
            <a
              href="mailto:support@plankmarket.com"
              className="font-medium text-foreground underline underline-offset-4"
            >
              support@plankmarket.com
            </a>{" "}
            if you need your access reviewed.
          </>
        ) : (
          <>
            Sign out and try registration again. If the issue continues, contact{" "}
            <a
              href="mailto:support@plankmarket.com"
              className="font-medium text-foreground underline underline-offset-4"
            >
              support@plankmarket.com
            </a>
            .
          </>
        )}
      </CardContent>
      <CardFooter>
        <Button
          type="button"
          variant="outline"
          className="w-full"
          disabled={isSigningOut}
          onClick={handleSignOut}
        >
          {isSigningOut ? (
            <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
          ) : (
            <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
          )}
          Sign out
        </Button>
      </CardFooter>
    </Card>
  );
}

export default function AccountRecoveryPage() {
  return (
    <Suspense
      fallback={
        <Card className="w-full max-w-md">
          <CardContent className="flex items-center justify-center py-12">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </CardContent>
        </Card>
      }
    >
      <AccountRecoveryContent />
    </Suspense>
  );
}
