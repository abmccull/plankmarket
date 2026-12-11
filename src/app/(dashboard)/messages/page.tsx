"use client";

import { useMemo, useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { ConversationListItem } from "@/components/messaging/conversation-list-item";
import {
  QueryErrorState,
  StatePanel,
  StatePanelLoading,
} from "@/components/ui/state-panel";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  ChevronLeft,
  ChevronRight,
  MessageSquare,
  Search,
  X,
} from "lucide-react";
import { useAuthStore } from "@/lib/stores/auth-store";

export default function MessagesPage() {
  const { user } = useAuthStore();
  const [page, setPage] = useState(1);
  const [searchQuery, setSearchQuery] = useState("");
  const [unreadOnly, setUnreadOnly] = useState(false);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isFiltered = normalizedQuery.length > 0 || unreadOnly;

  const { data, isLoading, isError, isFetching, refetch } =
    trpc.message.getMyConversations.useQuery(
      {
        page: isFiltered ? 1 : page,
        limit: isFiltered ? 100 : 25,
      },
      {
        refetchInterval: 30_000,
        refetchIntervalInBackground: false,
      },
    );

  const decoratedConversations = useMemo(() => {
    const raw = data?.conversations ?? [];
    return raw.map((conversation) => {
      const isBuyer = conversation.buyerId === user?.id;
      const otherParty = isBuyer ? conversation.seller : conversation.buyer;
      const otherPartyName = otherParty?.displayName ?? "Marketplace member";
      const lastMessage = conversation.messages?.[0];
      const lastReadAt = isBuyer
        ? conversation.buyerLastReadAt
        : conversation.sellerLastReadAt;

      const hasUnread = Boolean(
        lastMessage &&
          lastMessage.senderId !== user?.id &&
          (!lastReadAt ||
            new Date(lastMessage.createdAt) > new Date(lastReadAt)),
      );

      return {
        conversation,
        otherPartyName,
        lastMessage,
        hasUnread,
      };
    });
  }, [data?.conversations, user?.id]);

  const unreadCount = useMemo(
    () => decoratedConversations.filter((item) => item.hasUnread).length,
    [decoratedConversations],
  );

  const filteredConversations = useMemo(() => {
    return decoratedConversations.filter(
      ({ conversation, otherPartyName, lastMessage, hasUnread }) => {
        if (unreadOnly && !hasUnread) {
          return false;
        }
        if (!normalizedQuery) {
          return true;
        }
        const haystacks = [
          conversation.listing.title,
          otherPartyName,
          lastMessage?.body ?? "",
        ];
        return haystacks.some((value) =>
          value.toLowerCase().includes(normalizedQuery),
        );
      },
    );
  }, [decoratedConversations, normalizedQuery, unreadOnly]);

  const totalPages = data?.totalPages ?? 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Messages</h1>
          <p className="text-muted-foreground mt-1">
            View and manage your conversations
          </p>
        </div>
        {!isLoading && !isError && unreadCount > 0 && (
          <Badge variant="secondary" className="mt-1">
            {unreadCount} unread thread{unreadCount === 1 ? "" : "s"}
          </Badge>
        )}
      </div>

      {!isLoading && !isError && decoratedConversations.length > 0 && (
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setPage(1);
              }}
              placeholder="Search by listing, counterparty, or message..."
              aria-label="Search conversations"
              className="pl-9 pr-9"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-sm p-1 text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <Button
            type="button"
            variant={unreadOnly ? "default" : "outline"}
            size="sm"
            aria-pressed={unreadOnly}
            onClick={() => {
              setUnreadOnly((prev) => !prev);
              setPage(1);
            }}
            className="shrink-0"
          >
            Unread only
            {unreadCount > 0 && (
              <Badge
                variant={unreadOnly ? "secondary" : "outline"}
                className="ml-2 px-1.5 py-0 text-xs"
              >
                {unreadCount}
              </Badge>
            )}
          </Button>
        </div>
      )}

      {isLoading ? (
        <StatePanelLoading label="Loading your conversations" rows={4} />
      ) : isError || !data ? (
        <QueryErrorState
          title="We couldn't load your messages"
          description="Your conversations have not been changed. Check your connection and try again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
          secondaryAction={{ label: "Browse listings", href: "/listings" }}
        />
      ) : decoratedConversations.length === 0 ? (
        <StatePanel
          icon={MessageSquare}
          title="No conversations yet"
          description="Questions about a lot, freight, or availability? Open a listing and contact the seller to keep the details in one place."
          primaryAction={{ label: "Browse listings", href: "/listings" }}
        />
      ) : filteredConversations.length === 0 ? (
        <StatePanel
          icon={MessageSquare}
          title="No matching conversations"
          description={
            unreadOnly && !normalizedQuery
              ? "You're all caught up—there are no unread threads right now."
              : "Try adjusting your search query or clearing the unread filter."
          }
          primaryAction={{
            label: "Clear filters",
            onClick: () => {
              setSearchQuery("");
              setUnreadOnly(false);
            },
          }}
        />
      ) : (
        <>
          <nav className="space-y-2" aria-label="Marketplace conversations">
            {filteredConversations.map(
              ({ conversation, otherPartyName, lastMessage, hasUnread }) => (
                <ConversationListItem
                  key={conversation.id}
                  conversationId={conversation.id}
                  listingTitle={conversation.listing.title}
                  listingThumbnail={conversation.listing.media?.[0]?.url}
                  otherPartyName={otherPartyName}
                  lastMessageBody={lastMessage?.body}
                  lastMessageAt={
                    conversation.lastMessageAt || conversation.createdAt
                  }
                  hasUnread={hasUnread}
                />
              ),
            )}
          </nav>

          {!isFiltered && totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <p className="text-sm text-muted-foreground">
                Page {data.page} of {totalPages} ({data.total} total)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="mr-1 h-4 w-4" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                >
                  Next
                  <ChevronRight className="ml-1 h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}

