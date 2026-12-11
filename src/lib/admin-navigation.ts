import type { ComponentType } from "react";
import {
  LayoutDashboard,
  TrendingUp,
  Users,
  List,
  ShoppingBag,
  Truck,
  ShieldCheck,
  ShieldAlert,
  ScrollText,
  MessageSquare,
  Settings,
  Megaphone,
  Scale,
  Wrench,
  Database,
} from "lucide-react";
import { FEATURES } from "@/lib/feature-flags";

export interface AdminNavigationItem {
  title: string;
  href: string;
  icon: ComponentType<{ className?: string }>;
}

export const adminItems: AdminNavigationItem[] = [
  { title: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { title: "Finance", href: "/admin/finance", icon: TrendingUp },
  { title: "Users", href: "/admin/users", icon: Users },
  { title: "Listings", href: "/admin/listings", icon: List },
  { title: "Inventory", href: "/admin/inventory", icon: Database },
  { title: "Orders", href: "/admin/orders", icon: ShoppingBag },
  { title: "Shipments", href: "/admin/shipments", icon: Truck },
  { title: "Disputes", href: "/admin/disputes", icon: Scale },
  { title: "Reconciliation", href: "/admin/reconciliation", icon: Wrench },
  { title: "Verifications", href: "/admin/verifications", icon: ShieldCheck },
  { title: "Moderation", href: "/admin/moderation", icon: ShieldAlert },
  ...(FEATURES.PROMOTIONS_ENABLED
    ? [{ title: "Promotions", href: "/admin/promotions", icon: Megaphone }]
    : []),
  { title: "Feedback", href: "/admin/feedback", icon: MessageSquare },
  { title: "Audit Log", href: "/admin/audit", icon: ScrollText },
  { title: "Settings", href: "/admin/settings", icon: Settings },
];

