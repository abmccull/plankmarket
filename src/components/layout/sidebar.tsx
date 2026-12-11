"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/lib/utils";
import { useAuthStore } from "@/lib/stores/auth-store";
import { trpc } from "@/lib/trpc/client";
import { UnreadBadge } from "@/components/messaging/unread-badge";
import { Badge } from "@/components/ui/badge";
import { LayoutDashboard, Shield } from "lucide-react";
import {
  buyerNavSections,
  flattenNavSections,
  isNavItemActive,
  sellerNavSections,
} from "@/lib/navigation";

interface SidebarShellStateProps {
  title: string;
  description: string;
}

function SidebarShellState({ title, description }: SidebarShellStateProps) {
  return (
    <aside className="hidden min-h-[calc(100vh-4rem)] w-64 flex-col border-r bg-sidebar lg:flex">
      <div className="flex flex-1 flex-col gap-4 p-4">
        <div className="rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary/20 to-secondary/20 text-primary">
              <LayoutDashboard className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm font-semibold text-foreground">{title}</h2>
              <p className="text-xs text-muted-foreground">{description}</p>
            </div>
          </div>
        </div>
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-sidebar-border/70 bg-sidebar-accent/30 p-4"
        >
          <p className="text-sm font-medium text-sidebar-foreground">
            Protected navigation is loading.
          </p>
          <p className="mt-1 text-xs leading-5 text-sidebar-foreground">
            We’ll show your dashboard tools as soon as your account context is confirmed.
          </p>
        </div>
        <div className="space-y-2" aria-hidden="true">
          <div className="h-10 animate-pulse rounded-lg bg-sidebar-accent/45" />
          <div className="h-10 animate-pulse rounded-lg bg-sidebar-accent/35" />
          <div className="h-10 animate-pulse rounded-lg bg-sidebar-accent/35" />
          <div className="h-10 animate-pulse rounded-lg bg-sidebar-accent/25" />
        </div>
      </div>
    </aside>
  );
}

export function Sidebar() {
  const pathname = usePathname();
  const { user, isLoading } = useAuthStore();

  // Keep hook order stable while client auth hydrates. The request stays
  // disabled until a real dashboard user exists.
  const { data: unreadData } = trpc.message.getUnreadCount.useQuery(undefined, {
    enabled: !!user,
    retry: false,
    refetchInterval: user ? 30000 : false,
  });

  if (isLoading) {
    return (
      <SidebarShellState
        title="Checking access"
        description="Syncing your dashboard session"
      />
    );
  }

  if (!user) {
    return (
      <SidebarShellState
        title="Secure dashboard"
        description="Returning to sign in"
      />
    );
  }

  // Shared routes like /preferences, /messages, /offers, and /settings/* stay aligned
  // to the authenticated role. Admins can still inspect buyer or seller contexts.
  const isAdminUser = user.role === "admin";
  const isOnSellerRoute = pathname.startsWith("/seller");
  const isOnBuyerRoute = pathname.startsWith("/buyer");
  const isSellerContext = isAdminUser ? isOnSellerRoute || !isOnBuyerRoute : user.role === "seller";
  const sections = isSellerContext ? sellerNavSections : buyerNavSections;
  const allItems = flattenNavSections(sections);
  const isAdminActive = pathname === "/admin" || pathname.startsWith("/admin/");

  const unreadCount = unreadData?.count || 0;

  return (
    <aside
      aria-label="Dashboard navigation"
      className="hidden min-h-[calc(100vh-4rem)] w-64 shrink-0 flex-col border-r bg-sidebar lg:flex"
    >
      <nav className="flex flex-col gap-1 p-4" aria-label="Workspace sections">
        <div className="mb-3 rounded-lg bg-gradient-to-br from-primary/10 to-secondary/10 p-3">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-gradient-to-br from-primary to-secondary text-white">
              <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-foreground">
                {isAdminUser
                  ? "Admin Dashboard"
                  : isSellerContext
                    ? "Seller Dashboard"
                    : "Buyer Dashboard"}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user?.businessName || user?.name}
              </p>
            </div>
          </div>
        </div>
        {isAdminUser && (
          <Link
            href="/admin"
            aria-current={isAdminActive ? "page" : undefined}
            className={cn(
              "mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
              isAdminActive
                ? "bg-sidebar-accent text-sidebar-accent-foreground"
                : "text-sidebar-foreground hover:bg-sidebar-accent/15 hover:text-sidebar-foreground"
            )}
          >
            <Shield className="h-4 w-4 shrink-0" aria-hidden="true" />
            Admin Panel
          </Link>
        )}
        {sections.map((section, sectionIndex) => (
          <div
            key={section.label}
            className={cn(sectionIndex > 0 && "mt-3 border-t border-sidebar-border/60 pt-3")}
          >
            <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
              {section.label}
            </p>
            <div className="flex flex-col gap-0.5">
              {section.items.map((item) => {
                const isActive = isNavItemActive(pathname, item.href, allItems);
                const isMessagesItem = item.href === "/messages";
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                      isActive
                        ? "bg-sidebar-accent text-sidebar-accent-foreground"
                        : "text-sidebar-foreground hover:bg-sidebar-accent/15 hover:text-sidebar-foreground"
                    )}
                  >
                    <item.icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className="truncate">{item.title}</span>
                    {item.badge && (
                      <Badge
                        variant="outline"
                        className="ml-auto border-amber-300 bg-amber-50 text-[10px] font-semibold uppercase tracking-wide text-amber-800"
                      >
                        {item.badge}
                      </Badge>
                    )}
                    {isMessagesItem && unreadCount > 0 && (
                      <UnreadBadge count={unreadCount} className="ml-auto" />
                    )}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>
    </aside>
  );
}
