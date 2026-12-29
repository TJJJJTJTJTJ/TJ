import { html, useEffect, useRef } from '../../vendor/preact.js';
import { closeSheet } from '../state.js';
import { icons } from './icons.js';

/** A full-screen page on top of the overview. */
export function Sheet({ title, children, closable = true, className = '' }) {
  const heading = useRef();
  useEffect(() => heading.current.focus({ preventScroll: true }), []);
  return html`
    <section class=${`sheet ${className}`} role="dialog" aria-modal="true" aria-label=${title}>
      <header class="sheet-head">
        ${closable && html`<button class="icon-button" aria-label="Close" onClick=${closeSheet}><${icons.close} /></button>`}
        <h2 ref=${heading} tabindex="-1">${title}</h2>
      </header>
      <div class="sheet-body">${children}</div>
    </section>
  `;
}
