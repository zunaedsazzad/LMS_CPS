"use client";

import { LogOut, Mail, Shield, User } from "lucide-react";
import { useRouter } from "next/navigation";
import * as React from "react";

import type { DashboardViewer } from "@/components/dashboard/dashboard-shell";
import {
  ProfileEditor,
  type EditableProfile,
} from "@/components/dashboard/panels/profile-editor";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { apiGet } from "@/lib/api-client";
import { signOut } from "@/lib/auth-client";
import { useAsyncData } from "@/lib/hooks";
import { ROLE_DESCRIPTION, ROLE_LABEL } from "@/lib/permissions";

export function ProfilePanel({ viewer }: { viewer: DashboardViewer }) {
  const router = useRouter();
  const [signingOut, setSigningOut] = React.useState(false);
  const [saved, setSaved] = React.useState<EditableProfile | null>(null);

  /*
   * Fetched rather than taken from `viewer`, which carries only what the
   * dashboard shell needs — no bio, no qualifications, no links.
   */
  const { data } = useAsyncData(
    "own-profile",
    () => apiGet<{ data: EditableProfile }>("/api/profile"),
    "Could not load your profile.",
  );

  const profile = saved ?? data?.data ?? null;

  async function handleSignOut() {
    setSigningOut(true);
    await signOut();
    router.push("/");
    router.refresh();
  }

  return (
    <div className="mx-auto w-full max-w-2xl space-y-6 px-4 py-6 sm:px-6">
      <div className="flex items-center gap-4">
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary">
          {(viewer.name ?? viewer.email).slice(0, 2).toUpperCase()}
        </span>
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-foreground">
            {viewer.name ?? "Unnamed"}
          </h1>
          <p className="mt-0.5 truncate text-sm text-text-subtle">{viewer.email}</p>
        </div>
      </div>

      {profile && (
        <ProfileEditor
          // Keyed on the loaded row so the form seeds once the fetch lands
          // rather than mounting empty and being synced by an effect.
          key={profile.name ?? "profile"}
          profile={profile}
          isInstructor={viewer.role === "instructor"}
          onSaved={(next) => {
            setSaved(next);
            // The shell's header reads the session, so a renamed user needs the
            // server components re-rendered to catch up.
            router.refresh();
          }}
        />
      )}

      <dl className="divide-y divide-border rounded-lg border border-border bg-card">
        <Row icon={User} label="Name" value={viewer.name ?? "Not set"} />
        <Row icon={Mail} label="Email" value={viewer.email} />
        <Row
          icon={Shield}
          label="Role"
          value={
            <span className="flex flex-col items-end gap-1">
              <Badge variant="default">{ROLE_LABEL[viewer.role]}</Badge>
              <span className="max-w-xs text-right text-[11px] leading-snug text-text-subtle">
                {ROLE_DESCRIPTION[viewer.role]}
              </span>
            </span>
          }
        />
      </dl>

      <div className="rounded-lg border border-border bg-secondary/40 p-4">
        <p className="text-sm font-medium text-foreground">Need a different role?</p>
        <p className="mt-1 text-xs text-text-subtle">
          {/*
            Roles are set by an admin on purpose: `role` cannot be written from
            a sign-up or profile payload, so nobody can promote themselves.
          */}
          Only an admin can change roles. Ask one to update yours — you will need to sign out and
          back in for it to take effect.
        </p>
      </div>

      <Button
        variant="outline"
        onClick={() => void handleSignOut()}
        disabled={signingOut}
        className="w-full sm:w-auto"
      >
        <LogOut className="h-4 w-4" />
        {signingOut ? "Signing out…" : "Sign out"}
      </Button>
    </div>
  );
}

function Row({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof User;
  label: string;
  value: React.ReactNode;
}) {
  return (
    <div className="flex items-start justify-between gap-4 px-4 py-3.5">
      <dt className="flex shrink-0 items-center gap-2 text-sm text-text-subtle">
        <Icon className="h-4 w-4" />
        {label}
      </dt>
      <dd className="min-w-0 text-right text-sm font-medium text-foreground">{value}</dd>
    </div>
  );
}
