"use client";

import { adminItems } from "@/lib/admin-navigation";

import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useAuthStore } from "@/lib/stores/auth-store";
import { trpc } from "@/lib/trpc/client";
import { SheetClose } from "@/components/ui/sheet";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Logo } from "@/components/brand/logo";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import { LayoutDashboard, LogOut, User } from "lucide-react";
import {
  adminPanelNavItem,
  browseListingsNavItem,
  buyerNavSections,
  flattenNavSections,
  isNavItemActive,
  publicMobileNavItems,
  sellerNavSections,
  type NavItem,
  type NavSection,
} from "@/lib/navigation";

const protectedNavPrefixes = [
  "/admin",
  "/buyer",
  "/messages",
  "/notifications",
  "/offers",
  "/preferences",
  "/seller",
  "/settings/agent",
  "/settings/subscription",
];

function isProtectedNavRoute(pathname: string) {
  return protectedNavPrefixes.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`),
  );
}

interface ProtectedNavShellProps {
  title: string;
  description: string;
}

function ProtectedNavShell({ title, description }: ProtectedNavShellProps) {
  return (
    <nav className="flex h-full flex-col" aria-label="Mobile navigation">
      <div className="mb-4">
        <Logo variant="full" size="sm" />
      </div>
      <div
        role="status"
        aria-live="polite"
        className="rounded-2xl border border-border/60 bg-gradient-to-br from-background via-background to-muted/30 p-4 shadow-sm"
      >
        <div className="flex items-start gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-primary">
            <LayoutDashboard className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">{title}</p>
            <p className="mt-1 text-xs leading-5 text-muted-foreground">
              {description}
            </p>
          </div>
        </div>
      </div>
      <div className="mt-4 flex-1 space-y-2" aria-hidden="true">
        <div className="h-11 animate-pulse rounded-xl bg-muted/60" />
        <div className="h-11 animate-pulse rounded-xl bg-muted/50" />
        <div className="h-11 animate-pulse rounded-xl bg-muted/40" />
        <div className="h-11 animate-pulse rounded-xl bg-muted/30" />
      </div>
    </nav>
  );
}

export function MobileNav() {
  const { user, isAuthenticated, isLoading } = useAuthStore();
  const router = useRouter();
  const pathname = usePathname();
  const isProtectedRoute = isProtectedNavRoute(pathname);

  const utils = trpc.useUtils();

  const handleLogout = async () => {
    const supabase = createClient();
    await supabase.auth.signOut();
    // Clear tRPC cache so next login doesn't see stale data
    await utils.invalidate();
    useAuthStore.getState().logout();
    router.push("/");
    router.refresh();
  };

  if (isProtectedRoute && isLoading) {
    return (
      <ProtectedNavShell
        title="Checking access"
        description="We’re syncing your dashboard session before showing protected navigation."
      />
    );
  }

  if (isProtectedRoute && !user) {
    return (
      <ProtectedNavShell
        title="Secure dashboard"
        description="Your session is being handed back to sign in so the protected workspace stays accurate."
      />
    );
  }

  const getNavSections = (): NavSection[] => {
    if (!isAuthenticated || !user) {
      return [{ label: "", items: publicMobileNavItems }];
    }

    const isAdminUser = user.role === "admin";
    const isOnAdminRoute = pathname.startsWith("/admin");
    const isOnSellerRoute = pathname.startsWith("/seller");
    const isOnBuyerRoute = pathname.startsWith("/buyer");
    const isSeller = user.role === "seller";

    if (isAdminUser && isOnAdminRoute) {
      return [
        {
          label: "Marketplace",
          items: [browseListingsNavItem],
        },
        {
          label: "Admin",
          items: adminItems as NavItem[],
        },
      ];
    }

    const workspaceSections = isAdminUser
      ? isOnSellerRoute || !isOnBuyerRoute
        ? sellerNavSections
        : buyerNavSections
      : isSeller
        ? sellerNavSections
        : buyerNavSections;

    const topItems: NavItem[] = isAdminUser
      ? [adminPanelNavItem, browseListingsNavItem]
      : [browseListingsNavItem];

    return [
      { label: "Marketplace", items: topItems },
      ...workspaceSections,
    ];
  };

  const navSections = getNavSections();
  const allNavItems = flattenNavSections(navSections);

  return (
    <nav className="flex h-full flex-col" aria-label="Mobile navigation">
      <div className="mb-4">
        <Logo variant="full" size="sm" />
      </div>

      {/* User Info Section */}
      {isAuthenticated && user && (
        <div className="mb-4 border-b pb-4">
          <div className="mb-2 flex items-center gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-gradient-to-br from-primary/10 to-secondary/10">
              <User className="h-5 w-5 text-primary" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-foreground">
                {user.businessName || user.name}
              </p>
              <p className="truncate text-xs text-muted-foreground">
                {user.email}
              </p>
            </div>
          </div>
          <div className="inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold">
            {user.role.charAt(0).toUpperCase() + user.role.slice(1)}
          </div>
        </div>
      )}

      {/* Navigation Sections */}
      <div className="flex-1 overflow-y-auto">
        <div className="flex flex-col gap-3">
          {navSections.map((section, idx) => (
            <div
              key={section.label || idx}
              className={cn(idx > 0 && section.label && "border-t pt-3")}
            >
              {section.label && (
                <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  {section.label}
                </p>
              )}
              <div className="flex flex-col gap-1">
                {section.items.map((item) => {
                  const isActive = isNavItemActive(
                    pathname,
                    item.href,
                    allNavItems,
                  );

                  return (
                    <SheetClose asChild key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={isActive ? "page" : undefined}
                        className={cn(
                          "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                          isActive
                            ? "bg-secondary text-secondary-foreground"
                            : "text-foreground hover:bg-accent hover:text-accent-foreground"
                        )}
                      >
                        <item.icon className="h-5 w-5 shrink-0" aria-hidden="true" />
                        <span className="truncate">{item.title}</span>
                        {item.badge && (
                          <Badge
                            variant="outline"
                            className="ml-auto border-amber-300 bg-amber-50 text-[10px] font-semibold uppercase tracking-wide text-amber-800"
                          >
                            {item.badge}
                          </Badge>
                        )}
                      </Link>
                    </SheetClose>
                  );
                })}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Logout Button */}
      {isAuthenticated && (
        <div className="mt-4 border-t pt-4">
          <Button
            type="button"
            variant="outline"
            className="w-full justify-start"
            onClick={handleLogout}
          >
            <LogOut className="mr-2 h-4 w-4" aria-hidden="true" />
            Sign out
          </Button>
        </div>
      )}
    </nav>
  );
}
