import { PortalRegisterPage } from "@/components/portal/register-page";
import { LOGIN_COLOR } from "@/lib/portals";
import { PartnerRegisterForm } from "./form";

export const metadata = { title: "Become a delivery partner" };
export const viewport = { themeColor: LOGIN_COLOR.delivery };

export default function Page() {
  return (
    <PortalRegisterPage portal="delivery" title="Become a delivery partner" text="Deliver medicines in your neighbourhood. You can start after we have checked your documents.">
      <PartnerRegisterForm />
    </PortalRegisterPage>
  );
}
