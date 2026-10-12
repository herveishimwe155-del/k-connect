"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { useApp } from "@/lib/store.ts";

export default function StartRedirect() {
  const router = useRouter();
  useEffect(() => {
    // wait for the saved settings before choosing
    const go = () => router.replace(useApp.getState().home === "simple" ? "/go" : "/map");
    if (useApp.persist.hasHydrated()) go();
    else return useApp.persist.onFinishHydration(go);
  }, [router]);
  return <main className="min-h-dvh bg-bg" />;
}
