import { PortalLoginPage } from "@/components/portal/login-page";

export const metadata = { title: "Delivery partner login", robots: { index: false } };

export default function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  return <PortalLoginPage portal="delivery" searchParams={searchParams} />;
}
