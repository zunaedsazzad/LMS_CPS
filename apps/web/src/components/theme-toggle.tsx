"use client";

import * as Switch from "@radix-ui/react-switch";
import { Moon, Sun } from "lucide-react";
import * as React from "react";

import { THEME_STORAGE_KEY } from "@/components/theme-script";
import { useStoredValue } from "@/lib/hooks";
import { cn } from "@/lib/utils";

export function ThemeToggle({
  showLabel = false,
  className,
}: {
  showLabel?: boolean;
  className?: string;
}) {
  /*
   * Read through `useSyncExternalStore`: the server has no storage, so it
   * renders the light default and the client swaps in the stored value during
   * hydration. ThemeScript has already painted the real theme onto <html>
   * before any of this runs, so there is no flash either way.
   */
  const [stored, setStored] = useStoredValue(THEME_STORAGE_KEY, null);
  const [systemDark, setSystemDark] = React.useState(false);

  React.useEffect(() => {
    const query = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => setSystemDark(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);

  const isDark = stored ? stored === "dark" : systemDark;

  function apply(next: boolean) {
    const value = next ? "dark" : "light";
    document.documentElement.classList.toggle("dark", next);
    document.documentElement.style.colorScheme = value;
    setStored(value);
  }

  return (
    <div className={cn("flex items-center gap-2", className)}>
      <Switch.Root
        checked={isDark}
        onCheckedChange={apply}
        aria-label={isDark ? "Switch to light theme" : "Switch to dark theme"}
        className={cn(
          "peer group relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-input shadow-xs transition-all outline-none",
          "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50",
          "data-[state=checked]:bg-primary data-[state=unchecked]:bg-input/70",
        )}
      >
        <Switch.Thumb
          className={cn(
            "pointer-events-none flex size-5 items-center justify-center rounded-full ring-0 transition-transform duration-200",
            "data-[state=checked]:translate-x-[calc(100%-1px)] data-[state=unchecked]:translate-x-px",
            "data-[state=checked]:bg-primary-foreground data-[state=unchecked]:bg-background data-[state=unchecked]:shadow-sm",
          )}
        >
          {isDark ? (
            <Moon className="h-3.5 w-3.5 text-primary" />
          ) : (
            <Sun className="h-3.5 w-3.5 text-primary" />
          )}
        </Switch.Thumb>
      </Switch.Root>
      {showLabel && (
        <span className="text-xs font-medium tracking-wide">{isDark ? "Dark" : "Light"}</span>
      )}
    </div>
  );
}
