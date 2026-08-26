"use client";

import { GraduationCap, Mail, Phone } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import * as React from "react";

import { HOME_ANCHORS, MAIN_NAV, SITE } from "@/lib/site";

export function Footer() {
  const pathname = usePathname();
  const year = new Date().getFullYear();

  const anchors = pathname === "/" ? HOME_ANCHORS : [];

  /*
   * Clicking an anchor is where the target is looked up, not render time.
   * Filtering the list against the DOM up front would mean reading it during
   * or just after paint — before a lazily revealed section necessarily exists —
   * and dropping links that are about to become valid. A click that finds
   * nothing simply falls through to the browser's own hash navigation.
   */
  function scrollTo(event: React.MouseEvent<HTMLAnchorElement>, href: string) {
    const target = document.getElementById(href.slice(1));
    if (!target) return;
    event.preventDefault();
    target.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  return (
    <footer className="bg-secondary">
      <div className="curstom-container mx-auto px-4 py-12 lg:px-8">
        <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-4">
            <Link
              href="/"
              className="flex items-center gap-2.5 transition-opacity hover:opacity-80"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-md bg-primary">
                <GraduationCap className="h-5 w-5 text-primary-foreground" />
              </span>
              <span className="text-lg font-bold text-foreground">{SITE.name}</span>
            </Link>
            <p className="text-sm leading-relaxed text-text-subtle">{SITE.tagline}</p>
          </div>

          <FooterColumn heading="Company">
            {MAIN_NAV.map((link) => (
              <li key={link.href}>
                <Link
                  href={link.href}
                  className="text-sm text-text-subtle transition-colors hover:text-primary"
                >
                  {link.label}
                </Link>
              </li>
            ))}
          </FooterColumn>

          {anchors.length > 0 ? (
            <FooterColumn heading="In this page">
              {anchors.map((item) => (
                <li key={item.href}>
                  <a
                    href={item.href}
                    onClick={(event) => scrollTo(event, item.href)}
                    className="text-sm text-text-subtle transition-colors hover:text-primary"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </FooterColumn>
          ) : (
            <FooterColumn heading="Support">
              <li>
                <Link
                  href="/contact"
                  className="text-sm text-text-subtle transition-colors hover:text-primary"
                >
                  Help center
                </Link>
              </li>
            </FooterColumn>
          )}

          <div>
            <h4 className="mb-4 text-sm font-semibold tracking-widest text-foreground uppercase">
              Contact
            </h4>
            <ul className="space-y-3">
              <li className="flex items-start gap-3 text-sm text-text-subtle">
                <Mail className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <a href={`mailto:${SITE.email}`} className="transition-colors hover:text-primary">
                  {SITE.email}
                </a>
              </li>
              <li className="flex items-start gap-3 text-sm text-text-subtle">
                <Phone className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                <a
                  href={`tel:${SITE.telephone.replace(/[^+\d]/g, "")}`}
                  className="transition-colors hover:text-primary"
                >
                  {SITE.telephone}
                </a>
              </li>
            </ul>
          </div>
        </div>
      </div>

      <div className="curstom-container mx-auto flex flex-col items-center justify-center gap-3 border-t border-border-strong px-4 py-5 sm:flex-row lg:px-8">
        <p className="text-sm text-muted-foreground">
          © {year} {SITE.name}. All rights reserved.
        </p>
      </div>
    </footer>
  );
}

function FooterColumn({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <div>
      <h4 className="mb-4 text-sm font-semibold tracking-widest text-foreground uppercase">
        {heading}
      </h4>
      <ul className="space-y-2.5">{children}</ul>
    </div>
  );
}
