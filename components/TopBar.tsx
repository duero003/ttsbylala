"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ThemeToggle } from "./ThemeToggle";

export interface TopBarUser {
  displayName: string;
  avatarUrl: string | null;
}

export function TopBar({ user }: { user: TopBarUser | null }) {
  const pathname = usePathname();
  const isHome = pathname === "/";
  const isLeaderboard = pathname.startsWith("/leaderboard");
  const isProfile = pathname.startsWith("/profil");
  const isBattle = pathname.startsWith("/battle");
  const isCoop = pathname.startsWith("/coop");

  return (
    <header className="topbar">
      <div className="topbar-inner">
        <Link
          href="/"
          className={`home-btn ${isHome ? "active" : ""}`}
          aria-label="Beranda"
          aria-current={isHome ? "page" : undefined}
          title="Beranda"
        >
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-9.5Z"
              stroke="currentColor"
              strokeWidth="1.7"
              strokeLinejoin="round"
            />
          </svg>
        </Link>

        <Link href="/" className="wordmark" aria-label="TTS LALA, beranda">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/logo-header.png"
            alt=""
            width={36}
            height={36}
            className="wordmark-logo"
          />
          <span className="hidden min-[380px]:inline">TTS LALA</span>
        </Link>

        <nav className="ml-auto hidden items-center gap-1 md:flex" aria-label="Navigasi utama">
          <Link
            href="/battle"
            className={`nav-link ${isBattle ? "active" : ""}`}
            aria-current={isBattle ? "page" : undefined}
          >
            Battle
          </Link>
          <Link
            href="/coop"
            className={`nav-link ${isCoop ? "active" : ""}`}
            aria-current={isCoop ? "page" : undefined}
          >
            Bersama
          </Link>
          <Link
            href="/leaderboard"
            className={`nav-link ${isLeaderboard ? "active" : ""}`}
            aria-current={isLeaderboard ? "page" : undefined}
          >
            Leaderboard
          </Link>
          <Link
            href="/profil"
            className={`nav-link ${isProfile ? "active" : ""}`}
            aria-current={isProfile ? "page" : undefined}
          >
            Profil
          </Link>
        </nav>

        <div className="ml-auto flex items-center gap-1 md:ml-0">
          <ThemeToggle />
          {user ? (
            <div className="flex items-center gap-2">
              <Link
                href="/profil"
                className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 hover:bg-[var(--surface-2)]"
                title={user.displayName}
              >
                {user.avatarUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={user.avatarUrl}
                    alt=""
                    className="avatar"
                    referrerPolicy="no-referrer"
                  />
                ) : (
                  <span className="avatar-fallback">
                    {user.displayName.slice(0, 2).toUpperCase()}
                  </span>
                )}
                <span className="hidden max-w-24 truncate text-sm font-semibold sm:inline">
                  {user.displayName}
                </span>
              </Link>
              <form action="/auth/signout" method="post">
                <button type="submit" className="btn btn-ghost btn-sm">
                  Keluar
                </button>
              </form>
            </div>
          ) : (
            <Link href="/masuk" className="btn btn-primary btn-sm">
              Masuk
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}

const MOBILE_ITEMS = [
  {
    href: "/",
    label: "Beranda",
    icon: (
      <path
        d="M4 10.5 12 4l8 6.5V20a1 1 0 0 1-1 1h-4.5v-6h-5v6H5a1 1 0 0 1-1-1v-9.5Z"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinejoin="round"
      />
    ),
  },
  {
    href: "/harian",
    label: "Harian",
    icon: (
      <>
        <rect x="4" y="5.5" width="16" height="15" rx="2.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M4 10h16M8 3.5v4M16 3.5v4" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </>
    ),
  },
  {
    href: "/leaderboard",
    label: "Papan",
    icon: (
      <path
        d="M8 21h8M12 17v4M7 4h10v4a5 5 0 0 1-10 0V4ZM17 6h3v2a4 4 0 0 1-3 3.9M7 6H4v2a4 4 0 0 0 3 3.9"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    ),
  },
  {
    href: "/battle",
    label: "Battle",
    icon: (
      <>
        <path
          d="M14.5 4.5 19 3l-1.5 4.5M9.5 19.5 5 21l1.5-4.5"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path d="m4 20 16-16M14 4h6v6M10 20H4v-6" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
      </>
    ),
  },
  {
    href: "/profil",
    label: "Profil",
    icon: (
      <>
        <circle cx="12" cy="8" r="3.5" stroke="currentColor" strokeWidth="1.7" />
        <path d="M5 20a7 7 0 0 1 14 0" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" />
      </>
    ),
  },
];

export function MobileNav() {
  const pathname = usePathname();

  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-40 border-t border-[var(--border)] bg-[color-mix(in_srgb,var(--surface)_94%,transparent)] pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden"
      aria-label="Navigasi bawah"
    >
      <div className="mx-auto grid max-w-md grid-cols-5">
        {MOBILE_ITEMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex flex-col items-center gap-0.5 px-1 pb-2 pt-2.5 text-[11px] font-semibold ${
                active ? "text-[var(--primary)]" : "text-[var(--muted)]"
              }`}
              aria-current={active ? "page" : undefined}
            >
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                {item.icon}
              </svg>
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
