import type { Metadata, Viewport } from "next";
import "./globals.css";
import { ProgressProvider } from "@/components/ProgressProvider";
import { ThemeProvider } from "@/components/ThemeProvider";
import { ReaderPreferencesProvider } from "@/components/ReaderPreferencesContext";
import { FocusModeProvider } from "@/components/FocusModeContext";
import { KokoroTtsProvider } from "@/components/KokoroTtsContext";
import Sidebar from "@/components/Sidebar";
import ReaderComfortOverlays from "@/components/ReaderComfortOverlays";

export const metadata: Metadata = {
  title: "Production AI System Design Study Portal | Lakshya Soni",
  description:
    "Interactive 100x Scale AI System Design Study Portal — Distributed Systems, Production RAG, Multi-Agent Orchestration, High-Throughput NLP, and LLMOps.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

const antiFlashScript = `
(function() {
  try {
    var root = document.documentElement;
    var stored = localStorage.getItem('antigravity_theme_v1');
    var osDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    var valid = { light: 1, sepia: 1, sage: 1, dark: 1, amoled: 1 };
    var resolved = stored && valid[stored]
      ? stored
      : (osDark ? 'dark' : 'light');
    root.classList.remove('light', 'sepia', 'theme-sepia', 'sage', 'dark', 'amoled');
    root.setAttribute('data-theme', resolved);
    if (resolved === 'amoled') {
      root.classList.add('dark', 'amoled');
    } else if (resolved === 'sepia') {
      root.classList.add('theme-sepia');
    } else {
      root.classList.add(resolved);
    }
    var meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) {
      if (!stored || stored === 'system') {
        meta.setAttribute('content', 'light dark');
      } else {
        meta.setAttribute('content', (resolved === 'dark' || resolved === 'amoled') ? 'dark' : 'light');
      }
    }
  } catch (e) {}

  try {
    var root = document.documentElement;
    var rawPrefs = localStorage.getItem('antigravity_reader_prefs_v1');
    if (rawPrefs) {
      var prefs = JSON.parse(rawPrefs);
      if (prefs && typeof prefs === 'object') {
        var fonts = { sans: 1, literata: 1, newsreader: 1, atkinson: 1, mono: 1 };
        var leadings = { compact: 1, normal: 1, relaxed: 1 };
        var widths = { narrow: 1, medium: 1, wide: 1 };
        var aligns = { left: 1, justify: 1 };
        var weights = { regular: 1, medium: 1 };
        var paras = { tight: 1, normal: 1, relaxed: 1 };
        if (fonts[prefs.font]) root.setAttribute('data-reader-font', prefs.font);
        if (leadings[prefs.lineHeight]) root.setAttribute('data-reader-leading', prefs.lineHeight);
        if (widths[prefs.width]) root.setAttribute('data-reader-width', prefs.width);
        if (aligns[prefs.align]) root.setAttribute('data-reader-align', prefs.align);
        if (weights[prefs.fontWeight]) root.setAttribute('data-reader-weight', prefs.fontWeight);
        if (paras[prefs.paraSpacing]) root.setAttribute('data-reader-para', prefs.paraSpacing);
        var fs = Number(prefs.fontSize);
        if (fs >= 14 && fs <= 24) root.style.setProperty('--reader-font-size', Math.round(fs) + 'px');
      }
    } else {
      var legacyScale = localStorage.getItem('antigravity_font_scale_v1');
      if (legacyScale === 'md') root.style.setProperty('--reader-font-size', '18px');
      else if (legacyScale === 'lg') root.style.setProperty('--reader-font-size', '20px');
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
        <meta name="color-scheme" content="light dark" />
        <script dangerouslySetInnerHTML={{ __html: antiFlashScript }} />
      </head>
      <body className="min-h-screen bg-background font-sans text-foreground antialiased selection:bg-primary/20 selection:text-primary">
        <ThemeProvider defaultTheme="system">
          <ReaderPreferencesProvider>
            <ProgressProvider>
              <FocusModeProvider>
                <KokoroTtsProvider>
                  <Sidebar>{children}</Sidebar>
                  <ReaderComfortOverlays />
                </KokoroTtsProvider>
              </FocusModeProvider>
            </ProgressProvider>
          </ReaderPreferencesProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
