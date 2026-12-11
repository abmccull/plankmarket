"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { ProGate } from "@/components/pro-gate";
import { BuyerCrmPanel } from "@/components/crm/buyer-crm-panel";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Skeleton } from "@/components/ui/skeleton";
import { QueryErrorState } from "@/components/ui/state-panel";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Users,
  Download,
  Clock,
  Tag,
  StickyNote,
  Loader2,
  ArrowRight,
  Search,
  MessageSquare,
  Package,
  ChevronDown,
  ChevronUp,
} from "lucide-react";
import { toast } from "sonner";
import { formatDate, getErrorMessage } from "@/lib/utils";

interface DirectoryBuyer {
  id: string;
  name: string;
  businessName: string | null;
  conversationCount: number;
  orderCount: number;
  latestConversationId: string | null;
  latestOrderId: string | null;
  lastInteraction: Date;
}

export default function SellerCrmPage() {
  return (
    <ProGate feature="Buyer CRM">
      <CrmDashboardContent />
    </ProGate>
  );
}

function CrmDashboardContent() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [expandedBuyerId, setExpandedBuyerId] = useState<string | null>(null);

  const exportQuery = trpc.crm.exportLeadsCsv.useQuery(undefined, {
    enabled: false, // Only fetch on demand
  });

  const dueTodayQuery = trpc.crm.getDueToday.useQuery();
  const allTagsQuery = trpc.crm.getAllTags.useQuery();
  const conversationsQuery = trpc.message.getMyConversations.useQuery({
    page: 1,
    limit: 100,
  });
  const ordersQuery = trpc.order.getSellerOrders.useQuery({
    page: 1,
    limit: 100,
  });

  const buyers = useMemo<DirectoryBuyer[]>(() => {
    const map = new Map<string, DirectoryBuyer>();

    for (const conv of conversationsQuery.data?.conversations ?? []) {
      const buyerId = conv.buyerId;
      const lastMsg = new Date(conv.lastMessageAt);
      const existing = map.get(buyerId);
      if (existing) {
        existing.conversationCount += 1;
        if (lastMsg > existing.lastInteraction) {
          existing.lastInteraction = lastMsg;
          existing.latestConversationId = conv.id;
        }
        if (!existing.latestConversationId) {
          existing.latestConversationId = conv.id;
        }
      } else {
        map.set(buyerId, {
          id: buyerId,
          name: conv.buyer.name,
          businessName: null,
          conversationCount: 1,
          orderCount: 0,
          latestConversationId: conv.id,
          latestOrderId: null,
          lastInteraction: lastMsg,
        });
      }
    }

    for (const order of ordersQuery.data?.items ?? []) {
      const buyerId = order.buyer.id;
      const orderDate = new Date(order.createdAt);
      const existing = map.get(buyerId);
      if (existing) {
        existing.orderCount += 1;
        if (!existing.businessName && order.buyer.businessName) {
          existing.businessName = order.buyer.businessName;
        }
        if (!existing.latestOrderId) {
          existing.latestOrderId = order.id;
        }
        if (orderDate > existing.lastInteraction) {
          existing.lastInteraction = orderDate;
          existing.latestOrderId = order.id;
        }
      } else {
        map.set(buyerId, {
          id: buyerId,
          name: order.buyer.name,
          businessName: order.buyer.businessName ?? null,
          conversationCount: 0,
          orderCount: 1,
          latestConversationId: null,
          latestOrderId: order.id,
          lastInteraction: orderDate,
        });
      }
    }

    return Array.from(map.values()).sort(
      (a, b) => b.lastInteraction.getTime() - a.lastInteraction.getTime(),
    );
  }, [conversationsQuery.data, ordersQuery.data]);

  const filteredBySearch = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return buyers;
    return buyers.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        (b.businessName?.toLowerCase().includes(q) ?? false),
    );
  }, [buyers, searchQuery]);

  const handleExportCsv = async () => {
    try {
      const result = await exportQuery.refetch();
      if (result.isError) {
        toast.error(getErrorMessage(result.error, "Failed to export CSV"));
        return;
      }
      if (!result.data) {
        toast.error("No CSV data was returned.");
        return;
      }
      const blob = new Blob([result.data], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `plankmarket-leads-${new Date().toISOString().split("T")[0]}.csv`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
      toast.success("CSV exported successfully");
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to export CSV"));
    }
  };

  const dueCount = dueTodayQuery.data?.length ?? 0;
  const directoryLoading =
    conversationsQuery.isLoading || ordersQuery.isLoading;
  const directoryError = conversationsQuery.isError && ordersQuery.isError;
  const allTags = allTagsQuery.data ?? [];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Users className="h-6 w-6 text-primary" aria-hidden="true" />
            <h1 className="text-3xl font-bold">Buyer CRM</h1>
          </div>
          <p className="text-muted-foreground">
            Manage buyer relationships across orders, offers, and conversations
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" asChild>
            <Link href="/seller/followups">
              <Clock className="mr-2 h-4 w-4" aria-hidden="true" />
              Follow-ups
              {dueCount > 0 && (
                <Badge variant="destructive" className="ml-2 px-1.5 py-0 text-xs">
                  {dueCount}
                </Badge>
              )}
            </Link>
          </Button>
          <Button
            type="button"
            variant="outline"
            onClick={handleExportCsv}
            disabled={exportQuery.isFetching}
          >
            {exportQuery.isFetching ? (
              <Loader2
                className="mr-2 h-4 w-4 animate-spin"
                aria-hidden="true"
              />
            ) : (
              <Download className="mr-2 h-4 w-4" aria-hidden="true" />
            )}
            Export CSV
          </Button>
        </div>
      </div>

      {/* Due Today Alert */}
      {dueCount > 0 && (
        <Card className="border-amber-200 bg-amber-50/50 dark:bg-amber-950/20">
          <CardContent className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between p-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-amber-100 dark:bg-amber-900/30">
                <Clock
                  className="h-5 w-5 text-amber-700 dark:text-amber-400"
                  aria-hidden="true"
                />
              </div>
              <div>
                <p className="font-medium text-amber-800 dark:text-amber-300">
                  {dueCount} follow-up{dueCount !== 1 ? "s" : ""} due today
                </p>
                <p className="text-sm text-amber-700 dark:text-amber-400">
                  Review and complete your pending follow-ups
                </p>
              </div>
            </div>
            <Button asChild variant="outline" size="sm">
              <Link href="/seller/followups">
                View Follow-ups
                <ArrowRight className="ml-2 h-4 w-4" aria-hidden="true" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Buyer Directory */}
      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <CardTitle className="text-lg">Buyer Directory</CardTitle>
              <CardDescription>
                Search buyers you have messaged or fulfilled orders for, filter
                by tag, and manage tags or private notes inline.
              </CardDescription>
            </div>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search buyers..."
                className="pl-9"
                aria-label="Search buyers"
              />
            </div>
          </div>

          {allTags.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 pt-2">
              <span className="text-xs font-medium text-muted-foreground mr-1">
                Filter by tag:
              </span>
              <button
                type="button"
                aria-pressed={selectedTag === null}
                onClick={() => setSelectedTag(null)}
                className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                  selectedTag === null
                    ? "bg-primary text-primary-foreground"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                All
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  type="button"
                  aria-pressed={selectedTag === tag}
                  onClick={() =>
                    setSelectedTag((prev) => (prev === tag ? null : tag))
                  }
                  className={`rounded-full px-2.5 py-1 text-xs font-medium transition-colors ${
                    selectedTag === tag
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {tag}
                </button>
              ))}
            </div>
          )}
        </CardHeader>

        <CardContent>
          {directoryLoading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Skeleton key={i} className="h-16 w-full rounded-lg" />
              ))}
            </div>
          ) : directoryError ? (
            <QueryErrorState
              title="We couldn't load your buyer directory"
              description="Check your connection and try reloading buyer contacts."
              onRetry={() => {
                void conversationsQuery.refetch();
                void ordersQuery.refetch();
              }}
              isRetrying={
                conversationsQuery.isFetching || ordersQuery.isFetching
              }
            />
          ) : filteredBySearch.length === 0 ? (
            <div className="rounded-lg border border-dashed py-10 text-center text-sm text-muted-foreground">
              {buyers.length === 0
                ? "Buyers will appear here automatically once you receive messages or orders."
                : "No buyers match your current search."}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[640px] text-sm">
                <thead>
                  <tr className="border-b text-left text-xs text-muted-foreground">
                    <th className="pb-2 pr-4 font-medium">Buyer</th>
                    <th className="pb-2 px-3 font-medium">Tags</th>
                    <th className="pb-2 px-3 font-medium text-right">
                      Activity
                    </th>
                    <th className="pb-2 px-3 font-medium text-right">
                      Last Interaction
                    </th>
                    <th className="pb-2 pl-3 font-medium text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBySearch.map((buyer) => (
                    <BuyerDirectoryRow
                      key={buyer.id}
                      buyer={buyer}
                      selectedTag={selectedTag}
                      isExpanded={expandedBuyerId === buyer.id}
                      onToggleExpand={() =>
                        setExpandedBuyerId((curr) =>
                          curr === buyer.id ? null : buyer.id,
                        )
                      }
                    />
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Quick Links */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Link href="/seller/followups" className="group">
          <Card className="h-full transition-shadow group-hover:shadow-md">
            <CardHeader className="pb-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 mb-2">
                <Clock className="h-5 w-5 text-primary" aria-hidden="true" />
              </div>
              <CardTitle className="text-base">Follow-ups</CardTitle>
              <CardDescription>
                Schedule and track follow-up tasks for buyer conversations
              </CardDescription>
            </CardHeader>
            <CardContent>
              <span className="text-sm text-primary group-hover:underline">
                Manage follow-ups
                <ArrowRight
                  className="ml-1 inline h-3 w-3"
                  aria-hidden="true"
                />
              </span>
            </CardContent>
          </Card>
        </Link>

        <Card className="h-full">
          <CardHeader className="pb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 mb-2">
              <Tag className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <CardTitle className="text-base">Buyer Tags</CardTitle>
            <CardDescription>
              Categorize relationships with reusable tags like
              &ldquo;high-value&rdquo; or &ldquo;repeat-buyer&rdquo;.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              {allTags.length > 0
                ? `${allTags.length} unique tag${allTags.length === 1 ? "" : "s"} in use across your buyers`
                : "Expand any buyer above or visit an order to add tags"}
            </p>
          </CardContent>
        </Card>

        <Card className="h-full">
          <CardHeader className="pb-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 mb-2">
              <StickyNote
                className="h-5 w-5 text-primary"
                aria-hidden="true"
              />
            </div>
            <CardTitle className="text-base">Buyer Notes</CardTitle>
            <CardDescription>
              Keep private notes about buyers. Notes are only visible to you and
              sync across orders, offers, and messages.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-xs text-muted-foreground">
              Click &ldquo;Manage CRM&rdquo; on any buyer row to add or edit
              notes
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function BuyerDirectoryRow({
  buyer,
  selectedTag,
  isExpanded,
  onToggleExpand,
}: {
  buyer: DirectoryBuyer;
  selectedTag: string | null;
  isExpanded: boolean;
  onToggleExpand: () => void;
}) {
  const { data: tags, isLoading: tagsLoading } =
    trpc.crm.getTagsForBuyer.useQuery({ buyerId: buyer.id });

  if (selectedTag && !tagsLoading) {
    const hasTag = tags?.some((t) => t.tag === selectedTag);
    if (!hasTag) return null;
  }

  return (
    <>
      <tr className="border-b last:border-b-0 align-middle">
        <td className="py-3 pr-4">
          <div className="font-medium">{buyer.name}</div>
          {buyer.businessName && (
            <div className="text-xs text-muted-foreground">
              {buyer.businessName}
            </div>
          )}
        </td>
        <td className="py-3 px-3">
          {tagsLoading ? (
            <Skeleton className="h-5 w-20" />
          ) : tags && tags.length > 0 ? (
            <div className="flex flex-wrap gap-1">
              {tags.slice(0, 4).map((t) => (
                <Badge key={t.id} variant="secondary" className="text-xs">
                  {t.tag}
                </Badge>
              ))}
              {tags.length > 4 && (
                <Badge variant="outline" className="text-xs">
                  +{tags.length - 4}
                </Badge>
              )}
            </div>
          ) : (
            <span className="text-xs text-muted-foreground">No tags</span>
          )}
        </td>
        <td className="py-3 px-3 text-right text-xs text-muted-foreground whitespace-nowrap">
          <div>
            {buyer.orderCount} {buyer.orderCount === 1 ? "order" : "orders"}
          </div>
          <div>
            {buyer.conversationCount}{" "}
            {buyer.conversationCount === 1 ? "chat" : "chats"}
          </div>
        </td>
        <td className="py-3 px-3 text-right text-xs text-muted-foreground whitespace-nowrap">
          {formatDate(buyer.lastInteraction)}
        </td>
        <td className="py-3 pl-3 text-right whitespace-nowrap">
          <div className="inline-flex items-center gap-1.5">
            {buyer.latestConversationId && (
              <Button
                variant="ghost"
                size="sm"
                asChild
                aria-label={`Message ${buyer.name}`}
              >
                <Link href={`/messages/${buyer.latestConversationId}`}>
                  <MessageSquare className="h-4 w-4" />
                </Link>
              </Button>
            )}
            {buyer.latestOrderId && (
              <Button
                variant="ghost"
                size="sm"
                asChild
                aria-label={`View latest order for ${buyer.name}`}
              >
                <Link href={`/seller/orders/${buyer.latestOrderId}`}>
                  <Package className="h-4 w-4" />
                </Link>
              </Button>
            )}
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onToggleExpand}
              aria-expanded={isExpanded}
            >
              Manage CRM
              {isExpanded ? (
                <ChevronUp className="ml-1 h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="ml-1 h-3.5 w-3.5" />
              )}
            </Button>
          </div>
        </td>
      </tr>
      {isExpanded && (
        <tr className="border-b bg-muted/20">
          <td colSpan={5} className="p-4">
            <BuyerCrmPanel buyerId={buyer.id} compact />
          </td>
        </tr>
      )}
    </>
  );
}

