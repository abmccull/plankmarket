"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import {
  updateProfileSchema,
  type UpdateProfileInput,
} from "@/lib/validators/auth";
import {
  createShippingAddressSchema,
  type CreateShippingAddressInput,
} from "@/lib/validators/shipping-address";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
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
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { QueryErrorState } from "@/components/ui/state-panel";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { Loader2, Plus, ShieldCheck, Trash2, Star } from "lucide-react";
import { useState } from "react";
import { getErrorMessage } from "@/lib/utils";

export default function BuyerSettingsPage() {
  const { user, setUser } = useAuthStore();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showAddForm, setShowAddForm] = useState(false);
  const [deleteAddressTarget, setDeleteAddressTarget] = useState<{
    id: string;
    label: string;
  } | null>(null);
  const utils = trpc.useUtils();

  const {
    data: profile,
    isError: profileError,
    isFetching: profileFetching,
    refetch: refetchProfile,
  } = trpc.auth.getProfile.useQuery();
  const updateProfile = trpc.auth.updateProfile.useMutation();
  const { data: addresses, isLoading: addressesLoading } =
    trpc.shippingAddress.list.useQuery();
  const createAddress = trpc.shippingAddress.create.useMutation({
    onSuccess: () => {
      void utils.shippingAddress.list.invalidate();
      setShowAddForm(false);
      toast.success("Address saved");
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Failed to save address")),
  });
  const deleteAddress = trpc.shippingAddress.delete.useMutation({
    onSuccess: () => {
      void utils.shippingAddress.list.invalidate();
      setDeleteAddressTarget(null);
      toast.success("Address deleted");
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Failed to delete address")),
  });
  const setDefaultAddress = trpc.shippingAddress.setDefault.useMutation({
    onSuccess: () => {
      void utils.shippingAddress.list.invalidate();
      toast.success("Default address updated");
    },
    onError: (error) =>
      toast.error(getErrorMessage(error, "Failed to update default")),
  });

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

  const {
    register: registerAddr,
    handleSubmit: handleSubmitAddr,
    reset: resetAddr,
    formState: { errors: addrErrors },
  } = useForm<CreateShippingAddressInput>({
    resolver: zodResolver(createShippingAddressSchema),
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

  const onAddAddress = async (data: CreateShippingAddressInput) => {
    try {
      await createAddress.mutateAsync(data);
      resetAddr();
    } catch {
      // Handled by createAddress onError toast
    }
  };

  const verificationStatus = user?.verificationStatus ?? "unverified";

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Settings</h1>
        <p className="text-muted-foreground mt-1">
          Manage your buyer profile and business information
        </p>
      </div>

      {profileError ? (
        <QueryErrorState
          title="We couldn't load your profile"
          description="Check your connection and try loading your profile details again."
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

      {/* Buyer Verification */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-primary" />
              Buyer Verification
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
            {verificationStatus === "verified"
              ? "Your buyer account is verified and ready for checkout."
              : "Complete business verification to unlock checkout."}
          </CardDescription>
        </CardHeader>
        {verificationStatus !== "verified" && (
          <CardContent>
            <Button asChild variant="outline" size="sm">
              <Link href="/buyer/verification">
                {verificationStatus === "pending"
                  ? "View verification status"
                  : "Open secure verification"}
              </Link>
            </Button>
          </CardContent>
        )}
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Security</CardTitle>
          <CardDescription>
            Add an authenticator app now if you want a faster step-up path
            later.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Authenticator status</span>
            <span>
              {user?.assurance?.hasVerifiedTotp
                ? "Configured"
                : "Not configured"}
            </span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-muted-foreground">Current assurance</span>
            <span className="uppercase">
              {user?.assurance?.currentLevel ?? "aal1"}
            </span>
          </div>
          <Button asChild variant="outline">
            <Link href="/mfa?intent=manage&next=/buyer/settings">
              Manage authenticator
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Shipping Addresses */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle>Shipping Addresses</CardTitle>
              <CardDescription>
                Manage your saved shipping addresses for faster checkout
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setShowAddForm(!showAddForm);
                if (!showAddForm) resetAddr();
              }}
            >
              <Plus className="mr-1 h-4 w-4" />
              Add Address
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Add address form */}
          {showAddForm && (
            <form
              onSubmit={handleSubmitAddr(onAddAddress)}
              className="space-y-3 p-4 border rounded-lg bg-muted/30"
            >
              <div className="grid sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="addr-label" className="text-xs">
                    Label
                  </Label>
                  <Input
                    id="addr-label"
                    placeholder="Home, Office, etc."
                    {...registerAddr("label")}
                  />
                  {addrErrors.label && (
                    <p className="text-xs text-destructive">
                      {addrErrors.label.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-name" className="text-xs">
                    Full Name / Business
                  </Label>
                  <Input
                    id="addr-name"
                    placeholder="Acme Flooring Co."
                    {...registerAddr("name")}
                  />
                  {addrErrors.name && (
                    <p className="text-xs text-destructive">
                      {addrErrors.name.message}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-address" className="text-xs">
                  Street Address
                </Label>
                <Input
                  id="addr-address"
                  placeholder="123 Main St"
                  {...registerAddr("address")}
                />
                {addrErrors.address && (
                  <p className="text-xs text-destructive">
                    {addrErrors.address.message}
                  </p>
                )}
              </div>
              <div className="grid sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <Label htmlFor="addr-city" className="text-xs">
                    City
                  </Label>
                  <Input
                    id="addr-city"
                    placeholder="Dallas"
                    {...registerAddr("city")}
                  />
                  {addrErrors.city && (
                    <p className="text-xs text-destructive">
                      {addrErrors.city.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-state" className="text-xs">
                    State
                  </Label>
                  <Input
                    id="addr-state"
                    placeholder="TX"
                    maxLength={2}
                    {...registerAddr("state")}
                  />
                  {addrErrors.state && (
                    <p className="text-xs text-destructive">
                      {addrErrors.state.message}
                    </p>
                  )}
                </div>
                <div className="space-y-1">
                  <Label htmlFor="addr-zip" className="text-xs">
                    ZIP
                  </Label>
                  <Input
                    id="addr-zip"
                    placeholder="75001"
                    {...registerAddr("zip")}
                  />
                  {addrErrors.zip && (
                    <p className="text-xs text-destructive">
                      {addrErrors.zip.message}
                    </p>
                  )}
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="addr-phone" className="text-xs">
                  Phone (optional)
                </Label>
                <Input
                  id="addr-phone"
                  type="tel"
                  placeholder="(555) 123-4567"
                  {...registerAddr("phone")}
                />
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="addr-default"
                  {...registerAddr("isDefault")}
                  className="rounded border-gray-300"
                />
                <Label htmlFor="addr-default" className="text-xs cursor-pointer">
                  Set as default
                </Label>
              </div>
              <div className="flex gap-2">
                <Button
                  type="submit"
                  size="sm"
                  disabled={createAddress.isPending}
                >
                  {createAddress.isPending && (
                    <Loader2 className="mr-1 h-3 w-3 animate-spin" />
                  )}
                  Save Address
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setShowAddForm(false)}
                >
                  Cancel
                </Button>
              </div>
            </form>
          )}

          {/* Address list */}
          {addressesLoading ? (
            <div className="flex items-center justify-center py-8">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : addresses && addresses.length > 0 ? (
            <div className="space-y-3">
              {addresses.map((addr) => (
                <div
                  key={addr.id}
                  className="flex items-start justify-between p-3 border rounded-lg gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm">{addr.label}</span>
                      {addr.isDefault && (
                        <Badge variant="secondary" className="text-xs">
                          Default
                        </Badge>
                      )}
                    </div>
                    <p className="text-sm text-muted-foreground">{addr.name}</p>
                    <p className="text-sm text-muted-foreground">
                      {addr.address}, {addr.city}, {addr.state} {addr.zip}
                    </p>
                    {addr.phone && (
                      <p className="text-xs text-muted-foreground">
                        {addr.phone}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    {!addr.isDefault && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8"
                        disabled={setDefaultAddress.isPending}
                        onClick={() =>
                          setDefaultAddress.mutate({ id: addr.id })
                        }
                        title="Set as default"
                        aria-label={`Set ${addr.label} as default shipping address`}
                      >
                        <Star className="h-4 w-4" />
                      </Button>
                    )}
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      onClick={() =>
                        setDeleteAddressTarget({
                          id: addr.id,
                          label: addr.label,
                        })
                      }
                      title="Delete address"
                      aria-label={`Delete shipping address ${addr.label}`}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          ) : !showAddForm ? (
            <p className="text-sm text-muted-foreground text-center py-4">
              No saved addresses yet. Addresses are automatically saved when you
              complete a checkout.
            </p>
          ) : null}
        </CardContent>
      </Card>

      <AlertDialog
        open={deleteAddressTarget !== null}
        onOpenChange={(open) => {
          if (!open && !deleteAddress.isPending) setDeleteAddressTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete shipping address?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to remove &ldquo;
              {deleteAddressTarget?.label}&rdquo; from your saved shipping
              addresses?
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteAddress.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={deleteAddress.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              onClick={(e) => {
                e.preventDefault();
                if (deleteAddressTarget) {
                  deleteAddress.mutate({ id: deleteAddressTarget.id });
                }
              }}
            >
              {deleteAddress.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Delete Address
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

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

