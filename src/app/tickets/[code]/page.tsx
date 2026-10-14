import type { Metadata } from "next";
import { TicketView } from "@/components/Tickets.tsx";

export const metadata: Metadata = { title: "Ticket", robots: { index: false } };

export default async function Page({ params }: PageProps<"/tickets/[code]">) {
  const { code } = await params;
  return <TicketView code={code.toUpperCase()} />;
}
