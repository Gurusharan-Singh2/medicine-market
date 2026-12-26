import { PortalLoginPage } from "@/components/portal/login-page";
import { LOGIN_COLOR } from "@/lib/portals";

export const metadata = { title: "Lab partner login", robots: { index: false } };
export const viewport = { themeColor: LOGIN_COLOR.lab };

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLoginPage portal="lab" searchParams={searchParams} />;
}
