import { AccountProvider } from '@/components/workspace/account-provider';
import { WorkspaceProvider } from '@/components/workspace/workspace-provider';
import { WorkspaceShell } from '@/components/workspace/workspace-shell';
export default function WorkspaceLayout({ children }: { children: React.ReactNode }) {
  return (
    <AccountProvider>
      <WorkspaceProvider>
        <WorkspaceShell>{children}</WorkspaceShell>
      </WorkspaceProvider>
    </AccountProvider>
  );
}
