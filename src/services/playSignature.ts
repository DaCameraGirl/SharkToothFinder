/**
 * Checks that a purchase record was signed by Google Play for this app (RSA PKCS#1 v1.5 with SHA-1,
 * the only format Google uses here). It stops made-up purchases. It cannot see refunds by itself:
 * those disappear from the list Google Play returns.
 */

function fromBase64(text: string): Uint8Array {
  return Uint8Array.from(atob(text.replace(/\s/g, '')), (c) => c.charCodeAt(0));
}

export function sha1(message: Uint8Array): Uint8Array {
  const padded = new Uint8Array(((message.length + 8) >> 6 << 6) + 64);
  padded.set(message);
  padded[message.length] = 0x80;
  const view = new DataView(padded.buffer);
  view.setUint32(padded.length - 8, Math.floor(message.length / 0x20000000));
  view.setUint32(padded.length - 4, (message.length << 3) >>> 0);
  const h = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476, 0xc3d2e1f0];
  const w = new Int32Array(80);
  const rotate = (v: number, n: number) => (v << n) | (v >>> (32 - n));
  for (let block = 0; block < padded.length; block += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getInt32(block + i * 4);
    for (let i = 16; i < 80; i++) w[i] = rotate(w[i - 3]! ^ w[i - 8]! ^ w[i - 14]! ^ w[i - 16]!, 1);
    let [a, b, c, d, e] = h as [number, number, number, number, number];
    for (let i = 0; i < 80; i++) {
      const [f, k] =
        i < 20 ? [(b & c) | (~b & d), 0x5a827999]
        : i < 40 ? [b ^ c ^ d, 0x6ed9eba1]
        : i < 60 ? [(b & c) | (b & d) | (c & d), 0x8f1bbcdc]
        : [b ^ c ^ d, 0xca62c1d6];
      const next = (rotate(a, 5) + f + e + k + w[i]!) | 0;
      [e, d, c, b, a] = [d, c, rotate(b, 30), a, next];
    }
    [a, b, c, d, e].forEach((v, i) => (h[i] = (h[i]! + v) | 0));
  }
  const out = new Uint8Array(20);
  h.forEach((v, i) => new DataView(out.buffer).setInt32(i * 4, v));
  return out;
}

const toNumber = (bytes: Uint8Array) => BigInt(`0x${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('') || '0'}`);

/** Reads the two numbers of an RSA key out of its standard wrapping (SubjectPublicKeyInfo). */
function readKey(der: Uint8Array): { n: bigint; e: bigint; size: number } {
  let at = 0;
  const open = (tag: number) => {
    if (der[at++] !== tag) throw new Error('Not an RSA public key');
    let length = der[at++]!;
    if (length & 0x80) {
      let more = length & 0x7f;
      for (length = 0; more > 0; more--) length = length * 256 + der[at++]!;
    }
    return length;
  };
  const integer = () => {
    const length = open(0x02);
    at += length;
    return der.subarray(at - length, at);
  };
  open(0x30);
  const algorithm = open(0x30); // Read first: open() moves `at` itself.
  at += algorithm;
  open(0x03);
  at += 1; // unused bits
  open(0x30);
  const n = integer();
  const e = integer();
  return { n: toNumber(n), e: toNumber(e), size: n[0] === 0 ? n.length - 1 : n.length };
}

const SHA1_NAME = [0x30, 0x21, 0x30, 0x09, 0x06, 0x05, 0x2b, 0x0e, 0x03, 0x02, 0x1a, 0x05, 0x00, 0x04, 0x14];

export function isSignedBy(data: string, signature: string, publicKey: string): boolean {
  try {
    const { n, e, size } = readKey(fromBase64(publicKey));
    const signed = fromBase64(signature);
    if (signed.length !== size) return false;
    let base = toNumber(signed);
    if (base >= n) return false;
    let result = BigInt(1);
    for (let power = e; power > BigInt(0); power >>= BigInt(1)) {
      if (power & BigInt(1)) result = (result * base) % n;
      base = (base * base) % n;
    }
    const digest = [...SHA1_NAME, ...sha1(new TextEncoder().encode(data))];
    const expected = [0, 1, ...new Array<number>(size - digest.length - 3).fill(0xff), 0, ...digest];
    return result === toNumber(Uint8Array.from(expected));
  } catch {
    return false;
  }
}

/** The signature must be right, and the signed text must be about this app and this product. */
export function isGenuinePlayPurchase(
  p: { data?: string | null; signature?: string | null; productId: string },
  appId: string,
  publicKey: string
): boolean {
  if (!publicKey || !p.data || !p.signature || !isSignedBy(p.data, p.signature, publicKey)) return false;
  try {
    const signed = JSON.parse(p.data) as { packageName?: unknown; productId?: unknown; productIds?: unknown };
    const products = Array.isArray(signed.productIds) ? signed.productIds : [signed.productId];
    return signed.packageName === appId && products.includes(p.productId);
  } catch {
    return false;
  }
}
