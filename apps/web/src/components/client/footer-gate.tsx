"use client";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

const within = (path: string, pages: string[]) => pages.some((p) => path === p || path.startsWith(`${p}/`));
const isPaying = (path: string) => within(path, ["/checkout", "/pay"]);
/** Cart, checkout and payment: on a phone these pages have their own bar at the bottom. */
export const isOrdering = (path: string) => isPaying(path) || within(path, ["/cart"]);

/** Leaves the website footer out while someone is paying, and on phones in the cart too. */
export function FooterGate({ children }: { children: ReactNode }) {
  const path = usePathname();
  if (isPaying(path)) return null;
  return <div className={isOrdering(path) ? "max-md:hidden" : undefined}>{children}</div>;
}
