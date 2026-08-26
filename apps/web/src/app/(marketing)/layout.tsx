import { headers } from "next/headers";

import { Footer } from "@/components/site/footer";
import { Navbar } from "@/components/site/navbar";
import { auth } from "@/lib/auth";

/**
 * The public shell: navbar, page, footer.
 *
 * Session-dependent (the navbar shows either auth links or a dashboard link),
 * so these pages are rendered per request rather than statically.
 */
export default async function MarketingLayout({ children }: { children: React.ReactNode }) {
  const session = await auth.api.getSession({ headers: await headers() });

  return (
    <>
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 bg-background" />
      <div className="relative z-20 flex min-h-screen flex-col">
        <Navbar isSignedIn={Boolean(session)} userName={session?.user.name} />
        <main className="flex-1">{children}</main>
        <Footer />
      </div>
    </>
  );
}
