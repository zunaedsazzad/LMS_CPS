"use client";

import { ArrowLeft, FileStack, Search } from "lucide-react";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiGet, apiPost, queryString } from "@/lib/api-client";
import { FILE_TYPE_LABEL } from "@/lib/file-types";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import type { LibraryFileRow } from "@/lib/types";
import { cn, formatBytes } from "@/lib/utils";

interface AddItemFormProps {
  courseId: string;
  lessonId: string;
  lessonName: string;
  onCancel: () => void;
  onPlaced: () => void;
}

interface LibraryResponse {
  data: LibraryFileRow[];
  meta: { total: number };
}

/**
 * Places a library file into a lesson.
 *
 * Two steps in one screen: pick the file, then describe the placement. What is
 * set here belongs to the PLACEMENT — a title override, a description, whether
 * it is a free preview, when it unlocks. The file's own title and bytes belong
 * to the library and are edited there, which is what lets one file sit in many
 * lessons under different names.
 */
export function AddItemForm({
  courseId,
  lessonId,
  lessonName,
  onCancel,
  onPlaced,
}: AddItemFormProps) {
  const toast = useToast();
  const [search, setSearch] = React.useState("");
  const debouncedSearch = useDebounced(search);
  const [selected, setSelected] = React.useState<LibraryFileRow | null>(null);
  const [title, setTitle] = React.useState("");
  const [description, setDescription] = React.useState("");
  const [freePreview, setFreePreview] = React.useState(false);
  const [isHidden, setIsHidden] = React.useState(false);
  const [scheduledDate, setScheduledDate] = React.useState("");
  const [saving, setSaving] = React.useState(false);

  const params = { search: debouncedSearch, pageSize: 20, sortBy: "updatedAt" };
  const { data, loading } = useAsyncData(
    `library-picker:${JSON.stringify(params)}`,
    () => apiGet<LibraryResponse>(`/api/library-files${queryString(params)}`),
    "Could not load the library.",
  );

  const files = data?.data ?? [];

  async function place() {
    if (!selected) return;
    setSaving(true);
    try {
      await apiPost(`/api/courses/${courseId}/items`, {
        lessonId,
        itemType: "file",
        libraryFileId: selected.documentId,
        title: title.trim() || null,
        description: description.trim() || null,
        freePreview,
        isHidden,
        scheduledDate: scheduledDate || null,
      });
      toast.add("success", `Added to ${lessonName}.`);
      onPlaced();
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not place that file.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="flex min-h-[calc(100vh-164px)] flex-col overflow-hidden rounded-xl border border-border-strong bg-card shadow-sm">
      <div className="border-b border-border-strong/50 px-4 py-3 sm:px-6">
        <Button variant="ghost" size="sm" className="w-fit gap-1.5" onClick={onCancel}>
          <ArrowLeft className="h-3.5 w-3.5" />
          Back
        </Button>
        <h2 className="mt-2 text-base font-bold text-foreground">Add content</h2>
        <p className="text-xs text-muted-foreground">In lesson: {lessonName}</p>
      </div>

      <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto px-4 py-5 sm:px-6 lg:grid-cols-2 lg:gap-x-8">
        <div className="space-y-3">
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search the library"
              className="h-9 pl-8"
            />
          </div>

          <div className="max-h-100 overflow-y-auto rounded-lg border border-border">
            {loading && files.length === 0 ? (
              <div className="space-y-2 p-2">
                {Array.from({ length: 5 }, (_, index) => (
                  <div key={index} className="h-11 animate-pulse rounded bg-skeleton" />
                ))}
              </div>
            ) : files.length === 0 ? (
              <div className="px-4 py-10 text-center">
                <FileStack className="mx-auto h-8 w-8 text-text-subtle/50" />
                <p className="mt-2 text-sm text-muted-foreground">
                  {debouncedSearch ? "Nothing matches that search." : "The library is empty."}
                </p>
                <p className="mt-1 text-xs text-text-subtle">
                  Upload files from the dashboard&rsquo;s Content library.
                </p>
              </div>
            ) : (
              <ul className="divide-y divide-border">
                {files.map((file) => (
                  <li key={file.documentId}>
                    <button
                      type="button"
                      onClick={() => setSelected(file)}
                      className={cn(
                        "flex w-full cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left transition-colors",
                        selected?.documentId === file.documentId
                          ? "bg-primary/10"
                          : "hover:bg-accent/40",
                      )}
                    >
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-medium text-foreground">
                          {file.title}
                        </span>
                        <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                          {FILE_TYPE_LABEL[file.fileType ?? "others"]} ·{" "}
                          {formatBytes(file.fileSizeBytes)}
                          {file.placementCount > 0 &&
                            ` · in ${file.placementCount} ${
                              file.placementCount === 1 ? "lesson" : "lessons"
                            }`}
                        </span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <div className="space-y-4">
          <Field
            label="Title in this lesson"
            hint={
              selected
                ? `Leave blank to use “${selected.title}”.`
                : "An override just for this placement."
            }
          >
            <Input
              value={title}
              disabled={!selected}
              placeholder={selected?.title ?? "Pick a file first"}
              onChange={(event) => setTitle(event.target.value)}
            />
          </Field>

          <Field label="Description" hint="Shown under the title, in this lesson only.">
            <Textarea
              value={description}
              disabled={!selected}
              rows={3}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>

          <div className="divide-y divide-border/50 rounded-lg border border-border">
            <ToggleRow
              label="Free preview"
              hint="Anyone can open it, enrolled or not."
              checked={freePreview}
              disabled={!selected || isHidden}
              onChange={setFreePreview}
            />
            <ToggleRow
              label="Hidden"
              hint="Staff only. Learners never see it."
              checked={isHidden}
              disabled={!selected || freePreview}
              onChange={setIsHidden}
            />
          </div>

          <Field
            label="Unlocks on"
            hint="Leave blank to release it immediately."
          >
            <Input
              type="datetime-local"
              value={scheduledDate}
              disabled={!selected}
              onChange={(event) => setScheduledDate(event.target.value)}
            />
          </Field>
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-strong bg-secondary/30 px-4 py-3 sm:px-6">
        <Button variant="outline" size="sm" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button size="sm" disabled={!selected || saving} onClick={() => void place()}>
          {saving ? "Adding…" : "Add to lesson"}
        </Button>
      </div>
    </div>
  );
}

function ToggleRow({
  label,
  hint,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  hint: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label
      className={cn(
        "flex items-center justify-between gap-3 px-3 py-2.5",
        disabled ? "cursor-not-allowed opacity-50" : "cursor-pointer",
      )}
    >
      <span className="min-w-0">
        <span className="block text-sm font-medium text-foreground">{label}</span>
        <span className="mt-0.5 block text-xs text-text-subtle">{hint}</span>
      </span>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(event) => onChange(event.target.checked)}
        className="h-4 w-4 shrink-0 accent-primary"
      />
    </label>
  );
}
