import { redirect } from "next/navigation";

// The first page is the login page. The marketing home page lives at /home.
export default function RootPage() {
  redirect("/login");
}
