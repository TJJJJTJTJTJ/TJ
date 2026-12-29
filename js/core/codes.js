// Turns whatever the camera read (EAN stripes, QR code, GS1 code) into a product number.

function checkDigit(body) {
  let sum = 0;
  for (let i = body.length - 1, weight = 3; i >= 0; i--, weight = 4 - weight) {
    sum += Number(body[i]) * weight;
  }
  return String((10 - (sum % 10)) % 10);
}

/** Returns a valid 8- or 13-digit product number, or null. */
export function normaliseGtin(input) {
  let digits = String(input).replace(/[\s-]/g, '');
  if (!/^(\d{8}|\d{12,14})$/.test(digits)) return null;
  if (checkDigit(digits.slice(0, -1)) !== digits.slice(-1)) return null;

  if (digits.length === 14) {
    // A leading 1-8 marks a multipack; the single item has its own check digit.
    const body = digits.slice(1, 13);
    digits = body + checkDigit(body);
  }
  digits = digits.padStart(13, digits.length === 8 ? '' : '0');
  return digits.startsWith('00000') ? digits.slice(5) : digits;
}

/** Finds the product number inside a scanned code, or null if there is none (e.g. a plain website link). */
export function gtinFromScan(text) {
  const code = text.trim();
  const direct = normaliseGtin(code);
  if (direct) return direct;

  const inLink =
    code.match(/\/(?:01|gtin)\/(\d{8,14})(?=[/?#]|$)/i) ?? // GS1 Digital Link
    code.match(/[?&](?:ean|gtin|barcode)=(\d{8,14})(?=[&#]|$)/i);
  if (inLink) return normaliseGtin(inLink[1]);

  const gs1 = code.match(/^(?:\][A-Za-z]\d)?\u001d?(?:\(01\)|01)(\d{14})/); // GS1 element string
  return gs1 ? normaliseGtin(gs1[1]) : null;
}

/** Long codes starting with 2 are printed by the shop itself (cheese counter, bakery) and usually contain the price or weight. */
export const isShopCode = (gtin) => gtin.length === 13 && gtin.startsWith('2');
