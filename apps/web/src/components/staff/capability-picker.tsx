"use client";

import { Check } from "lucide-react";
import * as React from "react";

import {
  CAPABILITY_CATALOG,
  CAPABILITY_PRESETS,
  matchCapabilityPreset,
  sanitizeCapabilityKeys,
  type CapabilityKey,
} from "@/lib/permissions";
import { cn } from "@/lib/utils";

/**
 * The eight-key capability catalogue, as a preset row over a checkbox list.
 *
 * The presets are not a separate mode: picking one simply writes its keys into
 * the same set the checkboxes edit, and the selected preset is *derived* from
 * that set by `matchCapabilityPreset`. Held as its own state it would drift —
 * tick one extra box after choosing "Grading only" and the pill would still say
 * Grading only while the grant said otherwise.
 *
 * Capabilities whose subsystem is not built yet stay listed and stay tickable.
 * A grant that already carries `payments.manage` must survive until payments
 * land, and hiding the key would mean an admin could never see why an
 * unfamiliar value is in the row.
 */
export function CapabilityPicker({
  value,
  onChange,
  disabled = false,
}: {
  value: CapabilityKey[];
  onChange: (next: CapabilityKey[]) => void;
  disabled?: boolean;
}) {
  const granted = React.useMemo(() => new Set(value), [value]);
  const preset = matchCapabilityPreset(value);

  function toggle(key: CapabilityKey) {
    const next = new Set(granted);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    // Back through the sanitiser so the order stored is always canonical,
    // whatever order the boxes were ticked in.
    onChange(sanitizeCapabilityKeys([...next]));
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-1.5">
        {CAPABILITY_PRESETS.map((option) => (
          <button
            key={option.id}
            type="button"
            disabled={disabled || option.id === "custom"}
            title={option.description}
            onClick={() => onChange(sanitizeCapabilityKeys(option.permissions))}
            className={cn(
              "h-7 rounded-full border px-3 text-xs font-medium transition-colors",
              preset === option.id
                ? "border-primary bg-primary/10 text-primary"
                : "border-input bg-input/30 text-text-subtle hover:bg-input/50",
              // "Custom" is a readout, never a command: there is nothing for it
              // to apply, and offering it as a button invites a click that
              // would have to do nothing.
              option.id === "custom" ? "cursor-default" : "cursor-pointer",
              disabled && "cursor-not-allowed opacity-60",
            )}
          >
            {option.label}
          </button>
        ))}
      </div>

      <ul className="divide-y divide-border rounded-md border border-border">
        {CAPABILITY_CATALOG.map((capability) => {
          const on = granted.has(capability.key);
          return (
            <li key={capability.key}>
              <button
                type="button"
                disabled={disabled}
                onClick={() => toggle(capability.key)}
                aria-pressed={on}
                className={cn(
                  "flex w-full cursor-pointer items-start gap-2.5 px-3 py-2.5 text-left transition-colors hover:bg-accent/40",
                  disabled && "cursor-not-allowed opacity-60",
                )}
              >
                <span
                  className={cn(
                    "mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors",
                    on
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-input/30",
                  )}
                >
                  {on && <Check className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-1.5">
                    <span className="text-sm font-medium text-foreground">{capability.label}</span>
                    {!capability.active && (
                      <span
                        title="This capability is stored on the grant but gates nothing until its subsystem ships."
                        className="rounded-full bg-secondary px-1.5 py-0.5 text-[10px] font-medium text-text-subtle"
                      >
                        Not in use yet
                      </span>
                    )}
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-snug text-text-subtle">
                    {capability.description}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
