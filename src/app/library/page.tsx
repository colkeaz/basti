import { Suspense } from "react";
import { LibraryWorkspace } from "@/components/library-workspace";

export default function LibraryPage() {
  return <Suspense fallback={<p role="status">Loading courses…</p>}><LibraryWorkspace /></Suspense>;
}
