import { BottomNav, CartPill } from "@/components/client/nav";
import { CartDrawer } from "@/components/client/cart-panel";
import { NavProgress } from "@/components/client/nav-progress";
import { Suspense } from "react";
import { Providers } from "@/components/client/providers";
import { SiteFooter, SiteHeader } from "@/components/shop/header";

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <SiteHeader />
      <main className="site-container min-h-[60vh] pb-28 pt-4 md:pb-10">{children}</main>
      <SiteFooter />
      <CartPill />
      <BottomNav />
      <CartDrawer />
      <Suspense>
        <NavProgress />
      </Suspense>
    </Providers>
  );
}
