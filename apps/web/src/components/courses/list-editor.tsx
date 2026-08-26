"use client";

import { Plus, X } from "lucide-react";
import * as React from "react";

import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

/**
 * A capped list of short strings — outcomes, prerequisites, topics, subjects.
 *
 * `splitOnComma` exists because people paste comma-separated lists into these
 * fields constantly; without it the whole paste becomes one entry.
 */
export function ListEditor({
  value,
  onChange,
  placeholder,
  max,
  variant = "list",
  splitOnComma = false,
}: {
  value: string[];
  onChange: (next: string[]) => void;
  placeholder: string;
  max: number;
  variant?: "list" | "chips";
  splitOnComma?: boolean;
}) {
  const [draft, setDraft] = React.useState("");
  const full = value.length >= max;

  function add() {
    const parts = splitOnComma ? draft.split(",") : [draft];
    const additions = parts
      .map((part) => part.trim())
      .filter(Boolean)
      // Case-insensitive dedupe: "Physics" and "physics" are one subject, and
      // letting both in makes the facet list read as broken.
      .filter(
        (part) => !value.some((existing) => existing.toLowerCase() === part.toLowerCase()),
      );

    if (additions.length === 0) {
      setDraft("");
      return;
    }
    onChange([...value, ...additions].slice(0, max));
    setDraft("");
  }

  function remove(index: number) {
    onChange(value.filter((_, position) => position !== index));
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2">
        <Input
          value={draft}
          disabled={full}
          placeholder={full ? `Limit of ${max} reached` : placeholder}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            // Enter adds an entry; it must not also submit the form the field
            // happens to sit inside.
            event.preventDefault();
            add();
          }}
          className="h-9"
        />
        <button
          type="button"
          onClick={add}
          disabled={full || !draft.trim()}
          className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-md border border-input bg-input/30 text-text-subtle transition-colors hover:bg-input/50 hover:text-foreground disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Plus className="h-4 w-4" />
        </button>
      </div>

      {value.length > 0 && (
        <ul className={cn(variant === "chips" ? "flex flex-wrap gap-1.5" : "space-y-1.5")}>
          {value.map((entry, index) => (
            <li
              key={`${entry}-${index}`}
              className={cn(
                "group flex items-center gap-2 text-sm",
                variant === "chips"
                  ? "rounded-full border border-border bg-secondary px-2.5 py-1 text-xs"
                  : "rounded-md border border-border bg-secondary px-2.5 py-1.5",
              )}
            >
              <span className="min-w-0 flex-1 truncate">{entry}</span>
              <button
                type="button"
                onClick={() => remove(index)}
                aria-label={`Remove ${entry}`}
                className="shrink-0 cursor-pointer text-text-subtle transition-colors hover:text-status-danger"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <p className="text-[11px] text-text-subtle">
        {value.length} of {max}
      </p>
    </div>
  );
}
