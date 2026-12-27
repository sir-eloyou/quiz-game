import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fredoka/index.css";
import "@fontsource-variable/nunito/index.css";
import "./globals.css";
import "./quest-refinements.css";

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
      <body className="font-sans antialiased">{children}<footer className="quest-credits"><strong>Vibecoded by Angelo Caringal</strong><span>Have an issue, problem, or suggestion? <a href="mailto:angelobcaringal@gmail.com">Email us.</a></span><a href="https://github.com/sir-eloyou/quiz-game">GitHub repository (owner access)</a><small>Design review candidate · Covenant Quest</small></footer></body>
    </html>
  );
}
