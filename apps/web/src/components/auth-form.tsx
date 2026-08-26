"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import * as React from "react";

import { Button } from "@/components/ui/button";
import { Field, Input, Textarea } from "@/components/ui/input";
import { useToast } from "@/components/ui/toast";
import { signIn, signUp } from "@/lib/auth-client";

type Mode = "sign-in" | "sign-up";

const COPY = {
  "sign-in": {
    title: "Welcome back",
    action: "Log in",
    pending: "Logging in…",
    prompt: "Don't have an account?",
    linkLabel: "Sign up",
    href: "/sign-up",
  },
  "sign-up": {
    title: "Create your account",
    action: "Sign up",
    pending: "Creating account…",
    prompt: "Already have an account?",
    linkLabel: "Log in",
    href: "/sign-in",
  },
} as const;

/**
 * A redirect target is a URL someone else controls — anyone can hand out a link
 * carrying one. Only same-origin *paths* are honoured, so `?redirectTo=` can
 * never bounce a freshly signed-in user to another site. `//evil.com` is
 * rejected too: browsers read it as protocol-relative and it is not a path.
 */
function safeRedirect(value: string | undefined): string {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/dashboard";
  return value;
}

export function AuthForm({ mode, redirectTo }: { mode: Mode; redirectTo?: string }) {
  const router = useRouter();
  const toast = useToast();
  const [errors, setErrors] = React.useState<Record<string, string>>({});
  const [pending, setPending] = React.useState(false);
  const copy = COPY[mode];

  async function onSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") ?? "").trim();
    const password = String(form.get("password") ?? "");

    const nextErrors: Record<string, string> = {};

    if (mode === "sign-up") {
      const name = String(form.get("name") ?? "").trim();
      const confirm = String(form.get("confirmPassword") ?? "");
      if (name.length < 2) nextErrors.name = "Please enter your full name.";
      if (password.length < 8) nextErrors.password = "Use at least 8 characters.";
      // Checked before the request rather than after: a mismatch is the user's
      // typo to fix, and a round trip adds nothing but delay.
      if (confirm !== password) nextErrors.confirmPassword = "Passwords do not match.";
    }

    if (!email.includes("@")) nextErrors.email = "Please enter a valid email address.";

    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setPending(true);
    const result =
      mode === "sign-up"
        ? await signUp.email({
            email,
            password,
            name: String(form.get("name") ?? "").trim(),
            ...(String(form.get("bio") ?? "").trim()
              ? { bio: String(form.get("bio") ?? "").trim() }
              : {}),
          })
        : await signIn.email({ email, password });
    setPending(false);

    if (result.error) {
      toast.add("error", result.error.message ?? "Something went wrong. Please try again.");
      return;
    }

    router.push(safeRedirect(redirectTo));
    // The layout above reads the session on the server; without this it would
    // serve the cached signed-out shell over a signed-in page.
    router.refresh();
  }

  return (
    <div className="w-full rounded-2xl border border-border bg-card p-8 shadow-2xl">
      <div className="mb-8 text-center">
        <h1 className="mb-2 text-2xl font-bold text-card-foreground">{copy.title}</h1>
        <p className="text-sm text-muted-foreground">
          {mode === "sign-up"
            ? "New accounts start as students. An admin can change that later."
            : "Sign in to reach your courses and progress."}
        </p>
      </div>

      <form onSubmit={onSubmit} noValidate className="space-y-5">
        {mode === "sign-up" ? (
          <>
            <div className="grid gap-5 md:grid-cols-2">
              <Field label="Full name" htmlFor="name" error={errors.name} required>
                <Input id="name" name="name" autoComplete="name" placeholder="Ada Lovelace" />
              </Field>
              <Field label="Email" htmlFor="email" error={errors.email} required>
                <Input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                />
              </Field>
              <Field
                label="Password"
                htmlFor="password"
                error={errors.password}
                hint="At least 8 characters."
                required
              >
                <Input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                />
              </Field>
              <Field
                label="Confirm password"
                htmlFor="confirmPassword"
                error={errors.confirmPassword}
                required
              >
                <Input
                  id="confirmPassword"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  placeholder="••••••••"
                />
              </Field>
            </div>

            <Field label="Bio" htmlFor="bio" hint="Optional. Up to 500 characters.">
              <Textarea
                id="bio"
                name="bio"
                maxLength={500}
                placeholder="A sentence about yourself"
              />
            </Field>
          </>
        ) : (
          <>
            <Field label="Email address" htmlFor="email" error={errors.email} required>
              <Input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
              />
            </Field>
            <Field label="Password" htmlFor="password" error={errors.password} required>
              <Input
                id="password"
                name="password"
                type="password"
                autoComplete="current-password"
                placeholder="••••••••"
              />
            </Field>
          </>
        )}

        <Button type="submit" disabled={pending} className="h-11 w-full font-semibold shadow-lg">
          {pending ? copy.pending : copy.action}
        </Button>
      </form>

      <div className="mt-6 text-center text-sm">
        <p className="text-muted-foreground">
          {copy.prompt}{" "}
          <Link
            href={copy.href}
            className="font-medium text-primary transition-colors hover:text-primary/80"
          >
            {copy.linkLabel}
          </Link>
        </p>
      </div>
    </div>
  );
}
