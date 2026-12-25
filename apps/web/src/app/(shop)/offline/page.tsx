export const metadata = { title: "Offline" };
export default function Offline() {
  return (
    <div className="py-16 text-center">
      <h1 className="text-xl font-bold">You&apos;re offline</h1>
      <p className="mt-2 text-sm text-ink-3">Check your internet connection and try again. Your cart is saved.</p>
    </div>
  );
}
