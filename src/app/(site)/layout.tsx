import { Backdrop } from "@/components/site/parts.tsx";
import SiteFooter from "@/components/site/SiteFooter.tsx";
import SiteHeader from "@/components/site/SiteHeader.tsx";

export default function SiteLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="relative isolate flex min-h-full flex-col bg-bg">
      <Backdrop />
      <SiteHeader />
      <main className="flex-1">{children}</main>
      <SiteFooter />
    </div>
  );
}
