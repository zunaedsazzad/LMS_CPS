"use client";

import { GraduationCap, LayoutDashboard, Menu, MoveRight, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";

import { ThemeToggle } from "@/components/theme-toggle";
import { MAIN_NAV, SITE, isNavLinkActive } from "@/lib/site";
import { cn } from "@/lib/utils";

interface NavbarProps {
  isSignedIn: boolean;
  userName?: string | null;
}

export function Navbar({ isSignedIn, userName }: NavbarProps) {
  const pathname = usePathname();

  /*
   * The drawer's open state is keyed to the route it was opened on, so a
   * navigation closes it without an effect: the moment `pathname` differs from
   * `openedOn`, the drawer is shut. Left as plain state it would survive the
   * navigation and cover the page the user just asked for.
   */
  const [openedOn, setOpenedOn] = React.useState<string | null>(null);
  const menuOpen = openedOn === pathname;

  return (
    <div className="sticky top-0 z-50" role="banner">
      <nav className="bg-secondary text-foreground shadow-lg">
        <div className="curstom-container mx-auto flex h-16 items-center justify-between px-4 lg:h-20 lg:px-8">
          <Link href="/" className="flex items-center gap-2 transition-opacity hover:opacity-80">
            <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary lg:h-9 lg:w-9">
              <GraduationCap className="h-5 w-5 text-primary-foreground" />
            </span>
            <span className="text-xl font-bold tracking-tight text-foreground lg:text-2xl">
              {SITE.name}
            </span>
          </Link>

          <div className="hidden items-center gap-2 lg:flex">
            {MAIN_NAV.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex items-center gap-1 rounded-full px-4 py-1.5 text-sm font-normal capitalize transition-colors",
                  isNavLinkActive(link.href, pathname)
                    ? "bg-primary text-primary-foreground"
                    : "bg-border text-foreground hover:bg-border-strong",
                )}
              >
                {link.label}
              </Link>
            ))}
          </div>

          <div className="flex items-center gap-4 lg:gap-6">
            <div className="hidden items-center gap-4 lg:flex">
              <ThemeToggle />
              {isSignedIn ? (
                <Link
                  href="/dashboard"
                  className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-all hover:scale-105 hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/20"
                >
                  <LayoutDashboard className="h-3.5 w-3.5" />
                  {userName ? `Hi, ${userName.split(" ")[0]}` : "Dashboard"}
                </Link>
              ) : (
                <>
                  <Link
                    href="/sign-in"
                    className="text-sm font-normal text-foreground transition-colors hover:text-text-subtle"
                  >
                    Log in
                  </Link>
                  <Link
                    href="/sign-up"
                    className="flex items-center gap-2 rounded-full bg-primary px-5 py-2 text-sm font-semibold text-primary-foreground transition-all hover:scale-105 hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/20"
                  >
                    <MoveRight className="h-3.5 w-3.5" />
                    Sign up
                  </Link>
                </>
              )}
            </div>

            <button
              type="button"
              onClick={() => setOpenedOn(menuOpen ? null : pathname)}
              aria-expanded={menuOpen}
              aria-controls="mobile-nav-drawer"
              aria-label={menuOpen ? "Close menu" : "Open menu"}
              className="inline-flex h-10 w-10 cursor-pointer items-center justify-center rounded-lg border border-border/80 bg-card/50 text-foreground shadow-xs transition-all hover:bg-secondary/80 focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:outline-none lg:hidden"
            >
              {menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>
      </nav>

      <MobileDrawer
        open={menuOpen}
        onClose={() => setOpenedOn(null)}
        pathname={pathname}
        isSignedIn={isSignedIn}
      />
    </div>
  );
}

function MobileDrawer({
  open,
  onClose,
  pathname,
  isSignedIn,
}: {
  open: boolean;
  onClose: () => void;
  pathname: string;
  isSignedIn: boolean;
}) {
  // The drawer covers the page, so the page behind it must not scroll away
  // under it. Restoring the previous value rather than clearing it keeps a
  // second lock-holder (a modal above this) working.
  React.useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  React.useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  return (
    <>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden={!open}
        onClick={onClose}
        className={cn(
          "fixed inset-0 z-50 bg-background/80 backdrop-blur-sm transition-opacity duration-200 lg:hidden",
          open ? "pointer-events-auto opacity-100" : "pointer-events-none opacity-0",
        )}
      />
      <div
        id="mobile-nav-drawer"
        inert={!open}
        className={cn(
          "fixed inset-y-0 right-0 z-50 flex h-dvh w-[86vw] max-w-sm flex-col border-l border-border bg-card shadow-2xl transition-transform duration-200 ease-out outline-none lg:hidden",
          open ? "translate-x-0" : "translate-x-full",
        )}
      >
        <div className="flex shrink-0 items-center justify-end border-b border-border p-3">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close menu"
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-md border border-border text-text-subtle transition-colors hover:bg-accent hover:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="scrollbar-hidden min-h-0 flex-1 overflow-y-auto overscroll-contain p-2">
          <div className="flex flex-col gap-1">
            {MAIN_NAV.map((link) => (
              <Link
                key={link.href}
                href={link.href}
                className={cn(
                  "flex items-center rounded-lg px-3 py-2 text-sm font-medium transition-all hover:bg-secondary focus-visible:bg-secondary focus-visible:outline-none",
                  isNavLinkActive(link.href, pathname)
                    ? "bg-secondary text-primary"
                    : "text-foreground",
                )}
              >
                {link.label}
              </Link>
            ))}
          </div>
        </div>

        <div className="shrink-0 border-t border-border p-2">
          {isSignedIn ? (
            <Link
              href="/dashboard"
              className="flex items-center justify-between rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90"
            >
              Dashboard
              <MoveRight className="h-4 w-4" />
            </Link>
          ) : (
            <>
              <Link
                href="/sign-in"
                className="flex items-center rounded-lg px-3 py-2 text-sm font-medium text-foreground transition-all hover:bg-secondary"
              >
                Log in
              </Link>
              <Link
                href="/sign-up"
                className="flex items-center justify-between rounded-lg bg-primary px-3 py-2 text-sm font-semibold text-primary-foreground transition-all hover:bg-primary/90"
              >
                Sign up
                <MoveRight className="h-4 w-4" />
              </Link>
            </>
          )}
          <div className="my-2 h-px bg-border/50" />
          <div className="flex items-center justify-between px-3 py-2">
            <span className="text-sm font-medium">Theme</span>
            <ThemeToggle />
          </div>
        </div>
      </div>
    </>
  );
}
