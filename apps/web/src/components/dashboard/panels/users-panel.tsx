"use client";

import { Search, Shield, Users } from "lucide-react";
import * as React from "react";

import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
} from "@/components/dashboard/panel-shell";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPatch, queryString } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import {
  ROLE_DESCRIPTION,
  ROLE_LABEL,
  USER_ROLES,
  isUserRole,
  type UserRole,
} from "@/lib/permissions";
import type { PlatformUser } from "@/lib/types";
import { cn, formatDate } from "@/lib/utils";

const PAGE_SIZE = 20;

const ROLE_BADGE: Record<UserRole, "default" | "info" | "accent" | "secondary"> = {
  admin: "default",
  content_manager: "accent",
  instructor: "info",
  student: "secondary",
};

interface ListResponse {
  data: PlatformUser[];
  meta: { page: number; pageSize: number; total: number };
}

/**
 * Users & roles — Admin only.
 *
 * The one panel that writes to Better Auth's tables rather than Strapi's, and
 * the ongoing path for the promotion that `npm run set-role` bootstraps.
 */
export function UsersPanel({ viewerId }: { viewerId: string }) {
  const toast = useToast();

  /*
   * Search, filter and page live in ONE object so narrowing the list resets the
   * page in the same update. Held apart, a filter change would leave `page` at
   * 4 for a result set that now has one page — an empty list that reads as a
   * bug rather than as a filter.
   */
  const [query, setQuery] = React.useState({ search: "", role: "all" as UserRole | "all", page: 1 });
  const debouncedSearch = useDebounced(query.search);
  const [savingId, setSavingId] = React.useState<string | null>(null);
  const [reloadKey, setReloadKey] = React.useState(0);

  const params = { search: debouncedSearch, role: query.role, page: query.page, pageSize: PAGE_SIZE };
  const { data, error, loading, staleData } = useAsyncData(
    `users:${reloadKey}:${JSON.stringify(params)}`,
    () => apiGet<ListResponse>(`/api/users${queryString(params)}`),
    "Could not load users.",
  );

  // The previous page stays on screen while the next one loads, so the panel
  // does not blink back to skeletons on every keystroke.
  const shown = data ?? staleData;
  // Memoised so the identity is stable across renders — the stat band derives
  // from it, and a fresh array each render would recompute on every keystroke.
  const users = React.useMemo(() => shown?.data ?? [], [shown]);
  const total = shown?.meta.total ?? 0;

  async function changeRole(user: PlatformUser, role: UserRole) {
    setSavingId(user.id);
    try {
      await apiPatch(`/api/users/${user.id}/role`, { role });
      toast.add("success", `${user.name ?? user.email} is now ${ROLE_LABEL[role]}.`);
      setReloadKey((key) => key + 1);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not change that role.",
      );
    } finally {
      setSavingId(null);
    }
  }

  const roleCounts = React.useMemo(() => {
    const counts: Record<string, number> = {};
    for (const user of users) counts[user.role] = (counts[user.role] ?? 0) + 1;
    return counts;
  }, [users]);

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered = debouncedSearch !== "" || query.role !== "all";

  if (error) {
    return <PanelErrorState message={error} onRetry={() => setReloadKey((k) => k + 1)} />;
  }

  return (
    <PanelShell
      scrollLocked={loading && users.length === 0}
      footer={
        pageCount > 1 ? (
          <Pagination
            page={query.page}
            pageCount={pageCount}
            total={total}
            onChange={(page) => setQuery((current) => ({ ...current, page }))}
          />
        ) : undefined
      }
    >
      <div className="bg-card">
        <BandHeading title="Accounts" icon={Users} count={total} />
        {/*
         * The band answers "what is on the platform overall"; the list answers
         * "which rows match". It deliberately ignores the search and filter —
         * a total that moves as you type is not a total.
         */}
        <OverviewStats
          columns={4}
          stats={USER_ROLES.map((role) => ({
            label: ROLE_LABEL[role],
            value: roleCounts[role] ?? 0,
            detail: "on this page",
            icon: role === "admin" ? Shield : Users,
            accent:
              role === "admin"
                ? "primary"
                : role === "content_manager"
                  ? "violet"
                  : role === "instructor"
                    ? "sky"
                    : "neutral",
          }))}
        />
      </div>

      <div className="sticky top-0 z-20 bg-surface-panel">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={query.search}
              onChange={(event) =>
                setQuery((current) => ({ ...current, search: event.target.value, page: 1 }))
              }
              placeholder="Search by name or email"
              className="h-9 pl-8"
            />
          </div>
          <select
            value={query.role}
            onChange={(event) => {
              const value = event.target.value;
              setQuery((current) => ({
                ...current,
                role: value === "all" || !isUserRole(value) ? "all" : value,
                page: 1,
              }));
            }}
            className="h-9 shrink-0 cursor-pointer rounded-md border border-input bg-input/30 px-2 text-sm text-foreground"
          >
            <option value="all">All roles</option>
            {USER_ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABEL[role]}
              </option>
            ))}
          </select>
        </div>

        <div className="flex h-10 items-center gap-2.5 bg-surface-panel px-3">
          <span className="flex min-w-0 flex-1 text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
            User
          </span>
          <span className="hidden w-40 shrink-0 text-[11px] font-semibold tracking-wide text-text-subtle uppercase sm:block">
            Role
          </span>
          <span className="hidden w-24 shrink-0 text-[11px] font-semibold tracking-wide text-text-subtle uppercase lg:block">
            Joined
          </span>
        </div>
      </div>

      {loading && users.length === 0 ? (
        <RowSkeletons />
      ) : users.length === 0 ? (
        <PanelEmptyState
          icon={Users}
          title={filtered ? "No users match those filters" : "No users yet"}
          hint={
            filtered
              ? "Try a different search or role."
              : "Accounts appear here as soon as people sign up."
          }
        />
      ) : (
        <ul>
          {users.map((user) => (
            <li
              key={user.id}
              className="group flex min-h-15 items-center gap-2.5 px-3 py-2.5 transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
            >
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">
                {(user.name ?? user.email).slice(0, 2).toUpperCase()}
              </span>

              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium text-foreground">
                  {user.name ?? "Unnamed"}
                  {user.id === viewerId && (
                    <span className="ml-1.5 text-[11px] font-normal text-text-subtle">(you)</span>
                  )}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-text-subtle">{user.email}</p>
                <p className="mt-0.5 truncate text-[11px] text-text-subtle sm:hidden">
                  {ROLE_LABEL[(isUserRole(user.role) ? user.role : "student") as UserRole]}
                </p>
              </div>

              <div className="hidden w-40 shrink-0 sm:block">
                <select
                  value={user.role}
                  disabled={savingId === user.id || user.id === viewerId}
                  title={
                    user.id === viewerId
                      ? "You cannot change your own role. Ask another admin."
                      : ROLE_DESCRIPTION[
                          (isUserRole(user.role) ? user.role : "student") as UserRole
                        ]
                  }
                  onChange={(event) => {
                    const value = event.target.value;
                    if (isUserRole(value)) void changeRole(user, value);
                  }}
                  className={cn(
                    "h-8 w-full cursor-pointer rounded-md border border-input bg-input/30 px-2 text-xs text-foreground transition-colors",
                    "disabled:cursor-not-allowed disabled:opacity-60",
                  )}
                >
                  {USER_ROLES.map((role) => (
                    <option key={role} value={role}>
                      {ROLE_LABEL[role]}
                    </option>
                  ))}
                </select>
              </div>

              <span className="hidden w-24 shrink-0 text-xs text-text-subtle lg:block">
                {formatDate(user.createdAt)}
              </span>

              <Badge
                variant={ROLE_BADGE[(isUserRole(user.role) ? user.role : "student") as UserRole]}
                className="hidden shrink-0 md:inline-flex lg:hidden"
              >
                {ROLE_LABEL[(isUserRole(user.role) ? user.role : "student") as UserRole]}
              </Badge>
            </li>
          ))}
        </ul>
      )}
    </PanelShell>
  );
}

function RowSkeletons() {
  return (
    <ul>
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="flex min-h-15 items-center gap-2.5 px-3 py-2.5">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-skeleton-strong" />
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-40 animate-pulse rounded bg-skeleton" />
            <span className="mt-2 block h-2.5 w-56 animate-pulse rounded bg-skeleton" />
          </span>
          <span className="hidden h-8 w-40 shrink-0 animate-pulse rounded bg-skeleton sm:block" />
        </li>
      ))}
    </ul>
  );
}

export function Pagination({
  page,
  pageCount,
  total,
  onChange,
}: {
  page: number;
  pageCount: number;
  total: number;
  onChange: (page: number) => void;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <p className="text-xs text-text-subtle">
        Page {page} of {pageCount} · {total} total
      </p>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="h-8 cursor-pointer rounded-md border border-input bg-input/30 px-3 text-xs font-medium transition-colors hover:bg-input/50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Previous
        </button>
        <button
          type="button"
          disabled={page >= pageCount}
          onClick={() => onChange(page + 1)}
          className="h-8 cursor-pointer rounded-md border border-input bg-input/30 px-3 text-xs font-medium transition-colors hover:bg-input/50 disabled:cursor-not-allowed disabled:opacity-40"
        >
          Next
        </button>
      </div>
    </div>
  );
}
