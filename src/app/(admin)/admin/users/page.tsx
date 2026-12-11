"use client";

import { useEffect, useState } from "react";
import { trpc } from "@/lib/trpc/client";
import { useAuthStore } from "@/lib/stores/auth-store";
import { DataTable, DataTableColumnHeader } from "@/components/admin/data-table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { QueryErrorState, StatePanelLoading } from "@/components/ui/state-panel";
import {
  Loader2,
  CheckCircle,
  XCircle,
  MoreHorizontal,
  Ban,
  ShieldCheck,
  Search,
  X,
} from "lucide-react";
import { formatDate, getErrorMessage } from "@/lib/utils";
import { toast } from "sonner";
import type { ColumnDef } from "@tanstack/react-table";
import type { UserRole } from "@/types";

interface AdminUserRow {
  id: string;
  name: string;
  email: string;
  businessName: string | null;
  role: UserRole;
  active: boolean;
  verified: boolean;
  verificationStatus: string;
  stripeAccountId: string | null;
  stripeOnboardingComplete: boolean;
  createdAt: Date | string;
}

export default function AdminUsersPage() {
  const { user: currentUser } = useAuthStore();
  const utils = trpc.useUtils();

  const [searchInput, setSearchInput] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState<string>("all");
  const [activeFilter, setActiveFilter] = useState<string>("all");
  const [verificationFilter, setVerificationFilter] = useState<string>("all");
  const [page, setPage] = useState(1);
  const limit = 25;

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const usersQuery = trpc.admin.getUsers.useQuery({
    query: debouncedQuery || undefined,
    role: roleFilter === "all" ? undefined : (roleFilter as UserRole),
    active:
      activeFilter === "all"
        ? undefined
        : activeFilter === "active",
    verificationStatus:
      verificationFilter === "all"
        ? undefined
        : (verificationFilter as "unverified" | "pending" | "verified" | "rejected"),
    page,
    limit,
  });

  const [suspendDialogOpen, setSuspendDialogOpen] = useState(false);
  const [unsuspendDialogOpen, setUnsuspendDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<AdminUserRow | null>(null);
  const [suspendReason, setSuspendReason] = useState("");
  const [pendingRoleChange, setPendingRoleChange] = useState<{
    user: AdminUserRow;
    nextRole: UserRole;
  } | null>(null);

  const updateRoleMutation = trpc.admin.updateUser.useMutation({
    onSuccess: () => {
      toast.success("User role updated successfully");
      void utils.admin.getUsers.invalidate();
      setPendingRoleChange(null);
    },
    onError: (error) => {
      toast.error(getErrorMessage(error, "Failed to update role"));
    },
  });

  const suspendMutation = trpc.admin.suspendUser.useMutation({
    onSuccess: () => {
      toast.success("User suspended successfully");
      void utils.admin.getUsers.invalidate();
      setSuspendDialogOpen(false);
      setSuspendReason("");
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const unsuspendMutation = trpc.admin.unsuspendUser.useMutation({
    onSuccess: () => {
      toast.success("User reinstated successfully");
      void utils.admin.getUsers.invalidate();
      setUnsuspendDialogOpen(false);
    },
    onError: (err) => {
      toast.error(getErrorMessage(err));
    },
  });

  const hasFilters = Boolean(
    searchInput ||
      roleFilter !== "all" ||
      activeFilter !== "all" ||
      verificationFilter !== "all",
  );

  const clearFilters = () => {
    setSearchInput("");
    setDebouncedQuery("");
    setRoleFilter("all");
    setActiveFilter("all");
    setVerificationFilter("all");
    setPage(1);
  };

  const columns: ColumnDef<AdminUserRow>[] = [
    {
      accessorKey: "name",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Name" />
      ),
      cell: ({ row }) => (
        <div className="space-y-0.5">
          <div className="flex items-center gap-2">
            <span className="font-medium">{row.original.name}</span>
            {row.original.id === currentUser?.id && (
              <Badge variant="outline" className="text-[10px]">
                You
              </Badge>
            )}
            {row.original.active === false && (
              <Badge variant="destructive" className="text-[10px]">
                Suspended
              </Badge>
            )}
          </div>
          {row.original.businessName && (
            <p className="text-xs text-muted-foreground">
              {row.original.businessName}
            </p>
          )}
        </div>
      ),
    },
    {
      accessorKey: "email",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Email" />
      ),
    },
    {
      accessorKey: "role",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Role" />
      ),
      cell: ({ row }) => {
        const isSelf = row.original.id === currentUser?.id;
        const isProtectedAdmin = row.original.role === "admin";
        const roleChangeDisabled = isSelf || isProtectedAdmin;

        return (
          <Select
            value={row.original.role}
            disabled={roleChangeDisabled || updateRoleMutation.isPending}
            onValueChange={(value) => {
              const nextRole = value as UserRole;
              if (nextRole === row.original.role) return;
              setPendingRoleChange({ user: row.original, nextRole });
            }}
          >
            <SelectTrigger
              className="w-full sm:w-32 h-8"
              aria-label={`Role for ${row.original.name}`}
              title={
                isSelf
                  ? "You cannot change your own role"
                  : isProtectedAdmin
                    ? "Admin accounts cannot be demoted here"
                    : undefined
              }
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="buyer">Buyer</SelectItem>
              <SelectItem value="seller">Seller</SelectItem>
              <SelectItem value="admin">Admin</SelectItem>
            </SelectContent>
          </Select>
        );
      },
    },
    {
      accessorKey: "verified",
      header: "Verified",
      cell: ({ row }) => (
        <div className="flex items-center gap-1.5">
          {row.original.verified ? (
            <CheckCircle
              className="h-4 w-4 text-green-600"
              aria-label="Verified"
            />
          ) : (
            <XCircle
              className="h-4 w-4 text-muted-foreground"
              aria-label="Not verified"
            />
          )}
          <span className="text-xs capitalize text-muted-foreground">
            {row.original.verificationStatus}
          </span>
        </div>
      ),
    },
    {
      id: "stripe",
      accessorFn: (row) =>
        row.stripeOnboardingComplete
          ? "complete"
          : row.stripeAccountId
            ? "incomplete"
            : "none",
      header: "Stripe",
      cell: ({ row }) => {
        if (row.original.stripeOnboardingComplete) {
          return <Badge variant="success">Active</Badge>;
        }
        if (row.original.stripeAccountId) {
          return <Badge variant="warning">Onboarding incomplete</Badge>;
        }
        return <Badge variant="outline">Not connected</Badge>;
      },
    },
    {
      accessorKey: "createdAt",
      header: ({ column }) => (
        <DataTableColumnHeader column={column} title="Created" />
      ),
      cell: ({ row }) => formatDate(row.original.createdAt),
    },
    {
      id: "actions",
      cell: ({ row }) => {
        const isSelf = row.original.id === currentUser?.id;
        const canSuspend =
          !isSelf &&
          row.original.active !== false &&
          row.original.role !== "admin";
        const canUnsuspend = !isSelf && row.original.active === false;

        if (!canSuspend && !canUnsuspend) {
          return null;
        }

        return (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8"
                aria-label={`Actions for ${row.original.name}`}
              >
                <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {canSuspend && (
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={() => {
                    setSelectedUser(row.original);
                    setSuspendDialogOpen(true);
                  }}
                >
                  <Ban className="mr-2 h-4 w-4" />
                  Suspend User
                </DropdownMenuItem>
              )}
              {canUnsuspend && (
                <DropdownMenuItem
                  onClick={() => {
                    setSelectedUser(row.original);
                    setUnsuspendDialogOpen(true);
                  }}
                >
                  <ShieldCheck className="mr-2 h-4 w-4" />
                  Unsuspend User
                </DropdownMenuItem>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h1 className="text-3xl font-bold">User Management</h1>
          <p className="text-muted-foreground mt-1">
            Manage registered users, verification status, and roles
          </p>
        </div>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="pt-6">
          <div className="flex flex-wrap items-end gap-3">
            <div className="min-w-[220px] flex-1 space-y-1.5">
              <Label htmlFor="userSearch" className="text-xs">
                Search name, email, or business
              </Label>
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  id="userSearch"
                  placeholder="Search users..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="pl-8"
                />
              </div>
            </div>

            <div className="w-[150px] space-y-1.5">
              <Label htmlFor="userRoleFilter" className="text-xs">
                Role
              </Label>
              <Select
                value={roleFilter}
                onValueChange={(value) => {
                  setRoleFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="userRoleFilter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All roles</SelectItem>
                  <SelectItem value="buyer">Buyer</SelectItem>
                  <SelectItem value="seller">Seller</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[160px] space-y-1.5">
              <Label htmlFor="userStatusFilter" className="text-xs">
                Account status
              </Label>
              <Select
                value={activeFilter}
                onValueChange={(value) => {
                  setActiveFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="userStatusFilter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All accounts</SelectItem>
                  <SelectItem value="active">Active</SelectItem>
                  <SelectItem value="suspended">Suspended</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="w-[170px] space-y-1.5">
              <Label htmlFor="userVerificationFilter" className="text-xs">
                Verification
              </Label>
              <Select
                value={verificationFilter}
                onValueChange={(value) => {
                  setVerificationFilter(value);
                  setPage(1);
                }}
              >
                <SelectTrigger id="userVerificationFilter">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All statuses</SelectItem>
                  <SelectItem value="verified">Verified</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="unverified">Unverified</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {hasFilters && (
              <Button variant="ghost" size="sm" onClick={clearFilters}>
                <X className="mr-1 h-4 w-4" />
                Clear
              </Button>
            )}
          </div>
        </CardContent>
      </Card>

      {usersQuery.isLoading ? (
        <StatePanelLoading label="Loading users" rows={5} />
      ) : usersQuery.isError ? (
        <QueryErrorState
          title="Users unavailable"
          description="We could not load user accounts. Retry to load the latest list."
          onRetry={() => void usersQuery.refetch()}
          isRetrying={usersQuery.isFetching}
        />
      ) : usersQuery.data ? (
        <DataTable
          columns={columns}
          data={usersQuery.data.users as AdminUserRow[]}
          serverPagination={{
            page: usersQuery.data.page,
            totalPages: usersQuery.data.totalPages,
            total: usersQuery.data.total,
            limit: usersQuery.data.limit,
            itemLabel: "users",
            onPageChange: setPage,
          }}
        />
      ) : null}

      {/* Role Change Confirmation Dialog */}
      <AlertDialog
        open={Boolean(pendingRoleChange)}
        onOpenChange={(open) => !open && setPendingRoleChange(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Confirm role change</AlertDialogTitle>
            <AlertDialogDescription>
              Change <strong>{pendingRoleChange?.user.name}</strong> (
              {pendingRoleChange?.user.email}) from{" "}
              <strong className="capitalize">
                {pendingRoleChange?.user.role}
              </strong>{" "}
              to{" "}
              <strong className="capitalize">
                {pendingRoleChange?.nextRole}
              </strong>
              ?
              {pendingRoleChange?.nextRole === "admin"
                ? " Granting Administrator access provides full platform control and requires MFA enrollment."
                : " This change updates Supabase authorization metadata and is recorded in the audit log."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={updateRoleMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (!pendingRoleChange) return;
                updateRoleMutation.mutate({
                  userId: pendingRoleChange.user.id,
                  role: pendingRoleChange.nextRole,
                });
              }}
              className={
                pendingRoleChange?.nextRole === "admin"
                  ? "bg-destructive text-destructive-foreground hover:bg-destructive/90"
                  : undefined
              }
            >
              {updateRoleMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Confirm Role Change
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Suspend User Dialog */}
      <AlertDialog open={suspendDialogOpen} onOpenChange={setSuspendDialogOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Suspend User</AlertDialogTitle>
            <AlertDialogDescription>
              This will suspend {selectedUser?.name} ({selectedUser?.email}),
              pause any active inventory feeds, and archive their active
              listings so they cannot access or sell on the platform.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <div className="space-y-2 py-2">
            <Label htmlFor="suspendReason">Reason</Label>
            <Textarea
              id="suspendReason"
              placeholder="Why is this user being suspended?"
              value={suspendReason}
              onChange={(e) => setSuspendReason(e.target.value)}
              rows={3}
            />
          </div>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setSuspendReason("")}>
              Cancel
            </AlertDialogCancel>
            <AlertDialogAction
              disabled={!suspendReason.trim() || suspendMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (selectedUser) {
                  suspendMutation.mutate({
                    userId: selectedUser.id,
                    reason: suspendReason,
                  });
                }
              }}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {suspendMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Suspend User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Unsuspend User Dialog */}
      <AlertDialog
        open={unsuspendDialogOpen}
        onOpenChange={setUnsuspendDialogOpen}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reinstate User</AlertDialogTitle>
            <AlertDialogDescription>
              This will reinstate {selectedUser?.name} ({selectedUser?.email})
              and reset their content-moderation violation counter so they
              regain normal platform access.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              disabled={unsuspendMutation.isPending}
              onClick={(e) => {
                e.preventDefault();
                if (selectedUser) {
                  unsuspendMutation.mutate({
                    userId: selectedUser.id,
                  });
                }
              }}
            >
              {unsuspendMutation.isPending && (
                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              )}
              Reinstate User
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
