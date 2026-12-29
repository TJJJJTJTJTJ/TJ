// Camera and barcode reader. Everything runs on the phone; no picture leaves it.
import { prepareZXingModule, readBarcodes } from '../vendor/zxing-reader.js';

const vendorFile = (file) => new URL(`../vendor/${file}`, import.meta.url).href;
const loadReader = () => prepareZXingModule({ overrides: { locateFile: vendorFile }, fireImmediately: true });

const STRIPES = ['EAN13', 'EAN8', 'UPCA', 'DataBar'];
const READER_OPTIONS = {
  maxNumberOfSymbols: 4,
  minLineCount: 3, // with fewer matching lines, noise sometimes passes as a valid number
  textMode: 'Plain',
};

// Successive frames are prepared differently, because no single way reads every code. Unchanged is
// best for sharp pictures and QR codes. Small or blurry stripes read better when they are averaged
// along their length and sharpened across it, once for upright and once for sideways barcodes.
const VIEWS = [
  { scaleX: 1, scaleY: 1, sharpen: 0, formats: [...STRIPES, 'QRCode', 'DataMatrix'] },
  { scaleX: 2, scaleY: 0.25, sharpen: 1, formats: STRIPES },
  { scaleX: 0.25, scaleY: 2, sharpen: 1, formats: STRIPES },
  { scaleX: 2, scaleY: 0.25, sharpen: 2, formats: STRIPES },
  { scaleX: 0.25, scaleY: 2, sharpen: 2, formats: STRIPES },
];
const PAUSE_MS = 20;
const MAX_PIXELS = 1_600_000;

/**
 * Shows the back camera in `video` and calls `onRead` with the texts of all codes in view.
 * Resolves once it is scanning; rejects if the camera is blocked or missing or the reader does not load.
 */
export async function startScanner(video, onRead) {
  if (!navigator.mediaDevices?.getUserMedia) throw new DOMException('No camera access', 'NotSupportedError');
  const reader = loadReader();
  reader.catch(() => {}); // reported below, once the camera runs
  const stream = await navigator.mediaDevices.getUserMedia({
    audio: false,
    video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
  });
  const track = stream.getVideoTracks()[0];
  let running = true;
  const stop = () => {
    running = false;
    track.stop();
    video.srcObject = null;
  };

  try {
    video.srcObject = stream;
    await video.play();
    await zoomIn(track);
    await reader;
  } catch (error) {
    stop();
    throw error;
  }

  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d', { willReadFrequently: true });
  (async () => {
    for (let frame = 0; running; frame++) {
      const view = VIEWS[frame % VIEWS.length];
      const picture = grabCenter(video, canvas, context, view);
      if (picture) {
        const codes = await readBarcodes(picture, { ...READER_OPTIONS, formats: view.formats });
        if (running && codes.length) onRead(codes.map((code) => code.text));
      }
      await new Promise((resolve) => setTimeout(resolve, PAUSE_MS));
    }
  })();

  return { stop, track, light: lightSwitch(track) };
}

const capabilities = (track) => track.getCapabilities?.() ?? {};

/** Many phones cannot focus closer than about 20 cm; zooming keeps the stripes sharp and large enough. */
async function zoomIn(track) {
  const { zoom } = capabilities(track);
  if (!zoom || zoom.max < 2 || zoom.min > 2) return;
  await track.applyConstraints({ advanced: [{ zoom: 2 }] }).catch(() => {});
}

/** Returns a function that turns the phone's light on or off, or null if it has none. */
function lightSwitch(track) {
  if (!capabilities(track).torch) return null;
  return (on) => track.applyConstraints({ advanced: [{ torch: on }] });
}

/** Copies the middle of what is visible on screen (the video is cropped to fill its box). */
function grabCenter(video, canvas, context, { scaleX, scaleY, sharpen }) {
  const { videoWidth, videoHeight, clientWidth, clientHeight } = video;
  if (!videoWidth || !clientWidth || video.readyState < 2) return null;
  const fit = Math.max(clientWidth / videoWidth, clientHeight / videoHeight);
  const width = clientWidth / fit;
  const height = (clientHeight / fit) * 0.6;
  const shrink = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)));
  canvas.width = Math.round(width * shrink * scaleX);
  canvas.height = Math.round(height * shrink * scaleY);
  context.imageSmoothingQuality = 'high';
  context.drawImage(
    video,
    (videoWidth - width) / 2, (videoHeight - height) / 2, width, height,
    0, 0, canvas.width, canvas.height,
  );
  const picture = context.getImageData(0, 0, canvas.width, canvas.height);
  if (sharpen) sharpenAcross(picture, sharpen, scaleX > scaleY ? 2 : 2 * canvas.width);
  return picture;
}

/** Turns the picture grey and raises the contrast between pixels `distance` apart. */
function sharpenAcross({ data }, strength, distance) {
  const grey = new Uint8ClampedArray(data.length / 4);
  for (let i = 0, j = 0; i < grey.length; i++, j += 4) {
    grey[i] = (data[j] * 77 + data[j + 1] * 150 + data[j + 2] * 29) >> 8;
  }
  for (let i = distance; i < grey.length - distance; i++) {
    const value = grey[i] + strength * (2 * grey[i] - grey[i - distance] - grey[i + distance]);
    data[i * 4] = data[i * 4 + 1] = data[i * 4 + 2] = value;
  }
}
