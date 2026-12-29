import { html, useEffect, useRef, useState } from '../../vendor/preact.js';
import { gtinFromScan, isShopCode, normaliseGtin } from '../core/codes.js';
import { completeProduct, fetchProduct } from '../core/off.js';
import { loadGenericFoods } from '../core/generic.js';
import { openSheet, replaceSheet, state } from '../state.js';
import { Sheet } from './sheet.js';
import { icons } from './icons.js';

const HINT = 'Hold the barcode inside the frame. If it looks blurry, move back a little.';
const WEBSITE_HINT = 'That QR code only opens a website. Point at the striped barcode instead.';

const CAMERA_PROBLEMS = {
  NotAllowedError: 'The camera is blocked. Allow it for this site in your phone’s browser settings, or type the barcode number below.',
  NotFoundError: 'No camera found. Type the barcode number below.',
};

export function ScanSheet() {
  const video = useRef();
  const scanner = useRef(null);
  const alive = useRef(true);
  const [step, setStep] = useState({ name: 'scanning' });
  const [hint, setHint] = useState(HINT);
  const [light, setLight] = useState(null); // null: this phone has no light

  // The camera runs while scanning and pauses while a product is being looked up.
  const scanning = step.name === 'scanning';
  useEffect(() => {
    if (!scanning) return;
    let cancelled = false;
    const recent = [];
    let websiteSince = 0;

    const onRead = (texts) => {
      const gtin = texts.map(gtinFromScan).find(Boolean);
      if (gtin) {
        recent.push(gtin);
        if (recent.slice(-6).filter((read) => read === gtin).length < 2) return; // two equal reads rule out a misread
        navigator.vibrate?.(60);
        lookUp(gtin);
      } else {
        websiteSince ||= Date.now();
        if (Date.now() - websiteSince > 1200) setHint(WEBSITE_HINT);
      }
    };

    const begin = async () => {
      try {
        const { startScanner } = await import('../scanner.js');
        const started = await startScanner(video.current, onRead);
        if (cancelled) return started.stop();
        scanner.current = started;
        setLight(started.light ? false : null);
      } catch (error) {
        if (!cancelled) setStep({ name: 'no-camera', problem: CAMERA_PROBLEMS[error.name] ?? 'The scanner did not start. Type the barcode number below.' });
      }
    };
    begin();

    // Phones stop the camera in the background; start it again on return.
    const onVisible = () => {
      if (!document.hidden && scanner.current?.track.readyState === 'ended') begin();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVisible);
      scanner.current?.stop();
      scanner.current = null;
    };
  }, [scanning]);
  useEffect(() => () => (alive.current = false), []);

  async function lookUp(gtin) {
    const known = state.foods.get(`ean:${gtin}`);
    if (known) return replaceSheet('amount', { food: known });
    setStep({ name: 'loading', gtin });
    try {
      const [product, genericFoods] = await Promise.all([fetchProduct(gtin), loadGenericFoods().catch(() => null)]);
      if (!product) return setStep({ name: 'unknown', gtin });
      const food = completeProduct(product, genericFoods);
      if (alive.current) replaceSheet('amount', { food });
    } catch {
      setStep({ name: 'offline', gtin });
    }
  }

  function scanAgain() {
    setHint(HINT);
    setStep({ name: 'scanning' });
  }

  /** Links an unknown barcode to a similar food, so the next scan finds it. */
  function chooseSimilar(gtin) {
    openSheet('search', {
      title: 'Choose a similar food',
      genericOnly: true,
      onPick: (similar) =>
        replaceSheet('amount', {
          food: {
            id: `ean:${gtin}`, gtin, name: similar.name, brand: '', image: null, kind: [], liquid: similar.liquid,
            per100: {}, serving: null, tbsp: similar.tbsp, match: similar,
          },
        }),
    });
  }

  async function toggleLight() {
    await scanner.current?.light?.(!light);
    setLight(!light);
  }

  return html`
    <${Sheet} title="Scan a food" className="scan">
      ${scanning && html`
        <div class="camera">
          <video ref=${video} playsinline muted></video>
          <div class="camera-frame" aria-hidden="true"></div>
          ${light !== null && html`
            <button class="icon-button light" aria-label="Light" aria-pressed=${light} onClick=${toggleLight}><${icons.light} /></button>
          `}
        </div>
      `}

      <div class="scan-panel" aria-live="polite">
        ${scanning && html`<p>${hint}</p>`}
        ${step.name === 'no-camera' && html`<p>${step.problem}</p>`}
        ${step.name === 'loading' && html`<p class="busy">Looking up ${step.gtin} …</p>`}
        ${step.name === 'unknown' && html`
          <h3>${isShopCode(step.gtin) ? 'This is a code printed by the shop' : 'Not in the food database yet'}</h3>
          <p>${isShopCode(step.gtin)
            ? 'Such codes only mean something in that shop. Choose a similar food instead.'
            : `Choose a similar food and this barcode (${step.gtin}) is remembered for next time.`}</p>
          <div class="actions">
            <button class="primary" onClick=${() => chooseSimilar(step.gtin)}>Choose a similar food</button>
            <button onClick=${scanAgain}>Scan another</button>
          </div>
        `}
        ${step.name === 'offline' && html`
          <h3>No connection to the food database</h3>
          <p>Foods you scanned before still work without internet.</p>
          <div class="actions">
            <button class="primary" onClick=${() => lookUp(step.gtin)}>Try again</button>
            <button onClick=${scanAgain}>Scan another</button>
          </div>
        `}
        ${(scanning || step.name === 'no-camera') && html`<${TypeNumber} onSubmit=${lookUp} />`}
      </div>
    <//>
  `;
}

function TypeNumber({ onSubmit }) {
  const [text, setText] = useState('');
  const [problem, setProblem] = useState(null);
  const submit = (event) => {
    event.preventDefault();
    const gtin = normaliseGtin(text);
    if (gtin) onSubmit(gtin);
    else if (/^(\d{8}|\d{13})$/.test(text.replace(/[\s-]/g, ''))) setProblem('One of the digits is wrong. Compare the number with the pack.');
    else setProblem('That is not a complete barcode number. It has 8 or 13 digits.');
  };
  return html`
    <form class="type-number" onSubmit=${submit}>
      <input inputmode="numeric" autocomplete="off" placeholder="Or type the barcode number" aria-label="Barcode number"
        value=${text} onInput=${(event) => { setText(event.currentTarget.value); setProblem(null); }} />
      <button>Find</button>
      ${problem && html`<p class="error">${problem}</p>`}
    </form>
  `;
}
