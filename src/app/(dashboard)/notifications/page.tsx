"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { QueryErrorState } from "@/components/ui/state-panel";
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
import { toast } from "sonner";
import {
  Loader2,
  Bell,
  CheckCheck,
  Trash2,
  ChevronLeft,
  ChevronRight,
  XCircle,
} from "lucide-react";
import { formatRelativeTime, getErrorMessage } from "@/lib/utils";
import { getNotificationHref } from "@/lib/utils/notification-href";

type NotificationFilter =
  | "all"
  | "unread"
  | "orders"
  | "offers"
  | "messages"
  | "listings";

const NOTIFICATION_TYPE_LABELS: Record<string, string> = {
  order_confirmed: "Order",
  order_shipped: "Shipping",
  order_delivered: "Delivery",
  new_offer: "Offer",
  listing_match: "Match",
  listing_expiring: "Listing",
  payment_received: "Payment",
  review_received: "Review",
  system: "System",
};

const NOTIFICATION_TYPE_VARIANTS: Record<
  string,
  "default" | "secondary" | "destructive" | "outline"
> = {
  order_confirmed: "default",
  order_shipped: "default",
  order_delivered: "default",
  new_offer: "secondary",
  listing_match: "secondary",
  listing_expiring: "destructive",
  payment_received: "default",
  review_received: "secondary",
  system: "outline",
};

const ORDER_TYPES = new Set([
  "order_confirmed",
  "order_shipped",
  "order_delivered",
  "payment_received",
]);

const LISTING_TYPES = new Set(["listing_match", "listing_expiring"]);

export default function NotificationsPage() {
  const [page, setPage] = useState(1);
  const [activeFilter, setActiveFilter] = useState<NotificationFilter>("all");
  const [clearReadOpen, setClearReadOpen] = useState(false);
  const [pendingMarkReadId, setPendingMarkReadId] = useState<string | null>(
    null,
  );
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);
  const router = useRouter();
  const { user } = useAuthStore();

  const isFiltered = activeFilter !== "all";
  const { data, isLoading, isError, isFetching, refetch } =
    trpc.notification.getMyNotifications.useQuery({
      page: isFiltered ? 1 : page,
      limit: isFiltered ? 100 : 20,
    });

  const utils = trpc.useUtils();

  const invalidateAll = () => {
    utils.notification.getMyNotifications.invalidate();
    utils.notification.getUnreadCount.invalidate();
    utils.notification.getLatest.invalidate();
  };

  const markAsReadMutation = trpc.notification.markAsRead.useMutation({
    onMutate: ({ id }) => {
      setPendingMarkReadId(id);
    },
    onSuccess: () => {
      invalidateAll();
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to mark notification as read"));
    },
    onSettled: () => {
      setPendingMarkReadId(null);
    },
  });

  const markAllAsReadMutation = trpc.notification.markAllAsRead.useMutation({
    onSuccess: () => {
      invalidateAll();
      toast.success("All notifications marked as read");
    },
    onError: (error) => {
      toast.error(
        getErrorMessage(error, "Failed to mark all notifications as read"),
      );
    },
  });

  const deleteMutation = trpc.notification.delete.useMutation({
    onMutate: ({ id }) => {
      setPendingDeleteId(id);
    },
    onSuccess: () => {
      invalidateAll();
      toast.success("Notification deleted");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to delete notification"));
    },
    onSettled: () => {
      setPendingDeleteId(null);
    },
  });

  const clearReadMutation = trpc.notification.clearRead.useMutation({
    onSuccess: () => {
      invalidateAll();
      setClearReadOpen(false);
      toast.success("Read notifications cleared");
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to clear read notifications"));
    },
  });

  const { data: unreadData } = trpc.notification.getUnreadCount.useQuery();
  const unreadCount = unreadData?.count ?? 0;
  const readCount = Math.max(0, (data?.total ?? 0) - unreadCount);

  const filteredItems = useMemo(() => {
    const items = data?.items ?? [];
    if (activeFilter === "all") return items;

    return items.filter((notification) => {
      const payload = notification.data as Record<string, unknown> | null;
      switch (activeFilter) {
        case "unread":
          return !notification.read;
        case "orders":
          return ORDER_TYPES.has(notification.type) || Boolean(payload?.orderId);
        case "offers":
          return (
            notification.type === "new_offer" || Boolean(payload?.offerId)
          );
        case "messages":
          return Boolean(payload?.conversationId);
        case "listings":
          return LISTING_TYPES.has(notification.type);
        default:
          return true;
      }
    });
  }, [activeFilter, data?.items]);

  const handleOpenNotification = (
    notification: { id: string; read: boolean },
    href: string | null,
  ) => {
    if (!href) return;
    if (!notification.read) {
      markAsReadMutation.mutate({ id: notification.id });
    }
    router.push(href);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold">Notifications</h1>
          <p className="text-muted-foreground mt-1">
            {unreadCount > 0
              ? `You have ${unreadCount} unread notification${unreadCount !== 1 ? "s" : ""}`
              : "All caught up"}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {unreadCount > 0 && (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => markAllAsReadMutation.mutate()}
              disabled={markAllAsReadMutation.isPending}
            >
              {markAllAsReadMutation.isPending ? (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              ) : (
                <CheckCheck className="mr-2 h-4 w-4" />
              )}
              Mark all as read
            </Button>
          )}
          {readCount > 0 && (
            <AlertDialog
              open={clearReadOpen}
              onOpenChange={(open) => {
                if (!clearReadMutation.isPending) {
                  setClearReadOpen(open);
                }
              }}
            >
              <AlertDialogTrigger asChild>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={clearReadMutation.isPending}
                >
                  {clearReadMutation.isPending ? (
                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  ) : (
                    <XCircle className="mr-2 h-4 w-4" />
                  )}
                  Clear read
                </Button>
              </AlertDialogTrigger>
              <AlertDialogContent>
                <AlertDialogHeader>
                  <AlertDialogTitle>Clear read notifications?</AlertDialogTitle>
                  <AlertDialogDescription>
                    This will permanently remove all read notifications from
                    your inbox. Unread notifications will not be affected.
                  </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                  <AlertDialogCancel disabled={clearReadMutation.isPending}>
                    Cancel
                  </AlertDialogCancel>
                  <AlertDialogAction
                    disabled={clearReadMutation.isPending}
                    onClick={(event) => {
                      event.preventDefault();
                      clearReadMutation.mutate();
                    }}
                  >
                    {clearReadMutation.isPending ? (
                      <>
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        Clearing...
                      </>
                    ) : (
                      "Clear read"
                    )}
                  </AlertDialogAction>
                </AlertDialogFooter>
              </AlertDialogContent>
            </AlertDialog>
          )}
        </div>
      </div>

      <Tabs
        value={activeFilter}
        onValueChange={(value) => {
          setActiveFilter(value as NotificationFilter);
          setPage(1);
        }}
      >
        <TabsList className="flex flex-wrap h-auto gap-1">
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="unread">
            Unread{unreadCount > 0 ? ` (${unreadCount})` : ""}
          </TabsTrigger>
          <TabsTrigger value="orders">Orders</TabsTrigger>
          <TabsTrigger value="offers">Offers</TabsTrigger>
          <TabsTrigger value="messages">Messages</TabsTrigger>
          <TabsTrigger value="listings">Listings</TabsTrigger>
        </TabsList>
      </Tabs>

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i}>
              <CardContent className="py-4">
                <div className="flex items-start gap-3">
                  <Skeleton className="h-5 w-16" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-5 w-48" />
                    <Skeleton className="h-4 w-full" />
                    <Skeleton className="h-3 w-24" />
                  </div>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      ) : isError ? (
        <QueryErrorState
          title="We couldn't load your notifications"
          description="Check your connection and try again."
          onRetry={() => void refetch()}
          isRetrying={isFetching}
        />
      ) : data && filteredItems.length > 0 ? (
        <>
          <div className="space-y-3">
            {filteredItems.map((notification) => {
              const href = getNotificationHref(notification, user?.role);
              const isMarkingThis = pendingMarkReadId === notification.id;
              const isDeletingThis = pendingDeleteId === notification.id;

              return (
                <Card
                  key={notification.id}
                  role={href ? "button" : undefined}
                  tabIndex={href ? 0 : undefined}
                  className={`${
                    notification.read
                      ? "opacity-75"
                      : "border-l-4 border-l-primary"
                  }${
                    href
                      ? " cursor-pointer transition-colors hover:bg-muted/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
                      : ""
                  }`}
                  onClick={() => handleOpenNotification(notification, href)}
                  onKeyDown={(event) => {
                    if (!href || event.target !== event.currentTarget) return;
                    if (event.key === "Enter" || event.key === " ") {
                      event.preventDefault();
                      handleOpenNotification(notification, href);
                    }
                  }}
                >
                  <CardContent className="py-4">
                    <div className="flex items-start gap-3">
                      <div className="flex flex-col items-center gap-2 pt-0.5">
                        {!notification.read && (
                          <div
                            className="h-2 w-2 rounded-full bg-primary shrink-0"
                            aria-label="Unread"
                          />
                        )}
                        <Badge
                          variant={
                            NOTIFICATION_TYPE_VARIANTS[notification.type] ??
                            "outline"
                          }
                          className="text-[10px] shrink-0"
                        >
                          {NOTIFICATION_TYPE_LABELS[notification.type] ??
                            notification.type}
                        </Badge>
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="font-medium text-sm">
                          {notification.title}
                        </p>
                        <p className="text-sm text-muted-foreground mt-1">
                          {notification.message}
                        </p>
                        <p className="text-xs text-muted-foreground mt-2">
                          {formatRelativeTime(notification.createdAt)}
                        </p>
                      </div>
                      <div
                        className="flex items-center gap-1 shrink-0"
                        onClick={(e) => e.stopPropagation()}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        {!notification.read && (
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            className="h-8 w-8"
                            onClick={() =>
                              markAsReadMutation.mutate({
                                id: notification.id,
                              })
                            }
                            disabled={isMarkingThis || isDeletingThis}
                            title="Mark as read"
                            aria-label="Mark as read"
                          >
                            {isMarkingThis ? (
                              <Loader2 className="h-4 w-4 animate-spin" />
                            ) : (
                              <CheckCheck className="h-4 w-4" />
                            )}
                          </Button>
                        )}
                        <AlertDialog>
                          <AlertDialogTrigger asChild>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              title="Delete notification"
                              aria-label="Delete notification"
                              disabled={isDeletingThis}
                            >
                              {isDeletingThis ? (
                                <Loader2 className="h-4 w-4 animate-spin" />
                              ) : (
                                <Trash2 className="h-4 w-4" />
                              )}
                            </Button>
                          </AlertDialogTrigger>
                          <AlertDialogContent>
                            <AlertDialogHeader>
                              <AlertDialogTitle>
                                Delete notification?
                              </AlertDialogTitle>
                              <AlertDialogDescription>
                                This will permanently remove this notification.
                              </AlertDialogDescription>
                            </AlertDialogHeader>
                            <AlertDialogFooter>
                              <AlertDialogCancel disabled={isDeletingThis}>
                                Cancel
                              </AlertDialogCancel>
                              <AlertDialogAction
                                disabled={isDeletingThis}
                                onClick={() =>
                                  deleteMutation.mutate({
                                    id: notification.id,
                                  })
                                }
                              >
                                {isDeletingThis ? "Deleting..." : "Delete"}
                              </AlertDialogAction>
                            </AlertDialogFooter>
                          </AlertDialogContent>
                        </AlertDialog>
                        {href && (
                          <ChevronRight
                            className="h-4 w-4 text-muted-foreground"
                            aria-hidden="true"
                          />
                        )}
                      </div>
                    </div>
                  </CardContent>
                </Card>
              );
            })}
          </div>

          {/* Pagination */}
          {!isFiltered && data.totalPages > 1 && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-4">
              <p className="text-sm text-muted-foreground">
                Page {data.page} of {data.totalPages} ({data.total} total)
              </p>
              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                >
                  <ChevronLeft className="h-4 w-4 mr-1" />
                  Previous
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={!data.hasMore}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next
                  <ChevronRight className="h-4 w-4 ml-1" />
                </Button>
              </div>
            </div>
          )}
        </>
      ) : (
        <Card>
          <CardContent className="py-12 text-center">
            <Bell className="mx-auto h-12 w-12 text-muted-foreground/50" />
            <h3 className="mt-4 text-lg font-medium">
              {isFiltered
                ? "No notifications match this filter"
                : "No notifications"}
            </h3>
            <p className="mt-1 text-sm text-muted-foreground">
              {isFiltered
                ? "Switch back to All to see your complete notification history."
                : "When you receive notifications, they will appear here."}
            </p>
            {isFiltered && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-4"
                onClick={() => setActiveFilter("all")}
              >
                Show all notifications
              </Button>
            )}
          </CardContent>
        </Card>
      )}
    </div>
  );
}

