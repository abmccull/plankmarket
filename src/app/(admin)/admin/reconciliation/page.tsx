"use client";

import Link from "next/link";
import { useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import {
  AlertOctagon,
  CircleDot,
  ClipboardCheck,
  Loader2,
  UserCheck,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import { Textarea } from "@/components/ui/textarea";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { formatCurrency, formatDate, getErrorMessage } from "@/lib/utils";

type CaseStatus =
  | "open"
  | "in_progress"
  | "waiting_external"
  | "resolved"
  | "dismissed";
type CaseSeverity = "low" | "medium" | "high" | "critical";
type CaseType =
  | "payment_mismatch"
  | "payout_failure"
  | "refund_failure"
  | "shipment_ambiguity"
  | "provider_failure"
  | "webhook_failure"
  | "email_delivery"
  | "promotion_refund"
  | "dispute_resolution"
  | "data_integrity"
  | "other";
type CaseAssignment = "all" | "unassigned" | "mine";

interface CaseRow {
  id: string;
  caseKey: string;
  title: string;
  summary: string;
  status: CaseStatus;
  severity: CaseSeverity;
  type: CaseType;
  source: string;
  amountCents: number | null;
  firstDetectedAt: Date | string;
  updatedAt: Date | string;
  assignedTo: string | null;
  assignee: { id: string; name: string; email: string } | null;
  order: {
    id: string;
    orderNumber: string;
    status: string;
    paymentStatus: string | null;
    escrowStatus: string;
  } | null;
}

const STATUS_LABELS: Record<CaseStatus, string> = {
  open: "Open",
  in_progress: "In progress",
  waiting_external: "Waiting external",
  resolved: "Resolved",
  dismissed: "Dismissed",
};

const CASE_TYPES: CaseType[] = [
  "payment_mismatch",
  "payout_failure",
  "refund_failure",
  "shipment_ambiguity",
  "provider_failure",
  "webhook_failure",
  "email_delivery",
  "promotion_refund",
  "dispute_resolution",
  "data_integrity",
  "other",
];

const SEVERITY_VARIANT: Record<
  CaseSeverity,
  "outline" | "secondary" | "warning" | "destructive"
> = {
  low: "outline",
  medium: "secondary",
  high: "warning",
  critical: "destructive",
};

export default function ReconciliationCasesPage() {
  const utils = trpc.useUtils();
  const { user } = useAuthStore();
  const [status, setStatus] = useState<CaseStatus | "active">("active");
  const [severity, setSeverity] = useState<CaseSeverity | "all">("all");
  const [caseType, setCaseType] = useState<CaseType | "all">("all");
  const [assignment, setAssignment] = useState<CaseAssignment>("all");
  const [page, setPage] = useState(1);
  const limit = 25;

  const [selectedCase, setSelectedCase] = useState<CaseRow | null>(null);
  const [nextStatus, setNextStatus] = useState<CaseStatus | "">("");
  const [resolution, setResolution] = useState("");
  const [note, setNote] = useState("");

  const listQuery = trpc.reconciliation.list.useQuery({
    page,
    limit,
    status,
    severity: severity === "all" ? undefined : severity,
    type: caseType === "all" ? undefined : caseType,
    assignment,
  });
  const detailQuery = trpc.reconciliation.getById.useQuery(
    {
      caseId:
        selectedCase?.id ?? "00000000-0000-4000-8000-000000000000",
    },
    { enabled: Boolean(selectedCase) },
  );
  const updateStatus = trpc.reconciliation.updateStatus.useMutation({
    onSuccess: async (updated) => {
      toast.success("Reconciliation case updated.");
      if (updated) {
        setNextStatus(updated.status as CaseStatus);
      }
      setResolution("");
      await Promise.all([
        utils.reconciliation.list.invalidate(),
        utils.reconciliation.getById.invalidate(),
      ]);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const assign = trpc.reconciliation.assign.useMutation({
    onSuccess: async () => {
      toast.success("Case assignment updated.");
      await Promise.all([
        utils.reconciliation.list.invalidate(),
        utils.reconciliation.getById.invalidate(),
      ]);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });
  const addNote = trpc.reconciliation.addNote.useMutation({
    onSuccess: async () => {
      setNote("");
      toast.success("Case note added.");
      await Promise.all([
        utils.reconciliation.list.invalidate(),
        utils.reconciliation.getById.invalidate(),
      ]);
    },
    onError: (error) => toast.error(getErrorMessage(error)),
  });

  function openCase(row: CaseRow) {
    setSelectedCase(row);
    setNextStatus(row.status);
    setResolution("");
    setNote("");
  }

  function closeCase() {
    setSelectedCase(null);
    setNextStatus("");
    setResolution("");
    setNote("");
  }

  const hasNonDefaultFilters =
    status !== "active" ||
    severity !== "all" ||
    caseType !== "all" ||
    assignment !== "all";

  const clearFilters = () => {
    setStatus("active");
    setSeverity("all");
    setCaseType("all");
    setAssignment("all");
    setPage(1);
  };

  const rows = (listQuery.data?.items ?? []) as CaseRow[];

  const columns: ColumnDef<CaseRow>[] = [
    {
      accessorKey: "severity",
      header: "Severity",
      cell: ({ row }) => (
        <Badge variant={SEVERITY_VARIANT[row.original.severity]}>
          {row.original.severity}
        </Badge>
      ),
    },
    {
      accessorKey: "title",
      header: "Operational exception",
      cell: ({ row }) => (
        <div className="max-w-[380px]">
          <p className="truncate font-medium">{row.original.title}</p>
          <p className="truncate text-xs text-muted-foreground">
            {row.original.type.replaceAll("_", " ")} · {row.original.source}
          </p>
        </div>
      ),
    },
    {
      id: "orderNumber",
      accessorFn: (row) => row.order?.orderNumber ?? "",
      header: "Order",
      cell: ({ row }) =>
        row.original.order ? (
          <Link
            href={`/admin/orders?order=${row.original.order.id}`}
            className="font-mono text-sm text-primary hover:underline"
          >
            {row.original.order.orderNumber}
          </Link>
        ) : (
          <span className="text-muted-foreground">—</span>
        ),
    },
    {
      accessorKey: "status",
      header: "Status",
      cell: ({ row }) => (
        <Badge variant="outline">{STATUS_LABELS[row.original.status]}</Badge>
      ),
    },
    {
      id: "assignee",
      accessorFn: (row) => row.assignee?.name ?? "Unassigned",
      header: "Owner",
      cell: ({ row }) =>
        row.original.assignee?.name ?? (
          <span className="text-amber-700">Unassigned</span>
        ),
    },
    {
      accessorKey: "firstDetectedAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Detected" />
      ),
      cell: ({ row }) => formatDate(row.original.firstDetectedAt),
    },
    {
      id: "actions",
      cell: ({ row }) => (
        <Button variant="outline" size="sm" onClick={() => openCase(row.original)}>
          Open
        </Button>
      ),
    },
  ];

  const detail = detailQuery.data;
  const terminal =
    nextStatus === "resolved" || nextStatus === "dismissed";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold">Reconciliation control plane</h1>
        <p className="mt-1 text-muted-foreground">
          Durable ownership and audit history for money, provider, shipment,
          webhook, and data-integrity exceptions.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <CircleDot className="h-4 w-4" />
              Active cases
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {listQuery.data?.openCount ?? "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <AlertOctagon className="h-4 w-4" />
              Critical active
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold text-destructive">
            {listQuery.data?.criticalOpenCount ?? "—"}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-sm">
              <UserCheck className="h-4 w-4" />
              Unassigned shown
            </CardTitle>
          </CardHeader>
          <CardContent className="text-2xl font-bold">
            {rows.filter((item) => !item.assignedTo).length}
          </CardContent>
        </Card>
      </div>

      <div className="flex flex-wrap items-end gap-4">
        <div className="w-48 space-y-1">
          <Label htmlFor="recStatusFilter">Status</Label>
          <Select
            value={status}
            onValueChange={(value) => {
              setStatus(value as CaseStatus | "active");
              setPage(1);
            }}
          >
            <SelectTrigger id="recStatusFilter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="active">All active</SelectItem>
              {Object.entries(STATUS_LABELS).map(([value, label]) => (
                <SelectItem key={value} value={value}>
                  {label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-44 space-y-1">
          <Label htmlFor="recSeverityFilter">Severity</Label>
          <Select
            value={severity}
            onValueChange={(value) => {
              setSeverity(value as CaseSeverity | "all");
              setPage(1);
            }}
          >
            <SelectTrigger id="recSeverityFilter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All severities</SelectItem>
              {(["critical", "high", "medium", "low"] as const).map(
                (value) => (
                  <SelectItem key={value} value={value}>
                    {value}
                  </SelectItem>
                ),
              )}
            </SelectContent>
          </Select>
        </div>

        <div className="w-52 space-y-1">
          <Label htmlFor="recTypeFilter">Exception type</Label>
          <Select
            value={caseType}
            onValueChange={(value) => {
              setCaseType(value as CaseType | "all");
              setPage(1);
            }}
          >
            <SelectTrigger id="recTypeFilter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All types</SelectItem>
              {CASE_TYPES.map((value) => (
                <SelectItem key={value} value={value}>
                  {value.replaceAll("_", " ")}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>

        <div className="w-44 space-y-1">
          <Label htmlFor="recAssignmentFilter">Assignment</Label>
          <Select
            value={assignment}
            onValueChange={(value) => {
              setAssignment(value as CaseAssignment);
              setPage(1);
            }}
          >
            <SelectTrigger id="recAssignmentFilter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All owners</SelectItem>
              <SelectItem value="unassigned">Unassigned</SelectItem>
              <SelectItem value="mine">Assigned to me</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {hasNonDefaultFilters && (
          <Button variant="ghost" size="sm" onClick={clearFilters}>
            <X className="mr-1 h-4 w-4" />
            Reset
          </Button>
        )}
      </div>

      {listQuery.isLoading ? (
        <StatePanelLoading label="Loading reconciliation cases" rows={5} />
      ) : listQuery.isError ? (
        <QueryErrorState
          title="Reconciliation queue unavailable"
          description="We could not load operational exception cases. Try again to reload."
          onRetry={() => void listQuery.refetch()}
          isRetrying={listQuery.isFetching}
        />
      ) : listQuery.data && rows.length > 0 ? (
        <DataTable
          columns={columns}
          data={rows}
          serverPagination={{
            page: listQuery.data.page,
            totalPages: listQuery.data.totalPages,
            total: listQuery.data.total,
            limit: listQuery.data.limit,
            itemLabel: "cases",
            onPageChange: setPage,
          }}
        />
      ) : (
        <div className="rounded-lg border py-12 text-center text-muted-foreground">
          No reconciliation cases match these filters.
        </div>
      )}

      <Dialog
        open={Boolean(selectedCase)}
        onOpenChange={(open) => !open && closeCase()}
      >
        <DialogContent className="max-h-[92vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>{detail?.title ?? selectedCase?.title}</DialogTitle>
            <DialogDescription>
              {detail?.caseKey ?? selectedCase?.caseKey}
            </DialogDescription>
          </DialogHeader>

          {detailQuery.isLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="h-6 w-6 animate-spin" />
            </div>
          ) : detailQuery.isError ? (
            <QueryErrorState
              title="Case detail unavailable"
              description="Could not load reconciliation case details."
              onRetry={() => void detailQuery.refetch()}
              isRetrying={detailQuery.isFetching}
            />
          ) : detail ? (
            <div className="space-y-5">
              <div className="flex flex-wrap gap-2">
                <Badge variant={SEVERITY_VARIANT[detail.severity]}>
                  {detail.severity}
                </Badge>
                <Badge variant="outline">
                  {STATUS_LABELS[detail.status]}
                </Badge>
                <Badge variant="secondary">
                  {detail.type.replaceAll("_", " ")}
                </Badge>
              </div>

              <p className="whitespace-pre-wrap text-sm">{detail.summary}</p>
              <div className="grid gap-3 rounded-md border p-4 text-sm sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Order
                  </p>
                  {detail.order ? (
                    <Link
                      href={`/admin/orders?order=${detail.order.id}`}
                      className="font-mono text-primary hover:underline"
                    >
                      {detail.order.orderNumber}
                    </Link>
                  ) : (
                    <p>Not linked</p>
                  )}
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Amount
                  </p>
                  <p>
                    {detail.amountCents === null
                      ? "Not recorded"
                      : formatCurrency(detail.amountCents / 100)}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Owner
                  </p>
                  <p>{detail.assignee?.name ?? "Unassigned"}</p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Attempts
                  </p>
                  <p>{detail.attemptCount}</p>
                </div>
              </div>

              {detail.dispute && (
                <div className="space-y-1.5 rounded-md border p-4 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">
                      Linked Dispute
                    </p>
                    <Link
                      href="/admin/disputes"
                      className="text-xs text-primary hover:underline"
                    >
                      Open Claims &amp; Disputes
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <Badge variant="outline" className="capitalize">
                      {detail.dispute.status.replaceAll("_", " ")}
                    </Badge>
                    <span className="font-medium">{detail.dispute.reason}</span>
                  </div>
                  {detail.dispute.description && (
                    <p className="text-xs text-muted-foreground whitespace-pre-wrap">
                      {detail.dispute.description}
                    </p>
                  )}
                </div>
              )}

              {Object.keys(detail.details).length > 0 && (
                <details className="rounded-md border p-3">
                  <summary className="cursor-pointer text-sm font-medium">
                    Structured diagnostic context
                  </summary>
                  <pre className="mt-3 overflow-x-auto whitespace-pre-wrap text-xs">
                    {JSON.stringify(detail.details, null, 2)}
                  </pre>
                </details>
              )}

              <div className="flex flex-wrap gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    assign.mutate({
                      caseId: detail.id,
                      assigneeId: detail.assignedTo ? null : (user?.id ?? null),
                    })
                  }
                  disabled={assign.isPending || (!detail.assignedTo && !user?.id)}
                >
                  {detail.assignedTo ? "Return to queue" : "Assign to me"}
                </Button>
              </div>

              <Separator />

              <div className="space-y-3">
                <h3 className="font-semibold">Update status</h3>
                <Select
                  value={nextStatus}
                  onValueChange={(value) =>
                    setNextStatus(value as CaseStatus)
                  }
                >
                  <SelectTrigger>
                    <SelectValue placeholder="Choose status" />
                  </SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([value, label]) => (
                      <SelectItem key={value} value={value}>
                        {label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {terminal && (
                  <Textarea
                    value={resolution}
                    onChange={(event) => setResolution(event.target.value)}
                    placeholder="Document the evidence, corrective action, provider state, and final verification."
                    rows={4}
                    maxLength={5000}
                  />
                )}
                <Button
                  size="sm"
                  disabled={
                    !nextStatus ||
                    updateStatus.isPending ||
                    (terminal && resolution.trim().length < 10)
                  }
                  onClick={() =>
                    updateStatus.mutate({
                      caseId: detail.id,
                      status: nextStatus as CaseStatus,
                      ...(terminal
                        ? { resolution: resolution.trim() }
                        : {}),
                    })
                  }
                >
                  Save status
                </Button>
              </div>

              <Separator />

              <div className="space-y-3">
                <h3 className="font-semibold">Case notes</h3>
                <Textarea
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Record a provider call, reconciliation check, or next action."
                  rows={3}
                  maxLength={5000}
                />
                <Button
                  variant="outline"
                  size="sm"
                  disabled={note.trim().length < 2 || addNote.isPending}
                  onClick={() =>
                    addNote.mutate({
                      caseId: detail.id,
                      message: note.trim(),
                    })
                  }
                >
                  Add note
                </Button>
              </div>

              <div>
                <h3 className="mb-3 flex items-center gap-2 font-semibold">
                  <ClipboardCheck className="h-4 w-4" />
                  Audit history
                </h3>
                <div className="space-y-3">
                  {detail.events.map((event) => (
                    <div
                      key={event.id}
                      className="border-l-2 pl-3 text-sm"
                    >
                      <p>{event.message}</p>
                      <p className="text-xs text-muted-foreground">
                        {formatDate(event.createdAt)} ·{" "}
                        {event.actor?.name ?? "System"}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : (
            <p className="py-8 text-sm text-destructive">
              Case detail could not be loaded.
            </p>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={closeCase}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
