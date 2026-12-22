import WorkspaceLayout from "@/components/WorkspaceLayout";

export default function MessagesLayout({ children }) {
  return <WorkspaceLayout role="participant">{children}</WorkspaceLayout>;
}
