"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/lib/validators/auth";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { QueryErrorState } from "@/components/ui/state-panel";
import { toast } from "sonner";
import { Loader2, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { getErrorMessage } from "@/lib/utils";

export default function SellerSettingsPage() {
  const { user, setUser } = useAuthStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const utils = trpc.useUtils();

  const {
    data: profile,
    isError: profileError,
    isFetching: profileFetching,
    refetch: refetchProfile,
  } = trpc.auth.getProfile.useQuery();
  const updateProfile = trpc.auth.updateProfile.useMutation();

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<UpdateProfileInput>({
    resolver: zodResolver(updateProfileSchema),
    values: profile
      ? {
          name: profile.name,
          phone: profile.phone ?? undefined,
          businessName: profile.businessName ?? undefined,
          businessAddress: profile.businessAddress ?? undefined,
          businessCity: profile.businessCity ?? undefined,
          businessState: profile.businessState ?? undefined,
          businessZip: profile.businessZip ?? undefined,
        }
      : undefined,
  });

  const onSubmit = async (data: UpdateProfileInput) => {
    setIsSubmitting(true);
    try {
      await updateProfile.mutateAsync(data);
      if (user) {
        setUser({
          ...user,
          name: data.name ?? user.name,
          businessName:
            data.businessName !== undefined
              ? data.businessName || null
              : user.businessName,
          zipCode:
            data.businessZip !== undefined
              ? data.businessZip || null
              : user.zipCode,
        });
      }
      await Promise.all([
        utils.auth.getProfile.invalidate(),
        utils.auth.getSession.invalidate(),
        utils.auth.getOnboardingProgress.invalidate(),
      ]);
      toast.success("Profile updated");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to update profile"));
    } finally {
      setIsSubmitting(false);
    }
  };

  const verificationStatus = user?.verificationStatus ?? "unverified";

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Manage your seller profile and business information
        </p>
      </div>

      {profileError ? (
        <QueryErrorState
          title="We couldn't load your profile"
          description="Check your connection and try loading your seller profile again."
          onRetry={() => void refetchProfile()}
          isRetrying={profileFetching}
        />
      ) : (
        <form onSubmit={handleSubmit(onSubmit)}>
          <Card>
            <CardHeader>
              <CardTitle>Profile Information</CardTitle>
              <CardDescription>
                Update your personal and business details
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="name">Full Name</Label>
                  <Input
                    id="name"
                    {...register("name")}
                    aria-describedby={errors.name ? "name-error" : undefined}
                    aria-invalid={!!errors.name}
                  />
                  {errors.name && (
                    <p id="name-error" className="text-sm text-destructive">
                      {errors.name.message}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="phone">Phone</Label>
                  <Input
                    id="phone"
                    type="tel"
                    {...register("phone")}
                    aria-describedby={errors.phone ? "phone-error" : undefined}
                    aria-invalid={!!errors.phone}
                  />
                  {errors.phone && (
                    <p id="phone-error" className="text-sm text-destructive">
                      {errors.phone.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="space-y-2">
                <Label htmlFor="businessName">Business Name</Label>
                <Input
                  id="businessName"
                  {...register("businessName")}
                  aria-describedby={
                    errors.businessName ? "businessName-error" : undefined
                  }
                  aria-invalid={!!errors.businessName}
                />
                {errors.businessName && (
                  <p
                    id="businessName-error"
                    className="text-sm text-destructive"
                  >
                    {errors.businessName.message}
                  </p>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="businessAddress">Business Address</Label>
                <Input
                  id="businessAddress"
                  {...register("businessAddress")}
                  aria-describedby={
                    errors.businessAddress ? "businessAddress-error" : undefined
                  }
                  aria-invalid={!!errors.businessAddress}
                />
                {errors.businessAddress && (
                  <p
                    id="businessAddress-error"
                    className="text-sm text-destructive"
                  >
                    {errors.businessAddress.message}
                  </p>
                )}
              </div>

              <div className="grid sm:grid-cols-3 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="businessCity">City</Label>
                  <Input
                    id="businessCity"
                    {...register("businessCity")}
                    aria-describedby={
                      errors.businessCity ? "businessCity-error" : undefined
                    }
                    aria-invalid={!!errors.businessCity}
                  />
                  {errors.businessCity && (
                    <p
                      id="businessCity-error"
                      className="text-sm text-destructive"
                    >
                      {errors.businessCity.message}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="businessState">State</Label>
                  <Input
                    id="businessState"
                    maxLength={2}
                    {...register("businessState")}
                    aria-describedby={
                      errors.businessState ? "businessState-error" : undefined
                    }
                    aria-invalid={!!errors.businessState}
                  />
                  {errors.businessState && (
                    <p
                      id="businessState-error"
                      className="text-sm text-destructive"
                    >
                      {errors.businessState.message}
                    </p>
                  )}
                </div>
                <div className="space-y-2">
                  <Label htmlFor="businessZip">ZIP</Label>
                  <Input
                    id="businessZip"
                    {...register("businessZip")}
                    aria-describedby={
                      errors.businessZip ? "businessZip-error" : undefined
                    }
                    aria-invalid={!!errors.businessZip}
                  />
                  {errors.businessZip && (
                    <p
                      id="businessZip-error"
                      className="text-sm text-destructive"
                    >
                      {errors.businessZip.message}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-4">
                <Button type="submit" disabled={isSubmitting}>
                  {isSubmitting && (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  )}
                  Save Changes
                </Button>
              </div>
            </CardContent>
          </Card>
        </form>
      )}

      {/* Business Verification Status */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Business Verification
            </span>
            <Badge
              variant={
                verificationStatus === "verified"
                  ? "success"
                  : verificationStatus === "rejected"
                    ? "destructive"
                    : "warning"
              }
              className="capitalize"
            >
              {verificationStatus.replace(/_/g, " ")}
            </Badge>
          </CardTitle>
          <CardDescription>
            Verified seller accounts can publish inventory and accept buyer
            orders.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap items-center justify-between gap-3 text-sm">
          <p className="text-muted-foreground">
            {verificationStatus === "verified"
              ? "Your business is verified on PlankMarket."
              : verificationStatus === "pending"
                ? "Your verification submission is currently under review."
                : "Submit your business credentials to unlock full selling features."}
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/seller/verification">
              {verificationStatus === "verified"
                ? "View Verification"
                : "Complete Verification"}
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>
            Protect payout and Stripe account-management actions with an
            authenticator app.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Authenticator status</span>
            <span>
              {user?.assurance?.hasVerifiedTotp
                ? "Configured"
                : "Not configured"}
            </span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Current assurance</span>
            <span className="uppercase">
              {user?.assurance?.currentLevel ?? "aal1"}
            </span>
          </div>
          <Button asChild variant="outline">
            <Link href="/mfa?intent=manage&next=/seller/settings">
              Manage authenticator
            </Link>
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Account</CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-sm">
          <div className="flex justify-between">
            <span className="text-muted-foreground">Email</span>
            <span>{user?.email}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-muted-foreground">Role</span>
            <span className="capitalize">{user?.role}</span>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

