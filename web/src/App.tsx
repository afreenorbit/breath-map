import { useRoute } from './lib/router';
import { Nav, Footer } from './components/Chrome';
import { Landing } from './pages/Landing';
import { Setup } from './pages/Setup';
import { Live } from './pages/Live';
import { Report } from './pages/Report';
import { Sessions } from './pages/Sessions';
import { How } from './pages/How';
import { Impact } from './pages/Impact';
import { Progress } from './pages/Progress';
import { Practice } from './pages/Practice';
import { Privacy } from './pages/Privacy';

export function App({ initialHash }: { initialHash?: string }) {
  const { page, id } = useRoute(initialHash);
  let body;
  if (page === 'setup') body = <Setup />;
  else if (page === 'live' && id) body = <Live id={id} />;
  else if (page === 'report' && id) body = <Report id={id} />;
  else if (page === 'sessions') body = <Sessions />;
  else if (page === 'how') body = <How />;
  else if (page === 'impact') body = <Impact />;
  else if (page === 'progress') body = <Progress />;
  else if (page === 'practice') body = <Practice />;
  else if (page === 'privacy') body = <Privacy />;
  else body = <Landing />;
  return (
    <div className="shell">
      <Nav page={page} />
      <main key={page + (id ?? '')} className="fade-in">{body}</main>
      <Footer />
    </div>
  );
}
