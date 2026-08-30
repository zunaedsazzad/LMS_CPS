"use client";

import { ImageIcon, Loader2, Trash2, Upload } from "lucide-react";
import * as React from "react";

import { Field } from "@/components/ui/input";
import { ApiClientError, apiPost } from "@/lib/api-client";
import { cn } from "@/lib/utils";

/**
 * Picking the image that fronts a course or a post.
 *
 * The upload happens on **pick**, not on save. Two reasons: the author sees the
 * real image in the real aspect ratio while there is still time to change their
 * mind, and the save request stays a small JSON body instead of carrying
 * several megabytes through every form submission.
 *
 * The cost is that abandoning the form leaves an unreferenced file in the media
 * library. That is the same bargain the Strapi admin panel makes, and it is
 * documented on `POST /api/uploads`.
 *
 * The component owns no draft state: it reports `{ id, url }` or `null` and the
 * form decides what that means. `null` is a real value here — it is how a cover
 * is *removed*, which is why the callback is not `(image) => void` with an
 * optional argument.
 */

export interface CoverImage {
  id: number;
  url: string | null;
}

const ACCEPT = "image/jpeg,image/png,image/webp,image/avif,image/gif";

export function CoverField({
  label = "Cover image",
  hint,
  url,
  onChange,
  disabled,
  /** `16 / 9` for a course, `2 / 1` for a post — matches where it will be shown. */
  aspect = "aspect-video",
}: {
  label?: string;
  hint?: string;
  url: string | null;
  onChange: (image: CoverImage | null) => void;
  disabled?: boolean;
  aspect?: string;
}) {
  const [busy, setBusy] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  async function upload(file: File | null) {
    if (!file) return;
    setError(null);
    setBusy(true);
    try {
      const form = new FormData();
      form.append("file", file);
      const { data } = await apiPost<{ data: CoverImage }>("/api/uploads", form);
      onChange(data);
    } catch (caught) {
      setError(
        caught instanceof ApiClientError ? caught.message : "That image could not be uploaded.",
      );
    } finally {
      setBusy(false);
    }
  }

  const locked = disabled || busy;

  return (
    <Field
      label={label}
      error={error}
      hint={error ? undefined : (hint ?? "JPEG, PNG, WebP, AVIF or GIF, up to 8 MB.")}
    >
      {url ? (
        <div className="space-y-2">
          <div className={cn("relative overflow-hidden rounded-xl border border-border", aspect)}>
            {/*
             * A plain <img>, not next/image: the file lives on the Strapi
             * origin, which would have to be added to the image optimiser's
             * remote allowlist to be worth anything here.
             */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={url} alt="" className="h-full w-full object-cover" />
            {busy && (
              <div className="absolute inset-0 flex items-center justify-center bg-background/70">
                <Loader2 className="h-5 w-5 animate-spin text-primary" />
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label
              className={cn(
                "inline-flex cursor-pointer items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-xs font-semibold transition-colors hover:bg-surface-panel",
                locked && "pointer-events-none opacity-50",
              )}
            >
              <Upload className="h-3.5 w-3.5" />
              Replace
              <input
                type="file"
                accept={ACCEPT}
                className="sr-only"
                disabled={locked}
                onChange={(event) => void upload(event.target.files?.[0] ?? null)}
              />
            </label>
            <button
              type="button"
              disabled={locked}
              onClick={() => {
                setError(null);
                onChange(null);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-border-strong px-4 py-2 text-xs font-semibold text-status-danger-foreground transition-colors hover:bg-surface-panel disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Remove
            </button>
          </div>
        </div>
      ) : (
        <label
          onDragOver={(event) => {
            event.preventDefault();
            if (!locked) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            if (!locked) void upload(event.dataTransfer.files[0] ?? null);
          }}
          className={cn(
            "group flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 text-center transition-all duration-200",
            aspect,
            dragging
              ? "scale-[1.01] border-primary bg-primary/5"
              : "border-border-strong/60 hover:border-primary/40 hover:bg-muted/30",
            locked && "pointer-events-none opacity-50",
          )}
        >
          <span className="rounded-full bg-primary/10 p-3 text-primary transition-transform group-hover:scale-110">
            {busy ? (
              <Loader2 className="h-5 w-5 animate-spin" />
            ) : (
              <ImageIcon className="h-5 w-5" />
            )}
          </span>
          <span className="text-sm font-medium">
            {busy ? (
              "Uploading…"
            ) : (
              <>
                Drop an image here or{" "}
                <span className="text-primary underline underline-offset-2">browse</span>
              </>
            )}
          </span>
          <input
            type="file"
            accept={ACCEPT}
            className="sr-only"
            disabled={locked}
            onChange={(event) => void upload(event.target.files?.[0] ?? null)}
          />
        </label>
      )}
    </Field>
  );
}
