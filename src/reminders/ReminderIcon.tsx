import type { ReminderEntityKind } from '../lib/reminders';

/** Pictorial 11-icon SVG pack for Reminder entities (adapts to theme & accent color). */
export function ReminderIcon({ kind, size = 24 }: { kind: ReminderEntityKind; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.9"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {kind === 'car' && (
        <>
          <path d="M5 12 7 7.5A2 2 0 0 1 8.8 6.3h6.4A2 2 0 0 1 17 7.5L19 12" />
          <rect x="3" y="12" width="18" height="5.5" rx="2" />
          <circle cx="7" cy="17.5" r="1.8" />
          <circle cx="17" cy="17.5" r="1.8" />
          <path d="M6.5 14.5h1M16.5 14.5h1" />
        </>
      )}
      {kind === 'caravan' && (
        <>
          <path d="M3 16V10a4 4 0 0 1 4-4h9a4 4 0 0 1 4 4v6H3z" />
          <path d="M20 16h2.5" />
          <rect x="6.5" y="9" width="4.5" height="3.2" rx="0.8" />
          <path d="M14 16v-5.5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1V16" />
          <circle cx="10.5" cy="17.5" r="2" />
        </>
      )}
      {kind === 'trailer' && (
        <>
          <rect x="3" y="7" width="14" height="9" rx="1.8" />
          <path d="M3 11.5h14M17 14.5h4.5M20 14.5v2" />
          <circle cx="10" cy="17.5" r="2" />
        </>
      )}
      {kind === 'bike' && (
        <>
          <circle cx="6" cy="16.5" r="3" />
          <circle cx="18" cy="16.5" r="3" />
          <path d="M6 16.5 10 9.5h4l4 7M10 9.5 12.5 16.5H6M14 9.5l1.5-2.5H18M9 7h2.5" />
        </>
      )}
      {kind === 'home' && (
        <>
          <path d="M3 10.5 12 4l9 6.5" />
          <path d="M5.5 9.5V19a1.5 1.5 0 0 0 1.5 1.5h10a1.5 1.5 0 0 0 1.5-1.5V9.5" />
          <path d="M12 17c1.6 0 2.5-1.1 2.5-2.5 0-1.5-1.3-2.7-2.5-3.8-1.2 1.1-2.5 2.3-2.5 3.8 0 1.4.9 2.5 2.5 2.5z" />
        </>
      )}
      {kind === 'health' && (
        <>
          <path d="M12 20.5s-7-4.4-7-10.2A4.3 4.3 0 0 1 9.3 6c1.2 0 2.1.6 2.7 1.5.6-.9 1.5-1.5 2.7-1.5A4.3 4.3 0 0 1 19 10.3c0 5.8-7 10.2-7 10.2z" />
          <path d="M12 10.5v4M10 12.5h4" />
        </>
      )}
      {kind === 'documents' && (
        <>
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <circle cx="8.5" cy="10.5" r="1.8" />
          <path d="M6 15.5c.6-1.4 1.5-2 2.5-2s1.9.6 2.5 2" />
          <path d="M13.5 9.5h4.5M13.5 12.5h4.5M13.5 15.5h3" />
        </>
      )}
      {kind === 'contracts' && (
        <>
          <path d="M7 3.5h7.5L19 8v12a1.5 1.5 0 0 1-1.5 1.5h-10A1.5 1.5 0 0 1 6 20V5A1.5 1.5 0 0 1 7.5 3.5z" />
          <path d="M14 3.5V8h5M9 12h6M9 15.5h6M9 18.5h3.5" />
        </>
      )}
      {kind === 'insurance' && (
        <>
          <path d="M12 3 5 6v6c0 4.6 3 7.8 7 9 4-1.2 7-4.4 7-9V6l-7-3z" />
          <path d="m9.2 12.2 2 2 3.8-4" />
        </>
      )}
      {kind === 'pet' && (
        <>
          <circle cx="7.5" cy="9" r="1.7" />
          <circle cx="11" cy="6.8" r="1.7" />
          <circle cx="15" cy="7.5" r="1.7" />
          <circle cx="17.5" cy="10.8" r="1.6" />
          <path d="M8.5 14.5c0-1.8 1.6-3 3.5-3s3.5 1.2 3.5 3c0 1.4-1 2.7-2.2 2.9-.8.1-1.8.1-2.6 0-1.2-.2-2.2-1.5-2.2-2.9z" />
        </>
      )}
      {kind === 'custom' && (
        <>
          <path d="M18 15v-4a6 6 0 1 0-12 0v4l-2 2h16l-2-2z" />
          <path d="M10 19a2 2 0 0 0 4 0" />
        </>
      )}
    </svg>
  );
}
