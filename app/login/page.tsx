import { mockPreviewEnabled } from '@/lib/preview/session';
import { LoginForm } from './login-form';

export const dynamic = 'force-dynamic';

export default function Login() {
  return <LoginForm preview={mockPreviewEnabled()} />;
}
