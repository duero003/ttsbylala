import type { Metadata, Viewport } from "next";
import Link from "next/link";
import { Inter, Space_Grotesk } from "next/font/google";
import { Analytics } from "@vercel/analytics/next";
import { MobileNav, TopBar, type TopBarUser } from "@/components/TopBar";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { BRAND } from "@/config/game";
import { getStore } from "@/lib/store";
import { getAuthUser } from "@/lib/supabase/server";
import { profileFieldsFromUser } from "@/lib/supabase/profile";
import "./globals.css";

/** PRD 6.3: display face for headings, neutral face for clue text. */
const displayFont = Space_Grotesk({
  subsets: ["latin"],
  weight: ["500", "700"],
  variable: "--font-display",
  display: "swap",
});

const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
});

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000"),
  title: {
    default: `${BRAND.name} — Teka-Teki Silang Indonesia`,
    template: `%s · ${BRAND.name}`,
  },
  description:
    "Teka-teki silang bahasa Indonesia yang selalu baru. Main gratis tanpa iklan, tantangan harian, papan skor, dan statistik.",
  applicationName: BRAND.name,
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/icon.png", sizes: "512x512", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
    shortcut: "/icon.png",
  },
  appleWebApp: {
    capable: true,
    title: BRAND.name,
    statusBarStyle: "default",
  },
  openGraph: {
    title: `${BRAND.name} — Teka-Teki Silang Indonesia`,
    description: BRAND.tagline,
    type: "website",
    locale: "id_ID",
    images: [
      {
        url: "/og-image.png",
        width: 1200,
        height: 630,
        alt: "TTS LALA — Teka-Teki Silang Indonesia",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: `${BRAND.name} — Teka-Teki Silang Indonesia`,
    description: BRAND.tagline,
    images: ["/og-image.png"],
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#FBF7F5" },
    { media: "(prefers-color-scheme: dark)", color: "#171011" },
  ],
};

const THEME_SCRIPT = `(function(){try{var t=localStorage.getItem('tts-lala:theme');document.documentElement.dataset.theme=t==='dark'?'dark':'light';}catch(e){document.documentElement.dataset.theme='light';}})();`;

async function currentUser(): Promise<TopBarUser | null> {
  const user = await getAuthUser();
  if (!user) return null;
  try {
    const store = await getStore();
    const profile = await store.getProfile(user.id);
    if (profile) {
      return { displayName: profile.display_name, avatarUrl: profile.avatar_url };
    }
  } catch {
    // Fall through to metadata.
  }
  const fields = profileFieldsFromUser(user);
  return { displayName: fields.displayName, avatarUrl: fields.avatarUrl };
}

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const user = await currentUser();

  return (
    <html
      lang="id"
      suppressHydrationWarning
      className={`${displayFont.variable} ${bodyFont.variable}`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          Lewati ke konten
        </a>
        <TopBar user={user} />
        <main id="main">{children}</main>
        <footer className="site-footer">
          <div className="site-footer-inner">
            <span>
              © {new Date().getFullYear()} {BRAND.name}. Gratis, tanpa iklan.
            </span>
            <nav className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Tautan kaki">
              <Link href="/tentang" className="hover:text-[var(--primary)]">
                Tentang
              </Link>
              <Link href="/privasi" className="hover:text-[var(--primary)]">
                Privasi
              </Link>
              <Link href="/kontak" className="hover:text-[var(--primary)]">
                Kontak
              </Link>
              <Link href="/leaderboard" className="hover:text-[var(--primary)]">
                Leaderboard
              </Link>
            </nav>
          </div>
        </footer>
        <MobileNav />
        <ServiceWorkerRegister />
        <Analytics />
      </body>
    </html>
  );
}
