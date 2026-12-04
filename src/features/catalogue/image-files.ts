/**
 * Product photo rules shared by the admin uploader (browser) and the server.
 * The server never trusts the browser's file type: it reads the real format and size
 * from the file's own bytes.
 */

export const MAX_IMAGES_PER_MEDICINE = 12;
/** Original files staff may pick (before the browser resizes them). */
export const MAX_SOURCE_BYTES = 25 * 1024 * 1024;
/** Limits for what is stored. Vercel caps a request at 4.5 MB, so full + thumbnail must fit. */
export const MAX_FULL_BYTES = 3 * 1024 * 1024;
export const MAX_THUMB_BYTES = 400 * 1024;
export const FULL_MAX_EDGE = 2000;
export const THUMB_MAX_EDGE = 640;
export const MAX_DIMENSION = 6000;

export type ImageInfo = { contentType: "image/jpeg" | "image/png" | "image/webp"; width: number; height: number };

const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1];
const u16le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8);
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16);
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) >>> 0) + ((b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]);
const ascii = (b: Uint8Array, start: number, length: number) => String.fromCharCode(...b.subarray(start, start + length));

function jpegSize(b: Uint8Array): { width: number; height: number } | null {
  let i = 2;
  while (i + 9 < b.length) {
    if (b[i] !== 0xff) return null;
    const marker = b[i + 1];
    if (marker === 0xd8 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
    if (marker === 0xff) { i += 1; continue; }
    const length = u16be(b, i + 2);
    // Start-of-frame markers (baseline, progressive, …) carry the dimensions.
    if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
      return { height: u16be(b, i + 5), width: u16be(b, i + 7) };
    }
    i += 2 + length;
  }
  return null;
}

function webpSize(b: Uint8Array): { width: number; height: number } | null {
  const chunk = ascii(b, 12, 4);
  if (chunk === "VP8 " && b.length >= 30) return { width: u16le(b, 26) & 0x3fff, height: u16le(b, 28) & 0x3fff };
  if (chunk === "VP8L" && b.length >= 25) {
    const bits = b[21] | (b[22] << 8) | (b[23] << 16) | (b[24] << 24);
    return { width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
  }
  if (chunk === "VP8X" && b.length >= 30) return { width: u24le(b, 24) + 1, height: u24le(b, 27) + 1 };
  return null;
}

/** Identify a JPEG, PNG or WebP file and read its pixel size. Anything else returns null. */
export function inspectImage(bytes: Uint8Array): ImageInfo | null {
  if (bytes.length < 32) return null;
  let info: ImageInfo | null = null;
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    const size = jpegSize(bytes);
    if (size) info = { contentType: "image/jpeg", ...size };
  } else if (ascii(bytes, 1, 3) === "PNG" && bytes[0] === 0x89 && ascii(bytes, 12, 4) === "IHDR") {
    info = { contentType: "image/png", width: u32be(bytes, 16), height: u32be(bytes, 20) };
  } else if (ascii(bytes, 0, 4) === "RIFF" && ascii(bytes, 8, 4) === "WEBP") {
    const size = webpSize(bytes);
    if (size) info = { contentType: "image/webp", ...size };
  }
  if (!info || info.width < 1 || info.height < 1 || info.width > MAX_DIMENSION || info.height > MAX_DIMENSION) return null;
  return info;
}

export const productImagePath = (id: string, size: "full" | "thumb" = "full") => `/api/product-images/${id}${size === "thumb" ? "?size=thumb" : ""}`;
