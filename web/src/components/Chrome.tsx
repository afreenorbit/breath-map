import type { ReactNode } from 'react';

export function Nav({ page }: { page: string }) {
  const link = (href: string, label: string, key: string) => (
    <a href={href} className={page === key ? 'active' : ''}>{label}</a>
  );
  return (
    <nav className="nav">
      <a className="brand" href="#/"><span className="brand-dot" /> Breath Map</a>
      <div className="nav-links">
        {link('#/setup', 'Sing', 'setup')}
        {link('#/sessions', 'My sessions', 'sessions')}
      </div>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Breath Map is a singing practice tool, not a medical device. Breathing readings are estimates from video.</span>
      <span>Breathing by Presage SmartSpectra · Coach on Groq · Traces in Sentry</span>
    </footer>
  );
}

export function Loading({ children }: { children: ReactNode }) {
  return <div className="center"><span className="spinner" /><div className="muted">{children}</div></div>;
}
