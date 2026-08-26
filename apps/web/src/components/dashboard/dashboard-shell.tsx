"use client";

import { ChevronsLeft, ChevronUp, GraduationCap, LogOut, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import * as React from "react";

import { NavList } from "@/components/dashboard/nav-list";
import { PanelRouter } from "@/components/dashboard/panel-router";
import { signOut } from "@/lib/auth-client";
import { useStoredValue } from "@/lib/hooks";
import {
  getMenuItems,
  getMenuItemById,
  getParentItem,
  resolveSelectedItem,
  type MenuAction,
  type MenuActionId,
  type MenuItemId,
  type PendingAction,
} from "@/lib/dashboard-menu";
import { ROLE_LABEL, type Capabilities, type UserRole } from "@/lib/permissions";
import { SITE } from "@/lib/site";
import { cn } from "@/lib/utils";

const COLLAPSE_KEY = "lms_dashboard_nav_collapsed";

export interface DashboardViewer {
  id: string;
  name: string | null;
  email: string;
  role: UserRole;
}

interface DashboardShellProps {
  viewer: DashboardViewer;
  staffedCapabilities: Capabilities | null;
}

export function DashboardShell({ viewer, staffedCapabilities }: DashboardShellProps) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  const items = React.useMemo(
    () => getMenuItems(viewer.role, staffedCapabilities),
    [viewer.role, staffedCapabilities],
  );

  const requested = searchParams.get("section");
  const selectedItemId = React.useMemo(
    () => resolveSelectedItem(items, requested),
    [items, requested],
  );
  const selectedItem = getMenuItemById(items, selectedItemId);
  const parentItem = getParentItem(items, selectedItemId);

  /*
   * Only what the user has explicitly toggled is stored. The groups containing
   * the current selection are DERIVED and unioned in below, so a disclosure
   * never has to be opened by an effect — and nothing ever closes on its own,
   * which would throw away a choice the user made.
   */
  const [userToggled, setUserToggled] = React.useState<Set<MenuItemId>>(new Set());

  const expanded = React.useMemo(() => {
    const next = new Set(userToggled);
    if (selectedItemId) {
      for (const item of items) {
        for (const sub of item.children ?? []) {
          if (sub.id === selectedItemId) next.add(item.id);
          if (sub.children?.some((child) => child.id === selectedItemId)) {
            next.add(item.id);
            next.add(sub.id);
          }
        }
      }
    }
    return next;
  }, [items, selectedItemId, userToggled]);

  /*
   * SSR always renders expanded and the stored preference applies during
   * hydration. Collapsing only swaps classes, never DOM shape, so hydration
   * cannot drift whichever way the preference lands.
   */
  const [storedCollapse, setStoredCollapse] = useStoredValue(COLLAPSE_KEY, "0");
  const collapsed = storedCollapse === "1";

  function toggleCollapsed(next: boolean) {
    setStoredCollapse(next ? "1" : "0");
  }

  const [mobileNavOpen, setMobileNavOpen] = React.useState(false);
  const [pendingAction, setPendingAction] = React.useState<PendingAction | null>(null);
  // A plain ref, never reset: the nonce must be monotonic for the lifetime of
  // the shell so re-running one action still reads as a new event.
  const actionNonce = React.useRef(0);

  const selectItem = React.useCallback(
    (id: MenuItemId) => {
      const next = new URLSearchParams(searchParams.toString());
      next.set("section", id);
      // `scroll: false` because the panel manages its own scroll position; a
      // jump to the top of the document would undo it.
      router.replace(`${pathname}?${next.toString()}`, { scroll: false });
      setMobileNavOpen(false);
    },
    [pathname, router, searchParams],
  );

  const runAction = React.useCallback(
    (action: MenuAction) => {
      selectItem(action.targetItemId);
      actionNonce.current += 1;
      setPendingAction({ id: action.id, nonce: actionNonce.current });
    },
    [selectItem],
  );

  const toggleExpanded = React.useCallback((id: MenuItemId) => {
    setUserToggled((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const consumeAction = React.useCallback((id: MenuActionId) => {
    setPendingAction((current) => (current?.id === id ? null : current));
  }, []);

  const navBody = (
    <NavList
      items={items}
      selectedItemId={selectedItemId}
      expanded={expanded}
      collapsed={collapsed}
      onSelect={(id) => {
        // Any deliberate pick re-opens a collapsed rail: there is no expand
        // button on it, so clicking a row is the only way back.
        if (collapsed) toggleCollapsed(false);
        selectItem(id);
      }}
      onToggle={(id) => {
        if (collapsed) toggleCollapsed(false);
        toggleExpanded(id);
      }}
      onAction={runAction}
    />
  );

  return (
    <div className="flex h-full min-h-0 w-full flex-col bg-background">
      <div className="flex min-h-0 w-full flex-1">
        <aside
          className={cn(
            "hidden h-full min-h-0 shrink-0 flex-col border-r border-border-strong bg-surface-panel transition-[width] duration-200 ease-out md:flex",
            collapsed ? "w-16" : "w-fit max-w-72 min-w-60",
          )}
        >
          {/* `w-0 min-w-full` stops a long name widening the shrink-to-fit column. */}
          <div className="flex w-0 min-w-full items-center gap-1 border-b border-border-strong/70 p-2">
            <Link
              href="/"
              className={cn(
                "flex min-w-0 flex-1 items-center gap-2 rounded-lg px-1 py-1.5 transition-colors hover:bg-accent/40",
                collapsed && "justify-center px-0",
              )}
            >
              <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary">
                <GraduationCap className="h-4 w-4 text-primary-foreground" />
              </span>
              {!collapsed && (
                <span className="truncate text-sm font-semibold text-foreground">{SITE.name}</span>
              )}
            </Link>
            <button
              type="button"
              onClick={() => toggleCollapsed(true)}
              aria-label="Collapse sidebar"
              className={cn(
                "flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-transparent text-text-subtle transition-colors hover:border-border-strong hover:bg-secondary hover:text-foreground focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:outline-none",
                collapsed && "hidden",
              )}
            >
              <ChevronsLeft className="h-4 w-4 shrink-0" />
            </button>
          </div>

          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
            {navBody}
          </div>

          <div className="w-0 min-w-full border-t border-border-strong/70 p-2">
            <div
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-2 py-2",
                collapsed && "justify-center px-0",
              )}
            >
              <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary ring-1 ring-border-strong">
                {(viewer.name ?? viewer.email).slice(0, 2).toUpperCase()}
              </span>
              {!collapsed && (
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold tracking-tight text-foreground">
                    {viewer.name ?? viewer.email}
                  </span>
                  <span className="block truncate text-[11px] leading-tight text-text-subtle">
                    {ROLE_LABEL[viewer.role]}
                  </span>
                </span>
              )}
              {!collapsed && (
                <button
                  type="button"
                  aria-label="Sign out"
                  onClick={() =>
                    void signOut().then(() => {
                      router.push("/");
                      router.refresh();
                    })
                  }
                  className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors hover:bg-status-danger-soft hover:text-status-danger"
                >
                  <LogOut className="h-4 w-4" />
                </button>
              )}
            </div>
          </div>
        </aside>

        <PanelRouter
          className="min-w-0 flex-1"
          viewer={viewer}
          selectedItem={selectedItem}
          selectedItemId={selectedItemId}
          pendingAction={pendingAction}
          onConsumeAction={consumeAction}
          onSelect={selectItem}
        />
      </div>

      {/* In flow, not fixed: the bar reserves its own height so the panel above
          it is never covered by it. */}
      <div className="relative shrink-0 md:hidden">
        <button
          type="button"
          tabIndex={-1}
          aria-hidden={!mobileNavOpen}
          onClick={() => setMobileNavOpen(false)}
          className={cn(
            "fixed inset-0 z-60 bg-background/70 backdrop-blur-[2px] transition-opacity duration-200",
            mobileNavOpen ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
          )}
        />

        <div
          className={cn(
            "absolute inset-x-0 bottom-full z-70 flex flex-col overflow-hidden bg-surface-panel shadow-[0_-12px_32px_rgba(0,0,0,0.28)] transition-[max-height,opacity] duration-200 ease-out",
            mobileNavOpen
              ? "max-h-[62dvh] border-t border-border-strong opacity-100"
              : "max-h-0 opacity-0",
          )}
          {...(!mobileNavOpen ? { inert: true } : {})}
        >
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border-strong px-3 py-2">
            <span className="text-[11px] font-semibold tracking-wider text-text-subtle uppercase">
              Sections
            </span>
            <button
              type="button"
              onClick={() => setMobileNavOpen(false)}
              aria-label="Close sections"
              className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-md border border-border-strong text-text-subtle"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{navBody}</div>
        </div>

        <button
          type="button"
          onClick={() => setMobileNavOpen((open) => !open)}
          aria-expanded={mobileNavOpen}
          className="relative z-70 flex w-full cursor-pointer items-center gap-3 border-t-2 border-t-primary/70 bg-surface-panel px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] text-left shadow-[0_-4px_16px_rgba(0,0,0,0.12)] transition-colors active:bg-accent/40"
        >
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-primary/12 text-primary">
            {selectedItem ? <selectedItem.icon className="h-4.5 w-4.5" /> : null}
          </span>
          <span className="min-w-0 flex-1">
            {parentItem && (
              <span className="block truncate text-[10px] leading-tight font-semibold tracking-wider text-text-subtle uppercase">
                {parentItem.label}
              </span>
            )}
            <span className="block truncate text-sm leading-tight font-semibold text-foreground">
              {selectedItem?.label ?? "Dashboard"}
            </span>
          </span>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground shadow-sm">
            <ChevronUp
              className={cn("h-4 w-4 transition-transform duration-200", mobileNavOpen && "rotate-180")}
            />
          </span>
        </button>
      </div>
    </div>
  );
}
