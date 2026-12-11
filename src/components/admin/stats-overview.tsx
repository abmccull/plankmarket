import Link from "next/link";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Users,
  List,
  ShoppingBag,
  DollarSign,
  ShieldCheck,
} from "lucide-react";
import { formatCurrency } from "@/lib/utils";

interface StatsOverviewProps {
  totalUsers: number;
  activeListings: number;
  totalOrders: number;
  grossMerchandiseValue: number;
  pendingVerifications: number;
}

export function StatsOverview({
  totalUsers,
  activeListings,
  totalOrders,
  grossMerchandiseValue,
  pendingVerifications,
}: StatsOverviewProps) {
  const stats = [
    {
      title: "Total Users",
      value: totalUsers.toLocaleString(),
      icon: Users,
      description: "Registered users",
      href: "/admin/users",
    },
    {
      title: "Active Listings",
      value: activeListings.toLocaleString(),
      icon: List,
      description: "Currently available",
      href: "/admin/listings",
    },
    {
      title: "Realized Orders",
      value: totalOrders.toLocaleString(),
      icon: ShoppingBag,
      description: "Paid, non-cancelled orders",
      href: "/admin/orders",
    },
    {
      title: "Gross Merchandise Value",
      value: formatCurrency(grossMerchandiseValue),
      icon: DollarSign,
      description: "Realized paid buyer order value",
      href: "/admin/finance",
    },
    {
      title: "Pending Verifications",
      value: pendingVerifications.toLocaleString(),
      icon: ShieldCheck,
      description: "Awaiting review",
      href: "/admin/verifications",
    },
  ];

  return (
    <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
      {stats.map((stat) => (
        <Link
          key={stat.title}
          href={stat.href}
          className="block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <Card className="h-full transition-colors hover:border-primary/50 hover:bg-muted/30">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">
                {stat.title}
              </CardTitle>
              <stat.icon
                className="h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stat.value}</div>
              <p className="text-xs text-muted-foreground">
                {stat.description}
              </p>
            </CardContent>
          </Card>
        </Link>
      ))}
    </div>
  );
}
