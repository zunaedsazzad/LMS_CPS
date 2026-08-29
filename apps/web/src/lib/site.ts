/**
 * Site-level copy and navigation, in one place.
 *
 * The design this is ported from drives its public pages from a database-backed
 * page builder. That is deferred here (see the plan), so these constants are
 * the single edit point until it lands — deliberately shaped like the section
 * config it will become, so wiring it up later is a swap rather than a rewrite.
 */

export const SITE = {
  name: "LMS CPS",
  tagline: "Access quality lessons to transform the way you think, work, and succeed.",
  email: "hello@lmscps.example",
  telephone: "+1 (555) 010-0199",
} as const;

export interface NavLink {
  label: string;
  href: string;
}

export const MAIN_NAV: NavLink[] = [
  { label: "Home", href: "/" },
  { label: "Courses", href: "/courses" },
  { label: "Blog", href: "/blog" },
  { label: "About", href: "/about" },
  { label: "Contact", href: "/contact" },
];

/** Anchors for the footer's "in this page" column, filtered to ids that exist. */
export const HOME_ANCHORS: NavLink[] = [
  { label: "Overview", href: "#hero" },
  { label: "Courses", href: "#featured" },
  { label: "About", href: "#about" },
  { label: "Reviews", href: "#reviews" },
  { label: "FAQ", href: "#faq" },
];

/**
 * `href === '/'` must match exactly — a `startsWith` test would light the Home
 * pill on every route in the site.
 */
export function isNavLinkActive(href: string, pathname: string): boolean {
  return href === "/" ? pathname === "/" : pathname.startsWith(href);
}
