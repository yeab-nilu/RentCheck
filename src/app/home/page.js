import HomePage from "@/components/HomePage";
import RequireLogin from "@/components/RequireLogin";

export default function Home() {
  return (
    <RequireLogin>
      <HomePage />
    </RequireLogin>
  );
}
