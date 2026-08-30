/**
 * An instructor's public profile: qualifications, skills and social links.
 *
 * ⚠️ **Everything here is author-supplied and ends up on a public page**, so
 * every value passes through this module on the way in AND on the way out.
 * Parsing on read is not belt-and-braces: these columns are plain text holding
 * JSON, so a row written before a rule existed — or edited around the app —
 * must not be able to put an unchecked string into an `href`.
 *
 * Stored as JSON in text columns rather than as Better Auth's `string[]` type,
 * which maps to a JSON column but only carries flat strings. A skill is a name
 * *and* a proficiency, and a social link is a platform *and* a URL; flattening
 * either into `"Python:expert"` would make the separator part of the schema.
 */

export const SKILL_PROFICIENCIES = ["beginner", "moderate", "strong", "expert"] as const;

export type SkillProficiency = (typeof SKILL_PROFICIENCIES)[number];

export const PROFICIENCY_LABEL: Record<SkillProficiency, string> = {
  beginner: "Beginner",
  moderate: "Moderate",
  strong: "Strong",
  expert: "Expert",
};

/** How full the bar reads. A quarter each, so "beginner" is still visible. */
export const PROFICIENCY_PERCENT: Record<SkillProficiency, number> = {
  beginner: 25,
  moderate: 50,
  strong: 75,
  expert: 100,
};

export function isSkillProficiency(value: unknown): value is SkillProficiency {
  return (
    typeof value === "string" &&
    (SKILL_PROFICIENCIES as readonly string[]).includes(value.trim().toLowerCase())
  );
}

export interface Skill {
  name: string;
  proficiency: SkillProficiency;
}

export interface SocialLink {
  /** Free text — the label is derived, so an unknown platform still renders. */
  platform: string;
  url: string;
}

export interface InstructorProfile {
  qualifications: string[];
  skills: Skill[];
  socialLinks: SocialLink[];
}

export const EMPTY_PROFILE: InstructorProfile = {
  qualifications: [],
  skills: [],
  socialLinks: [],
};

/*
 * Caps. Not arbitrary: these render on a public page as a list, and a profile
 * with two hundred "skills" is a denial-of-legibility on everyone who opens it.
 */
const MAX_QUALIFICATIONS = 20;
const MAX_SKILLS = 20;
const MAX_SOCIAL_LINKS = 8;
const MAX_TEXT = 160;

/**
 * Where a social link may point.
 *
 * `javascript:` and `data:` are the ones that matter — either would be script
 * execution in a field every instructor can edit, published to a page anyone
 * can open. The same rule the Markdown renderer applies to authored links.
 */
export function safeSocialUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const url = raw.trim();
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? parsed.toString() : null;
  } catch {
    return null;
  }
}

function readText(value: unknown, max = MAX_TEXT): string | null {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/\s+/g, " ");
  return text ? text.slice(0, max) : null;
}

/** Parses whatever is in the column, dropping anything that does not fit. */
export function parseQualifications(value: unknown): string[] {
  const list = toArray(value);
  const out: string[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    const text = readText(entry, 200);
    if (!text || seen.has(text.toLowerCase())) continue;
    seen.add(text.toLowerCase());
    out.push(text);
    if (out.length >= MAX_QUALIFICATIONS) break;
  }
  return out;
}

export function parseSkills(value: unknown): Skill[] {
  const list = toArray(value);
  const out: Skill[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as { name?: unknown; proficiency?: unknown };
    const name = readText(raw.name, 60);
    if (!name || seen.has(name.toLowerCase())) continue;
    // An unrecognised level reads as the lowest rather than being dropped: the
    // skill is the fact, the bar is the decoration.
    const proficiency = isSkillProficiency(raw.proficiency)
      ? (String(raw.proficiency).trim().toLowerCase() as SkillProficiency)
      : "moderate";
    seen.add(name.toLowerCase());
    out.push({ name, proficiency });
    if (out.length >= MAX_SKILLS) break;
  }
  return out;
}

export function parseSocialLinks(value: unknown): SocialLink[] {
  const list = toArray(value);
  const out: SocialLink[] = [];
  const seen = new Set<string>();
  for (const entry of list) {
    if (!entry || typeof entry !== "object") continue;
    const raw = entry as { platform?: unknown; url?: unknown };
    const url = safeSocialUrl(raw.url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({ platform: readText(raw.platform, 40) ?? "", url });
    if (out.length >= MAX_SOCIAL_LINKS) break;
  }
  return out;
}

/** A stored column: JSON text, an already-parsed value, or nothing. */
function toArray(value: unknown): unknown[] {
  if (Array.isArray(value)) return value;
  if (typeof value !== "string" || !value.trim()) return [];
  try {
    const parsed = JSON.parse(value);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    // A column holding something that is not JSON is a column written by
    // something that is not this app. Empty is the safe reading.
    return [];
  }
}

export function parseInstructorProfile(row: {
  qualifications?: unknown;
  skills?: unknown;
  socialLinks?: unknown;
}): InstructorProfile {
  return {
    qualifications: parseQualifications(row.qualifications),
    skills: parseSkills(row.skills),
    socialLinks: parseSocialLinks(row.socialLinks),
  };
}

/** Back to the string the column holds. Sanitised first, always. */
export function serializeInstructorProfile(profile: Partial<InstructorProfile>): {
  qualifications?: string;
  skills?: string;
  socialLinks?: string;
} {
  const out: { qualifications?: string; skills?: string; socialLinks?: string } = {};
  if (profile.qualifications !== undefined) {
    out.qualifications = JSON.stringify(parseQualifications(profile.qualifications));
  }
  if (profile.skills !== undefined) out.skills = JSON.stringify(parseSkills(profile.skills));
  if (profile.socialLinks !== undefined) {
    out.socialLinks = JSON.stringify(parseSocialLinks(profile.socialLinks));
  }
  return out;
}

/**
 * The label a social pill shows.
 *
 * Matched loosely because an author types the platform themselves, and falls
 * back to the host so an unrecognised link still says where it goes rather
 * than rendering a blank circle.
 */
export function socialLabel(link: SocialLink): string {
  const platform = link.platform.toLowerCase();
  if (platform.includes("linkedin")) return "LinkedIn";
  if (platform.includes("facebook")) return "Facebook";
  if (platform.includes("github")) return "GitHub";
  if (platform.includes("youtube")) return "YouTube";
  if (platform.includes("instagram")) return "Instagram";
  if (platform === "x" || platform.includes("twitter")) return "X";
  if (link.platform) return link.platform;
  try {
    return new URL(link.url).hostname.replace(/^www\./, "");
  } catch {
    return "Link";
  }
}
