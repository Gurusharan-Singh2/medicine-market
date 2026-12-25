import { LoginForm } from "./login-form";

export const metadata = { title: "Login", robots: { index: false } };

export default async function Login({ searchParams }: { searchParams: Promise<{ next?: string; staff?: string }> }) {
  const sp = await searchParams;
  const next = sp.next?.startsWith("/") && !sp.next.startsWith("//") ? sp.next : undefined;
  return (
    <div className="mx-auto max-w-md">
      <LoginForm next={next} staff={sp.staff === "1"} />
    </div>
  );
}
