import { ExternalLink } from "lucide-react";

import { socialLabel, type SocialLink } from "@/lib/instructor-profile";

/**
 * An instructor's own links.
 *
 * ⚠️ Every URL has already been through `safeSocialUrl`, which admits only
 * `http:` and `https:` — an instructor cannot author a `javascript:` href into
 * a page anyone can open. `noopener noreferrer` because these leave the site.
 */
export function SocialLinks({ links }: { links: SocialLink[] }) {
  if (links.length === 0) return null;

  return (
    <div className="flex flex-wrap items-center gap-2 pt-1">
      {links.map((link) => {
        const label = socialLabel(link);
        return (
          <a
            key={link.url}
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            title={link.url}
            className="inline-flex items-center gap-1.5 rounded-full border border-border-strong px-3 py-1.5 text-xs font-medium text-text-subtle transition-colors hover:bg-surface-panel hover:text-foreground"
          >
            <ExternalLink className="h-3 w-3" />
            {label}
          </a>
        );
      })}
    </div>
  );
}
