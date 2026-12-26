import { PortalLoginPage } from "@/components/portal/login-page";

export const metadata = { title: "Doctor login", robots: { index: false } };

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLoginPage portal="doctor" searchParams={searchParams} />;
}
