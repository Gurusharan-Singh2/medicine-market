import { ProfileView } from "@/components/account/profile-view";

export const metadata = { title: "My account" };

/** On phones this page is only the menu (see AccountNav). */
export default function Account() {
  return <div className="max-md:hidden"><ProfileView /></div>;
}
