import type { ReactNode } from 'react';

export function Nav({ page }: { page: string }) {
  const link = (href: string, label: string, key: string) => (
    <a href={href} className={page === key ? 'active' : ''}>{label}</a>
  );
  return (
    <nav className="nav">
      <a className="brand" href="#/"><img className="brand-mark" src="/logo.svg" alt="" width={28} height={28} /> Breath Map</a>
      <div className="nav-links">
        {link('#/how', 'How it works', 'how')}
        {link('#/impact', 'Impact', 'impact')}
        {link('#/practice', 'Trainer', 'practice')}
        {link('#/ask', 'Ask a coach', 'ask')}
        {link('#/progress', 'Progress', 'progress')}
        {link('#/sessions', 'Sessions', 'sessions')}
      </div>
      <a className="btn btn-primary btn-sm nav-cta" href="#/setup">Sing</a>
    </nav>
  );
}

export function Footer() {
  return (
    <footer className="footer">
      <span>Breath Map is a singing practice tool, not a medical device. Breathing readings are estimates from video.</span>
      <span className="footer-links"><a href="#/privacy">Consent and data</a> · <a href="#/how">How it works</a> · <a href="#/agent">Agent runs</a> · <a href="#/training">Coach training</a> · Breathing by Presage SmartSpectra · Coach on Groq · Traces in Sentry</span>
    </footer>
  );
}

export function Loading({ children }: { children: ReactNode }) {
  return <div className="center"><span className="spinner" /><div className="muted">{children}</div></div>;
}
