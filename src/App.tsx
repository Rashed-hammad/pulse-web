import { Navigate, Route, Routes } from 'react-router-dom';
import { lazy, type ReactNode } from 'react';
import { useAuth } from './auth/AuthProvider';
import Layout from './components/Layout';
import Login from './pages/Login';
import Today from './pages/Today';

// Everything except Today/Login loads on first visit (keeps Recharts out of the first download).
const Workouts = lazy(() => import('./pages/Workouts'));
const Food = lazy(() => import('./pages/Food'));
const Water = lazy(() => import('./pages/Water'));
const Sleep = lazy(() => import('./pages/Sleep'));
const Weight = lazy(() => import('./pages/Weight'));
const Settings = lazy(() => import('./pages/Settings'));
const Chat = lazy(() => import('./pages/Chat'));
const Week = lazy(() => import('./pages/Week'));

function RequireAuth({ children }: { children: ReactNode }) {
  const { session, loading } = useAuth();
  if (loading) return <div className="p-8 text-muted">Loading…</div>;
  if (!session) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route
        element={
          <RequireAuth>
            <Layout />
          </RequireAuth>
        }
      >
        <Route index element={<Today />} />
        <Route path="week" element={<Week />} />
        <Route path="workouts" element={<Workouts />} />
        <Route path="food" element={<Food />} />
        <Route path="water" element={<Water />} />
        <Route path="sleep" element={<Sleep />} />
        <Route path="weight" element={<Weight />} />
        <Route path="chat" element={<Chat />} />
        <Route path="settings" element={<Settings />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
