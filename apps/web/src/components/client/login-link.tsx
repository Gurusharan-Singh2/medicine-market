"use client";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense, type ComponentProps } from "react";

type Props = Omit<ComponentProps<typeof Link>, "href">;

function WithReturn(props: Props) {
  const path = usePathname();
  const query = useSearchParams().toString();
  return <Link {...props} href={path === "/login" ? "/login" : `/login?next=${encodeURIComponent(query ? `${path}?${query}` : path)}`} />;
}

/** Login that brings the customer back to the page they were on. */
export function LoginLink(props: Props) {
  return <Suspense fallback={<Link {...props} href="/login" />}><WithReturn {...props} /></Suspense>;
}
