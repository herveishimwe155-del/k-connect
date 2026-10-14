import type { Metadata } from "next";
import { TicketList } from "@/components/Tickets.tsx";

export const metadata: Metadata = { title: "My tickets", robots: { index: false } };

export default function Page() {
  return <TicketList />;
}
