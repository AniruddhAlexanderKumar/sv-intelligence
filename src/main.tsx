import { useState, type FormEvent } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, useQuery } from '@tanstack/react-query';
import { ApiError, authenticate, session } from './client';
import { SvIntelligencePage } from './Dashboard';
import { Button, Card, Input, Spinner } from './ui';
import './index.css';

const queryClient = new QueryClient({ defaultOptions: { queries: { retry:false } } });
function App() {
  const auth = useQuery({queryKey:['session'],queryFn:session});
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  async function signIn(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setError('');
    try {
      await authenticate('login',{email:String(data.get('email')),password:String(data.get('password'))});
      form.reset();
      await auth.refetch();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Sign-in failed.');
    } finally { setBusy(false); }
  }
  async function signOut() {
    try {
      await authenticate('logout');
      queryClient.removeQueries({queryKey:['sv-intelligence']});
      await auth.refetch();
    } catch (err) { setError(err instanceof Error ? err.message : 'Sign-out failed.'); }
  }
  if (auth.data && !auth.isError) return <>{error && <p role="alert" className="p-4">{error}</p>}<SvIntelligencePage signOut={() => void signOut()} /></>;
  return <main className="grid min-h-screen place-items-center bg-slate-50 p-5 text-slate-950 dark:bg-zinc-950 dark:text-zinc-50">
    <Card className="w-full max-w-sm space-y-4 p-6">
      <h1 className="text-2xl font-semibold">SV Intelligence</h1>
      <p className="text-sm">Sign in with your Solution Velocity platform administrator account.</p>
      {auth.isLoading ? <Spinner label="Checking your session" /> : <>
        {auth.error instanceof ApiError && auth.error.status >= 500 && <p role="alert">{auth.error.message}</p>}
        <form onSubmit={signIn} className="space-y-3">
          <label className="block text-sm">Email<Input name="email" type="email" autoComplete="username" maxLength={254} required /></label>
          <label className="block text-sm">Password<Input name="password" type="password" autoComplete="current-password" maxLength={200} required /></label>
          {error && <p role="alert" className="text-sm text-rose-700 dark:text-rose-300">{error}</p>}
          <Button type="submit" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</Button>
        </form>
      </>}
    </Card>
  </main>;
}
createRoot(document.getElementById('root')!).render(<QueryClientProvider client={queryClient}><App /></QueryClientProvider>);
