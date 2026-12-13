import { Loader, StateCard } from '../components/StateCard';
import { Toast } from '../components/Toast';
import { useOwnerSession } from '../hooks/useOwnerSession';
import { Dashboard } from '../owner/Dashboard';
import { NotOwner, SignIn } from '../owner/SignIn';

/** The owner's private dashboard. Every action is re-authorised by the database. */
export default function OwnerPage({ section }: { section?: string }) {
  const { loading, session, isOwner, failed, refresh } = useOwnerSession();
  let content;
  if (loading) {
    content = (
      <main className="owner" style={{ position: 'relative', minHeight: '100%' }}>
        <Loader label="Checking who’s here…" />
      </main>
    );
  } else if (!session) content = <SignIn />;
  else if (failed) {
    content = (
      <main className="owner" style={{ position: 'relative', minHeight: '100%' }}>
        <StateCard
          title="Couldn’t check the guest list"
          action={
            <button type="button" className="btn btn--primary" onClick={refresh}>
              Try again
            </button>
          }
        >
          The tree’s database didn’t answer, so your dashboard can’t open just yet.
        </StateCard>
      </main>
    );
  } else if (!isOwner) content = <NotOwner email={session.email} />;
  else content = <Dashboard session={session} section={section} />;
  return (
    <>
      {content}
      <Toast />
    </>
  );
}
