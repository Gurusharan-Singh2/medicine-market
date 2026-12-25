import { Providers } from "@/components/client/providers";
import { PartnerRegisterForm } from "./form";
export const metadata = { title: "Become a delivery partner" };
export default function Page() {
  return (
    <Providers cart={false}>
      <main className="mx-auto max-w-lg p-4">
        <h1 className="text-xl font-bold">Become a delivery partner</h1>
        <p className="mb-4 text-sm text-ink-3">Deliver medicines in your neighbourhood. Your account is activated after identity and document verification.</p>
        <PartnerRegisterForm />
      </main>
    </Providers>
  );
}
