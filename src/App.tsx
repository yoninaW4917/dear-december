import { lazy, Suspense } from 'react';
import { Loader } from './components/StateCard';
import { useRoute } from './lib/router';
import TreePage from './pages/TreePage';

const OwnerPage = lazy(() => import('./pages/OwnerPage'));

export default function App() {
  const route = useRoute();
  if (route.name === 'owner') {
    return (
      <Suspense fallback={<Loader label="Opening the dashboard…" />}>
        <OwnerPage section={route.section} />
      </Suspense>
    );
  }
  return <TreePage />;
}
