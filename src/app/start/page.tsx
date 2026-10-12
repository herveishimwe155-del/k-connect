import type { Metadata } from "next";
import StartRedirect from "@/components/StartRedirect.tsx";

export const metadata: Metadata = { title: "K-connect", robots: { index: false } };

/** Where the installed app opens: the live map, or the simple "Where to?" page (chosen in Settings). */
export default function Page() {
  return <StartRedirect />;
}
