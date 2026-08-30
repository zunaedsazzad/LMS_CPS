"use client";

import {
  CalendarDays,
  Download,
  Eye,
  FileStack,
  FileText,
  Film,
  HardDrive,
  Headphones,
  ImageIcon,
  Layers,
  Link as LinkIcon,
  LoaderCircle,
  Package,
  Pencil,
  Search,
  Shapes,
  SquareArrowOutUpRight,
  Table,
  Trash2,
  Type,
  Upload,
} from "lucide-react";
import * as React from "react";

import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
  SortableHeader,
} from "@/components/dashboard/panel-shell";
import { Pagination } from "@/components/dashboard/panels/users-panel";
import { Button } from "@/components/ui/button";
import {
  ConfirmDialog,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiDelete, apiGet, apiPatch, apiPost, queryString } from "@/lib/api-client";
import { useAsyncData, useDebounced } from "@/lib/hooks";
import { classifyExternalUrl } from "@/lib/external-media";
import { FILE_TYPE_LABEL, LIBRARY_UPLOAD_ACCEPT } from "@/lib/file-types";
import type { LibraryOverview, Placement } from "@/lib/queries/library";
import { FILE_TYPES, type FileType, type LibraryFileRow } from "@/lib/types";
import { cn, formatBytes, formatDate, formatDuration } from "@/lib/utils";

const PAGE_SIZE = 20;

type SortBy = "updatedAt" | "createdAt" | "title" | "size" | "placements";
type Usage = "all" | "placed" | "unplaced";
type Status = "all" | "ready" | "processing";
type Added = "all" | "last7" | "last30" | "last90" | "thisYear";

const FIRST_DIRECTION: Record<SortBy, "asc" | "desc"> = {
  title: "asc",
  size: "desc",
  placements: "desc",
  createdAt: "desc",
  updatedAt: "desc",
};

const TYPE_ICON: Record<FileType, typeof FileText> = {
  video: Film,
  audio: Headphones,
  photo: ImageIcon,
  document: FileText,
  presentation: FileText,
  spreadsheet: Table,
  compressed: Package,
  others: FileText,
};

interface ListResponse {
  data: LibraryFileRow[];
  meta: { page: number; pageSize: number; total: number };
  overview: LibraryOverview;
}

/**
 * The content library.
 *
 * A file is uploaded once and placed many times. Everything on this screen
 * follows from that: the placement count is the central metric, "unused" is a
 * first-class filter, and deleting is destructive across every course that
 * placed the file — so the confirmation states the blast radius rather than
 * warning about it.
 */
export function LibraryPanel() {
  const toast = useToast();

  const [query, setQuery] = React.useState({
    search: "",
    fileType: "all" as FileType | "all",
    usage: "all" as Usage,
    status: "all" as Status,
    added: "all" as Added,
    sortBy: "updatedAt" as SortBy,
    sortOrder: "desc" as "asc" | "desc",
    page: 1,
  });
  const debouncedSearch = useDebounced(query.search);
  const [reloadKey, setReloadKey] = React.useState(0);

  const [uploadOpen, setUploadOpen] = React.useState(false);
  const [renaming, setRenaming] = React.useState<LibraryFileRow | null>(null);
  const [previewing, setPreviewing] = React.useState<LibraryFileRow | null>(null);
  const [placementsFor, setPlacementsFor] = React.useState<LibraryFileRow | null>(null);
  const [deleting, setDeleting] = React.useState<LibraryFileRow | null>(null);

  const params = {
    search: debouncedSearch,
    fileType: query.fileType,
    usage: query.usage,
    status: query.status,
    added: query.added,
    sortBy: query.sortBy,
    sortOrder: query.sortOrder,
    page: query.page,
    pageSize: PAGE_SIZE,
  };

  const { data, error, loading, staleData } = useAsyncData(
    `library:${reloadKey}:${JSON.stringify(params)}`,
    () => apiGet<ListResponse>(`/api/library-files${queryString(params)}`),
    "Could not load the library.",
  );

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  const shown = data ?? staleData;
  const files = shown?.data ?? [];
  const total = shown?.meta.total ?? 0;
  const overview = shown?.overview ?? null;

  function patch(changes: Partial<typeof query>) {
    // Any narrowing returns to page 1: staying on page 4 of a result set that
    // now has one page shows an empty list that reads as a bug.
    setQuery((current) => ({ ...current, ...changes, page: changes.page ?? 1 }));
  }

  function sort(sortBy: SortBy, sortOrder: "asc" | "desc") {
    patch({ sortBy, sortOrder });
  }

  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const filtered =
    debouncedSearch !== "" ||
    query.fileType !== "all" ||
    query.usage !== "all" ||
    query.status !== "all" ||
    query.added !== "all";

  if (error) {
    return <PanelErrorState message={error} onRetry={reload} />;
  }

  return (
    <>
      <PanelShell
        scrollLocked={loading && files.length === 0}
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
          <BandHeading title="Library" icon={FileStack} count={overview?.totalFiles ?? 0} />
          <OverviewStats
            columns={3}
            stats={[
              {
                label: "Files",
                value: overview?.totalFiles ?? 0,
                icon: FileStack,
                accent: "primary",
              },
              {
                label: "Storage",
                value: formatBytes(overview?.totalBytes ?? 0),
                icon: HardDrive,
                accent: "sky",
              },
              {
                label: "Placed",
                value: overview?.placed ?? 0,
                icon: Layers,
                accent: "green",
                detail: "in at least one lesson",
              },
              {
                label: "Unused",
                value: overview?.unused ?? 0,
                icon: FileStack,
                accent: "amber",
                // The most actionable thing this band can say.
                tone: (overview?.unused ?? 0) > 0 ? "text-status-warning-foreground" : undefined,
                detail: "nothing places these",
                onClick: () => patch({ usage: "unplaced" }),
              },
              {
                label: "Added",
                value: overview?.addedLast30 ?? 0,
                icon: CalendarDays,
                accent: "violet",
                detail: "in the last 30 days",
              },
              {
                label: "Avg size",
                value:
                  overview && overview.totalFiles > 0
                    ? formatBytes(Math.round(overview.totalBytes / overview.totalFiles))
                    : "—",
                icon: HardDrive,
                accent: "neutral",
              },
            ]}
          />
        </div>

        <div className="sticky top-0 z-20 bg-surface-panel">
          <div className="flex flex-wrap items-center gap-2 border-b border-border px-3 py-1.5">
            <div className="relative min-w-40 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
              <Input
                value={query.search}
                onChange={(event) => patch({ search: event.target.value })}
                placeholder="Search files"
                className="h-9 pl-8"
              />
            </div>

            <Select value={query.fileType} onChange={(value) => patch({ fileType: value as FileType | "all" })}>
              <option value="all">All types</option>
              {FILE_TYPES.map((type) => (
                <option key={type} value={type}>
                  {FILE_TYPE_LABEL[type]}
                </option>
              ))}
            </Select>

            <Select value={query.usage} onChange={(value) => patch({ usage: value as Usage })}>
              <option value="all">Any usage</option>
              <option value="placed">Placed</option>
              <option value="unplaced">Unused</option>
            </Select>

            <Select value={query.status} onChange={(value) => patch({ status: value as Status })}>
              <option value="all">Any status</option>
              <option value="ready">Ready</option>
              <option value="processing">Processing</option>
            </Select>

            <Select value={query.added} onChange={(value) => patch({ added: value as Added })}>
              <option value="all">Any time</option>
              <option value="last7">Last 7 days</option>
              <option value="last30">Last 30 days</option>
              <option value="last90">Last 90 days</option>
              <option value="thisYear">This year</option>
            </Select>

            <Button size="sm" className="h-9 shrink-0" onClick={() => setUploadOpen(true)}>
              <Upload className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Upload</span>
            </Button>
          </div>

          <div className="flex h-10 items-center gap-2.5 bg-surface-panel px-3">
            <span className="w-9 shrink-0" />
            <SortableHeader
              column="title"
              label="File"
              icon={Type}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.title}
              onSort={sort}
              className="min-w-0 flex-1"
            />
            <span className="hidden w-28 shrink-0 items-center gap-1.5 text-[11px] font-semibold tracking-wide text-text-subtle uppercase sm:flex">
              <Shapes className="h-3.5 w-3.5" />
              Type
            </span>
            <SortableHeader
              column="size"
              label="Size"
              icon={HardDrive}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.size}
              onSort={sort}
              className="hidden w-20 shrink-0 justify-end md:flex"
            />
            <SortableHeader
              column="placements"
              label="Lessons"
              icon={Layers}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.placements}
              onSort={sort}
              className="hidden w-20 shrink-0 justify-end sm:flex"
            />
            <SortableHeader
              column="createdAt"
              label="Added"
              icon={CalendarDays}
              activeColumn={query.sortBy}
              direction={query.sortOrder}
              firstDirection={FIRST_DIRECTION.createdAt}
              onSort={sort}
              className="hidden w-24 shrink-0 lg:flex"
            />
            <span className="w-27 shrink-0" />
          </div>
        </div>

        {loading && files.length === 0 ? (
          <RowSkeletons />
        ) : files.length === 0 ? (
          <PanelEmptyState
            icon={FileStack}
            /* "Nothing here" and "nothing matches" are different problems and
               get different copy — one needs an upload, the other a reset. */
            title={filtered ? "No files match those filters" : "The library is empty"}
            hint={
              filtered
                ? "Try a broader search or clear a filter."
                : "Upload a file once, then place it into as many lessons as you like."
            }
            action={
              filtered ? (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() =>
                    patch({
                      search: "",
                      fileType: "all",
                      usage: "all",
                      status: "all",
                      added: "all",
                    })
                  }
                >
                  Reset filters
                </Button>
              ) : (
                <Button size="sm" onClick={() => setUploadOpen(true)}>
                  <Upload className="h-3.5 w-3.5" />
                  Upload a file
                </Button>
              )
            }
          />
        ) : (
          <ul>
            {files.map((file) => {
              const Icon = TYPE_ICON[file.fileType ?? "others"];
              const processing = file.uploadStatus === "pending";
              return (
                <li
                  key={file.documentId}
                  className="group flex min-h-15 items-center gap-2.5 px-3 py-2.5 transition-colors even:bg-surface-panel/50 hover:bg-accent/40"
                >
                  <span
                    className={cn(
                      "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg",
                      processing
                        ? "bg-status-warning-soft text-status-warning"
                        : "bg-primary/10 text-primary",
                    )}
                  >
                    {processing ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <Icon className="h-4 w-4" />
                    )}
                  </span>

                  {/* The row body is the preview trigger: clicking a file in a
                      library should show it, and a hidden-until-hover icon is
                      not where anyone looks first. Spans throughout — a button
                      may only contain phrasing content. */}
                  <button
                    type="button"
                    onClick={() => setPreviewing(file)}
                    className="min-w-0 flex-1 cursor-pointer text-left"
                  >
                    <span className="flex min-w-0 items-center gap-1.5">
                      <span className="truncate text-sm font-medium text-foreground">
                        {file.title}
                      </span>
                      {file.extension && (
                        <span className="shrink-0 rounded bg-muted/40 px-1 py-0.5 font-mono text-[9px] font-bold text-text-subtle">
                          {file.extension}
                        </span>
                      )}
                      {processing && (
                        <span className="shrink-0 rounded bg-status-warning-soft px-1 py-0.5 text-[9px] font-bold text-status-warning uppercase">
                          Processing
                        </span>
                      )}
                    </span>
                    <span className="mt-0.5 block truncate text-[11px] text-text-subtle">
                      Updated {formatDate(file.updatedAt)}
                      {file.durationSeconds ? ` · ${formatDuration(file.durationSeconds)}` : ""}
                    </span>
                    {/* Phone-only restatement: every trailing column is gone
                        at this width. */}
                    <span className="mt-0.5 block truncate text-[11px] text-text-subtle sm:hidden">
                      {FILE_TYPE_LABEL[file.fileType ?? "others"]} · {formatBytes(file.fileSizeBytes)}{" "}
                      · {file.placementCount || "no"} placements
                    </span>
                  </button>

                  <span className="hidden w-28 shrink-0 truncate text-xs text-text-subtle sm:block">
                    {FILE_TYPE_LABEL[file.fileType ?? "others"]}
                  </span>

                  <span className="hidden w-20 shrink-0 text-right text-xs text-text-subtle tabular-nums md:block">
                    {formatBytes(file.fileSizeBytes)}
                  </span>

                  <span
                    className={cn(
                      "hidden w-20 shrink-0 text-right text-xs tabular-nums sm:block",
                      file.placementCount > 0 ? "font-medium text-primary" : "text-text-subtle",
                    )}
                  >
                    {file.placementCount || "—"}
                  </span>

                  <span className="hidden w-24 shrink-0 text-xs text-text-subtle lg:block">
                    {formatDate(file.createdAt)}
                  </span>

                  <div className="flex w-27 shrink-0 justify-end gap-0.5">
                    <IconButton label="Preview" onClick={() => setPreviewing(file)}>
                      <Eye className="h-3.5 w-3.5" />
                    </IconButton>
                    <IconButton label="Rename" onClick={() => setRenaming(file)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </IconButton>
                    <IconButton
                      label={file.placementCount > 0 ? "Where it's used" : "Not placed anywhere"}
                      // Disabled rather than hidden: the row's action set must
                      // not change shape from row to row.
                      disabled={file.placementCount === 0}
                      onClick={() => setPlacementsFor(file)}
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </IconButton>
                    <IconButton label="Delete" danger onClick={() => setDeleting(file)}>
                      <Trash2 className="h-3.5 w-3.5" />
                    </IconButton>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </PanelShell>

      <UploadDialog
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onUploaded={() => {
          reload();
          toast.add("success", "File added to the library.");
        }}
      />

      <RenameDialog
        file={renaming}
        onClose={() => setRenaming(null)}
        onRenamed={() => {
          reload();
          toast.add("success", "File renamed. Every placement now shows the new title.");
        }}
      />

      <PreviewDialog file={previewing} onClose={() => setPreviewing(null)} />

      <PlacementsDialog file={placementsFor} onClose={() => setPlacementsFor(null)} />

      <DeleteFileDialog
        file={deleting}
        onClose={() => setDeleting(null)}
        onDeleted={(placements) => {
          reload();
          toast.add(
            "success",
            placements > 0
              ? `File deleted, and removed from ${placements} ${placements === 1 ? "lesson" : "lessons"}.`
              : "File deleted.",
          );
        }}
      />
    </>
  );
}

function Select({
  value,
  onChange,
  children,
}: {
  value: string;
  onChange: (value: string) => void;
  children: React.ReactNode;
}) {
  return (
    <select
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className="h-9 shrink-0 cursor-pointer rounded-md border border-input bg-input/30 px-2 text-sm text-foreground"
    >
      {children}
    </select>
  );
}

function IconButton({
  label,
  danger,
  disabled,
  onClick,
  children,
}: {
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={label}
      aria-label={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        "flex h-7 w-7 shrink-0 cursor-pointer items-center justify-center rounded-md text-text-subtle transition-colors",
        danger ? "hover:bg-status-danger-soft hover:text-status-danger" : "hover:bg-muted hover:text-foreground",
        "disabled:cursor-not-allowed disabled:opacity-35 disabled:hover:bg-transparent disabled:hover:text-text-subtle",
      )}
    >
      {children}
    </button>
  );
}

/**
 * Mounted only while open, so every upload starts from a genuinely empty form
 * rather than one an effect had to remember to clear.
 */
function UploadDialog({
  open,
  onOpenChange,
  onUploaded,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onUploaded: () => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {open && <UploadForm onOpenChange={onOpenChange} onUploaded={onUploaded} />}
    </Dialog>
  );
}

function UploadForm({
  onOpenChange,
  onUploaded,
}: {
  onOpenChange: (open: boolean) => void;
  onUploaded: () => void;
}) {
  const toast = useToast();
  const [mode, setMode] = React.useState<"upload" | "link">("upload");
  const [file, setFile] = React.useState<File | null>(null);
  const [linkUrl, setLinkUrl] = React.useState("");
  const [title, setTitle] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const [dragging, setDragging] = React.useState(false);

  const media = mode === "link" ? classifyExternalUrl(linkUrl) : null;
  const ready = mode === "upload" ? file !== null : media !== null;

  function pick(next: File | null) {
    setFile(next);
    // Seed the title from the filename, minus its extension — the extension is
    // shown separately and repeating it in the title is noise.
    if (next && !title.trim()) setTitle(next.name.replace(/\.[^.]+$/, ""));
  }

  async function submit() {
    if (!ready) return;
    setBusy(true);
    try {
      if (mode === "link" && media) {
        // JSON rather than multipart — that is what the route keys off to tell
        // a link from an upload.
        await apiPost("/api/library-files", { url: media.url, title: title.trim() || undefined });
      } else if (file) {
        const form = new FormData();
        form.append("file", file);
        form.append("title", title.trim() || file.name);
        await apiPost("/api/library-files", form);
      }
      onOpenChange(false);
      onUploaded();
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError
          ? error.message
          : mode === "link"
            ? "That link could not be added."
            : "That upload did not complete.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Add to the library</DialogTitle>
          <DialogDescription>
            Either way it becomes a library entry: added once, placed in as many
            lessons as you like, and counted in the deletion preview.
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="flex items-center gap-1 rounded-lg border border-border p-1">
            {(
              [
                ["upload", "Upload a file", Upload],
                ["link", "Paste a link", LinkIcon],
              ] as const
            ).map(([value, label, Icon]) => (
              <button
                key={value}
                type="button"
                onClick={() => setMode(value)}
                className={cn(
                  "flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium transition-colors",
                  mode === value
                    ? "bg-primary text-primary-foreground"
                    : "text-text-subtle hover:bg-accent hover:text-foreground",
                )}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>

          {mode === "link" ? (
            <div className="space-y-2">
              <Input
                value={linkUrl}
                onChange={(event) => setLinkUrl(event.target.value)}
                placeholder="https://www.youtube.com/watch?v=…"
                inputMode="url"
              />
              <p
                className={cn(
                  "text-xs",
                  media
                    ? "text-status-success-foreground"
                    : linkUrl.trim()
                      ? "text-status-warning-foreground"
                      : "text-text-subtle",
                )}
              >
                {media
                  ? media.kind === "page"
                    ? `Shown as a link that opens ${media.host} in a new tab.`
                    : `Plays in the lesson, from ${media.host}.`
                  : linkUrl.trim()
                    ? "That needs to be a full address starting with http:// or https://"
                    : "A YouTube or Vimeo video, a direct media file, or any page."}
              </p>
            </div>
          ) : (
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDragging(true);
            }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => {
              event.preventDefault();
              setDragging(false);
              pick(event.dataTransfer.files[0] ?? null);
            }}
            className={cn(
              "group relative flex aspect-video cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed px-4 text-center transition-all duration-200",
              dragging
                ? "scale-[1.01] border-primary bg-primary/5"
                : "border-border-strong/60 hover:border-primary/40 hover:bg-muted/30",
              busy && "pointer-events-none opacity-50",
            )}
          >
            <span className="rounded-full bg-primary/10 p-3 text-primary transition-transform group-hover:scale-110">
              <Upload className="h-5 w-5" />
            </span>
            <span className="text-sm font-medium">
              {file ? file.name : "Drop a file here or "}
              {!file && <span className="text-primary underline underline-offset-2">browse</span>}
            </span>
            <span className="text-[11px] text-text-subtle">
              {file ? formatBytes(file.size) : "Video, audio, images, documents and archives. Up to 200 MB."}
            </span>
            <input
              type="file"
              accept={LIBRARY_UPLOAD_ACCEPT}
              className="sr-only"
              onChange={(event) => pick(event.target.files?.[0] ?? null)}
            />
          </label>
          )}

          <Field
            label="Title"
            hint={
              mode === "link"
                ? "Shown wherever a placement sets no override. Blank names it after the site."
                : "Shown wherever a placement sets no override."
            }
          >
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Week 1 lecture"
            />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={() => onOpenChange(false)} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" disabled={!ready || busy} onClick={() => void submit()}>
            {busy
              ? mode === "link"
                ? "Adding…"
                : "Uploading…"
              : mode === "link"
                ? "Add link"
                : "Upload"}
          </Button>
        </DialogFooter>
    </DialogContent>
  );
}

/** Keyed by file id, so opening it for a different file seeds that file's title. */
function RenameDialog({
  file,
  onClose,
  onRenamed,
}: {
  file: LibraryFileRow | null;
  onClose: () => void;
  onRenamed: () => void;
}) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && onClose()}>
      {file && <RenameForm key={file.documentId} file={file} onClose={onClose} onRenamed={onRenamed} />}
    </Dialog>
  );
}

function RenameForm({
  file,
  onClose,
  onRenamed,
}: {
  file: LibraryFileRow;
  onClose: () => void;
  onRenamed: () => void;
}) {
  const toast = useToast();
  const [title, setTitle] = React.useState(file.title);
  const [busy, setBusy] = React.useState(false);

  async function submit() {
    if (!title.trim()) return;
    setBusy(true);
    try {
      await apiPatch(`/api/library-files/${file.documentId}`, { title: title.trim() });
      onClose();
      onRenamed();
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not rename that file.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Rename file</DialogTitle>
        </DialogHeader>
        <DialogBody>
          <Field
            label="Title"
            hint={
              file.placementCount > 0
                ? `This updates ${file.placementCount} ${file.placementCount === 1 ? "placement" : "placements"} that use the file's own title.`
                : "Shown wherever a placement sets no override."
            }
          >
            <Input value={title} onChange={(event) => setTitle(event.target.value)} autoFocus />
          </Field>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button size="sm" disabled={!title.trim() || busy} onClick={() => void submit()}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
    </DialogContent>
  );
}

interface FileDetail extends LibraryFileRow {
  mime: string | null;
  fileName: string | null;
  /** Path back into this app; null when the row has no stored asset. */
  contentUrl: string | null;
}

function PreviewDialog({
  file,
  onClose,
}: {
  file: LibraryFileRow | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && onClose()}>
      {file && <FilePreview key={file.documentId} file={file} onClose={onClose} />}
    </Dialog>
  );
}

/**
 * Shows a file.
 *
 * The list deliberately carries no storage URL, so the preview fetches the row
 * again to learn where the bytes are. What it renders follows the MIME type
 * rather than the library's own category: `document` covers both a PDF the
 * browser can display and a DOCX it cannot, and guessing wrong means an empty
 * frame instead of a download button.
 */
function FilePreview({ file, onClose }: { file: LibraryFileRow; onClose: () => void }) {
  const { data, error, loading } = useAsyncData(
    `library-file:${file.documentId}`,
    () => apiGet<{ data: FileDetail }>(`/api/library-files/${file.documentId}`),
    "Could not open this file.",
  );

  const detail = data?.data ?? null;
  const url = detail?.contentUrl ?? null;
  const mime = detail?.mime ?? "";

  return (
    <DialogContent className="max-h-[85vh] max-w-4xl">
      <DialogHeader>
        <DialogTitle className="truncate">{file.title}</DialogTitle>
      </DialogHeader>
      <DialogBody>
        {loading ? (
          <div className="h-96 animate-pulse rounded-lg bg-skeleton" />
        ) : error || !url ? (
          <p className="py-16 text-center text-sm text-text-subtle">
            {error ?? "This file has no stored content to show."}
          </p>
        ) : (
          <PreviewBody file={file} url={url} mime={mime} />
        )}
      </DialogBody>
      <DialogFooter className="justify-between">
        <p className="text-[11px] text-text-subtle">
          {FILE_TYPE_LABEL[file.fileType ?? "others"]} · {formatBytes(file.fileSizeBytes)}
          {file.extension ? ` · ${file.extension}` : ""}
        </p>
        <div className="flex items-center gap-2">
          {url && (
            <>
              <Button variant="outline" size="sm" asChild>
                {/* Opens the same permission-checked path, just full-window —
                    a PDF or video is easier to read outside a dialog. */}
                <a href={url} target="_blank" rel="noreferrer">
                  <SquareArrowOutUpRight className="h-3.5 w-3.5" />
                  Open
                </a>
              </Button>
              <Button variant="outline" size="sm" asChild>
                <a href={`${url}?download=1`}>
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              </Button>
            </>
          )}
          <Button size="sm" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogFooter>
    </DialogContent>
  );
}

const FRAME = "h-[60vh] w-full rounded-lg border border-border bg-surface-panel";

function PreviewBody({
  file,
  url,
  mime,
}: {
  file: LibraryFileRow;
  url: string;
  mime: string;
}) {
  if (mime.startsWith("image/")) {
    return (
      // Plain <img>: the source is an authenticated route on this origin, not
      // an asset the image optimiser can fetch or cache.
      // eslint-disable-next-line @next/next/no-img-element
      <img
        src={url}
        alt={file.title}
        className="mx-auto max-h-[60vh] w-auto rounded-lg object-contain"
      />
    );
  }

  if (mime.startsWith("video/")) {
    return <video src={url} controls className={cn(FRAME, "bg-black")} />;
  }

  if (mime.startsWith("audio/")) {
    return (
      <div className="flex h-40 items-center justify-center rounded-lg border border-border bg-surface-panel px-6">
        <audio src={url} controls className="w-full" />
      </div>
    );
  }

  if (mime === "application/pdf" || mime.startsWith("text/")) {
    return <iframe src={url} title={file.title} className={FRAME} />;
  }

  return (
    <div className="flex h-40 flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-border text-center">
      <p className="text-sm text-foreground">This format cannot be shown in the browser.</p>
      <p className="text-[11px] text-text-subtle">Download it to open in another app.</p>
    </div>
  );
}

function PlacementsDialog({
  file,
  onClose,
}: {
  file: LibraryFileRow | null;
  onClose: () => void;
}) {
  return (
    <Dialog open={Boolean(file)} onOpenChange={(open) => !open && onClose()}>
      {file && <PlacementsList key={file.documentId} file={file} onClose={onClose} />}
    </Dialog>
  );
}

function PlacementsList({ file, onClose }: { file: LibraryFileRow; onClose: () => void }) {
  const { data, loading } = useAsyncData(
    `placements:${file.documentId}`,
    () =>
      apiGet<{ data: Placement[]; meta: { total: number; courseCount: number } }>(
        `/api/library-files/${file.documentId}/placements`,
      ),
  );

  const placements = data?.data ?? [];
  const courseCount = data?.meta.courseCount ?? 0;

  return (
    <DialogContent className="max-h-[80vh] max-w-2xl">
        <DialogHeader>
          <DialogTitle>Where “{file.title}” is used</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {loading ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }, (_, index) => (
                <div key={index} className="h-12 animate-pulse rounded-lg bg-skeleton" />
              ))}
            </div>
          ) : placements.length === 0 ? (
            <p className="py-8 text-center text-sm text-text-subtle">
              Nothing places this file yet.
            </p>
          ) : (
            <>
              <p className="text-xs text-text-subtle">
                {placements.length} {placements.length === 1 ? "placement" : "placements"} across{" "}
                {courseCount} {courseCount === 1 ? "course" : "courses"}.
              </p>
              <ul className="divide-y divide-border rounded-lg border border-border">
                {placements.map((placement) => (
                  <li key={placement.itemId} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-foreground">
                        {placement.itemTitle || file.title}
                      </p>
                      <p className="mt-0.5 truncate text-[11px] text-text-subtle">
                        {placement.courseName}
                        {placement.courseLabel ? ` · ${placement.courseLabel}` : ""} ›{" "}
                        {placement.lessonName}
                      </p>
                    </div>
                    {placement.courseArchivedAt && (
                      <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-text-subtle">
                        Archived
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            </>
          )}
        </DialogBody>
        <DialogFooter className="justify-end">
          <Button variant="outline" size="sm" onClick={onClose}>
            Close
          </Button>
        </DialogFooter>
    </DialogContent>
  );
}

function DeleteFileDialog({
  file,
  onClose,
  onDeleted,
}: {
  file: LibraryFileRow | null;
  onClose: () => void;
  onDeleted: (placements: number) => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = React.useState(false);

  /*
   * Counted live every time the dialog opens. A cached number would understate
   * a cascade nobody can undo — and a failed fetch must not block the delete,
   * it just means the confirmation says it could not work out the damage.
   */
  const { data, error, loading } = useAsyncData(
    file ? `impact:${file.documentId}` : "impact:none",
    async () =>
      file
        ? (
            await apiGet<{ data: { courses: number; lessons: number; students: number } }>(
              `/api/library-files/${file.documentId}/deletion-impact`,
            )
          ).data
        : null,
  );

  const impact = {
    loading: Boolean(file) && loading,
    failed: Boolean(error),
    courses: data?.courses ?? 0,
    lessons: data?.lessons ?? 0,
    students: data?.students ?? 0,
  };

  async function confirm() {
    if (!file) return;
    setBusy(true);
    try {
      const result = await apiDelete<{ placementsRemoved: number }>(
        `/api/library-files/${file.documentId}`,
      );
      onClose();
      onDeleted(result.placementsRemoved);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not delete that file.",
      );
    } finally {
      setBusy(false);
    }
  }

  const placed = (file?.placementCount ?? 0) > 0;

  return (
    <ConfirmDialog
      open={Boolean(file)}
      onOpenChange={(open) => !open && onClose()}
      title={`Delete “${file?.title}”?`}
      busy={busy}
      // Type-to-confirm only when the file is actually placed, and gated on the
      // row's own count so the requirement is fixed the moment the dialog opens.
      confirmPhrase={placed ? file?.title : undefined}
      confirmLabel="Delete file"
      onConfirm={() => void confirm()}
      description={
        <div className="space-y-3">
          <p>
            This deletes the file and removes it from every lesson that places it. It cannot be
            undone.
          </p>

          {impact.loading ? (
            <div className="grid grid-cols-3 gap-2">
              {Array.from({ length: 3 }, (_, index) => (
                <div key={index} className="h-14 animate-pulse rounded-lg bg-skeleton" />
              ))}
            </div>
          ) : impact.failed ? (
            <p className="text-xs text-status-warning">
              Could not work out what this affects. Delete only if you are sure.
            </p>
          ) : placed ? (
            <>
              <p className="text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
                What this affects
              </p>
              {/* Three across at every width so the confirm button never falls
                  below the fold. */}
              <div className="grid grid-cols-3 gap-2">
                <ImpactStat value={impact.courses} label="courses" />
                <ImpactStat value={impact.lessons} label="lessons" />
                <ImpactStat value={impact.students} label="students" />
              </div>
              <p className="text-xs text-text-subtle">
                Those courses and lessons survive — they lose this item. Any completions of it are
                erased.
              </p>
            </>
          ) : (
            <p className="text-xs text-text-subtle">Nothing places this file, so nothing else changes.</p>
          )}
        </div>
      }
    />
  );
}

function ImpactStat({ value, label }: { value: number; label: string }) {
  return (
    <div className="rounded-lg border border-border bg-muted/30 px-2 py-2 text-center">
      <p className="text-lg leading-tight font-semibold text-foreground tabular-nums">{value}</p>
      <p className="mt-0.5 text-[11px] leading-tight text-text-subtle">{label}</p>
    </div>
  );
}

function RowSkeletons() {
  return (
    <ul>
      {Array.from({ length: 12 }, (_, index) => (
        <li key={index} className="flex min-h-15 items-center gap-2.5 px-3 py-2.5">
          <span className="h-9 w-9 shrink-0 animate-pulse rounded-lg bg-skeleton-strong" />
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-48 animate-pulse rounded bg-skeleton" />
            <span className="mt-2 block h-2.5 w-32 animate-pulse rounded bg-skeleton" />
          </span>
          <span className="hidden h-2.5 w-20 shrink-0 animate-pulse rounded bg-skeleton sm:block" />
        </li>
      ))}
    </ul>
  );
}
