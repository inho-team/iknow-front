import { notFound } from 'next/navigation';
import { Account } from './account';
import './account.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: '계정과 조직 | iKnow' };

export default function AccountPage() {
  if (!process.env.WORKFLOW_WEB_ORIGIN) notFound();
  return (
    <>
      <header className="site-header">
        <div className="site-header__inner">iKnow</div>
      </header>
      <main className="status-page account">
        <Account />
      </main>
    </>
  );
}
