import type { SaveFailure } from './saves';

/** Offers `text` as a file download. Browser-only; not unit-tested. */
export function downloadText(filename: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoke later: revoking at once can cancel the download in some browsers.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reads a picked file as text. Resolves to a typed failure instead of rejecting. */
export async function readFileAsText(file: Blob): Promise<{ ok: true; text: string } | SaveFailure> {
  try {
    return { ok: true, text: await file.text() };
  } catch (error) {
    return { ok: false, error: 'read-failed', detail: String(error) };
  }
}
