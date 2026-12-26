import { PortalRegisterPage } from "@/components/portal/register-page";
import { LOGIN_COLOR } from "@/lib/portals";
import { VendorRegisterForm } from "./form";

export const metadata = { title: "Register your pharmacy" };
export const viewport = { themeColor: LOGIN_COLOR.vendor };

export default function Register() {
  return (
    <PortalRegisterPage portal="vendor" title="Register your pharmacy" text="For pharmacies with a retail licence. You get orders after we have checked your drug licence, pharmacist registration and KYC.">
      <VendorRegisterForm />
    </PortalRegisterPage>
  );
}
