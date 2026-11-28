// The UI's text for numbers, errors and file names, and the browser download: a typographic minus (U+2212) for
// negatives throughout.

/** x.toFixed(digits) with "−" for negatives. */
export const fixed = (x: number, digits: number): string =>
  Number.isFinite(x) ? `${x < 0 ? "−" : ""}${Math.abs(x).toFixed(digits)}` : x > 0 ? "∞" : "−∞";

/** "+1.0 dB", "−7.0 dB". */
export const signedDb = (x: number, unit = "dB"): string => `${x >= 0 ? "+" : ""}${fixed(x, 1)} ${unit}`;

export const fmtHz = (f: number): string =>
  f < 1000 ? `${f.toFixed(f < 100 ? 1 : 0)} Hz` : `${(f / 1000).toFixed(f < 10000 ? 3 : 2)} kHz`;

export const hex = (bytes: ArrayLike<number>): string =>
  Array.from(bytes, (b) => b.toString(16).toUpperCase().padStart(2, "0")).join(" ");

export const errorText = (e: unknown): string => (e instanceof Error ? e.message : String(e));

const two = (n: number): string => String(n).padStart(2, "0");
/** The local time as YYYY-MM-DDTHH-MM, for file names. */
export const fileStamp = (d: Date): string =>
  `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}T${two(d.getHours())}-${two(d.getMinutes())}`;

/** Saves text as a file through the browser's download. */
export function download(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
