// Small audio sums, kept free of browser APIs so they can be tested on their own.

// Bitrate the site re-encodes stereo audio to. Mono audio uses MONO_KBPS.
export const TARGET_KBPS = 96;
export const MONO_KBPS = 64;

// Average bitrate, in kbps, of a file with this size and length.
export function bitrateKbps(bytes: number, seconds: number) {
  return bytes > 0 && seconds > 0 ? (bytes * 8) / seconds / 1000 : 0;
}

// Re-encoding only pays off when the file is clearly above the target bitrate.
export function worthCompressing(bytes: number, seconds: number, targetKbps: number = TARGET_KBPS) {
  return bitrateKbps(bytes, seconds) > targetKbps * 1.15;
}

// Size in bytes a file of this length has at the target bitrate.
export function sizeAtTarget(seconds: number, targetKbps: number = TARGET_KBPS) {
  return Math.round(seconds * targetKbps * 125);
}
