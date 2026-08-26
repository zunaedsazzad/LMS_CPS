import type { Metadata } from "next";
import { Bricolage_Grotesque } from "next/font/google";

import { ThemeScript } from "@/components/theme-script";
import { ToastProvider } from "@/components/ui/toast";

import "./globals.css";

/**
 * The brand face. Exposed as `--font-bricolage`, which `globals.css` folds into
 * `--font-brand` — markup only ever names the semantic variable.
 */
const bricolage = Bricolage_Grotesque({
  variable: "--font-bricolage",
  subsets: ["latin"],
  display: "swap",
});

export const metadata: Metadata = {
  title: {
    default: "LMS CPS",
    template: "%s · LMS CPS",
  },
  description:
    "Courses, lessons, quizzes and learner progress — one platform for your academy.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    /*
     * `suppressHydrationWarning` because ThemeScript writes `class="dark"` and
     * `data-color-palette` onto this element before React hydrates. That
     * mismatch is the entire point of running it early — without it the page
     * paints light and then flips.
     */
    <html lang="en" className={`${bricolage.variable} h-full antialiased`} suppressHydrationWarning>
      <head>
        <ThemeScript />
      </head>
      <body className="flex min-h-full flex-col">
        <ToastProvider>{children}</ToastProvider>
      </body>
    </html>
  );
}
