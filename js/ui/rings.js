import { html, useEffect, useState } from '../../vendor/preact.js';
import { formatNumber } from '../core/amounts.js';

/** Starts at zero after mounting so the ring visibly fills up. */
function useFilling(share) {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const frame = requestAnimationFrame(() => setShown(share));
    return () => cancelAnimationFrame(frame);
  }, [share]);
  return shown;
}

/**
 * One full circle: a thick grey base and a green stroke that fills clockwise from the top.
 * Above 100% a second, darker lap starts on top of the first.
 */
function RingStrokes({ center, radius, width, share }) {
  const shown = useFilling(share);
  const length = 2 * Math.PI * radius;
  const arc = (className, part) => html`
    <circle class=${`${className} ${part > 0 ? '' : 'is-empty'}`} cx=${center} cy=${center} r=${radius}
      stroke-width=${width} stroke-dasharray=${length} stroke-dashoffset=${length * (1 - part)}
      transform=${`rotate(-90 ${center} ${center})`} />
  `;
  return html`
    <circle class="ring-base" cx=${center} cy=${center} r=${radius} stroke-width=${width} />
    ${arc('ring-fill', Math.min(shown, 1))}
    ${arc('ring-lap', Math.min(Math.max(shown - 1, 0), 1))}
  `;
}

export const percent = (share) => `${formatNumber(share * 100, 0)}%`;

const SIZE = 340;
const WIDTH = 27;
const RADII = [155, 122, 89];

/** The big overview: three rings inside each other, calories in the middle. */
export function NestedRings({ rings, share, amount, target }) {
  const center = SIZE / 2;
  const summary = [`Calories ${percent(share)}`, ...rings.map((r) => `${r.name} ${percent(r.share)}`)].join(', ');
  return html`
    <svg class="nested-rings" viewBox=${`0 0 ${SIZE} ${SIZE}`} role="img" aria-label=${summary}>
      ${rings.map((ring, i) => html`
        <${RingStrokes} key=${ring.key} center=${center} radius=${RADII[i]} width=${WIDTH} share=${ring.share} />
        <text class=${`ring-letter ${ring.share > 0 ? 'on-fill' : ''}`} x=${center} y=${center - RADII[i]}>${ring.letter}</text>
      `)}
      <text class="ring-percent" x=${center} y=${center - 12}>${percent(share)}</text>
      <text class="ring-amount" x=${center} y=${center + 22}>${formatNumber(amount, 0)} kcal</text>
      <text class="ring-target" x=${center} y=${center + 42}>of ${formatNumber(target, 0)}</text>
    </svg>
  `;
}

/** A single small ring with its percentage inside. */
export function SmallRing({ share, known = true }) {
  return html`
    <svg class="small-ring" viewBox="0 0 88 88" aria-hidden="true">
      <${RingStrokes} center=${44} radius=${37.5} width=${12} share=${share} />
      <text class="small-ring-percent" x="44" y="44">${known ? percent(share) : '–'}</text>
    </svg>
  `;
}
