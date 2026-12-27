import type { Metadata, Viewport } from "next";
import Link from "next/link";
import "@fontsource-variable/fredoka/index.css";
import "@fontsource-variable/nunito/index.css";
import "./globals.css";
import "./quest-refinements.css";
import "./hero-selectors.css";
import "./hero-voice.css";

export const metadata: Metadata = {
  title: "Covenant Quest — Explore. Learn. Become.",
  description: "Explore, learn, and become through quiz challenges, hero customization, and classroom play.",
};

export const viewport: Viewport = {
  themeColor: "#101426",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}<footer className="quest-credits" aria-label="Covenant Quest site footer">
        <div className="quest-footer-inner">
          <div className="quest-footer-identity">
            <Link href="/" className="quest-footer-brand" aria-label="Covenant Quest home">
              <span className="quest-footer-mark" aria-hidden="true"><i/><i/><i/><i/></span>
              <span>Covenant Quest<small>Explore. Learn. Become.</small></span>
            </Link>
            <p>Learn together, challenge yourself, and grow through every quest.</p>
            <p className="quest-footer-credit">Vibecoded by <strong>Angelo Caringal</strong></p>
          </div>
          <nav className="quest-footer-nav" aria-label="Explore">
            <h2>Explore</h2>
            <Link href="/demo/local-play">Solo practice <span aria-hidden="true">→</span></Link>
            <Link href="/join">Join a game <span aria-hidden="true">→</span></Link>
            <Link href="/heroes">Hero Studio <span aria-hidden="true">→</span></Link>
            <Link href="/compare">Compare designs <span aria-hidden="true">→</span></Link>
          </nav>
          <section className="quest-footer-contact" aria-label="Feedback and source">
            <h2>Let's make it better</h2>
            <p>Have an issue, problem, or suggestion? Email us.</p>
            <a className="quest-footer-email" href="mailto:angelobcaringal@gmail.com">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>
              <span>angelobcaringal@gmail.com</span>
            </a>
            <a className="quest-footer-repo" href="https://github.com/sir-eloyou/quiz-game">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/></svg>
              <span>GitHub repository <small>Owner access</small></span><span aria-hidden="true">↗</span>
            </a>
          </section>
        </div>
        <div className="quest-footer-bottom"><span>Independent educational project</span><span><i aria-hidden="true"/>Design review candidate</span></div>
      </footer></body>
    </html>
  );
}
