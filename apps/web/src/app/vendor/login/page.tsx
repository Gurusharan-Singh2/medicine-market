import { PortalLoginPage } from "@/components/portal/login-page";

export const metadata = { title: "Pharmacy login", robots: { index: false } };

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLoginPage portal="vendor" searchParams={searchParams} />;
}
