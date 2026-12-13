import { Loader } from '../components/StateCard';
import { Toast } from '../components/Toast';
import { useOwnerSession } from '../hooks/useOwnerSession';
import { Dashboard } from '../owner/Dashboard';
import { NotOwner, SignIn } from '../owner/SignIn';

/** The owner's private dashboard. Every action is re-authorised by the database. */
export default function OwnerPage({ section }: { section?: string }) {
  const { loading, session, isOwner } = useOwnerSession();
  let content;
  if (loading) {
    content = (
      <main className="owner" style={{ position: 'relative', minHeight: '100%' }}>
        <Loader label="Checking who’s here…" />
      </main>
    );
  } else if (!session) content = <SignIn />;
  else if (!isOwner) content = <NotOwner email={session.email} />;
  else content = <Dashboard session={session} section={section} />;
  return (
    <>
      {content}
      <Toast />
    </>
  );
}
