import WorkspaceLayout from "@/components/WorkspaceLayout";

export default function TenantLayout({ children }) {
  return <WorkspaceLayout role="tenant">{children}</WorkspaceLayout>;
}
