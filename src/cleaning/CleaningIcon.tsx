import type { CleaningIconId } from '../lib/cleaning';

/** Pictorial SVG pack for family & household cleaning chores (adapts to theme & accent color). */
export function CleaningIcon({ icon, size = 24 }: { icon: CleaningIconId; size?: number }) {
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
      {icon === 'bath' && (
        <>
          <path d="M4 12h16v2a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5v-2z" />
          <path d="M6 12V6.5a2.5 2.5 0 0 1 5 0V7" />
          <path d="M7 19l-1 2M17 19l1 2M14 5.5l.01 0M16.5 7.5l.01 0M13 8.5l.01 0" />
        </>
      )}
      {icon === 'kitchen' && (
        <>
          <rect x="4" y="5" width="16" height="14" rx="2.5" />
          <path d="M4 10h16" />
          <circle cx="8.5" cy="7.5" r="0.8" fill="currentColor" />
          <circle cx="12" cy="7.5" r="0.8" fill="currentColor" />
          <circle cx="15.5" cy="7.5" r="0.8" fill="currentColor" />
          <rect x="7" y="13" width="10" height="3.5" rx="1" />
        </>
      )}
      {icon === 'vacuum' && (
        <>
          <path d="M6 17a4 4 0 0 1 8 0v2H6v-2z" />
          <circle cx="8.5" cy="19" r="1.5" />
          <circle cx="12.5" cy="19" r="1.5" />
          <path d="M12 13V7a3 3 0 0 1 6 0v11" />
          <path d="M16 19h5" />
        </>
      )}
      {icon === 'trash' && (
        <>
          <path d="M4 7h16M9 7V5a1.5 1.5 0 0 1 1.5-1.5h3A1.5 1.5 0 0 1 15 5v2" />
          <path d="M6.5 7l1 12.5a1.5 1.5 0 0 0 1.5 1.5h6a1.5 1.5 0 0 0 1.5-1.5L17.5 7" />
          <path d="M10 11v6M14 11v6" />
        </>
      )}
      {icon === 'dishes' && (
        <>
          <circle cx="12" cy="12" r="8" />
          <circle cx="12" cy="12" r="4.5" />
          <path d="M17.5 4.5l1 1M19 7l.01 0" />
        </>
      )}
      {icon === 'hallway' && (
        <>
          <path d="M5 20V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v15" />
          <path d="M3 20h18M15 11.5h.01" />
        </>
      )}
      {icon === 'kidsroom' && (
        <>
          <path d="M4 18v-5a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v5" />
          <path d="M3 18h18M5 18v2M19 18v2" />
          <path d="M7 11V8.5A1.5 1.5 0 0 1 8.5 7h3A1.5 1.5 0 0 1 13 8.5V11" />
          <path d="M16.5 6.5l.6 1.2 1.3.2-.9.9.2 1.3-1.2-.6-1.2.6.2-1.3-.9-.9 1.3-.2z" />
        </>
      )}
      {icon === 'plants' && (
        <>
          <path d="M7 14h10l-1.2 6.5a1 1 0 0 1-1 .5H9.2a1 1 0 0 1-1-.5L7 14z" />
          <path d="M12 14V8" />
          <path d="M12 10C12 6.5 9.2 4.5 6 5c0 3 2.3 5 6 5z" />
          <path d="M12 11c0-3 2.5-5 6-4.5-.2 2.8-2.4 4.5-6 4.5z" />
        </>
      )}
      {icon === 'laundry' && (
        <>
          <rect x="4" y="3.5" width="16" height="17" rx="2.5" />
          <path d="M4 8h16M7.5 5.8h.01M10.5 5.8h.01" />
          <circle cx="12" cy="14" r="4" />
          <path d="M9.5 14.2c1.2-1 2.2 1 3.8 0" />
        </>
      )}
      {icon === 'living' && (
        <>
          <path d="M4 12v-2a3 3 0 0 1 3-3h10a3 3 0 0 1 3 3v2" />
          <path d="M3 12h18v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4z" />
          <path d="M6 18v2M18 18v2" />
        </>
      )}
      {icon === 'bed' && (
        <>
          <path d="M3 5v14M3 16h18v3M21 16v-3a3 3 0 0 0-3-3h-7v6" />
          <circle cx="7" cy="11.5" r="1.9" />
        </>
      )}
      {icon === 'window' && (
        <>
          <rect x="4.5" y="3.5" width="15" height="15" rx="2" />
          <path d="M12 3.5v15M4.5 11h15M3 21h18" />
        </>
      )}
      {icon === 'fridge' && (
        <>
          <rect x="6" y="3" width="12" height="17" rx="2.5" />
          <path d="M6 9.5h12M9 6v1.2M9 12.5v2.5M8 20v1.2M16 20v1.2" />
        </>
      )}
    </svg>
  );
}
