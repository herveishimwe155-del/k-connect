import type { Metadata } from "next";
import AdminApp from "@/components/admin/index.tsx";

export const metadata: Metadata = { title: "Admin", robots: { index: false, follow: false } };

export default function Page() {
  return <AdminApp />;
}
