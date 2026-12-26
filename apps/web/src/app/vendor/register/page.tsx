import { Providers } from "@/components/client/providers";
import Link from "next/link";
import { BRAND } from "@/lib/utils";
import { VendorRegisterForm } from "./form";

export const metadata = { title: "Register your pharmacy" };

export default function Register() {
  return (
    <Providers cart={false}>
      <main className="mx-auto max-w-2xl p-4">
        <h1 className="text-xl font-bold">Partner with {BRAND}</h1>
        <p className="mb-4 text-sm text-ink-3">Licensed pharmacies can register below. Your account is activated only after we verify your drug licence, pharmacist registration and KYC. Only retail-licensed pharmacies can fulfil consumer orders.</p>
        <VendorRegisterForm />
        <p className="mt-4 text-center text-sm text-ink-3">Already registered? <Link href="/vendor/login" className="font-semibold text-brand-700">Sign in</Link></p>
      </main>
    </Providers>
  );
}
