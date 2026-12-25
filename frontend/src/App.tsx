import { useQuery, useQueryClient } from "@tanstack/react-query";
import { lazy, Suspense, useEffect } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { Empty } from "./components/feedback";
import { api } from "./lib/api";
import { PrefsProvider } from "./lib/prefs";
import Login from "./pages/Login";

const Overview = lazy(() => import("./pages/Overview"));
const Events = lazy(() => import("./pages/Events"));
const Analytics = lazy(() => import("./pages/Analytics"));
const Rules = lazy(() => import("./pages/Rules"));
const Blocklist = lazy(() => import("./pages/Blocklist"));
const Audit = lazy(() => import("./pages/Audit"));
const Settings = lazy(() => import("./pages/Settings"));

export default function App() {
  const queries = useQueryClient();
  const session = useQuery({ queryKey: ["session"], queryFn: () => api<{ name: string }>("/session"), retry: false, placeholderData: undefined });

  useEffect(() => {
    // Any 401 means the session ended: drop cached data and show sign-in.
    const signedOut = () => queries.resetQueries();
    window.addEventListener("signed-out", signedOut);
    return () => window.removeEventListener("signed-out", signedOut);
  }, [queries]);

  if (session.isPending) return <Empty text="Loading…" />;
  if (session.isError || !session.data) return <Login />;

  return (
    <PrefsProvider user={session.data.name}>
      <Layout>
        <Suspense fallback={<Empty text="Loading…" />}>
          <Routes>
            <Route path="/" element={<Overview />} />
            <Route path="/events" element={<Events />} />
            <Route path="/analytics" element={<Analytics />} />
            <Route path="/rules" element={<Rules />} />
            <Route path="/blocklist" element={<Blocklist />} />
            <Route path="/audit" element={<Audit />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </Layout>
    </PrefsProvider>
  );
}
