"use client";

import { Suspense, useState, useEffect } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
} from "@/components/ui/card";
import { getErrorMessage } from "@/lib/utils";
import { toast } from "sonner";
import { Mail, Loader2 } from "lucide-react";

const COOLDOWN_SECONDS = 60;

function VerifyContent() {
  const searchParams = useSearchParams();
  const emailFromQuery = searchParams.get("email")?.trim() ?? "";

  const [isResending, setIsResending] = useState(false);
  const [cooldown, setCooldown] = useState(0);
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [emailInput, setEmailInput] = useState<string>(emailFromQuery);
  const [prevEmailFromQuery, setPrevEmailFromQuery] = useState<string>(emailFromQuery);

  if (emailFromQuery !== prevEmailFromQuery) {
    setPrevEmailFromQuery(emailFromQuery);
    if (emailFromQuery && !emailInput) {
      setEmailInput(emailFromQuery);
    }
  }

  useEffect(() => {
    const fetchUser = async () => {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (user?.email) {
        setSessionEmail(user.email);
        setEmailInput(user.email);
      }
    };
    fetchUser();
  }, []);

  useEffect(() => {
    if (cooldown > 0) {
      const timer = setTimeout(() => setCooldown(cooldown - 1), 1000);
      return () => clearTimeout(timer);
    }
  }, [cooldown]);

  const targetEmail = (sessionEmail ?? emailInput).trim();

  const handleResend = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!targetEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(targetEmail)) {
      toast.error("Please enter a valid email address to resend the link.");
      return;
    }

    setIsResending(true);
    try {
      const supabase = createClient();
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: targetEmail,
      });

      if (error) {
        toast.error(getErrorMessage(error));
        return;
      }

      toast.success("Verification email sent! Check your inbox.");
      setCooldown(COOLDOWN_SECONDS);
    } catch {
      toast.error("Failed to resend verification email");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <Card className="w-full max-w-md text-center">
      <CardHeader>
        <div className="mx-auto w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-4">
          <Mail className="h-8 w-8 text-primary" aria-hidden="true" />
        </div>
        <h1 className="text-2xl font-semibold leading-none tracking-tight">
          Verify Your Email
        </h1>
        <CardDescription>
          {targetEmail ? (
            <>
              We have sent a verification link to{" "}
              <span className="font-medium text-foreground">{targetEmail}</span>
              . Please check your inbox and click the link to verify your
              account and get started.
            </>
          ) : (
            "We have sent a verification link to your email address. Please check your inbox and click the link to verify your account and get started."
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Did not receive the email? Check your spam folder or resend it below.
        </p>

        <form onSubmit={handleResend} className="space-y-3 text-left">
          {!sessionEmail && (
            <div className="space-y-1.5">
              <Label htmlFor="verify-email">Account Email</Label>
              <Input
                id="verify-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                value={emailInput}
                onChange={(e) => setEmailInput(e.target.value)}
              />
            </div>
          )}
          <Button
            type="submit"
            variant="outline"
            className="w-full"
            disabled={isResending || cooldown > 0 || !targetEmail}
          >
            {isResending && (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
            )}
            {cooldown > 0
              ? `Resend in ${cooldown}s`
              : "Resend Verification Email"}
          </Button>
        </form>

        <div className="pt-4 border-t space-y-2">
          <p className="text-sm text-muted-foreground">Need help?</p>
          <a
            href="mailto:support@plankmarket.com"
            className="text-sm text-primary hover:underline"
          >
            Contact support
          </a>
        </div>
        <Button asChild variant="ghost" className="w-full">
          <Link href="/login">Back to Login</Link>
        </Button>
      </CardContent>
    </Card>
  );
}

export default function VerifyPage() {
  return (
    <Suspense
      fallback={
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      }
    >
      <VerifyContent />
    </Suspense>
  );
}
