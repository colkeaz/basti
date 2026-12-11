import type { Metadata } from "next";
import "./globals.css";
import { NavHeader } from "@/components/nav-header";

export const metadata: Metadata = {
  title: "Basti — Local-First Evidence-Based Study Studio",
  description:
    "Discover evidence-based study methods, ingest course notes locally, and practice Blurting, Active Recall, and FSRS/SM-2 Spaced Repetition with source citations.",
};

const themeInitScript = `
(function() {
  try {
    var stored = localStorage.getItem('basti-theme');
    var prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
    if (stored === 'dark' || (!stored && prefersDark)) {
      document.documentElement.classList.add('dark');
    } else {
      document.documentElement.classList.remove('dark');
    }
  } catch (e) {}
})();
`;

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-screen bg-canvas text-ink-body antialiased">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-md focus:bg-cta-bg focus:px-3 focus:py-2 focus:text-sm focus:text-cta-fg"
        >
          Skip to main content
        </a>
        <NavHeader />
        <main id="main-content" className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-9">
          {children}
        </main>
      </body>
    </html>
  );
}
