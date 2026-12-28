import { CartBar } from "@/components/client/cart-bar";
import { FooterGate } from "@/components/client/footer-gate";
import { BottomNav } from "@/components/client/nav";
import { CartDrawer } from "@/components/client/cart-panel";
import { OrderBar } from "@/components/client/order-bar";
import { DragScroll } from "@/components/client/drag-scroll";
import { NavProgress } from "@/components/client/nav-progress";
import { Suspense } from "react";
import { Providers } from "@/components/client/providers";
import { SiteFooter, SiteHeader } from "@/components/shop/header";
import { currentUser } from "@/lib/api";
import { getSetting } from "@medical/core";

/** Bars above the page: the running order, and below it the cart. */
async function FloatingBars() {
  const [{ deliveryFee }, user] = await Promise.all([getSetting("checkout"), currentUser()]);
  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(var(--bottom-nav-h)+var(--safe-bottom)+10px)] z-[45] flex flex-col gap-2 *:pointer-events-auto md:inset-x-auto md:bottom-6 md:right-6 md:w-[430px]">
      <OrderBar userId={user?.id ?? null} />
      <CartBar freeAbove={deliveryFee.freeAbove} />
    </div>
  );
}

export default function ShopLayout({ children }: { children: React.ReactNode }) {
  return (
    <Providers>
      <SiteHeader />
      <main className="site-container has-[[data-login]]:max-w-none! has-[[data-login]]:p-0! min-h-[60vh] pb-28 pt-4 [body:has(.cart-bar-enter)_&]:max-md:pb-48 [body:has(.order-bar)_&]:max-md:pb-48 [body:has(.order-bar+.cart-bar-enter)_&]:max-md:pb-64 has-[[data-cart-page]]:max-md:pb-0 has-[[data-pay-bar]]:max-md:pb-[calc(var(--safe-bottom)+10.5rem)] md:pb-10">{children}</main>
      <FooterGate><SiteFooter /></FooterGate>
      <Suspense><FloatingBars /></Suspense>
      <BottomNav />
      <CartDrawer />
      <DragScroll />
      <Suspense>
        <NavProgress />
      </Suspense>
    </Providers>
  );
}
