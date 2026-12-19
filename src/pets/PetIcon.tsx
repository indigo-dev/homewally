import type { PetSpecies } from '../lib/pets';

/** Crisp, pictorial SVG icons for every supported pet species (inherits currentColor). */
export function PetIcon({ species, size = 22 }: { species: PetSpecies; size?: number }) {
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
      {species === 'dog' && (
        <>
          <path d="M5 10c-1.8-1-2.5-3.2-1.4-5 1-1.6 3.2-1.2 4.4.4L9.4 7h5.2l1.4-1.6c1.2-1.6 3.4-2 4.4-.4 1.1 1.8.4 4-1.4 5" />
          <path d="M6.5 9.5v5.2a5.5 5.5 0 0 0 11 0V9.5" />
          <path strokeWidth="2.3" d="M9.5 12.2h.01M14.5 12.2h.01" />
          <path d="M10.8 15.2h2.4l-1.2 1.3-1.2-1.3Z" fill="currentColor" />
        </>
      )}
      {species === 'cat' && (
        <>
          <path d="M5 10V4.5l4.2 3.2h5.6L19 4.5V10a7 7 0 0 1-14 0Z" />
          <path strokeWidth="2.3" d="M9.3 12.5h.01M14.7 12.5h.01" />
          <path d="M11 15.2l1 .9 1-.9" />
          <path d="M3 13.5h2.5M3 15.8l2.5-.5M21 13.5h-2.5M21 15.8l-2.5-.5" />
        </>
      )}
      {species === 'bird' && (
        <>
          <path d="M16 7h.01" strokeWidth="2.4" />
          <path d="M3.4 18H12a8 8 0 0 0 8-8V7a4 4 0 0 0-7.28-2.3L2 20" />
          <path d="m20 7 2 .5-2 .5" />
          <path d="M10 18v3M14 17.75V21" />
          <path d="M7 18a6 6 0 0 0 3.84-10.61" />
        </>
      )}
      {species === 'small' && (
        <>
          <path d="M9 11V4.5a1.8 1.8 0 0 0-3.5.5l1 6.5" />
          <path d="M15 11V4.5a1.8 1.8 0 0 1 3.5.5l-1 6.5" />
          <circle cx="12" cy="15.2" r="5.3" />
          <path strokeWidth="2.3" d="M10 14.5h.01M14 14.5h.01" />
          <path d="M11.2 17.2h1.6" />
        </>
      )}
      {species === 'fish' && (
        <>
          <path d="M6.5 12c2.5-4.2 7.5-5.5 12-2.2 1.2.9 1.2 3.5 0 4.4-4.5 3.3-9.5 2-12-2.2Z" />
          <path d="M6.5 12 2.8 8.5v7L6.5 12Z" />
          <path strokeWidth="2.4" d="M15.2 11.3h.01" />
          <path d="M11 9.5c.8 1.5.8 3.5 0 5" />
        </>
      )}
      {species === 'reptile' && (
        <>
          <path d="M4 16.5C5.2 11.5 9.2 9 13.5 9c3 0 5.5 1.8 6.8 4.2-.8 1.5-2.6 2.3-4.8 2.3H9c-2 0-3.2 1.2-3.5 3.2" />
          <path d="M9.5 15.5 8 19M15 15.5l1.2 3.5" />
          <path strokeWidth="2.3" d="M16.2 11.8h.01" />
          <path d="M7.5 9.8 6.5 7.5M11 8.8 10.5 6.5M14.5 9.2 15 7" />
        </>
      )}
      {species === 'horse' && (
        <>
          <path d="M7 20V9.5L9.5 5l1.5 2h2.5L19 11l-1.2 3.5-3.3.5-1.5 5" />
          <path d="M7 10c-2 1.5-2.5 4.2-2.5 6.5" />
          <path strokeWidth="2.3" d="M13.5 9.5h.01" />
        </>
      )}
      {species === 'custom' && (
        <>
          <circle cx="7" cy="9" r="2" />
          <circle cx="17" cy="9" r="2" />
          <circle cx="10.2" cy="6.2" r="1.8" />
          <circle cx="13.8" cy="6.2" r="1.8" />
          <path d="M12 11.5c-2.6 0-5 2.4-5 5.2 0 1.6 1.2 2.8 2.8 2.8 1 0 1.6-.4 2.2-.4s1.2.4 2.2.4c1.6 0 2.8-1.2 2.8-2.8 0-2.8-2.4-5.2-5-5.2Z" />
        </>
      )}
    </svg>
  );
}
