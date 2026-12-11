"use client";

import { useState } from "react";
import { verificationDocumentHref } from "@/lib/verification-documents";
import { trpc } from "@/lib/trpc/client";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import {
  Loader2,
  FileText,
  CheckCircle,
  XCircle,
  Clock,
  Globe,
  Building2,
  Shield,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { formatDate, getErrorMessage } from "@/lib/utils";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";

interface VerificationUser {
  id: string;
  name: string;
  email: string;
  role: "buyer" | "seller" | "admin";
  businessName: string | null;
  businessWebsite: string | null;
  businessAddress: string | null;
  businessCity: string | null;
  businessState: string | null;
  businessZip: string | null;
  einTaxId: string | null;
  einLast4: string | null;
  verificationDocUrl: string | null;
  verificationRequestedAt: Date | string | null;
  verificationSubmissionId: string | null;
  verificationStatus: string;
  aiVerificationScore: number | null;
  aiVerificationNotes: string | null;
}

interface AIVerificationData {
  score: number;
  approved: boolean;
  reasoning: string;
  checks: Record<
    string,
    { pass: boolean; note: string } | { found: boolean; note: string }
  >;
}

/**
 * Allows only explicit http: or https: URLs to prevent javascript:/data: XSS
 * when rendering applicant-submitted links.
 */
function sanitizeHttpUrl(rawUrl: string | null | undefined): string | null {
  if (!rawUrl) return null;
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Allows internal verification-document proxy paths or strict http(s) legacy URLs.
 */
function sanitizeVerificationDocHref(
  rawDocUrl: string | null | undefined,
): string | null {
  if (!rawDocUrl) return null;
  const resolved = verificationDocumentHref(rawDocUrl);
  if (/^\/api\/verification-documents\/[0-9a-f-]{36}$/i.test(resolved)) {
    return resolved;
  }
  return sanitizeHttpUrl(resolved);
}

/**
 * Formats EIN without double-masking already-masked values, falling back to einLast4
 * after retention purges raw einTaxId.
 */
function formatMaskedEIN(
  einTaxId: string | null,
  einLast4: string | null,
): string {
  if (einTaxId) {
    if (/^\*\*-\*\*\*\d{4}$/.test(einTaxId.trim())) {
      return einTaxId.trim();
    }
    const digits = einTaxId.replace(/\D/g, "");
    if (digits.length >= 4) {
      return `**-***${digits.slice(-4)}`;
    }
  }
  if (einLast4) {
    const digits = einLast4.replace(/\D/g, "");
    if (digits.length === 4) {
      return `**-***${digits}`;
    }
  }
  return "N/A";
}

export default function AdminVerificationsPage() {
  const [page, setPage] = useState(1);
  const limit = 20;

  const verificationsQuery = trpc.admin.getPendingVerifications.useQuery({
    page,
    limit,
  });
  const updateVerification = trpc.admin.updateVerification.useMutation();
  const [confirmDialog, setConfirmDialog] = useState<{
    open: boolean;
    userId: string | null;
    submissionId: string | null;
    action: "approve" | "reject" | null;
  }>({ open: false, userId: null, submissionId: null, action: null });
  const [rejectionNotes, setRejectionNotes] = useState("");
  const [expandedAI, setExpandedAI] = useState<Record<string, boolean>>({});

  const handleVerificationAction = (
    userId: string,
    submissionId: string | null,
    action: "approve" | "reject",
  ) => {
    setConfirmDialog({ open: true, userId, submissionId, action });
    if (action === "approve") {
      setRejectionNotes("");
    }
  };

  const confirmAction = async () => {
    if (!confirmDialog.userId || !confirmDialog.action) return;

    if (confirmDialog.action === "reject" && !rejectionNotes.trim()) {
      toast.error("Please provide rejection notes");
      return;
    }

    try {
      await updateVerification.mutateAsync({
        userId: confirmDialog.userId,
        submissionId: confirmDialog.submissionId,
        status: confirmDialog.action === "approve" ? "verified" : "rejected",
        notes: confirmDialog.action === "reject" ? rejectionNotes : undefined,
      });
      toast.success(
        `Verification ${confirmDialog.action === "approve" ? "approved" : "rejected"}`,
      );
      void verificationsQuery.refetch();
      setConfirmDialog({
        open: false,
        userId: null,
        submissionId: null,
        action: null,
      });
      setRejectionNotes("");
    } catch (error: unknown) {
      toast.error(getErrorMessage(error, "Failed to update verification"));
    }
  };

  const parseAIVerification = (
    aiNotes: string | null,
  ): AIVerificationData | null => {
    if (!aiNotes) return null;
    try {
      return JSON.parse(aiNotes) as AIVerificationData;
    } catch {
      return null;
    }
  };

  const getAIScoreBadgeColor = (score: number | null) => {
    if (score === null) return "secondary";
    if (score >= 70) return "default";
    if (score >= 50) return "outline";
    return "destructive";
  };

  const toggleAIExpansion = (userId: string) => {
    setExpandedAI((prev) => ({ ...prev, [userId]: !prev[userId] }));
  };

  const data = verificationsQuery.data;
  const verifications = (data?.items ?? []) as VerificationUser[];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold">Verification Queue</h1>
          <p className="text-muted-foreground mt-1">
            Review business verification requests flagged for manual review
          </p>
        </div>
        {data && (
          <Badge variant="outline" className="text-sm">
            {data.total} pending
          </Badge>
        )}
      </div>

      {verificationsQuery.isLoading ? (
        <StatePanelLoading label="Loading verification queue" rows={4} />
      ) : verificationsQuery.isError ? (
        <QueryErrorState
          title="Verification queue unavailable"
          description="We could not load pending verification requests. Retry so pending applicants are not missed."
          onRetry={() => void verificationsQuery.refetch()}
          isRetrying={verificationsQuery.isFetching}
        />
      ) : verifications.length > 0 ? (
        <div className="space-y-4">
          {verifications.map((user) => {
            const aiData = parseAIVerification(user.aiVerificationNotes);
            const isAIExpanded = expandedAI[user.id] || false;
            const safeWebsiteHref = sanitizeHttpUrl(user.businessWebsite);
            const safeDocHref = sanitizeVerificationDocHref(
              user.verificationDocUrl,
            );

            return (
              <Card key={user.id}>
                <CardHeader>
                  <div className="flex items-start justify-between">
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <CardTitle className="text-lg">
                          {user.businessName || user.name}
                        </CardTitle>
                        <Badge variant="secondary">{user.role}</Badge>
                      </div>
                      <p className="text-sm text-muted-foreground mt-1">
                        {user.name} ({user.email})
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Badge
                        variant="outline"
                        className="flex items-center gap-1"
                      >
                        <Clock className="h-3 w-3" />
                        Pending
                      </Badge>
                      {user.aiVerificationScore !== null && (
                        <Badge
                          variant={getAIScoreBadgeColor(
                            user.aiVerificationScore,
                          )}
                          className="flex items-center gap-1"
                        >
                          <Shield className="h-3 w-3" />
                          AI Score: {user.aiVerificationScore}
                        </Badge>
                      )}
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  {/* Business Details Section */}
                  <div>
                    <h4 className="text-sm font-medium mb-3 flex items-center gap-2">
                      <Building2 className="h-4 w-4" />
                      Business Details
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">EIN:</span>
                        <p className="font-medium">
                          {formatMaskedEIN(user.einTaxId, user.einLast4)}
                        </p>
                      </div>
                      {user.businessWebsite && (
                        <div>
                          <span className="text-muted-foreground">Website:</span>
                          {safeWebsiteHref ? (
                            <a
                              href={safeWebsiteHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="flex items-center gap-1 text-primary hover:underline font-medium break-all"
                            >
                              <Globe className="h-3 w-3 shrink-0" />
                              {safeWebsiteHref.replace(/^https?:\/\//, "")}
                              <ExternalLink className="h-3 w-3 shrink-0" />
                            </a>
                          ) : (
                            <p className="flex items-center gap-1 text-xs text-amber-700">
                              <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                              Unsafe or invalid URL blocked:{" "}
                              <span className="font-mono break-all">
                                {user.businessWebsite}
                              </span>
                            </p>
                          )}
                        </div>
                      )}
                      {user.businessAddress && (
                        <div className="sm:col-span-2">
                          <span className="text-muted-foreground">Address:</span>
                          <p className="font-medium">
                            {user.businessAddress}
                            {user.businessCity && `, ${user.businessCity}`}
                            {user.businessState && `, ${user.businessState}`}
                            {user.businessZip && ` ${user.businessZip}`}
                          </p>
                        </div>
                      )}
                      {user.verificationRequestedAt && (
                        <div className="sm:col-span-2">
                          <span className="text-muted-foreground">
                            Submission Date:
                          </span>
                          <p className="font-medium">
                            {formatDate(user.verificationRequestedAt)}
                          </p>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* License Document Section */}
                  {user.verificationDocUrl && (
                    <div>
                      <h4 className="text-sm font-medium mb-2 flex items-center gap-2">
                        <FileText className="h-4 w-4" />
                        License Document
                      </h4>
                      {safeDocHref ? (
                        <a
                          href={safeDocHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-sm text-primary hover:underline"
                        >
                          <FileText className="h-3 w-3" />
                          View Document
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <p className="flex items-center gap-1.5 text-xs text-destructive">
                          <AlertTriangle className="h-3.5 w-3.5" />
                          Document link blocked due to unsupported URL scheme.
                        </p>
                      )}
                    </div>
                  )}

                  {/* AI Analysis Section */}
                  {aiData && (
                    <div>
                      <button
                        type="button"
                        onClick={() => toggleAIExpansion(user.id)}
                        className="flex items-center justify-between w-full text-sm font-medium mb-2 hover:text-primary"
                        aria-expanded={isAIExpanded}
                      >
                        <span className="flex items-center gap-2">
                          <Shield className="h-4 w-4" />
                          AI Analysis
                        </span>
                        {isAIExpanded ? (
                          <ChevronUp className="h-4 w-4" />
                        ) : (
                          <ChevronDown className="h-4 w-4" />
                        )}
                      </button>
                      {isAIExpanded && (
                        <div className="space-y-2 pl-6">
                          <p className="text-sm text-muted-foreground">
                            <strong>Advisory recommendation:</strong>{" "}
                            {aiData.approved
                              ? "Consider approval after reviewing the evidence"
                              : "Manual review required"}
                          </p>
                          <p className="text-sm text-muted-foreground">
                            {aiData.reasoning}
                          </p>
                          <div className="space-y-2">
                            {Object.entries(aiData.checks).map(
                              ([checkName, check]) => {
                                const passed =
                                  "pass" in check ? check.pass : !check.found;
                                return (
                                  <div
                                    key={checkName}
                                    className="flex items-start gap-2 text-sm"
                                  >
                                    {passed ? (
                                      <CheckCircle className="h-4 w-4 text-green-600 mt-0.5 flex-shrink-0" />
                                    ) : (
                                      <XCircle className="h-4 w-4 text-red-600 mt-0.5 flex-shrink-0" />
                                    )}
                                    <div>
                                      <span className="font-medium">
                                        {checkName.replace(/([A-Z])/g, " $1")}
                                      </span>
                                      <p className="text-muted-foreground">
                                        {check.note}
                                      </p>
                                    </div>
                                  </div>
                                );
                              },
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  )}

                  {/* Action Buttons */}
                  <div className="flex gap-2 pt-2">
                    <Button
                      onClick={() =>
                        handleVerificationAction(
                          user.id,
                          user.verificationSubmissionId,
                          "approve",
                        )
                      }
                      className="flex-1 bg-green-600 hover:bg-green-700"
                    >
                      <CheckCircle className="mr-2 h-4 w-4" />
                      Approve
                    </Button>
                    <Button
                      variant="destructive"
                      onClick={() =>
                        handleVerificationAction(
                          user.id,
                          user.verificationSubmissionId,
                          "reject",
                        )
                      }
                      className="flex-1"
                    >
                      <XCircle className="mr-2 h-4 w-4" />
                      Reject
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}

          {data && data.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <p className="text-sm text-muted-foreground">
                Showing {(data.page - 1) * data.limit + 1}–
                {Math.min(data.page * data.limit, data.total)} of {data.total}{" "}
                pending requests
              </p>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  Previous
                </Button>
                <span className="text-sm text-muted-foreground">
                  Page {page} of {data.totalPages}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={page >= data.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(data.totalPages, p + 1))
                  }
                >
                  Next
                </Button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <CheckCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
            <h3 className="text-lg font-semibold">All caught up</h3>
            <p className="text-muted-foreground mt-1">
              No pending verification requests
            </p>
          </CardContent>
        </Card>
      )}

      <Dialog
        open={confirmDialog.open}
        onOpenChange={(open) => {
          if (!open) {
            setConfirmDialog({
              open: false,
              userId: null,
              submissionId: null,
              action: null,
            });
            setRejectionNotes("");
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {confirmDialog.action === "approve"
                ? "Approve Verification"
                : "Reject Verification"}
            </DialogTitle>
            <DialogDescription>
              {confirmDialog.action === "approve"
                ? "This will mark the user as verified and allow them full access to PlankMarket."
                : "This will reject the verification request. The user will be notified with your notes."}
            </DialogDescription>
          </DialogHeader>
          {confirmDialog.action === "reject" && (
            <div className="py-4">
              <label
                htmlFor="rejection-notes"
                className="text-sm font-medium mb-2 block"
              >
                Rejection Notes (Required)
              </label>
              <Textarea
                id="rejection-notes"
                value={rejectionNotes}
                onChange={(e) => setRejectionNotes(e.target.value)}
                placeholder="Explain why the verification is being rejected..."
                rows={4}
                aria-required="true"
                aria-invalid={!rejectionNotes.trim()}
              />
            </div>
          )}
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setConfirmDialog({
                  open: false,
                  userId: null,
                  submissionId: null,
                  action: null,
                });
                setRejectionNotes("");
              }}
            >
              Cancel
            </Button>
            <Button
              variant={
                confirmDialog.action === "approve" ? "default" : "destructive"
              }
              onClick={confirmAction}
              disabled={
                updateVerification.isPending ||
                (confirmDialog.action === "reject" && !rejectionNotes.trim())
              }
            >
              {updateVerification.isPending ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Processing...
                </>
              ) : confirmDialog.action === "approve" ? (
                "Approve"
              ) : (
                "Reject"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
