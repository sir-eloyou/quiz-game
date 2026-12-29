import Link from "next/link";
import type { ReactNode } from "react";
import "./auth-shell.css";

export function AuthShell({children}:{children:ReactNode}) {
  return <div className="cq-auth-shell">
    <header className="cq-auth-header">
      <Link href="/" className="cq-auth-brand"><img src="/covenant-path.svg" width="40" height="40" alt=""/><span>Covenant Quest<small>Explore. Learn. Become.</small></span></Link>
      <Link href="/" className="cq-auth-home">Home</Link>
    </header>
    <main className="cq-auth-layout">
      <aside className="cq-auth-art" aria-label="Covenant Quest">
        <div className="cq-auth-orbit" aria-hidden="true"><img src="/covenant-path.svg" alt="" width="140" height="140"/></div>
        <div className="cq-auth-art-content"><span className="cq-auth-eyebrow">YOUR NEXT QUEST AWAITS</span><h2>Explore. Learn.<br/><em>Become.</em></h2>
          <p>Unlock new challenges, grow your knowledge and learn together.</p>
          <ul><li><span>✓</span> Play and create quizzes</li><li><span>✓</span> Join classes and challenges</li><li><span>✓</span> Track your journey</li></ul>
        </div>
      </aside>
      <div className="cq-auth-card">{children}</div>
    </main>
    <div className="cq-auth-credit">Covenant Quest · Explore. Learn. Become.</div>
  </div>;
}
