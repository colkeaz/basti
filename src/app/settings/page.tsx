"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/primitives";

export default function SettingsPage() {
  const [status, setStatus] = useState<{ ready: boolean; model?: string }>();
  async function check() {
    setStatus(undefined);
    const response = await fetch("/api/study/ask/status", { cache: "no-store", signal: AbortSignal.timeout(3500) }).catch(() => null);
    setStatus(response?.ok ? await response.json() : { ready: false });
  }
  useEffect(() => { void check(); }, []);
  return <div className="mx-auto max-w-2xl space-y-6">
    <h1 className="font-editorial text-4xl">Settings</h1>
    <section className="space-y-3 border-y border-border-hairline py-5">
      <h2 className="font-editorial text-2xl">Study AI</h2>
      <p role="status" className="text-sm text-ink-muted">
        {!status ? "Checking AI…" : status.ready ? `Ready · ${status.model}` : "Unavailable · Start Basti from the Windows AI bundle and check again."}
      </p>
      <Button variant="secondary" disabled={!status} onClick={() => void check()}>Check again</Button>
    </section>
    <Link href="/discover" className="underline">Set study goals</Link>
  </div>;
}
