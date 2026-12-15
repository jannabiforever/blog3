// Editor image uploads: what is accepted, and the key it is stored under.
// SVG is left out on purpose: served from this origin it could run script.

export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

export const IMAGE_TYPES: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "image/avif": "avif",
};

const TYPE_OF_EXT = Object.fromEntries(Object.entries(IMAGE_TYPES).map(([t, e]) => [e, t]));

export const IMAGE_KEY = /^\d{8}-[a-z0-9]{10}\.(png|jpg|gif|webp|avif)$/;

export class ImageError extends Error {
  constructor(
    readonly status: 400 | 413 | 415,
    message: string,
  ) {
    super(message);
  }
}

/** Validates an upload and names it `YYYYMMDD-<random>.<ext>`. */
export function imageKey(
  type: string,
  size: number,
  now = new Date(),
  random = randomId(),
): string {
  const ext = IMAGE_TYPES[type];
  if (!ext) throw new ImageError(415, "PNG, JPEG, GIF, WebP or AVIF only");
  if (size === 0) throw new ImageError(400, "Empty file");
  if (size > MAX_IMAGE_BYTES) throw new ImageError(413, "Images must be under 10 MB");
  const day = now.toISOString().slice(0, 10).replaceAll("-", "");
  return `${day}-${random}.${ext}`;
}

export function contentTypeOf(key: string): string | null {
  if (!IMAGE_KEY.test(key)) return null;
  return TYPE_OF_EXT[key.slice(key.lastIndexOf(".") + 1)] ?? null;
}

function randomId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(10));
  return Array.from(bytes, (b) => "abcdefghijklmnopqrstuvwxyz0123456789"[b % 36]).join("");
}
