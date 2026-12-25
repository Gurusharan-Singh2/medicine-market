import { requireUser } from "@/lib/session";
import { UploadRx } from "./upload-rx";

export const metadata = { title: "Upload prescription" };

export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  await requireUser({ next: "/prescriptions/upload" });
  const { next } = await searchParams;
  return <UploadRx next={next?.startsWith("/") && !next.startsWith("//") ? next : "/account/prescriptions"} />;
}
