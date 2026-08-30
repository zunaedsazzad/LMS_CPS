"use client";

import { ExternalLink, Plus, X } from "lucide-react";
import * as React from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { ApiClientError, apiPatch } from "@/lib/api-client";
import {
  PROFICIENCY_LABEL,
  SKILL_PROFICIENCIES,
  safeSocialUrl,
  socialLabel,
  type Skill,
  type SkillProficiency,
  type SocialLink,
} from "@/lib/instructor-profile";
import { cn } from "@/lib/utils";

export interface EditableProfile {
  name: string | null;
  image: string | null;
  bio: string | null;
  qualifications: string[];
  skills: Skill[];
  socialLinks: SocialLink[];
}

/**
 * Your own profile.
 *
 * ⚠️ There is no user id anywhere in what this sends. The route updates the row
 * the session names, so this form cannot be pointed at somebody else — and
 * `role` is absent for the same reason, because accepting it would let anyone
 * promote themselves.
 *
 * The qualifications, skills and links only surface publicly for an instructor
 * (see `/instructors`), but everyone can fill them in: a Content Manager
 * promoted to Instructor later should not find their profile empty.
 */
export function ProfileEditor({
  profile,
  isInstructor,
  onSaved,
}: {
  profile: EditableProfile;
  isInstructor: boolean;
  onSaved: (next: EditableProfile) => void;
}) {
  const toast = useToast();

  const [draft, setDraft] = React.useState(profile);
  const [saving, setSaving] = React.useState(false);
  const [qualificationInput, setQualificationInput] = React.useState("");
  const [skillInput, setSkillInput] = React.useState("");
  const [skillLevel, setSkillLevel] = React.useState<SkillProficiency>("strong");
  const [linkPlatform, setLinkPlatform] = React.useState("");
  const [linkUrl, setLinkUrl] = React.useState("");

  function patch(next: Partial<EditableProfile>) {
    setDraft((current) => ({ ...current, ...next }));
  }

  const linkValid = safeSocialUrl(linkUrl) !== null;

  async function save() {
    if ((draft.name ?? "").trim().length < 2) {
      toast.add("error", "A name needs at least 2 characters.");
      return;
    }
    setSaving(true);
    try {
      const saved = await apiPatch<{ data: EditableProfile }>("/api/profile", {
        name: draft.name,
        bio: draft.bio,
        image: draft.image,
        qualifications: draft.qualifications,
        skills: draft.skills,
        socialLinks: draft.socialLinks,
      });
      // Seeded from the response, not the draft: the server sanitises, and the
      // form should show what was actually stored rather than what was typed.
      onSaved(saved.data);
      setDraft(saved.data);
      toast.add("success", "Profile saved.");
    } catch (error) {
      toast.add(
        "error",
        error instanceof ApiClientError ? error.message : "Could not save your profile.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-5 rounded-lg border border-border bg-card p-4 sm:p-5">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Your profile</h2>
        <p className="mt-0.5 text-xs text-text-subtle">
          {isInstructor
            ? "This is what learners see on your public instructor page."
            : "Filled in now, published if you are ever assigned as an instructor."}
        </p>
      </div>

      <Field label="Name">
        <Input
          value={draft.name ?? ""}
          onChange={(event) => patch({ name: event.target.value })}
          placeholder="Your name"
        />
      </Field>

      <Field
        label="Avatar URL"
        hint="A full https:// address. Left blank, your initials are used."
      >
        <Input
          value={draft.image ?? ""}
          onChange={(event) => patch({ image: event.target.value })}
          placeholder="https://…"
          inputMode="url"
        />
      </Field>

      <Field label="Bio" hint="A short introduction. Plain text.">
        <Textarea
          value={draft.bio ?? ""}
          rows={4}
          maxLength={1200}
          onChange={(event) => patch({ bio: event.target.value })}
          placeholder="What you teach, and what you did before."
        />
      </Field>

      <Field label="Qualifications" hint="One per line — a degree, a certification, years in the field.">
        <div className="space-y-2">
          <div className="flex gap-2">
            <Input
              value={qualificationInput}
              onChange={(event) => setQualificationInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key !== "Enter") return;
                // Enter adds a row; it must not submit the surrounding form.
                event.preventDefault();
                if (!qualificationInput.trim()) return;
                patch({ qualifications: [...draft.qualifications, qualificationInput] });
                setQualificationInput("");
              }}
              placeholder="MSc Computer Science, Imperial College"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!qualificationInput.trim()}
              onClick={() => {
                patch({ qualifications: [...draft.qualifications, qualificationInput] });
                setQualificationInput("");
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
          {draft.qualifications.length > 0 && (
            <ul className="space-y-1.5">
              {draft.qualifications.map((qualification, index) => (
                <li
                  key={`${qualification}-${index}`}
                  className="flex items-center gap-2 rounded-md border border-border bg-surface-panel/50 px-2.5 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate text-xs text-foreground">
                    {qualification}
                  </span>
                  <RemoveButton
                    label={`Remove ${qualification}`}
                    onClick={() =>
                      patch({
                        qualifications: draft.qualifications.filter((_, i) => i !== index),
                      })
                    }
                  />
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>

      <Field label="Skills" hint="Each renders as a bar on your profile.">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Input
              value={skillInput}
              onChange={(event) => setSkillInput(event.target.value)}
              placeholder="Python"
              className="min-w-40 flex-1"
            />
            <select
              value={skillLevel}
              onChange={(event) => setSkillLevel(event.target.value as SkillProficiency)}
              className="h-10 cursor-pointer rounded-md border border-input bg-input/30 px-2 text-sm text-foreground"
            >
              {SKILL_PROFICIENCIES.map((level) => (
                <option key={level} value={level}>
                  {PROFICIENCY_LABEL[level]}
                </option>
              ))}
            </select>
            <Button
              type="button"
              variant="secondary"
              disabled={!skillInput.trim()}
              onClick={() => {
                patch({
                  skills: [...draft.skills, { name: skillInput, proficiency: skillLevel }],
                });
                setSkillInput("");
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
          {draft.skills.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {draft.skills.map((skill, index) => (
                <li key={`${skill.name}-${index}`}>
                  <Badge variant="secondary" className="gap-1.5">
                    {skill.name}
                    <span className="text-text-subtle">
                      · {PROFICIENCY_LABEL[skill.proficiency]}
                    </span>
                    <RemoveButton
                      label={`Remove ${skill.name}`}
                      onClick={() =>
                        patch({ skills: draft.skills.filter((_, i) => i !== index) })
                      }
                    />
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>

      <Field label="Links" hint="Only http:// and https:// addresses are accepted.">
        <div className="space-y-2">
          <div className="flex flex-wrap gap-2">
            <Input
              value={linkPlatform}
              onChange={(event) => setLinkPlatform(event.target.value)}
              placeholder="LinkedIn"
              className="w-32"
            />
            <Input
              value={linkUrl}
              onChange={(event) => setLinkUrl(event.target.value)}
              placeholder="https://linkedin.com/in/…"
              inputMode="url"
              className="min-w-40 flex-1"
            />
            <Button
              type="button"
              variant="secondary"
              disabled={!linkValid}
              onClick={() => {
                patch({
                  socialLinks: [
                    ...draft.socialLinks,
                    { platform: linkPlatform, url: linkUrl.trim() },
                  ],
                });
                setLinkPlatform("");
                setLinkUrl("");
              }}
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
          {linkUrl.trim() && !linkValid && (
            <p className="text-xs text-status-warning-foreground">
              That needs to be a full http:// or https:// address.
            </p>
          )}
          {draft.socialLinks.length > 0 && (
            <ul className="flex flex-wrap gap-1.5">
              {draft.socialLinks.map((link, index) => (
                <li key={`${link.url}-${index}`}>
                  <Badge variant="secondary" className="gap-1.5">
                    <ExternalLink className="h-3 w-3" />
                    {socialLabel(link)}
                    <RemoveButton
                      label={`Remove ${socialLabel(link)}`}
                      onClick={() =>
                        patch({ socialLinks: draft.socialLinks.filter((_, i) => i !== index) })
                      }
                    />
                  </Badge>
                </li>
              ))}
            </ul>
          )}
        </div>
      </Field>

      <div className="flex justify-end">
        <Button onClick={() => void save()} disabled={saving}>
          {saving ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      className={cn("cursor-pointer text-text-subtle transition-colors hover:text-foreground")}
    >
      <X className="h-3 w-3" />
    </button>
  );
}
