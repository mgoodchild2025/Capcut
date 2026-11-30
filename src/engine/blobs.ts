/**
 * The file behind each media URL. Reading a video back through `fetch(url)` makes a copy of it
 * (Safari holds the whole thing in memory, and a full game is gigabytes), so the file itself is
 * kept and handed out instead.
 */
const byUrl = new Map<string, Blob>();

export function keepBlob(url: string, blob: Blob): string {
  byUrl.set(url, blob);
  return url;
}

export function forgetBlob(url: string): void {
  byUrl.delete(url);
}

/** The media at `url`: the kept file, or (for anything else) a fetch. */
export async function blobAt(url: string): Promise<Blob> {
  return byUrl.get(url) ?? (await fetch(url)).blob();
}

/** Where long videos are converted to (the origin's private storage), so they never sit in memory. */
export const CONVERTED_DIR = 'converted';

/** Converted files from earlier visits: their projects keep their own copies, so they can go. */
export async function clearConverted(): Promise<void> {
  try {
    const root = await navigator.storage?.getDirectory?.();
    await root?.removeEntry(CONVERTED_DIR, { recursive: true });
  } catch {
    /* nothing there, or no private storage */
  }
}
