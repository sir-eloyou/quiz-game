import type { Metadata, Viewport } from "next";
import "@fontsource-variable/fredoka/index.css";
import "@fontsource-variable/nunito/index.css";
import "./globals.css";
import "./hero-selectors.css";

export const metadata: Metadata = {
  title: "Quiz Game — live quiz host",
  description: "Build a quiz, show it on the big screen, and let players answer from their phones.",
};

export const viewport: Viewport = {
  themeColor: "#100d27",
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
      <body className="font-sans antialiased">{children}</body>
    </html>
  );
}
