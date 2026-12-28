import { useEffect, useState } from "react";
import { PLATFORM_NAME, type Platform } from "../lib/core";
import { countryInfo } from "../lib/countries";
import type { ProfileState } from "../lib/profile";

// Пари кольорів для монограм: стабільно обираються хешем від нікнейма.
const GRADIENTS = [
  "from-emerald-400 to-teal-600",
  "from-sky-400 to-indigo-600",
  "from-violet-400 to-fuchsia-600",
  "from-amber-400 to-orange-600",
  "from-rose-400 to-pink-600",
  "from-lime-400 to-emerald-600",
  "from-cyan-400 to-blue-600",
  "from-orange-400 to-red-600",
];

function hash(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 31) + s.charCodeAt(i)) | 0;
  return Math.abs(h);
}

/** «magnus_carlsen» → «MC», «strangekoder» → «ST», «x» → «X». */
export function monogram(username: string) {
  const parts = username.split(/[_\-.\s]+/).filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] ?? username).slice(0, 2).toUpperCase() || "?";
}

const SIZE = "h-12 w-12 sm:h-14 sm:w-14";

export function PlayerAvatar({
  username,
  avatarUrl,
  loading = false,
}: {
  username: string;
  avatarUrl?: string;
  loading?: boolean;
}) {
  const [imgError, setImgError] = useState(false);
  useEffect(() => setImgError(false), [avatarUrl, username]);

  if (loading) {
    return <div className={`${SIZE} shrink-0 animate-pulse rounded-full bg-slate-200`} aria-hidden />;
  }
  const showImg = avatarUrl && !imgError;
  return (
    <div
      className={`${SIZE} shrink-0 overflow-hidden rounded-full border-2 border-white shadow-sm ring-1 ring-slate-200`}
    >
      {showImg ? (
        <img
          src={avatarUrl}
          alt={username}
          className="h-full w-full object-cover"
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImgError(true)}
        />
      ) : (
        <div
          role="img"
          aria-label={username}
          className={`flex h-full w-full select-none items-center justify-center bg-gradient-to-br text-base font-bold tracking-wide text-white sm:text-lg ${
            GRADIENTS[hash(username.toLowerCase()) % GRADIENTS.length]
          }`}
        >
          {monogram(username)}
        </div>
      )}
    </div>
  );
}

const PLATFORM_BADGE: Record<Platform, string> = {
  chesscom: "bg-lime-100 text-lime-800 ring-lime-200",
  lichess: "bg-slate-100 text-slate-700 ring-slate-200",
};

function ExternalIcon() {
  return (
    <svg viewBox="0 0 20 20" fill="currentColor" className="h-3.5 w-3.5 shrink-0 opacity-50" aria-hidden>
      <path d="M11 3a1 1 0 1 0 0 2h2.59l-6.3 6.29a1 1 0 1 0 1.42 1.42L15 6.41V9a1 1 0 1 0 2 0V4a1 1 0 0 0-1-1h-5Z" />
      <path d="M5 5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2v-3a1 1 0 1 0-2 0v3H5V7h3a1 1 0 0 0 0-2H5Z" />
    </svg>
  );
}

/** Компактна шапка профілю: аватар, титул, нікнейм-посилання, прапор, платформа, підпис. */
export function ProfileHeader({
  platform,
  username,
  fallbackUrl,
  profile,
  subtitle,
}: {
  platform: Platform;
  username: string;
  /** Посилання, поки профіль не завантажився або недоступний. */
  fallbackUrl: string;
  profile: ProfileState;
  subtitle: string;
}) {
  const p = profile.status === "ready" ? profile.profile : null;
  const name = p?.username ?? username;
  const country = p?.countryCode ? countryInfo(p.countryCode) : null;
  return (
    <div className="flex min-w-0 items-center gap-3">
      <PlayerAvatar username={name} avatarUrl={p?.avatarUrl} loading={profile.status === "loading"} />
      <div className="min-w-0">
        <h2 className="flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-lg font-semibold leading-tight">
          {p?.title && (
            <span
              className="rounded bg-rose-800 px-1.5 py-0.5 text-xs font-bold tracking-wide text-white"
              title={`Титул: ${p.title}`}
            >
              {p.title}
            </span>
          )}
          <a
            href={p?.profileUrl ?? fallbackUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-w-0 items-center gap-1 hover:underline"
            title={`Профіль на ${PLATFORM_NAME[platform]}`}
          >
            <span className="truncate">{name}</span>
            <ExternalIcon />
          </a>
          {country && (
            <span className="text-xl leading-none" title={country.name} aria-label={country.name} role="img">
              {country.flag}
            </span>
          )}
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ${PLATFORM_BADGE[platform]}`}
          >
            {PLATFORM_NAME[platform]}
          </span>
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">{subtitle}</p>
      </div>
    </div>
  );
}
