"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const within = (path: string, pages: string[]) => pages.some((p) => path === p || path.startsWith(`${p}/`));
const isPaying = (path: string) => within(path, ["/checkout", "/pay"]);
/** Cart, checkout and payment: on a phone these pages have their own bar at the bottom. */
export const isOrdering = (path: string) => isPaying(path) || within(path, ["/cart"]);

/** The website footer: from tablets up only, and never while someone is paying or logging in. */
export function FooterGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (isPaying(path) || path === "/login") return null;
  return <div className="max-md:hidden">{children}</div>;
}
