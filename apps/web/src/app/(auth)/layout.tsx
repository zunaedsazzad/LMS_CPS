import { GraduationCap } from "lucide-react";
import Link from "next/link";

import { SITE } from "@/lib/site";

/**
 * A centred card on a plain field. No navbar: the only things worth doing on
 * these pages are signing in and going home, and both are already here.
 */
export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-background px-4 py-12">
      <div className="w-full max-w-3xl">
        <Link
          href="/"
          className="mx-auto mb-6 flex w-fit items-center justify-center gap-2 transition-opacity hover:opacity-80"
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary">
            <GraduationCap className="h-6 w-6 text-primary-foreground" />
          </span>
          <span className="text-2xl font-bold text-foreground">{SITE.name}</span>
        </Link>
        {children}
      </div>
    </div>
  );
}
