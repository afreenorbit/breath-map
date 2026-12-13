import { useRoute } from './lib/router';
import { Nav, Footer } from './components/Chrome';
import { Landing } from './pages/Landing';
import { Setup } from './pages/Setup';
import { Live } from './pages/Live';
import { Report } from './pages/Report';
import { Sessions } from './pages/Sessions';

export function App() {
  const { page, id } = useRoute();
  let body;
  if (page === 'setup') body = <Setup />;
  else if (page === 'live' && id) body = <Live id={id} />;
  else if (page === 'report' && id) body = <Report id={id} />;
  else if (page === 'sessions') body = <Sessions />;
  else body = <Landing />;
  return (
    <div className="shell">
      <Nav page={page} />
      <main>{body}</main>
      <Footer />
    </div>
  );
}
