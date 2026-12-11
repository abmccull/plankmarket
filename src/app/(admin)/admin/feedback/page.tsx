"use client";

import { useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import { Eye } from "lucide-react";
import { formatDate } from "@/lib/utils";
import type { ColumnDef } from "@tanstack/react-table";

type FeedbackType = "bug" | "feature" | "general";

interface FeedbackRow {
  id: string;
  type: FeedbackType;
  page: string | null;
  message: string;
  rating: number | null;
  user: {
    id: string;
    name: string;
    email: string;
    role: string;
  } | null;
  createdAt: Date | string;
}

export default function AdminFeedbackPage() {
  const [typeFilter, setTypeFilter] = useState<FeedbackType | "all">("all");
  const [page, setPage] = useState(1);
  const [selectedFeedback, setSelectedFeedback] = useState<FeedbackRow | null>(
    null,
  );
  const limit = 25;

  const feedbackQuery = trpc.feedback.getAll.useQuery({
    type: typeFilter === "all" ? undefined : typeFilter,
    page,
    limit,
  });

  const columns: ColumnDef<FeedbackRow>[] = [
    {
      accessorKey: "type",
      header: "Type",
      cell: ({ row }) => (
        <Badge variant="outline" className="capitalize">
          {row.original.type}
        </Badge>
      ),
    },
    {
      accessorKey: "page",
      header: "Page",
      cell: ({ row }) => (
        <span className="text-sm font-mono">{row.original.page || "—"}</span>
      ),
    },
    {
      accessorKey: "message",
      header: "Message",
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setSelectedFeedback(row.original)}
          className="max-w-[400px] truncate text-left text-sm hover:text-primary hover:underline"
        >
          {row.original.message}
        </button>
      ),
    },
    {
      accessorKey: "rating",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Rating" />
      ),
      cell: ({ row }) =>
        row.original.rating ? (
          <span>{row.original.rating} / 5</span>
        ) : (
          <span className="text-muted-foreground">N/A</span>
        ),
    },
    {
      id: "user",
      accessorFn: (row) => row.user?.email ?? "Anonymous",
      header: "User",
      cell: ({ row }) =>
        row.original.user ? (
          <div>
            <div className="text-sm">{row.original.user.name}</div>
            <div className="text-xs text-muted-foreground">
              {row.original.user.email}
            </div>
          </div>
        ) : (
          <span className="text-muted-foreground">Anonymous</span>
        ),
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Date" />
      ),
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "actions",
      cell: ({ row }) => (
        <Button
          variant="outline"
          size="sm"
          onClick={() => setSelectedFeedback(row.original)}
        >
          <Eye className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
          Read
        </Button>
      ),
    },
  ];

  const data = feedbackQuery.data;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold">Feedback Review</h1>
          <p className="text-muted-foreground mt-1">
            Review user feedback, bug reports, and feature suggestions
          </p>
        </div>

        <div className="w-48 space-y-1">
          <Label htmlFor="feedbackTypeFilter">Category</Label>
          <Select
            value={typeFilter}
            onValueChange={(value) => {
              setTypeFilter(value as FeedbackType | "all");
              setPage(1);
            }}
          >
            <SelectTrigger id="feedbackTypeFilter">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All categories</SelectItem>
              <SelectItem value="bug">Bug reports</SelectItem>
              <SelectItem value="feature">Feature requests</SelectItem>
              <SelectItem value="general">General feedback</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {feedbackQuery.isLoading ? (
        <StatePanelLoading label="Loading feedback" rows={5} />
      ) : feedbackQuery.isError ? (
        <QueryErrorState
          title="Feedback unavailable"
          description="We could not load user feedback submissions. Try again to reload."
          onRetry={() => void feedbackQuery.refetch()}
          isRetrying={feedbackQuery.isFetching}
        />
      ) : data ? (
        <DataTable
          columns={columns}
          data={data.feedback as FeedbackRow[]}
          serverPagination={{
            page: data.page,
            totalPages: data.totalPages,
            total: data.total,
            limit: data.limit,
            itemLabel: "submissions",
            onPageChange: setPage,
          }}
        />
      ) : null}

      <Dialog
        open={Boolean(selectedFeedback)}
        onOpenChange={(open) => !open && setSelectedFeedback(null)}
      >
        <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-xl">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 capitalize">
              <span>{selectedFeedback?.type} feedback</span>
              {selectedFeedback?.rating && (
                <Badge variant="secondary">
                  {selectedFeedback.rating} / 5
                </Badge>
              )}
            </DialogTitle>
            <DialogDescription>
              {selectedFeedback
                ? `${formatDate(selectedFeedback.createdAt)} · ${selectedFeedback.user ? `${selectedFeedback.user.name} (${selectedFeedback.user.email})` : "Anonymous"}`
                : ""}
            </DialogDescription>
          </DialogHeader>

          {selectedFeedback && (
            <div className="space-y-4 text-sm">
              {selectedFeedback.page && (
                <div>
                  <p className="text-xs uppercase text-muted-foreground">Page</p>
                  <p className="font-mono text-xs mt-0.5">
                    {selectedFeedback.page}
                  </p>
                </div>
              )}
              <div>
                <p className="text-xs uppercase text-muted-foreground">
                  Full message
                </p>
                <div className="mt-1.5 rounded-md border bg-muted/40 p-4 whitespace-pre-wrap break-words leading-relaxed">
                  {selectedFeedback.message}
                </div>
              </div>
            </div>
          )}

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setSelectedFeedback(null)}
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
