import { requirePageRole } from '../../lib/server-ui';
import { SubmitForm } from './SubmitForm';

export const dynamic = 'force-dynamic';

export default async function SubmitPage() {
  const session = await requirePageRole(['staff']);
  return <SubmitForm unit={session.unit ?? 'U1'} username={session.username} />;
}
