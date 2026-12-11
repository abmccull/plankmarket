"use client";

import { use, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { getAnonymousDisplayName } from "@/lib/identity/display-name";
import { formatCurrency } from "@/lib/utils";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { QueryErrorState } from "@/components/ui/state-panel";
import { toast } from "sonner";
import {
  ArrowLeft,
  Loader2,
  MessageSquare,
  CheckCircle,
  XCircle,
  ExternalLink,
  MapPin,
  Clock,
  ImageIcon,
  Pencil,
  XOctagon,
  Trash2,
} from "lucide-react";
import Image from "next/image";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const URGENCY_LABEL: Record<string, string> = {
  asap: "ASAP",
  "2_weeks": "2 Weeks",
  "4_weeks": "4 Weeks",
  flexible: "Flexible",
};

function formatDate(date: Date | string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
  });
}

function formatResponseDate(date: Date | string) {
  return new Date(date).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

// ─── Detail Row helper ────────────────────────────────────────────────────────

function DetailRow({
  label,
  value,
}: {
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="text-sm text-muted-foreground shrink-0">{label}</span>
      <span className="text-sm font-medium text-right">{value}</span>
    </div>
  );
}

// ─── Response Card ────────────────────────────────────────────────────────────

type ResponseItem = {
  id: string;
  message: string;
  status: "sent" | "viewed" | "accepted" | "declined";
  sellerId: string;
  listingId: string | null;
  requestId: string;
  createdAt?: Date | string;
};

function ResponseCard({
  response,
  onRequestAccept,
  onDecline,
  actingId,
}: {
  response: ResponseItem;
  onRequestAccept: (response: ResponseItem) => void;
  onDecline: (id: string) => void;
  actingId: string | null;
}) {
  const isPending =
    response.status === "sent" || response.status === "viewed";
  const isThisActing = actingId === response.id;
  const sellerLabel = getAnonymousDisplayName({
    id: response.sellerId,
    role: "seller",
  });

  return (
    <Card>
      <CardContent className="p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <span className="font-medium text-sm">{sellerLabel}</span>
            {response.createdAt && (
              <p className="text-xs text-muted-foreground">
                Responded {formatResponseDate(response.createdAt)}
              </p>
            )}
          </div>
          <Badge
            variant={
              response.status === "accepted"
                ? "success"
                : response.status === "declined"
                  ? "destructive"
                  : "secondary"
            }
            className="capitalize"
          >
            {response.status}
          </Badge>
        </div>

        <p className="text-sm text-foreground whitespace-pre-line">
          {response.message}
        </p>

        {response.listingId && (
          <div>
            <Separator className="mb-3" />
            <Link
              href={`/listings/${response.listingId}`}
              className="flex items-center gap-2 text-sm text-primary hover:underline"
            >
              <ExternalLink
                className="h-3.5 w-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>View attached listing</span>
            </Link>
          </div>
        )}

        {isPending && (
          <div className="flex items-center gap-2 pt-1">
            <Button
              type="button"
              size="sm"
              onClick={() => onRequestAccept(response)}
              disabled={!!actingId}
              aria-label={`Accept response from ${sellerLabel}`}
            >
              {isThisActing ? (
                <Loader2
                  className="mr-2 h-3.5 w-3.5 animate-spin"
                  aria-hidden="true"
                />
              ) : (
                <CheckCircle
                  className="mr-2 h-3.5 w-3.5"
                  aria-hidden="true"
                />
              )}
              Accept
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => onDecline(response.id)}
              disabled={!!actingId}
              aria-label={`Decline response from ${sellerLabel}`}
            >
              <XCircle className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
              Decline
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function BuyerRequestDetailPage({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = use(params);
  const router = useRouter();
  const [actingResponseId, setActingResponseId] = useState<string | null>(null);
  const [acceptTarget, setAcceptTarget] = useState<ResponseItem | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editNotes, setEditNotes] = useState("");
  const [editUrgency, setEditUrgency] = useState("flexible");

  const utils = trpc.useUtils();
  const {
    data: req,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = trpc.buyerRequest.getRequest.useQuery(
    { requestId },
    { enabled: !!requestId }
  );

  const acceptMutation = trpc.buyerRequest.acceptResponse.useMutation();
  const declineMutation = trpc.buyerRequest.declineResponse.useMutation();

  const closeMutation = trpc.buyerRequest.close.useMutation({
    onSuccess: () => {
      toast.success("Request closed");
      void utils.buyerRequest.getRequest.invalidate({ requestId });
      void utils.buyerRequest.getMyRequests.invalidate();
    },
    onError: () => toast.error("Failed to close request"),
  });

  const deleteMutation = trpc.buyerRequest.delete.useMutation({
    onSuccess: () => {
      toast.success("Request deleted");
      void utils.buyerRequest.getMyRequests.invalidate();
      router.push("/buyer/requests");
    },
    onError: () => toast.error("Failed to delete request"),
  });

  const updateMutation = trpc.buyerRequest.update.useMutation({
    onSuccess: () => {
      toast.success("Request updated");
      setEditOpen(false);
      void utils.buyerRequest.getRequest.invalidate({ requestId });
      void utils.buyerRequest.getMyRequests.invalidate();
    },
    onError: () => toast.error("Failed to update request"),
  });

  const handleConfirmAccept = async () => {
    if (!acceptTarget) return;
    setActingResponseId(acceptTarget.id);
    try {
      const result = await acceptMutation.mutateAsync({
        responseId: acceptTarget.id,
      });
      setAcceptTarget(null);
      await Promise.all([
        utils.buyerRequest.getRequest.invalidate({ requestId }),
        utils.buyerRequest.getMyRequests.invalidate(),
        utils.message.getMyConversations.invalidate(),
      ]);
      toast.success("Response accepted. Other responses were closed.", {
        action: result.conversationId
          ? {
              label: "Message seller",
              onClick: () => router.push(`/messages/${result.conversationId}`),
            }
          : undefined,
      });
    } catch {
      toast.error("Failed to accept response.");
    } finally {
      setActingResponseId(null);
    }
  };

  const handleDecline = async (responseId: string) => {
    setActingResponseId(responseId);
    try {
      await declineMutation.mutateAsync({ responseId });
      toast.success("Response declined.");
      await Promise.all([
        utils.buyerRequest.getRequest.invalidate({ requestId }),
        utils.buyerRequest.getMyRequests.invalidate(),
      ]);
    } catch {
      toast.error("Failed to decline response.");
    } finally {
      setActingResponseId(null);
    }
  };

  const openEditDialog = () => {
    if (!req) return;
    setEditNotes(req.notes ?? "");
    setEditUrgency(req.urgency ?? "flexible");
    setEditOpen(true);
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center py-16">
        <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-2xl mx-auto space-y-6">
        <Button variant="ghost" size="sm" asChild className="-ml-2">
          <Link href="/buyer/requests">
            <ArrowLeft className="mr-1.5 h-4 w-4" />
            Back to My Requests
          </Link>
        </Button>
        <QueryErrorState
          title="We couldn't load this request"
          description="Check your connection and try loading the request details again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
          secondaryAction={{
            label: "Back to My Requests",
            href: "/buyer/requests",
          }}
        />
      </div>
    );
  }

  if (!req) {
    return (
      <div className="text-center py-16 space-y-4">
        <p className="text-muted-foreground">Request not found.</p>
        <Button variant="outline" asChild>
          <Link href="/buyer/requests">Back to Requests</Link>
        </Button>
      </div>
    );
  }

  const responses: ResponseItem[] = (req.responses ?? []) as ResponseItem[];
  const isEditable = req.status === "open" || req.status === "matched";

  // Access specs from the nested specs object
  const specs = req.specs as
    | {
        thicknessMinMm?: number;
        wearLayerMinMil?: number;
        waterproofRequired?: boolean;
        species?: string[];
        installTypes?: string[];
        finishTypes?: string[];
        certifications?: string[];
      }
    | null
    | undefined;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" asChild aria-label="Back to requests">
          <Link href="/buyer/requests">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
        <div className="flex-1 min-w-0">
          <h1 className="text-2xl font-bold truncate">
            {req.title || "Untitled Request"}
          </h1>
          <p className="text-muted-foreground text-sm mt-0.5">
            Posted {formatDate(req.createdAt)}
          </p>
        </div>
        <Badge
          variant={req.status === "open" ? "default" : "secondary"}
          className="capitalize shrink-0"
        >
          {req.status}
        </Badge>
      </div>

      {/* Action buttons */}
      {isEditable && (
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={openEditDialog}
          >
            <Pencil className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
            Edit
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="outline" size="sm">
                <XOctagon className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                Close Request
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Close this request?</AlertDialogTitle>
                <AlertDialogDescription>
                  Sellers will no longer be able to respond. You can still view
                  responses you&apos;ve already received.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => closeMutation.mutate({ requestId })}
                  disabled={closeMutation.isPending}
                >
                  {closeMutation.isPending && (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  )}
                  Close Request
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" size="sm">
                <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this request?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete the request and all seller
                  responses. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => deleteMutation.mutate({ requestId })}
                  disabled={deleteMutation.isPending}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleteMutation.isPending && (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  )}
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {/* Delete for closed/expired requests too */}
      {!isEditable && (
        <div className="flex items-center gap-2">
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button type="button" variant="destructive" size="sm">
                <Trash2 className="mr-2 h-3.5 w-3.5" aria-hidden="true" />
                Delete
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Delete this request?</AlertDialogTitle>
                <AlertDialogDescription>
                  This will permanently delete the request and all seller
                  responses. This action cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancel</AlertDialogCancel>
                <AlertDialogAction
                  onClick={() => deleteMutation.mutate({ requestId })}
                  disabled={deleteMutation.isPending}
                  className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                >
                  {deleteMutation.isPending && (
                    <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
                  )}
                  Delete
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      )}

      {/* Edit Dialog */}
      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit Request</DialogTitle>
            <DialogDescription>
              Update the urgency or notes on your request.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="edit-urgency">Urgency</Label>
              <Select value={editUrgency} onValueChange={setEditUrgency}>
                <SelectTrigger id="edit-urgency">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="asap">ASAP</SelectItem>
                  <SelectItem value="2_weeks">2 Weeks</SelectItem>
                  <SelectItem value="4_weeks">4 Weeks</SelectItem>
                  <SelectItem value="flexible">Flexible</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="edit-notes">Notes</Label>
              <Textarea
                id="edit-notes"
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                placeholder="Additional notes for sellers (leave blank to clear)..."
                rows={4}
                maxLength={1000}
              />
              <p className="text-xs text-muted-foreground text-right">
                {editNotes.length}/1000
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setEditOpen(false)}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() =>
                updateMutation.mutate({
                  id: requestId,
                  urgency: editUrgency as
                    | "asap"
                    | "2_weeks"
                    | "4_weeks"
                    | "flexible",
                  notes: editNotes.trim(),
                })
              }
              disabled={updateMutation.isPending}
            >
              {updateMutation.isPending && (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              )}
              Save Changes
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Accept Response Confirmation Dialog */}
      <AlertDialog
        open={acceptTarget !== null}
        onOpenChange={(open) => {
          if (!open && !acceptMutation.isPending) setAcceptTarget(null);
        }}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Accept this seller response?</AlertDialogTitle>
            <AlertDialogDescription>
              Accepting this response will mark your request as matched, decline
              all other pending responses, and open a direct conversation with
              the seller so you can finalize the deal.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acceptMutation.isPending}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={acceptMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                void handleConfirmAccept();
              }}
            >
              {acceptMutation.isPending && (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              )}
              Accept Response
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Request Details */}
      <Card>
        <CardHeader>
          <CardTitle>Request Details</CardTitle>
        </CardHeader>
        <CardContent className="space-y-1 divide-y">
          {req.materialTypes && req.materialTypes.length > 0 && (
            <div className="py-1.5">
              <span className="text-sm text-muted-foreground block mb-1">
                Material Types
              </span>
              <div className="flex flex-wrap gap-1">
                {req.materialTypes.map((m) => (
                  <Badge key={m} variant="outline" className="text-xs capitalize">
                    {m.replace(/_/g, " ")}
                  </Badge>
                ))}
              </div>
            </div>
          )}

          <DetailRow
            label="Square Footage"
            value={
              req.minTotalSqFt || req.maxTotalSqFt
                ? `${req.minTotalSqFt?.toLocaleString() ?? "0"}${
                    req.maxTotalSqFt
                      ? `–${req.maxTotalSqFt.toLocaleString()}`
                      : "+"
                  } sq ft`
                : "—"
            }
          />

          <DetailRow
            label="Budget (per sq ft)"
            value={
              req.priceMinPerSqFt || req.priceMaxPerSqFt
                ? `${req.priceMinPerSqFt ? formatCurrency(req.priceMinPerSqFt) : "$0.00"} – ${
                    req.priceMaxPerSqFt
                      ? formatCurrency(req.priceMaxPerSqFt)
                      : "any"
                  }`
                : "—"
            }
          />

          {req.destinationZip && (
            <DetailRow
              label="Destination ZIP"
              value={
                <span className="flex items-center gap-1">
                  <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                  {req.destinationZip}
                </span>
              }
            />
          )}

          <DetailRow
            label="Urgency"
            value={
              <span className="flex items-center gap-1">
                <Clock className="h-3.5 w-3.5" aria-hidden="true" />
                {URGENCY_LABEL[req.urgency ?? "flexible"] ?? req.urgency}
              </span>
            }
          />

          {req.pickupOk && (
            <DetailRow
              label="Pickup"
              value={
                req.pickupRadiusMiles
                  ? `Within ${req.pickupRadiusMiles} miles`
                  : "Yes"
              }
            />
          )}

          <DetailRow
            label="Shipping"
            value={req.shippingOk ? "Accepted" : "Not accepted"}
          />

          {specs?.waterproofRequired && (
            <DetailRow label="Waterproof" value="Required" />
          )}

          {specs?.thicknessMinMm != null && (
            <DetailRow
              label="Min Thickness"
              value={`${specs.thicknessMinMm}mm`}
            />
          )}

          {specs?.wearLayerMinMil != null && (
            <DetailRow
              label="Min Wear Layer"
              value={`${specs.wearLayerMinMil} mil`}
            />
          )}

          {specs?.installTypes && specs.installTypes.length > 0 && (
            <DetailRow
              label="Install Types"
              value={specs.installTypes
                .map((v) => v.replace(/_/g, " "))
                .join(", ")}
            />
          )}

          {specs?.finishTypes && specs.finishTypes.length > 0 && (
            <DetailRow
              label="Finish Types"
              value={specs.finishTypes
                .map((v) => v.replace(/_/g, " "))
                .join(", ")}
            />
          )}

          {specs?.species && specs.species.length > 0 && (
            <DetailRow label="Species" value={specs.species.join(", ")} />
          )}

          {specs?.certifications && specs.certifications.length > 0 && (
            <DetailRow
              label="Certifications"
              value={specs.certifications.join(", ")}
            />
          )}
        </CardContent>
      </Card>

      {/* Notes */}
      {req.notes && (
        <Card>
          <CardHeader>
            <CardTitle>Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm whitespace-pre-line">{req.notes}</p>
          </CardContent>
        </Card>
      )}

      {/* Reference Photos */}
      {req.media && req.media.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ImageIcon className="h-5 w-5" aria-hidden="true" />
              Reference Photos
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {req.media.map(
                (img: { id: string; url: string; fileName?: string | null }) => (
                  <div
                    key={img.id}
                    className="relative aspect-square rounded-lg overflow-hidden border bg-muted"
                  >
                    <Image
                      src={img.url}
                      alt={img.fileName || "Reference photo"}
                      fill
                      sizes="(max-width: 640px) 50vw, 33vw"
                      className="object-cover"
                      loading="lazy"
                    />
                  </div>
                ),
              )}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Responses */}
      <section aria-labelledby="responses-heading">
        <div className="flex items-center gap-2 mb-3">
          <MessageSquare
            className="h-5 w-5 text-muted-foreground"
            aria-hidden="true"
          />
          <h2 id="responses-heading" className="text-xl font-semibold">
            Responses ({responses.length})
          </h2>
        </div>

        {responses.length === 0 ? (
          <Card>
            <CardContent className="py-8 text-center">
              <CardDescription>
                No responses yet. Sellers will be notified of your request.
              </CardDescription>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {responses.map((response) => (
              <ResponseCard
                key={response.id}
                response={response}
                onRequestAccept={setAcceptTarget}
                onDecline={handleDecline}
                actingId={actingResponseId}
              />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}

