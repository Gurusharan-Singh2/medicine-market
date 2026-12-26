import { PortalLoginPage } from "@/components/portal/login-page";

export const metadata = { title: "Admin login", robots: { index: false } };

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLoginPage portal="admin" searchParams={searchParams} />;
}
