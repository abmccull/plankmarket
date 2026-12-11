"use client";

import { useEffect, useState } from "react";
import type { ColumnDef } from "@tanstack/react-table";
import { ScrollText, Search, X, Eye } from "lucide-react";
import { trpc } from "@/lib/trpc/client";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { formatDate } from "@/lib/utils";

interface AuditEventRow {
  id: string;
  actorType: "user" | "admin" | "system" | "provider";
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string | null;
  idempotencyKey: string | null;
  requestId: string | null;
  summary: string;
  metadata: Record<string, unknown>;
  createdAt: Date | string;
  actor: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
}

const ENTITY_TYPES = [
  "user",
  "listing",
  "order",
  "shipment",
  "platform_setting",
  "reconciliation_case",
  "content_violation",
  "inventory_source",
  "inventory_source_item",
  "inventory_reconciliation",
  "dispute",
] as const;

const ACTOR_BADGE_VARIANT: Record<
  AuditEventRow["actorType"],
  "default" | "secondary" | "outline" | "info"
> = {
  admin: "default",
  user: "secondary",
  system: "outline",
  provider: "info",
};

export default function AdminAuditLogPage() {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [actionInput, setActionInput] = useState("");
  const [debouncedAction, setDebouncedAction] = useState("");
  const [entityType, setEntityType] = useState<string>("all");
  const [page, setPage] = useState(1);
  const [selectedEvent, setSelectedEvent] = useState<AuditEventRow | null>(null);
  const limit = 25;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedAction(actionInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [actionInput]);

  const auditQuery = trpc.admin.getAuditEvents.useQuery({
    search: debouncedSearch || undefined,
    action: debouncedAction || undefined,
    entityType: entityType === "all" ? undefined : entityType,
    page,
    limit,
  });

  const hasFilters = Boolean(
    searchInput || actionInput || entityType !== "all",
  );

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setActionInput("");
    setDebouncedAction("");
    setEntityType("all");
    setPage(1);
  };

  const columns: ColumnDef<AuditEventRow>[] = [
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Timestamp" />
      ),
      cell: ({ row }) => (
        <span className="whitespace-nowrap text-xs text-muted-foreground">
          {new Date(row.original.createdAt).toLocaleString()}
        </span>
      ),
    },
    {
      accessorKey: "action",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Action" />
      ),
      cell: ({ row }) => (
        <Badge variant="outline" className="font-mono text-xs">
          {row.original.action}
        </Badge>
      ),
    },
    {
      accessorKey: "entityType",
      header: "Entity",
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <Badge variant="secondary" className="text-xs">
            {row.original.entityType}
          </Badge>
          {row.original.entityId && (
            <p className="font-mono text-[11px] text-muted-foreground max-w-[140px] truncate">
              {row.original.entityId}
            </p>
          )}
        </div>
      ),
    },
    {
      id: "actor",
      accessorFn: (row) => row.actor?.email ?? row.actorType,
      header: "Actor",
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-1.5">
            <Badge
              variant={ACTOR_BADGE_VARIANT[row.original.actorType]}
              className="text-[10px] capitalize"
            >
              {row.original.actorType}
            </Badge>
            <span className="text-sm font-medium">
              {row.original.actor?.name ?? "System"}
            </span>
          </div>
          {row.original.actor?.email && (
            <p className="text-xs text-muted-foreground">
              {row.original.actor.email}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "summary",
      header: "Summary",
      cell: ({ row }) => (
        <p className="max-w-[340px] truncate text-sm">{row.original.summary}</p>
      ),
    },
    {
      id: "details",
      header: "Metadata",
      cell: ({ row }) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedEvent(row.original)}
          aria-label={`Inspect audit event ${row.original.action}`}
        >
          <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Inspect
        </Button>
      ),
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-2">
          <ScrollText className="h-7 w-7 text-primary" aria-hidden="true" />
          <h1 className="text-3xl font-bold">Audit Log</h1>
        </div>
        <p className="mt-1 text-muted-foreground">
          Append-only security, moderation, and financial ledger across admin
          and system actions.
        </p>
      </div>

      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="auditSearch" className="text-xs">
                Search summary, action, or entity ID
              </Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="auditSearch"
                  placeholder="Search events..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            <div className="w-[200px] space-y-1.5">
              <Label htmlFor="auditActionFilter" className="text-xs">
                Action filter
              </Label>
              <Input
                id="auditActionFilter"
                placeholder="e.g. order.refunded"
                value={actionInput}
                onChange={(e) => setActionInput(e.target.value)}
              />
            </div>

            <div className="w-[200px] space-y-1.5">
              <Label htmlFor="auditEntityType" className="text-xs">
                Entity type
              </Label>
              <Select
                value={entityType}
                onValueChange={(value) => {
                  setEntityType(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="auditEntityType">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All entity types</SelectItem>
                  {ENTITY_TYPES.map((type) => (
                    <SelectItem key={type} value={type}>
                      {type.replaceAll("_", " ")}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-1 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {auditQuery.isLoading ? (
        <StatePanelLoading label="Loading audit log events" rows={5} />
      ) : auditQuery.isError ? (
        <QueryErrorState
          title="Audit log unavailable"
          description="We could not load the audit ledger. Try again to reload recent events."
          onRetry={() => void auditQuery.refetch()}
          isRetrying={auditQuery.isFetching}
        />
      ) : auditQuery.data ? (
        <DataTable
          columns={columns}
          data={auditQuery.data.events as AuditEventRow[]}
          serverPagination={{
            page: auditQuery.data.page,
            totalPages: auditQuery.data.totalPages,
            total: auditQuery.data.total,
            limit: auditQuery.data.limit,
            itemLabel: "audit events",
            onPageChange: setPage,
          }}
        />
      ) : null}

      <Dialog
        open={Boolean(selectedEvent)}
        onOpenChange={(open) => !open && setSelectedEvent(null)}
      >
        <DialogContent className="max-h-[88vh] overflow-y-auto sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle className="font-mono text-base">
              {selectedEvent?.action}
            </DialogTitle>
            <DialogDescription>
              {selectedEvent
                ? `${formatDate(selectedEvent.createdAt)} · ${new Date(selectedEvent.createdAt).toLocaleTimeString()}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedEvent && (
            <div className="space-y-4 text-sm">
              <div className="rounded-md border p-3">
                <p className="text-xs uppercase text-muted-foreground">
                  Summary
                </p>
                <p className="mt-1 whitespace-pre-wrap">
                  {selectedEvent.summary}
                </p>
              </div>

              <div className="grid gap-3 rounded-md border p-3 sm:grid-cols-2">
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Actor
                  </p>
                  <p className="mt-0.5 font-medium">
                    {selectedEvent.actor
                      ? `${selectedEvent.actor.name} (${selectedEvent.actor.email})`
                      : selectedEvent.actorType}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Actor Type / ID
                  </p>
                  <p className="mt-0.5 font-mono text-xs break-all">
                    {selectedEvent.actorType}
                    {selectedEvent.actorId ? ` · ${selectedEvent.actorId}` : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Entity
                  </p>
                  <p className="mt-0.5 font-mono text-xs break-all">
                    {selectedEvent.entityType}
                    {selectedEvent.entityId
                      ? ` · ${selectedEvent.entityId}`
                      : ""}
                  </p>
                </div>
                <div>
                  <p className="text-xs uppercase text-muted-foreground">
                    Event ID
                  </p>
                  <p className="mt-0.5 font-mono text-xs break-all">
                    {selectedEvent.id}
                  </p>
                </div>
                {selectedEvent.requestId && (
                  <div className="sm:col-span-2">
                    <p className="text-xs uppercase text-muted-foreground">
                      Request ID
                    </p>
                    <p className="mt-0.5 font-mono text-xs break-all">
                      {selectedEvent.requestId}
                    </p>
                  </div>
                )}
                {selectedEvent.idempotencyKey && (
                  <div className="sm:col-span-2">
                    <p className="text-xs uppercase text-muted-foreground">
                      Idempotency Key
                    </p>
                    <p className="mt-0.5 font-mono text-xs break-all">
                      {selectedEvent.idempotencyKey}
                    </p>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <p className="text-xs font-medium uppercase text-muted-foreground">
                  Metadata
                </p>
                <pre className="max-h-80 overflow-auto rounded-md border bg-muted/40 p-3 font-mono text-xs">
                  {JSON.stringify(selectedEvent.metadata ?? {}, null, 2)}
                </pre>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button variant="outline" onClick={() => setSelectedEvent(null)}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
