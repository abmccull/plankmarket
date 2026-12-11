import type { ComponentType } from "react";
import {
  BarChart3,
  BookOpen,
  Bot,
  Calculator,
  ClipboardList,
  Clock,
  CreditCard,
  Crown,
  Database,
  FileSpreadsheet,
  FileText,
  Handshake,
  Heart,
  LayoutDashboard,
  List,
  MessageSquare,
  Package,
  PackageOpen,
  Plus,
  Search,
  Settings,
  Shield,
  ShoppingCart,
  SlidersHorizontal,
  Store,
  TrendingUp,
  User,
  Users,
  Wallet,
  Warehouse,
} from "lucide-react";

export interface NavItem {
  title: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
  badge?: string;
}

export interface NavSection {
  label: string;
  items: NavItem[];
}

export const sellerNavSections: NavSection[] = [
  {
    label: "Overview",
    items: [
      { title: "Dashboard", href: "/seller", icon: LayoutDashboard },
      { title: "Analytics", href: "/seller/analytics", icon: BarChart3 },
    ],
  },
  {
    label: "Inventory",
    items: [
      { title: "My Listings", href: "/seller/listings", icon: List },
      { title: "Create Listing", href: "/seller/listings/new", icon: Plus },
      {
        title: "Bulk Upload",
        href: "/seller/listings/bulk-upload",
        icon: FileSpreadsheet,
        badge: "Pro",
      },
      { title: "Warehouses", href: "/seller/warehouses", icon: Warehouse },
      { title: "Inventory Feeds", href: "/seller/inventory", icon: Database },
    ],
  },
  {
    label: "Deals & Orders",
    items: [
      { title: "Orders", href: "/seller/orders", icon: Package },
      { title: "Offers", href: "/offers", icon: Handshake },
      { title: "Messages", href: "/messages", icon: MessageSquare },
      { title: "Samples", href: "/seller/samples", icon: PackageOpen },
      {
        title: "Request Board",
        href: "/seller/request-board",
        icon: ClipboardList,
      },
    ],
  },
  {
    label: "Growth & Pro",
    items: [
      { title: "Buyer CRM", href: "/seller/crm", icon: Users, badge: "Pro" },
      {
        title: "Follow-ups",
        href: "/seller/followups",
        icon: Clock,
        badge: "Pro",
      },
      {
        title: "Market Intel",
        href: "/seller/market",
        icon: TrendingUp,
        badge: "Pro",
      },
      { title: "AI Agent", href: "/settings/agent", icon: Bot, badge: "Pro" },
    ],
  },
  {
    label: "Account",
    items: [
      { title: "Payments", href: "/seller/payments", icon: Wallet },
      { title: "Preferences", href: "/preferences", icon: SlidersHorizontal },
      { title: "Subscription", href: "/settings/subscription", icon: Crown },
      { title: "Settings", href: "/seller/settings", icon: Settings },
    ],
  },
];

export const buyerNavSections: NavSection[] = [
  {
    label: "Overview",
    items: [{ title: "Dashboard", href: "/buyer", icon: LayoutDashboard }],
  },
  {
    label: "Buying & Deals",
    items: [
      { title: "My Orders", href: "/buyer/orders", icon: ShoppingCart },
      { title: "Offers", href: "/offers", icon: Handshake },
      { title: "Messages", href: "/messages", icon: MessageSquare },
      { title: "Samples", href: "/buyer/samples", icon: PackageOpen },
      { title: "My Requests", href: "/buyer/requests", icon: FileText },
    ],
  },
  {
    label: "Discovery & Tools",
    items: [
      { title: "Watchlist", href: "/buyer/watchlist", icon: Heart },
      { title: "Saved Searches", href: "/buyer/saved-searches", icon: Search },
      { title: "AI Agent", href: "/settings/agent", icon: Bot, badge: "Pro" },
    ],
  },
  {
    label: "Account",
    items: [
      { title: "Preferences", href: "/preferences", icon: SlidersHorizontal },
      { title: "Subscription", href: "/settings/subscription", icon: Crown },
      { title: "Settings", href: "/buyer/settings", icon: Settings },
    ],
  },
];

export const browseListingsNavItem: NavItem = {
  title: "Browse Listings",
  href: "/listings",
  icon: Store,
};

export const adminPanelNavItem: NavItem = {
  title: "Admin Panel",
  href: "/admin",
  icon: Shield,
};

export const publicMobileNavItems: NavItem[] = [
  { title: "Browse", href: "/listings", icon: Search },
  { title: "Sell Inventory", href: "/for-sellers", icon: Package },
  { title: "How It Works", href: "/how-it-works", icon: LayoutDashboard },
  { title: "Pricing", href: "/pricing", icon: CreditCard },
  {
    title: "Inventory Calculator",
    href: "/tools/carrying-cost-calculator",
    icon: Calculator,
  },
  { title: "Blog", href: "/blog", icon: BookOpen },
  { title: "Pro", href: "/pro", icon: Crown, badge: "Pro" },
  {
    title: "Create Buyer Account",
    href: "/register?role=buyer",
    icon: ShoppingCart,
  },
  { title: "Sign In", href: "/login", icon: User },
];

export function flattenNavSections(sections: readonly NavSection[]): NavItem[] {
  return sections.flatMap((section) => section.items);
}

export function isNavItemActive(
  pathname: string,
  itemHref: string,
  allItems: readonly NavItem[],
): boolean {
  const cleanHref = itemHref.split("?")[0] ?? itemHref;
  if (pathname === cleanHref) {
    return true;
  }
  if (
    cleanHref === "/" ||
    cleanHref === "/seller" ||
    cleanHref === "/buyer" ||
    cleanHref === "/admin"
  ) {
    return false;
  }
  if (!pathname.startsWith(`${cleanHref}/`)) {
    return false;
  }
  return !allItems.some((other) => {
    const otherHref = other.href.split("?")[0] ?? other.href;
    return (
      otherHref !== cleanHref &&
      otherHref.startsWith(`${cleanHref}/`) &&
      (pathname === otherHref || pathname.startsWith(`${otherHref}/`))
    );
  });
}
