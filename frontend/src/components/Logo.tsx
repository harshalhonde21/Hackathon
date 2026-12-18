/** SpareNear mark: a map pin with a gear, meaning "the spare part, nearby". Same drawing as app/icon.svg. */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden>
      <defs>
        <linearGradient id="sparenear-logo-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#f97316" />
          <stop offset="1" stopColor="#ea580c" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="url(#sparenear-logo-bg)" />
      <path d="M32 56 C29 51.5 14 39 14 26.5 A18 18 0 0 1 50 26.5 C50 39 35 51.5 32 56 Z" fill="#fff" />
      <path fill="#ea580c" fillRule="evenodd" d="M39.38 24.69 L42.05 24.77 L42.05 28.23 L39.38 28.31 L38.50 30.44 L40.33 32.39 L37.89 34.83 L35.94 33.00 L33.81 33.88 L33.73 36.55 L30.27 36.55 L30.19 33.88 L28.06 33.00 L26.11 34.83 L23.67 32.39 L25.50 30.44 L24.62 28.31 L21.95 28.23 L21.95 24.77 L24.62 24.69 L25.50 22.56 L23.67 20.61 L26.11 18.17 L28.06 20.00 L30.19 19.12 L30.27 16.45 L33.73 16.45 L33.81 19.12 L35.94 20.00 L37.89 18.17 L40.33 20.61 L38.50 22.56Z M35.4 26.5 A3.4 3.4 0 1 0 28.6 26.5 A3.4 3.4 0 1 0 35.4 26.5 Z" />
    </svg>
  );
}
