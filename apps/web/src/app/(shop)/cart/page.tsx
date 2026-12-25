import { Suspense } from "react";
import { CartView } from "./cart-view";
export const metadata = { title: "Cart", robots: { index: false } };
export default function CartPage() {
  return (
    <Suspense>
      <CartView />
    </Suspense>
  );
}
