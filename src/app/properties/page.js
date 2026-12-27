import BrowseProperties from "@/components/BrowseProperties";
import RequireLogin from "@/components/RequireLogin";

export const metadata = {
  title: "Find rental properties | RentCheck",
  description: "Browse available rental properties in Ethiopia.",
};

export default function PropertiesPage() {
  return (
    <RequireLogin>
      <BrowseProperties />
    </RequireLogin>
  );
}
