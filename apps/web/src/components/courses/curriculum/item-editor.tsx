"use client";

import { Eye, Pencil } from "lucide-react";
import * as React from "react";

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
import { ApiClientError, apiPatch } from "@/lib/api-client";
import { renderMarkdown } from "@/lib/markdown";
import type { DisplayLessonItem } from "@/lib/types";

/**
 * Correcting a placed item.
 *
 * ⚠️ What this can change is deliberately narrow, and it mirrors the PATCH
 * allowlist rather than guessing: the title override, the description, and —
 * only for a reading — its body.
 *
 * A placement's **target** is not editable. Repointing a file placement at a
 * different file is a delete and an add, and doing it silently under an "edit"
 * label would change what every learner already reached. A reading is the
 * exception because its body *is* its content, written here for this lesson:
 * a lesson nobody can fix a typo in is not usable.
 *
 * `assessmentMode` is absent for a harder reason — Strapi refuses a request
 * that so much as names it, because changing it mid-flight would pull the timer
 * out from under students already sitting the paper.
 */
export function ItemEditor({
  item,
  courseId,
  open,
  onOpenChange,
  onSaved,
}: {
  item: DisplayLessonItem;
  courseId: string;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: () => void;
}) {
  const toast = useToast();
  const isReading = item.itemType === "text";

  /*
   * Seeded on mount. The caller keys this on the item, so opening it for a
   * different one mounts a fresh editor with the right values — no effect
   * syncing props into state, and no first render holding the previous item's.
   */
  const [title, setTitle] = React.useState(item.titleOverride ?? "");
  const [description, setDescription] = React.useState(item.description ?? "");
  const [textBody, setTextBody] = React.useState(item.textBody ?? "");
  const [previewing, setPreviewing] = React.useState(false);
  const [saving, setSaving] = React.useState(false);

  async function save() {
    if (isReading && !textBody.trim()) {
      toast.add("error", "A reading needs a body.");
      return;
    }

    setSaving(true);
    try {
      await apiPatch(`/api/courses/${courseId}/items/${item.documentId}`, {
        // Sent as null rather than omitted, so clearing an override actually
        // clears it and the item falls back to the library's own title.
        title: title.trim() || null,
        description: description.trim() || null,
        ...(isReading ? { textBody: textBody.trim() } : {}),
      });
      toast.add("success", "Saved.");
      onSaved();
      onOpenChange(false);
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not save that.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={isReading ? "max-w-3xl" : "max-w-lg"}>
        <DialogHeader>
          <DialogTitle>{isReading ? "Edit this reading" : "Edit this item"}</DialogTitle>
          <DialogDescription>
            {isReading
              ? "The body is written for this lesson and changes only here."
              : "The title and description belong to this placement. The file itself is edited in the content library, where the change reaches every lesson using it."}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <Field
            label="Title"
            hint={
              isReading
                ? "What this reading is called."
                : "Leave blank to use the library's own title."
            }
          >
            <Input
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder={isReading ? "Name this reading" : item.displayTitle}
            />
          </Field>

          <Field label="Description" hint="Shown under the title, in this lesson only.">
            <Textarea
              value={description}
              rows={2}
              onChange={(event) => setDescription(event.target.value)}
            />
          </Field>

          {isReading && (
            <Field label="Body">
              <div className="space-y-2">
                <div className="flex justify-end">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setPreviewing((value) => !value)}
                    disabled={!textBody.trim()}
                  >
                    {previewing ? (
                      <Pencil className="h-3.5 w-3.5" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" />
                    )}
                    {previewing ? "Write" : "Preview"}
                  </Button>
                </div>
                {previewing ? (
                  <div className="max-h-96 min-h-60 overflow-y-auto rounded-lg border border-border px-4 py-3">
                    {renderMarkdown(textBody)}
                  </div>
                ) : (
                  <Textarea
                    value={textBody}
                    rows={16}
                    onChange={(event) => setTextBody(event.target.value)}
                    className="min-h-60 font-mono text-sm"
                  />
                )}
              </div>
            </Field>
          )}
        </DialogBody>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)} disabled={saving}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={saving}>
            {saving ? "Saving…" : "Save"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
