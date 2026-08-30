"use client";

import { Check, Loader2, Plus, X } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { CoverField } from "@/components/ui/cover-field";
import { ApiClientError, apiGet, apiPatch, apiPost, queryString } from "@/lib/api-client";
import {
  BLOG_STATUSES,
  BLOG_STATUS_HINT,
  BLOG_STATUS_LABEL,
  normalizeTags,
  readingMinutesFor,
  type BlogStatus,
} from "@/lib/blog-status";
import { useDebounced } from "@/lib/hooks";
import { cn, slugify } from "@/lib/utils";

interface Category {
  documentId: string;
  name: string;
  slug: string;
}

export interface EditablePost {
  documentId: string;
  title: string;
  slug: string;
  excerpt: string | null;
  body: string | null;
  tags: string[];
  status: BlogStatus;
  liveAt: string | null;
  seoTitle: string | null;
  seoDescription: string | null;
  category: { documentId: string } | null;
  coverId: number | null;
  coverUrl: string | null;
}

type Tab = "write" | "publish" | "seo";

const TABS: { id: Tab; label: string }[] = [
  { id: "write", label: "Write" },
  { id: "publish", label: "Publish" },
  { id: "seo", label: "SEO" },
];

/**
 * Writing or editing a post.
 *
 * **Tabs, not a wizard.** A wizard walks you through decisions you have not
 * made, which is right for creating a course and wrong here — a post is written
 * in one long pass and then edited one field at a time, and both times the
 * author already knows what they came to change. Same reasoning as the course
 * editor.
 *
 * The whole draft is ONE flat object rather than per-tab state, so a tab going
 * off screen cannot take its values with it. The tabs are views onto the draft,
 * not owners of it.
 */
export function PostEditorDialog({
  open,
  post,
  categories,
  onOpenChange,
  onSaved,
  onCategoriesChanged,
}: {
  open: boolean;
  /** Null creates; a post edits it. */
  post: EditablePost | null;
  categories: Category[];
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
  onCategoriesChanged: () => void;
}) {
  const toast = useToast();
  const editing = Boolean(post);

  const [tab, setTab] = React.useState<Tab>("write");
  const [draft, setDraft] = React.useState(() => seedDraft(post));
  const [slugTouched, setSlugTouched] = React.useState(Boolean(post));
  const [tagInput, setTagInput] = React.useState("");
  const [saving, setSaving] = React.useState(false);
  const [errors, setErrors] = React.useState<Record<string, string>>({});

  function patch(next: Partial<typeof draft>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  /*
   * The slug follows the title until the author edits it, then stops for good.
   * Regenerating it after that would rewrite a URL somebody chose — and for a
   * published post, break every link to it.
   */
  const slug = slugTouched ? draft.slug : slugify(draft.title);
  const debouncedSlug = useDebounced(slug);
  const availability = useSlugAvailability(open ? debouncedSlug : "", post?.documentId);

  const readingMinutes = readingMinutesFor(draft.body);

  function addTag(raw: string) {
    const merged = normalizeTags([...draft.tags, raw]);
    patch({ tags: merged });
    setTagInput("");
  }

  function validate(): boolean {
    const found: Record<string, string> = {};
    if (draft.title.trim().length < 3) found.title = "A title needs at least 3 characters.";
    if (!slug) found.slug = "This post needs a URL.";
    else if (availability === "taken") found.slug = "That URL is already taken.";
    if (draft.status === "scheduled" && !draft.liveAt) {
      found.liveAt = "Say when this should go live.";
    }
    setErrors(found);

    // Jump to the first tab holding a problem rather than firing a toast the
    // author has to decode.
    if (found.title || found.slug) setTab("write");
    else if (found.liveAt) setTab("publish");

    return Object.keys(found).length === 0;
  }

  async function save() {
    if (!validate()) return;
    setSaving(true);
    try {
      const payload = {
        title: draft.title.trim(),
        slug,
        excerpt: draft.excerpt.trim() || null,
        body: draft.body,
        tags: draft.tags,
        status: draft.status,
        liveAt: draft.liveAt || null,
        seoTitle: draft.seoTitle.trim() || null,
        seoDescription: draft.seoDescription.trim() || null,
        categoryId: draft.categoryId || null,
        coverId: draft.coverId,
      };

      if (post) await apiPatch(`/api/blog-posts/${post.documentId}`, payload);
      else await apiPost("/api/blog-posts", payload);

      toast.add("success", post ? "Post saved." : "Post created.");
      onSaved();
      onOpenChange(false);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not save that post.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <DialogTitle>{editing ? "Edit post" : "Write a post"}</DialogTitle>
          <DialogDescription>
            {editing
              ? "Changes go live as soon as you save."
              : "Save it as a draft and come back, or publish it now."}
          </DialogDescription>
        </DialogHeader>

        <div className="flex gap-1 border-b border-border px-5">
          {TABS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              onClick={() => setTab(entry.id)}
              className={cn(
                "-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm font-medium transition-colors",
                tab === entry.id
                  ? "border-primary text-foreground"
                  : "border-transparent text-text-subtle hover:text-foreground",
              )}
            >
              {entry.label}
            </button>
          ))}
        </div>

        <DialogBody className="space-y-4">
          {tab === "write" && (
            <>
              <Field label="Title" htmlFor="post-title" required error={errors.title}>
                <Input
                  id="post-title"
                  value={draft.title}
                  onChange={(event) => patch({ title: event.target.value })}
                  placeholder="What is this post about?"
                />
              </Field>

              <Field
                label="URL"
                htmlFor="post-slug"
                required
                error={errors.slug}
                hint={
                  availability === "checking"
                    ? "Checking…"
                    : availability === "available"
                      ? `/blog/${slug} is free.`
                      : `Readers will find this at /blog/${slug || "…"}`
                }
              >
                <div className="relative">
                  <Input
                    id="post-slug"
                    value={slug}
                    onChange={(event) => {
                      setSlugTouched(true);
                      patch({ slug: event.target.value });
                    }}
                    placeholder="post-url"
                  />
                  <span className="absolute top-1/2 right-3 -translate-y-1/2">
                    {availability === "checking" && (
                      <Loader2 className="h-4 w-4 animate-spin text-text-subtle" />
                    )}
                    {availability === "available" && (
                      <Check className="h-4 w-4 text-status-success-foreground" />
                    )}
                    {availability === "taken" && (
                      <X className="h-4 w-4 text-status-danger-foreground" />
                    )}
                  </span>
                </div>
              </Field>

              <CoverField
                label="Cover image"
                aspect="aspect-2/1"
                hint="Shown on the archive card and above the article. Wide crops work best."
                url={draft.coverUrl}
                onChange={(image) =>
                  patch({ coverId: image?.id ?? null, coverUrl: image?.url ?? null })
                }
              />

              <Field
                label="Excerpt"
                htmlFor="post-excerpt"
                hint="The line under the title on the archive. Left blank, the card shows nothing."
              >
                <Textarea
                  id="post-excerpt"
                  value={draft.excerpt}
                  maxLength={320}
                  rows={2}
                  onChange={(event) => patch({ excerpt: event.target.value })}
                />
              </Field>

              <Field
                label="Body"
                htmlFor="post-body"
                hint={`Markdown. About ${readingMinutes} minute${readingMinutes === 1 ? "" : "s"} to read.`}
              >
                <Textarea
                  id="post-body"
                  value={draft.body}
                  rows={14}
                  onChange={(event) => patch({ body: event.target.value })}
                  placeholder={"# A heading\n\nWrite the post here. **Bold**, *italic*, - lists and [links](https://…) all render."}
                  className="font-mono text-sm"
                />
              </Field>
            </>
          )}

          {tab === "publish" && (
            <>
              <Field label="Status" hint={BLOG_STATUS_HINT[draft.status]}>
                <div className="flex flex-wrap gap-1.5">
                  {BLOG_STATUSES.map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => patch({ status })}
                      className={cn(
                        "h-8 cursor-pointer rounded-full border px-3 text-xs font-medium transition-colors",
                        draft.status === status
                          ? "border-primary bg-primary/10 text-primary"
                          : "border-input bg-input/30 text-text-subtle hover:bg-input/50",
                      )}
                    >
                      {BLOG_STATUS_LABEL[status]}
                    </button>
                  ))}
                </div>
              </Field>

              {draft.status !== "draft" && (
                <Field
                  label={draft.status === "scheduled" ? "Goes live" : "Published"}
                  htmlFor="post-published-at"
                  required={draft.status === "scheduled"}
                  error={errors.liveAt}
                  hint={
                    draft.status === "published"
                      ? "Leave this blank and it is stamped as you save."
                      : "The post appears on its own at this moment."
                  }
                >
                  <Input
                    id="post-published-at"
                    type="datetime-local"
                    value={draft.liveAt}
                    onChange={(event) => patch({ liveAt: event.target.value })}
                  />
                </Field>
              )}

              <CategoryField
                categories={categories}
                value={draft.categoryId}
                onChange={(categoryId) => patch({ categoryId })}
                onCreated={onCategoriesChanged}
              />

              <Field
                label="Tags"
                htmlFor="post-tags"
                hint="Up to 20. The category is the shelf; tags describe what is on it."
              >
                <div className="space-y-2">
                  <div className="flex gap-2">
                    <Input
                      id="post-tags"
                      value={tagInput}
                      onChange={(event) => setTagInput(event.target.value)}
                      onKeyDown={(event) => {
                        // Enter must not submit the dialog — it adds a tag.
                        if (event.key !== "Enter" && event.key !== ",") return;
                        event.preventDefault();
                        if (tagInput.trim()) addTag(tagInput);
                      }}
                      placeholder="Type a tag and press Enter"
                    />
                    <Button
                      type="button"
                      variant="secondary"
                      disabled={!tagInput.trim()}
                      onClick={() => addTag(tagInput)}
                    >
                      Add
                    </Button>
                  </div>
                  {draft.tags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {draft.tags.map((tag) => (
                        <Badge key={tag} variant="secondary">
                          {tag}
                          <button
                            type="button"
                            aria-label={`Remove ${tag}`}
                            onClick={() =>
                              patch({ tags: draft.tags.filter((entry) => entry !== tag) })
                            }
                            className="cursor-pointer text-text-subtle hover:text-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>
              </Field>
            </>
          )}

          {tab === "seo" && (
            <>
              <Field
                label="Search title"
                htmlFor="post-seo-title"
                hint={`Falls back to the post's title. ${draft.seoTitle.length}/70 characters.`}
              >
                <Input
                  id="post-seo-title"
                  value={draft.seoTitle}
                  maxLength={70}
                  onChange={(event) => patch({ seoTitle: event.target.value })}
                  placeholder={draft.title || "Same as the title"}
                />
              </Field>

              <Field
                label="Search description"
                htmlFor="post-seo-description"
                hint={`Falls back to the excerpt. ${draft.seoDescription.length}/200 characters.`}
              >
                <Textarea
                  id="post-seo-description"
                  value={draft.seoDescription}
                  maxLength={200}
                  rows={3}
                  onChange={(event) => patch({ seoDescription: event.target.value })}
                  placeholder={draft.excerpt || "Same as the excerpt"}
                />
              </Field>

              <div className="rounded-md border border-border bg-surface-panel/50 p-3">
                <p className="mb-1 text-[11px] font-semibold tracking-wide text-text-subtle uppercase">
                  How a result looks
                </p>
                <p className="truncate text-sm font-medium text-status-info-foreground">
                  {draft.seoTitle || draft.title || "Untitled post"}
                </p>
                <p className="truncate text-[11px] text-status-success-foreground">
                  /blog/{slug || "…"}
                </p>
                <p className="mt-0.5 line-clamp-2 text-xs text-text-subtle">
                  {draft.seoDescription || draft.excerpt || "No description yet."}
                </p>
              </div>
            </>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : editing ? "Save" : "Create post"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * One flat draft, seeded once on mount.
 *
 * Every value is held as the string the input produced and parsed at submit, so
 * a half-typed date stays a half-typed date rather than becoming `Invalid
 * Date`. `tags` is the one exception — it is edited as a list, not typed as one.
 */
function seedDraft(post: EditablePost | null) {
  return {
    title: post?.title ?? "",
    slug: post?.slug ?? "",
    excerpt: post?.excerpt ?? "",
    body: post?.body ?? "",
    tags: post?.tags ?? [],
    status: post?.status ?? ("draft" as BlogStatus),
    // `datetime-local` wants `YYYY-MM-DDTHH:mm` with no zone; an ISO instant
    // with a `Z` on it renders as blank.
    liveAt: post?.liveAt ? toLocalInput(post.liveAt) : "",
    seoTitle: post?.seoTitle ?? "",
    seoDescription: post?.seoDescription ?? "",
    categoryId: post?.category?.documentId ?? "",
    // Uploaded on pick rather than on save, so the draft carries an id that
    // already exists in the media library. `null` means "no cover", and saving
    // it is how an existing one is removed.
    coverId: post?.coverId ?? null,
    coverUrl: post?.coverUrl ?? null,
  };
}

function toLocalInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (value: number) => String(value).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

type Availability = "idle" | "checking" | "available" | "taken";

/**
 * Live slug availability.
 *
 * Advisory only — the write handler re-checks and can still return 409, because
 * two authors typing the same slug at once both see "available" here.
 */
function useSlugAvailability(slug: string, excludeId?: string): Availability {
  const [state, setState] = React.useState<{ slug: string; result: Availability }>({
    slug: "",
    result: "idle",
  });

  React.useEffect(() => {
    if (!slug) return;
    let cancelled = false;

    apiGet<{ available: boolean }>(`/api/blog-posts/slug-available${queryString({ slug, excludeId })}`)
      .then((response) => {
        if (!cancelled) {
          setState({ slug, result: response.available ? "available" : "taken" });
        }
      })
      .catch(() => {
        // A failed check is not a verdict. The write path decides.
        if (!cancelled) setState({ slug, result: "idle" });
      });

    return () => {
      cancelled = true;
    };
  }, [slug, excludeId]);

  if (!slug) return "idle";
  // Derived, not a flag: "checking" is simply "the answer we hold is for a
  // different slug", so the two can never disagree.
  return state.slug === slug ? state.result : "checking";
}

/** The category picker, with an inline "add one" so authoring is not blocked. */
function CategoryField({
  categories,
  value,
  onChange,
  onCreated,
}: {
  categories: Category[];
  value: string;
  onChange: (value: string) => void;
  onCreated: () => void;
}) {
  const toast = useToast();
  const [adding, setAdding] = React.useState(false);
  const [name, setName] = React.useState("");
  const [busy, setBusy] = React.useState(false);

  async function create() {
    if (!name.trim()) return;
    setBusy(true);
    try {
      const created = await apiPost<{ data: { documentId: string } }>("/api/blog-categories", {
        name,
      });
      onChange(created.data.documentId);
      onCreated();
      setName("");
      setAdding(false);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not create that category.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <Field
      label="Category"
      htmlFor="post-category"
      hint="One shelf per post, and optional. Tags are the other axis."
    >
      <div className="flex gap-2">
        <select
          id="post-category"
          value={value}
          onChange={(event) => onChange(event.target.value)}
          className="h-10 flex-1 cursor-pointer rounded-md border border-input bg-input/30 px-2 text-sm text-foreground"
        >
          <option value="">No category</option>
          {categories.map((category) => (
            <option key={category.documentId} value={category.documentId}>
              {category.name}
            </option>
          ))}
        </select>
        <Button type="button" variant="secondary" onClick={() => setAdding((open) => !open)}>
          <Plus className="h-3.5 w-3.5" />
          New
        </Button>
      </div>

      {adding && (
        <div className="mt-2 flex gap-2">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key !== "Enter") return;
              event.preventDefault();
              void create();
            }}
            placeholder="Category name"
          />
          <Button type="button" disabled={busy || !name.trim()} onClick={() => void create()}>
            {busy ? "Adding…" : "Add"}
          </Button>
        </div>
      )}
    </Field>
  );
}
