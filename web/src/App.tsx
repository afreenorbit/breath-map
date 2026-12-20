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
import { Drill } from './pages/Drill';
import { AgentRuns } from './pages/AgentRuns';
import { Compare } from './pages/Compare';
import { CoachTraining } from './pages/CoachTraining';
import { AskCoach } from './pages/AskCoach';

export function App({ initialHash }: { initialHash?: string }) {
  const { page, id, sub } = useRoute(initialHash);
  let body;
  if (page === 'setup') body = <Setup />;
  else if (page === 'live' && id) body = <Live id={id} />;
  else if (page === 'report' && id) body = <Report id={id} />;
  else if (page === 'sessions') body = <Sessions />;
  else if (page === 'how') body = <How />;
  else if (page === 'impact') body = <Impact />;
  else if (page === 'progress') body = <Progress />;
  else if (page === 'practice') body = <Practice mode={id === 'camera' ? 'camera' : 'hiss'} />;
  else if (page === 'privacy') body = <Privacy />;
  else if (page === 'agent') body = <AgentRuns />;
  else if (page === 'training') body = <CoachTraining />;
  else if (page === 'ask') body = <AskCoach />;
  else if (page === 'compare' && id) body = <Compare a={id} b={sub} />;
  else if (page === 'drill' && id) body = <Drill id={id} line={sub} />;
  else body = <Landing />;
  return (
    <div className="shell">
      <Nav page={page} />
      <main key={page + (id ?? '') + (sub ?? '')} className="fade-in">{body}</main>
      <Footer />
    </div>
  );
}
