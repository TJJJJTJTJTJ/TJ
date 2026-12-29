import { html } from '../../vendor/preact.js';

const icon = (paths) => html`
  <svg class="icon" viewBox="0 0 24 24" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: paths }} />
`;

export const icons = {
  scan: () => icon('<path d="M3 8V5a2 2 0 0 1 2-2h3M16 3h3a2 2 0 0 1 2 2v3M21 16v3a2 2 0 0 1-2 2h-3M8 21H5a2 2 0 0 1-2-2v-3"/><path d="M7.5 8v8M10.5 8v8M13.5 8v8M16.5 8v8"/>'),
  search: () => icon('<circle cx="11" cy="11" r="7"/><path d="m16.5 16.5 4 4"/>'),
  meals: () => icon('<path d="M3 11h18a9 9 0 0 1-5.500 8.300V21h-7v-1.700A9 9 0 0 1 3 11z"/><path d="M9 7.500c-1-1.300 1-2.200 0-3.500M14 7.500c-1-1.300 1-2.200 0-3.500"/>'),
  person: () => icon('<circle cx="12" cy="8" r="4"/><path d="M4.500 20.500c.8-4 3.800-6 7.500-6s6.700 2 7.500 6"/>'),
  back: () => icon('<path d="m14.500 5-7 7 7 7"/>'),
  next: () => icon('<path d="m9.500 5 7 7-7 7"/>'),
  close: () => icon('<path d="M5.500 5.500l13 13M18.500 5.500l-13 13"/>'),
  plus: () => icon('<path d="M12 5v14M5 12h14"/>'),
  minus: () => icon('<path d="M5 12h14"/>'),
  light: () => icon('<path d="M8 3h8l-1.500 6v2.500L13.500 21h-3L9.500 11.500V9z"/><path d="M8.800 6.500h6.400"/>'),
  alert: () => icon('<circle cx="12" cy="12" r="9"/><path d="M12 7.500v5.500M12 16.300v.2"/>'),
};
