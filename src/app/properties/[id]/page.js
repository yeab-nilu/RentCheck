import PropertyDetails from "@/components/PropertyDetails";
import RequireLogin from "@/components/RequireLogin";

export default function PropertyDetailsPage() {
  return (
    <RequireLogin>
      <PropertyDetails />
    </RequireLogin>
  );
}
