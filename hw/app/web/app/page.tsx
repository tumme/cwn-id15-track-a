import { redirect } from 'next/navigation';
import { homeForRole } from '../lib/auth';
import { getServerSession } from '../lib/server-ui';

export const dynamic = 'force-dynamic';

export default async function HomePage() {
  const session = await getServerSession();
  if (!session) redirect('/login');
  redirect(homeForRole(session.role));
}
