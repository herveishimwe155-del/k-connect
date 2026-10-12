"use client";
// A screen that breaks shows a friendly page instead of a blank one, and the error goes to the owner's
// System health panel.
import { useEffect } from "react";
import Oops from "@/components/Oops.tsx";
import { reportError } from "@/lib/errors.ts";

export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  useEffect(() => reportError("screen", error), [error]);
  return <Oops kind="error" onRetry={retry} />;
}
