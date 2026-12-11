"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  QueryErrorState,
  StatePanelLoading,
} from "@/components/ui/state-panel";
import { toast } from "sonner";
import { Loader2, Warehouse } from "lucide-react";

const empty = {
  label: "",
  address: "",
  city: "",
  state: "",
  zip: "",
  contactName: "",
  phone: "",
  pickupStart: "08:00",
  pickupEnd: "17:00",
  hasLoadingDock: false,
  hasForklift: false,
  active: true,
  isDefault: false,
};

type Form = typeof empty;

export default function WarehousesPage() {
  const utils = trpc.useUtils();
  const query = trpc.warehouse.list.useQuery();
  const [editing, setEditing] = useState<string | undefined>();
  const [form, setForm] = useState<Form>({ ...empty });
  const [formError, setFormError] = useState<string | null>(null);

  const invalidateRelated = async () => {
    await Promise.all([
      utils.warehouse.list.invalidate(),
      utils.listing.getMyListings.invalidate(),
      utils.listing.getById.invalidate(),
      utils.listing.getForEdit.invalidate(),
    ]);
  };

  const save = trpc.warehouse.save.useMutation({
    onSuccess: async () => {
      setEditing(undefined);
      setForm({ ...empty });
      setFormError(null);
      await invalidateRelated();
      toast.success("Warehouse saved");
    },
    onError: (e) => toast.error(e.message),
  });

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const normalizedState = form.state.trim().toUpperCase();
    const normalizedZip = form.zip.trim();

    if (!/^[A-Z]{2}$/.test(normalizedState)) {
      const msg = "Enter a valid 2-letter US state code (e.g., GA).";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (!/^\d{5}$/.test(normalizedZip)) {
      const msg = "Enter a valid 5-digit ZIP code.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    if (form.pickupEnd <= form.pickupStart) {
      const msg = "Pickup closing time must be after opening time.";
      setFormError(msg);
      toast.error(msg);
      return;
    }

    setFormError(null);
    save.mutate({
      id: editing,
      data: {
        ...form,
        label: form.label.trim(),
        address: form.address.trim(),
        city: form.city.trim(),
        state: normalizedState,
        zip: normalizedZip,
        contactName: form.contactName.trim(),
        phone: form.phone.trim(),
      },
    });
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <header>
        <div className="flex items-center gap-2">
          <Warehouse className="h-7 w-7 text-primary" />
          <h1 className="text-3xl font-bold">Pickup warehouses</h1>
        </div>
        <p className="mt-1 text-muted-foreground">
          Manage your freight pickup locations and choose one for each listing.
        </p>
      </header>

      {query.isLoading ? (
        <StatePanelLoading label="Loading warehouses" rows={3} />
      ) : query.isError ? (
        <QueryErrorState
          title="We couldn't load your warehouses"
          description="Check your connection and try loading your pickup locations again."
          onRetry={() => void query.refetch()}
          isRetrying={query.isFetching}
        />
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Saved warehouses</CardTitle>
                <CardDescription>
                  Select an existing location to update hours, equipment, or
                  default pickup status.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-4">
                {query.data?.warehouses.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    Add your first warehouse, then assign your inventory below.
                  </p>
                ) : (
                  query.data?.warehouses.map((w) => (
                    <article
                      className="rounded-lg border p-4 space-y-2"
                      key={w.id}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h2 className="font-semibold">{w.label}</h2>
                            {w.isDefault && (
                              <Badge variant="default">Default</Badge>
                            )}
                            {!w.active && (
                              <Badge variant="secondary">Inactive</Badge>
                            )}
                          </div>
                          <p className="text-sm">{w.address}</p>
                          <p className="text-sm">
                            {w.city}, {w.state} {w.zip}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Pickup {w.pickupStart}–{w.pickupEnd} local time ·{" "}
                            {w.hasLoadingDock ? "Loading dock" : "No dock"} ·{" "}
                            {w.hasForklift ? "Forklift" : "No forklift"}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            {w.contactName} · {w.phone}
                          </p>
                          <p className="text-xs text-muted-foreground">
                            Map coordinates are estimated from ZIP code, not the
                            street address.
                          </p>
                        </div>
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setEditing(w.id);
                            setFormError(null);
                            setForm({
                              label: w.label,
                              address: w.address,
                              city: w.city,
                              state: w.state,
                              zip: w.zip,
                              contactName: w.contactName,
                              phone: w.phone,
                              pickupStart: w.pickupStart,
                              pickupEnd: w.pickupEnd,
                              hasLoadingDock: w.hasLoadingDock,
                              hasForklift: w.hasForklift,
                              active: w.active,
                              isDefault: w.isDefault,
                            });
                          }}
                        >
                          Edit
                        </Button>
                      </div>
                    </article>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>
                  {editing ? "Edit warehouse" : "Add warehouse"}
                </CardTitle>
                <CardDescription>
                  Pickup hours and dock availability are used when calculating
                  LTL freight quotes.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <form className="space-y-4" onSubmit={handleSubmit}>
                  {(
                    [
                      ["label", "Warehouse name"],
                      ["address", "Street address"],
                      ["city", "City"],
                      ["state", "State (two letters)"],
                      ["zip", "ZIP code"],
                      ["contactName", "Pickup contact"],
                      ["phone", "Pickup phone"],
                    ] as const
                  ).map(([key, label]) => (
                    <div key={key} className="space-y-1.5">
                      <Label htmlFor={`warehouse-${key}`}>{label}</Label>
                      <Input
                        id={`warehouse-${key}`}
                        required
                        value={form[key]}
                        maxLength={
                          key === "state" ? 2 : key === "zip" ? 5 : undefined
                        }
                        onChange={(e) => {
                          const nextVal =
                            key === "state"
                              ? e.target.value.toUpperCase()
                              : e.target.value;
                          setForm({ ...form, [key]: nextVal });
                        }}
                      />
                    </div>
                  ))}
                  <div className="grid grid-cols-2 gap-3">
                    {(["pickupStart", "pickupEnd"] as const).map((key) => (
                      <div key={key} className="space-y-1.5">
                        <Label htmlFor={key}>
                          {key === "pickupStart"
                            ? "Pickup opens"
                            : "Pickup closes"}{" "}
                          (local time)
                        </Label>
                        <Input
                          id={key}
                          type="time"
                          required
                          value={form[key]}
                          onChange={(e) =>
                            setForm({ ...form, [key]: e.target.value })
                          }
                        />
                      </div>
                    ))}
                  </div>

                  {formError && (
                    <p
                      role="alert"
                      className="text-sm font-medium text-destructive"
                    >
                      {formError}
                    </p>
                  )}

                  <div className="space-y-1">
                    {(
                      [
                        ["hasLoadingDock", "Loading dock available"],
                        ["hasForklift", "Forklift available for loading"],
                      ] as const
                    ).map(([key, label]) => (
                      <label
                        key={key}
                        className="flex min-h-10 items-center gap-2 text-sm cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={form[key]}
                          onChange={(e) =>
                            setForm({ ...form, [key]: e.target.checked })
                          }
                        />
                        {label}
                      </label>
                    ))}
                    <p className="text-xs text-muted-foreground">
                      If neither loading option is available, freight quotes
                      include a pickup liftgate. Hours apply Monday through
                      Friday, excluding freight holidays.
                    </p>
                  </div>

                  <div className="space-y-1">
                    <label className="flex min-h-10 items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.active}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            active: e.target.checked,
                            isDefault: e.target.checked
                              ? form.isDefault
                              : false,
                          })
                        }
                      />
                      Active for new orders
                    </label>
                    <label className="flex min-h-10 items-center gap-2 text-sm cursor-pointer">
                      <input
                        type="checkbox"
                        checked={form.isDefault}
                        disabled={!form.active}
                        onChange={(e) =>
                          setForm({ ...form, isDefault: e.target.checked })
                        }
                      />
                      Default warehouse
                    </label>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Changing pickup details requires any reserved orders to be
                    completed or cancelled. Existing shipment records keep their
                    original address.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <Button type="submit" disabled={save.isPending}>
                      {save.isPending && (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      )}
                      {save.isPending ? "Saving…" : "Save warehouse"}
                    </Button>
                    {editing && (
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditing(undefined);
                          setForm({ ...empty });
                          setFormError(null);
                        }}
                      >
                        Cancel edit
                      </Button>
                    )}
                  </div>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Assign listing pickup locations</CardTitle>
              <CardDescription>
                Link each listing to a pickup warehouse so freight quotes use
                accurate origin details.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-1">
              {query.data?.listings.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  Your listings will appear here.
                </p>
              ) : (
                query.data?.listings.map((l) => (
                  <ListingWarehouse
                    key={`${l.id}:${l.warehouseId}`}
                    listing={l}
                    warehouses={query.data!.warehouses}
                    onSaved={invalidateRelated}
                  />
                ))
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}

function ListingWarehouse({
  listing,
  warehouses,
  onSaved,
}: {
  listing: { id: string; title: string; warehouseId: string | null };
  warehouses: {
    id: string;
    label: string;
    active: boolean;
    isDefault: boolean;
  }[];
  onSaved: () => Promise<void>;
}) {
  const [selected, setSelected] = useState(
    listing.warehouseId ??
      warehouses.find((w) => w.active && w.isDefault)?.id ??
      "",
  );
  const assign = trpc.warehouse.assignListing.useMutation({
    onSuccess: async () => {
      await onSaved();
      toast.success("Pickup location assigned");
    },
    onError: (e) => toast.error(e.message),
  });

  return (
    <form
      className="flex flex-col gap-2 border-b py-3 last:border-b-0 sm:flex-row sm:items-center"
      onSubmit={(e) => {
        e.preventDefault();
        if (selected) {
          assign.mutate({ listingId: listing.id, warehouseId: selected });
        }
      }}
    >
      <Label htmlFor={`pickup-${listing.id}`} className="flex-1">
        {listing.title}
      </Label>
      <select
        id={`pickup-${listing.id}`}
        className="min-h-10 w-full rounded-md border border-input bg-background px-3 text-sm sm:w-auto sm:min-w-60"
        value={selected}
        onChange={(e) => setSelected(e.target.value)}
      >
        <option value="">Choose pickup warehouse</option>
        {warehouses
          .filter((w) => w.active || w.id === listing.warehouseId)
          .map((w) => (
            <option key={w.id} value={w.id} disabled={!w.active}>
              {w.label}
              {w.active ? "" : " (inactive)"}
            </option>
          ))}
      </select>
      <Button
        type="submit"
        size="sm"
        disabled={
          !selected || selected === listing.warehouseId || assign.isPending
        }
      >
        {assign.isPending && (
          <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
        )}
        Assign
      </Button>
    </form>
  );
}

