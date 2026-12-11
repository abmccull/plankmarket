"use client";

import Link from "next/link";
import { useAuthStore } from "@/lib/stores/auth-store";
import { trpc } from "@/lib/trpc/client";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Sheet,
  SheetContent,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { MobileNav } from "@/components/layout/mobile-nav";
import {
  Search,
  User,
  LogOut,
  LayoutDashboard,
  Settings,
  Heart,
  Package,
  Menu,
  Bell,
  ChevronRight,
  Crown,
  Shield,
} from "lucide-react";
import { useProStatus } from "@/hooks/use-pro-status";
import { Logo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/client";
import { usePathname, useRouter } from "next/navigation";
import { getDashboardPath } from "@/lib/auth/roles";
import { cn, formatRelativeTime, getErrorMessage, truncate } from "@/lib/utils";
import { getNotificationHref } from "@/lib/utils/notification-href";
import { toast } from "sonner";

export function Header() {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const { isPro } = useProStatus();
  const sellHref =
    isAuthenticated && (user?.role === "seller" || user?.role === "admin")
      ? "/seller/listings/new"
      : "/for-sellers";
  const proHref = isPro ? "/settings/subscription" : "/pro";
  const canLoadNotifications = Boolean(isAuthenticated && user);

  const isNavLinkActive = (href: string) =>
    pathname === href || pathname.startsWith(`${href}/`);

  // Notification data - only fetch when authenticated
  const { data: unreadData } = trpc.notification.getUnreadCount.useQuery(
    undefined,
    {
      enabled: canLoadNotifications,
      refetchInterval: canLoadNotifications ? 30000 : false,
      retry: false,
    }
  );
  const { data: latestNotifications } = trpc.notification.getLatest.useQuery(
    { limit: 5 },
    { enabled: canLoadNotifications, retry: false }
  );
  const utils = trpc.useUtils();
  const invalidateNotifications = () => {
    utils.notification.getUnreadCount.invalidate();
    utils.notification.getLatest.invalidate();
    utils.notification.getMyNotifications.invalidate();
  };

  const markAsReadMutation = trpc.notification.markAsRead.useMutation({
    onSuccess: invalidateNotifications,
  });
  const markAllAsReadMutation = trpc.notification.markAllAsRead.useMutation({
    onSuccess: invalidateNotifications,
  });
  const clearReadMutation = trpc.notification.clearRead.useMutation({
    onSuccess: invalidateNotifications,
  });

  const unreadCount = unreadData?.count ?? 0;
  const isClearingNotifications =
    clearReadMutation.isPending || markAllAsReadMutation.isPending;

  const handleClearAll = async () => {
    try {
      if (unreadCount > 0) {
        await markAllAsReadMutation.mutateAsync();
      }
      await clearReadMutation.mutateAsync();
    } catch (error) {
      toast.error(getErrorMessage(error, "Failed to clear notifications"));
    }
  };

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    // Clear tRPC cache so next login doesn't see stale data
    await utils.invalidate();
    useAuthStore.getState().logout();
    router.push("/");
    router.refresh();
  };

  return (
    <header className="sticky top-0 z-50 w-full border-b border-border bg-background shadow-elevation-xs">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded focus:bg-white focus:px-4 focus:py-2 focus:text-black focus:shadow-lg focus:outline-2 focus:outline-offset-2"
      >
        Skip to main content
      </a>
      <div className="container mx-auto flex h-16 items-center justify-between px-4">
        {/* Mobile Menu Button */}
        <Sheet>
          <SheetTrigger asChild>
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              aria-label="Open navigation menu"
            >
              <Menu className="h-6 w-6" />
            </Button>
          </SheetTrigger>
          <SheetContent side="left">
            <SheetTitle className="sr-only">Navigation Menu</SheetTitle>
            <MobileNav />
          </SheetContent>
        </Sheet>

        {/* Single Logo instance avoids duplicate priority image preloads */}
        <Link href="/" aria-label="PlankMarket home" className="shrink-0">
          <Logo
            variant="full"
            size="md"
            className="origin-left scale-90 sm:scale-100"
          />
        </Link>

        {/* Navigation */}
        <nav
          className="hidden items-center gap-6 lg:flex"
          aria-label="Primary navigation"
        >
          {[
            { href: "/listings", label: "Browse" },
            { href: sellHref, label: "Sell Inventory" },
            { href: "/how-it-works", label: "How It Works" },
            { href: "/pricing", label: "Pricing" },
            { href: "/blog", label: "Blog" },
          ].map((link) => {
            const active = isNavLinkActive(link.href);
            return (
              <Link
                key={link.href}
                href={link.href}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "link-animated text-sm font-medium transition-colors",
                  active
                    ? "text-foreground font-semibold"
                    : "text-muted-foreground hover:text-foreground"
                )}
              >
                {link.label}
              </Link>
            );
          })}
          <Link
            href={proHref}
            aria-current={isNavLinkActive(proHref) ? "page" : undefined}
            className="inline-flex items-center gap-1.5 rounded-full bg-gradient-to-b from-amber-400 to-amber-500 px-3 py-1 text-xs font-semibold text-amber-950 shadow-sm transition-all hover:brightness-110"
          >
            <Crown className="h-3 w-3" aria-hidden="true" />
            Pro
          </Link>
        </nav>

        {/* Right side */}
        <div className="flex items-center gap-3">
          <Button
            asChild
            variant="ghost"
            size="icon"
            className="hidden text-muted-foreground hover:text-foreground md:flex"
          >
            <Link href="/listings" aria-label="Search listings">
              <Search className="h-4 w-4" />
            </Link>
          </Button>

          {isLoading ? (
            <div
              role="status"
              aria-live="polite"
              aria-label="Checking account session"
              className="flex items-center gap-2"
            >
              <span className="sr-only">Checking account session</span>
              <span
                aria-hidden="true"
                className="h-9 w-9 animate-pulse rounded-full bg-muted"
              />
              <span
                aria-hidden="true"
                className="hidden h-9 w-24 animate-pulse rounded-lg bg-muted sm:block"
              />
            </div>
          ) : isAuthenticated && user ? (
            <>
              {user.role === "buyer" && (
                <Button
                  asChild
                  variant="ghost"
                  size="icon"
                  className="text-muted-foreground hover:text-foreground"
                >
                  <Link href="/buyer/watchlist" aria-label="Watchlist">
                    <Heart className="h-4 w-4" />
                  </Link>
                </Button>
              )}

              {/* Notification Bell */}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="relative text-muted-foreground hover:text-foreground"
                    aria-label={
                      unreadCount > 0
                        ? `Notifications (${unreadCount} unread)`
                        : "Notifications"
                    }
                  >
                    <Bell className="h-4 w-4" aria-hidden="true" />
                    {unreadCount > 0 && (
                      <span
                        aria-hidden="true"
                        className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white"
                      >
                        {unreadCount > 99 ? "99+" : unreadCount}
                      </span>
                    )}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                  align="end"
                  className="max-h-[70vh] w-[calc(100vw-2rem)] overflow-y-auto sm:w-80"
                >
                  <DropdownMenuLabel className="flex items-center justify-between">
                    <span>Notifications</span>
                    <div className="flex items-center gap-2">
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            markAllAsReadMutation.mutate();
                          }}
                          disabled={isClearingNotifications}
                          className="text-xs font-normal text-primary hover:underline disabled:opacity-50"
                        >
                          Mark all read
                        </button>
                      )}
                      {latestNotifications && latestNotifications.length > 0 && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.preventDefault();
                            void handleClearAll();
                          }}
                          className="text-xs font-normal text-destructive hover:underline disabled:opacity-50"
                          disabled={isClearingNotifications}
                        >
                          Clear all
                        </button>
                      )}
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {latestNotifications && latestNotifications.length > 0 ? (
                    <>
                      {latestNotifications.map((notification) => (
                        <DropdownMenuItem
                          key={notification.id}
                          className="flex cursor-pointer items-start gap-3 py-3"
                          onClick={() => {
                            if (!notification.read) {
                              markAsReadMutation.mutate({
                                id: notification.id,
                              });
                            }
                            const href = getNotificationHref(
                              notification,
                              user?.role
                            );
                            if (href) {
                              router.push(href);
                            }
                          }}
                        >
                          <div className="mt-0.5">
                            {!notification.read ? (
                              <div className="h-2 w-2 rounded-full bg-primary" />
                            ) : (
                              <div className="h-2 w-2" />
                            )}
                          </div>
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium leading-tight">
                              {notification.title}
                            </p>
                            <p className="mt-0.5 text-xs leading-tight text-muted-foreground">
                              {truncate(notification.message, 80)}
                            </p>
                            <p className="mt-1 text-xs text-muted-foreground">
                              {formatRelativeTime(notification.createdAt)}
                            </p>
                          </div>
                          {getNotificationHref(notification, user?.role) && (
                            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                          )}
                        </DropdownMenuItem>
                      ))}
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        className="cursor-pointer justify-center text-sm text-primary"
                        onClick={() => router.push("/notifications")}
                      >
                        View all notifications
                      </DropdownMenuItem>
                    </>
                  ) : (
                    <div className="py-6 text-center text-sm text-muted-foreground">
                      No notifications yet
                    </div>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>

              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    className="flex items-center gap-2 text-foreground hover:bg-muted"
                    aria-label="Open user menu"
                  >
                    <div className="flex h-8 w-8 items-center justify-center rounded-full bg-primary/10">
                      <User className="h-4 w-4 text-primary" aria-hidden="true" />
                    </div>
                    <span className="hidden text-sm md:inline">{user.name}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel>
                    <div className="flex flex-col">
                      <span>{user.name}</span>
                      <span className="text-xs font-normal text-muted-foreground">
                        {user.email}
                      </span>
                    </div>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  {user.role === "admin" ? (
                    <DropdownMenuItem onClick={() => router.push("/admin")}>
                      <Shield className="mr-2 h-4 w-4" />
                      Admin Panel
                    </DropdownMenuItem>
                  ) : (
                    <DropdownMenuItem
                      onClick={() => router.push(getDashboardPath(user.role))}
                    >
                      <LayoutDashboard className="mr-2 h-4 w-4" />
                      Dashboard
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem
                    onClick={() =>
                      router.push(`${getDashboardPath(user.role)}/orders`)
                    }
                  >
                    <Package className="mr-2 h-4 w-4" />
                    Orders
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() => router.push("/notifications")}
                  >
                    <Bell className="mr-2 h-4 w-4" />
                    Notifications
                    {unreadCount > 0 && (
                      <span className="ml-auto rounded-full bg-primary px-1.5 py-0.5 text-xs text-primary-foreground">
                        {unreadCount}
                      </span>
                    )}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    onClick={() =>
                      router.push(`${getDashboardPath(user.role)}/settings`)
                    }
                  >
                    <Settings className="mr-2 h-4 w-4" />
                    Settings
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={handleLogout}>
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                asChild
                variant="ghost"
                size="sm"
                className="hidden text-muted-foreground hover:text-foreground sm:inline-flex"
              >
                <Link href="/login">Sign in</Link>
              </Button>
              <Button asChild size="sm">
                <Link href="/register">Create Account</Link>
              </Button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
