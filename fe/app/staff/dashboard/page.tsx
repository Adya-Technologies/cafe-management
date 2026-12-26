import { redirect } from 'next/navigation';

/** Old address. The staff dashboard is at /staff. */
export default function OldDashboardPage() {
    redirect('/staff');
}
