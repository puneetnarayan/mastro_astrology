import { redirect } from 'next/navigation';
import { Workspace } from '@/components/Workspace';
import { signedIn } from '@/lib/server/auth';
import { getChart, getPrefs, listDatabases } from '@/lib/server/store';

export const dynamic = 'force-dynamic';
export default async function Page() {
  if (!(await signedIn())) redirect('/login');
  const [prefs, databases] = await Promise.all([getPrefs(), listDatabases()]);
  return <Workspace prefs={prefs} databases={databases} initial={prefs.lastChartId ? await getChart(prefs.lastChartId) : null} />;
}
