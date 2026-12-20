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

// Sample rate written in the first MPEG audio frame of these bytes, or 0 when none is found.
export function mpegSampleRate(bytes: Uint8Array) {
  const rates = [[11025, 12000, 8000], [], [22050, 24000, 16000], [44100, 48000, 32000]];
  for (let i = 0; i + 2 < bytes.length; i++) {
    if (bytes[i] !== 0xff || (bytes[i + 1] & 0xe0) !== 0xe0) continue;
    const rate = rates[(bytes[i + 1] >> 3) & 3][(bytes[i + 2] >> 2) & 3];
    if (rate) return rate;
  }
  return 0;
}

// Loudness (RMS, 0 to 1) of each whole second of audio, across all its channels.
export function loudnessBySecond(channels: Float32Array[], rate: number) {
  const seconds = Math.floor((channels[0]?.length ?? 0) / rate);
  const out: number[] = [];
  for (let second = 0; second < seconds; second++) {
    let sum = 0;
    for (const data of channels) {
      for (let i = second * rate; i < (second + 1) * rate; i++) sum += data[i] * data[i];
    }
    out.push(Math.sqrt(sum / (rate * channels.length)));
  }
  return out;
}

// True when a re-encoded file is as long and as loud, second by second, as the audio it was made from.
// This is what stops a silent or garbled result from ever replacing a real recording.
export function sameSound(source: number[], result: number[]) {
  if (!source.length || Math.abs(source.length - result.length) > 1) return false;
  const length = Math.min(source.length, result.length);
  const QUIET = 0.003;
  let audible = 0;
  let close = 0;
  for (let i = 0; i < length; i++) {
    if (source[i] < QUIET) continue;
    audible++;
    // Within 3 dB of the original.
    const ratio = result[i] / source[i];
    if (ratio > 0.708 && ratio < 1.413) close++;
  }
  // A recording that is silent throughout must stay silent.
  if (!audible) return result.every((value) => value < QUIET * 3);
  return close / audible >= 0.9;
}
