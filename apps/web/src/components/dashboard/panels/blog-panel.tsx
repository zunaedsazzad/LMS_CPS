"use client";

import {
  Archive,
  ArchiveRestore,
  CalendarClock,
  ExternalLink,
  FileText,
  Globe,
  PencilLine,
  Plus,
  Search,
  Trash2,
} from "lucide-react";
import * as React from "react";

import { PostEditorDialog, type EditablePost } from "@/components/blog/post-editor-dialog";
import {
  BandHeading,
  OverviewStats,
  PanelEmptyState,
  PanelErrorState,
  PanelShell,
} from "@/components/dashboard/panel-shell";
import { Pagination } from "@/components/dashboard/panels/users-panel";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import {
  ApiClientError,
  apiDelete,
  apiGet,
  apiPatch,
  queryString,
} from "@/lib/api-client";
import {
  BLOG_STATUSES,
  BLOG_STATUS_LABEL,
  isLive,
  type BlogStatus,
} from "@/lib/blog-status";
import type { MenuActionId, PendingAction } from "@/lib/dashboard-menu";
import { useAsyncData, useDebounced, useNow } from "@/lib/hooks";
import { cn, formatDate } from "@/lib/utils";

const PAGE_SIZE = 20;

interface PostRow {
  documentId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  tags: string[];
  status: BlogStatus;
  liveAt: string | null;
  updatedAt: string;
  readingMinutes: number;
  archivedAt: string | null;
  category: { documentId: string; name: string; slug: string } | null;
}

interface ListResponse {
  data: PostRow[];
  meta: { total: number; pageCount: number; tags: string[] };
}

interface Category {
  documentId: string;
  name: string;
  slug: string;
}

const STATUS_TABS: { id: BlogStatus | "all"; label: string }[] = [
  { id: "all", label: "All" },
  ...BLOG_STATUSES.map((status) => ({ id: status, label: BLOG_STATUS_LABEL[status] })),
];

/**
 * The blog, for Admins and Content Managers.
 *
 * Filed by STATUS rather than by date, because the question this panel is
 * opened with is "what is not out yet" — a draft nobody finished and a post
 * scheduled for a date that has quietly passed are the two rows worth finding,
 * and a date-ordered list buries both.
 *
 * Archive leads over delete on every row. A post taken out of circulation
 * usually wants to keep resolving at its own URL for whoever already has the
 * link; deleting is the one that cannot be undone.
 */
export function BlogPanel({
  pendingAction,
  onConsumeAction,
}: {
  pendingAction: PendingAction | null;
  onConsumeAction: (id: MenuActionId) => void;
}) {
  const toast = useToast();

  /*
   * Search, status and page live in ONE object so narrowing the list resets the
   * page in the same update. Held apart, a status change would leave `page` at
   * 3 for a result set that now has one page — an empty list that reads as a
   * bug rather than as a filter.
   */
  const [query, setQuery] = React.useState({
    search: "",
    status: "all" as BlogStatus | "all",
    page: 1,
  });
  const debouncedSearch = useDebounced(query.search);
  const [reloadKey, setReloadKey] = React.useState(0);
  const [categoryKey, setCategoryKey] = React.useState(0);
  const [editing, setEditing] = React.useState<{ post: EditablePost | null } | null>(null);
  const [deleting, setDeleting] = React.useState<PostRow | null>(null);
  const [busy, setBusy] = React.useState(false);

  const params = {
    search: debouncedSearch,
    status: query.status,
    page: query.page,
    pageSize: PAGE_SIZE,
    sort: "updated",
    includeArchived: true,
  };

  const { data, error, loading, staleData } = useAsyncData(
    `blog-posts:${reloadKey}:${JSON.stringify(params)}`,
    () => apiGet<ListResponse>(`/api/blog-posts${queryString(params)}`),
    "Could not load posts.",
  );

  const { data: categoryData } = useAsyncData(
    `blog-categories:${categoryKey}`,
    () => apiGet<{ data: Category[] }>("/api/blog-categories"),
    "Could not load categories.",
  );

  const shown = data ?? staleData;
  const posts = React.useMemo(() => shown?.data ?? [], [shown]);
  const total = shown?.meta.total ?? 0;
  const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));

  const reload = React.useCallback(() => setReloadKey((key) => key + 1), []);

  /*
   * The nav's "Write a post" command arrives as a one-shot signal carrying a
   * monotonic nonce, so running it twice in a row still registers and an
   * unrelated re-render cannot reopen the editor.
   */
  const [handledNonce, setHandledNonce] = React.useState(0);
  const pendingNonce = pendingAction?.id === "create-post" ? pendingAction.nonce : 0;

  if (pendingNonce > handledNonce) {
    // A render-phase update, which React applies before committing — the panel
    // opens with the editor already showing rather than flashing without it.
    setHandledNonce(pendingNonce);
    setEditing({ post: null });
  }

  React.useEffect(() => {
    if (pendingNonce > 0 && pendingNonce === handledNonce) onConsumeAction("create-post");
  }, [pendingNonce, handledNonce, onConsumeAction]);

  async function openEditor(row: PostRow) {
    // Refetched rather than seeded from the row: the list carries a trimmed
    // shape with no body and no SEO fields, so seeding from it would open an
    // editor that silently blanks them on save.
    try {
      const full = await apiGet<{ data: EditablePost }>(`/api/blog-posts/${row.documentId}`);
      setEditing({ post: full.data });
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not open that post.",
      );
    }
  }

  async function setArchived(row: PostRow, archived: boolean) {
    setBusy(true);
    try {
      await apiPatch(`/api/blog-posts/${row.documentId}`, {
        archivedAt: archived ? new Date().toISOString() : null,
      });
      toast.add("success", archived ? "Archived." : "Restored.");
      reload();
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not change that post.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!deleting) return;
    setBusy(true);
    try {
      await apiDelete(`/api/blog-posts/${deleting.documentId}`);
      toast.add("success", "Post deleted.");
      setDeleting(null);
      reload();
    } catch (caught) {
      toast.add(
        "error",
        caught instanceof ApiClientError ? caught.message : "Could not delete that post.",
      );
    } finally {
      setBusy(false);
    }
  }

  /*
   * ONE instant for the whole panel, ticking once a minute.
   *
   * Every "is this live yet" question below reads it, so a badge and the count
   * above it can never disagree — and a scheduled post crossing its moment
   * moves in both at once, without the list re-rendering every second for a
   * date that changes once.
   */
  const now = useNow(0);

  const counts = React.useMemo(
    () => ({
      live: posts.filter((post) => isLive(post, now)).length,
      // A scheduled post whose moment has passed IS live, so it must not be
      // counted as waiting — that is the figure an author would chase.
      waiting: posts.filter((post) => post.status === "scheduled" && !isLive(post, now)).length,
      drafts: posts.filter((post) => post.status === "draft" && !post.archivedAt).length,
    }),
    [posts, now],
  );

  if (error) return <PanelErrorState message={error} onRetry={reload} />;

  return (
    <PanelShell
      scrollLocked={loading && posts.length === 0}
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
        <BandHeading title="Posts" icon={FileText} count={total} />
        <OverviewStats
          columns={3}
          stats={[
            {
              label: "Live",
              value: counts.live,
              detail: "readable now",
              icon: Globe,
              accent: "green",
            },
            {
              label: "Scheduled",
              value: counts.waiting,
              detail: "still to appear",
              icon: CalendarClock,
              accent: "sky",
            },
            {
              label: "Drafts",
              value: counts.drafts,
              detail: "unfinished",
              icon: PencilLine,
              accent: counts.drafts > 0 ? "amber" : "neutral",
            },
          ]}
        />
      </div>

      <div className="sticky top-0 z-20 bg-surface-panel">
        <div className="flex items-center gap-2 border-b border-border px-3 py-1.5">
          <div className="relative min-w-40 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-subtle" />
            <Input
              value={query.search}
              onChange={(event) =>
                setQuery((current) => ({ ...current, search: event.target.value, page: 1 }))
              }
              placeholder="Search titles"
              className="h-9 pl-8"
            />
          </div>
          <Button size="sm" onClick={() => setEditing({ post: null })} className="shrink-0">
            <Plus className="h-3.5 w-3.5" />
            Write a post
          </Button>
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-border px-3 py-1.5">
          {STATUS_TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setQuery((current) => ({ ...current, status: entry.id, page: 1 }))}
              className={cn(
                "h-7 shrink-0 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors",
                query.status === entry.id
                  ? "border-primary bg-primary/10 text-primary"
                  : "border-input bg-input/30 text-text-subtle hover:bg-input/50",
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>
      </div>

      {loading && posts.length === 0 ? (
        <RowSkeletons />
      ) : posts.length === 0 ? (
        <PanelEmptyState
          icon={FileText}
          title={
            debouncedSearch || query.status !== "all" ? "Nothing matches" : "No posts yet"
          }
          hint={
            debouncedSearch || query.status !== "all"
              ? "Try a different search or status."
              : "Write the first one — it appears on /blog as soon as you publish it."
          }
        />
      ) : (
        <ul>
          {posts.map((post) => (
            <li
              key={post.documentId}
              className={cn(
                "flex min-h-16 items-center gap-2.5 px-3 py-2.5 transition-colors even:bg-surface-panel/50 hover:bg-accent/40",
                post.archivedAt && "opacity-60",
              )}
            >
              <div className="min-w-0 flex-1">
                <p className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-sm font-medium text-foreground">
                    {post.title}
                  </span>
                  <StatusBadge post={post} now={now} />
                  {post.archivedAt && <Badge variant="secondary">Archived</Badge>}
                </p>
                <p className="mt-0.5 truncate text-[11px] text-text-subtle">
                  /blog/{post.slug}
                  {post.category && ` · ${post.category.name}`}
                  {` · ${post.readingMinutes} min read`}
                  {post.liveAt
                    ? ` · ${isLive(post, now) ? "out" : "due"} ${formatDate(post.liveAt)}`
                    : ` · edited ${formatDate(post.updatedAt)}`}
                </p>
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                {isLive(post, now) && (
                  <Button size="sm" variant="ghost" asChild title="Open on the site">
                    <a href={`/blog/${post.slug}`} target="_blank" rel="noreferrer">
                      <ExternalLink className="h-3.5 w-3.5" />
                    </a>
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="ghost"
                  title="Edit"
                  onClick={() => void openEditor(post)}
                >
                  <PencilLine className="h-3.5 w-3.5" />
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  title={post.archivedAt ? "Restore" : "Archive"}
                  onClick={() => void setArchived(post, !post.archivedAt)}
                >
                  {post.archivedAt ? (
                    <ArchiveRestore className="h-3.5 w-3.5" />
                  ) : (
                    <Archive className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  title="Delete"
                  onClick={() => setDeleting(post)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-status-danger-foreground" />
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <PostEditorDialog
          key={editing.post?.documentId ?? "new"}
          open
          post={editing.post}
          categories={categoryData?.data ?? []}
          onOpenChange={(open) => {
            if (!open) setEditing(null);
          }}
          onSaved={reload}
          onCategoriesChanged={() => setCategoryKey((key) => key + 1)}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title="Delete this post?"
        confirmLabel="Delete"
        confirmPhrase={deleting?.slug}
        busy={busy}
        onConfirm={() => void remove()}
        description={
          deleting ? (
            <>
              <strong className="text-foreground">{deleting.title}</strong> and its URL go for
              good. Anyone holding a link to it will get a 404.
              <br />
              <br />
              If you only want it off the archive, <strong className="text-foreground">
                archive
              </strong>{" "}
              it instead — it stops being listed but keeps resolving for whoever already has the
              link.
            </>
          ) : null
        }
      />
    </PanelShell>
  );
}

/**
 * What the row says about visibility.
 *
 * ⚠️ A `scheduled` post whose moment has passed reads as **Published**, not
 * Scheduled. The status column alone is not the answer — the row is live, and
 * labelling it as still waiting would have an author chasing a publish that
 * already happened.
 */
function StatusBadge({ post, now }: { post: PostRow; now: number }) {
  if (post.status === "draft") return <Badge variant="secondary">Draft</Badge>;
  if (isLive(post, now)) return <Badge variant="success">Published</Badge>;
  return <Badge variant="info">Scheduled</Badge>;
}

function RowSkeletons() {
  return (
    <ul>
      {Array.from({ length: 8 }, (_, index) => (
        <li key={index} className="flex min-h-16 items-center gap-2.5 px-3 py-2.5">
          <span className="min-w-0 flex-1">
            <span className="block h-3 w-56 animate-pulse rounded bg-skeleton" />
            <span className="mt-2 block h-2.5 w-72 animate-pulse rounded bg-skeleton" />
          </span>
        </li>
      ))}
    </ul>
  );
}
