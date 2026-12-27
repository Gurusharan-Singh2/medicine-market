import { CartBar } from "@/components/client/cart-bar";
import { FooterGate } from "@/components/client/footer-gate";
import { BottomNav } from "@/components/client/nav";
import { CartDrawer } from "@/components/client/cart-panel";
import { DragScroll } from "@/components/client/drag-scroll";
import { NavProgress } from "@/components/client/nav-progress";
import { Suspense } from "react";
import { Providers } from "@/components/client/providers";
import { SiteFooter, SiteHeader } from "@/components/shop/header";
import { getSetting } from "@medical/core";

async function MiniCart() {
  return <CartBar freeAbove={(await getSetting("checkout")).deliveryFee.freeAbove} />;
}

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <SiteHeader />
      <main className="site-container has-[[data-login]]:max-w-none! has-[[data-login]]:p-0! min-h-[60vh] pb-28 pt-4 [body:has(.cart-bar-enter)_&]:max-md:pb-48 has-[[data-cart-page]]:max-md:pb-0 has-[[data-pay-bar]]:max-md:pb-[calc(var(--safe-bottom)+10.5rem)] md:pb-10">{children}</main>
      <FooterGate><SiteFooter /></FooterGate>
      <Suspense><MiniCart /></Suspense>
      <BottomNav />
      <CartDrawer />
      <DragScroll />
      <Suspense>
        <NavProgress />
      </Suspense>
    </Providers>
  );
}
