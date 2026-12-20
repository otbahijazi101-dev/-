import { Mp3Encoder } from '@breezystack/lamejs';
import { MONO_KBPS, TARGET_KBPS, loudnessBySecond, mpegSampleRate, sameSound, worthCompressing } from './audio-math';

// About one second of audio per step, so progress moves smoothly and the page stays responsive.
const BLOCK = 1152 * 40;

// Lets the page breathe between steps. Unlike a timer, this is not slowed down in a background tab.
function breathe() {
  return new Promise<void>((resolve) => {
    const channel = new MessageChannel();
    channel.port1.onmessage = () => resolve();
    channel.port2.postMessage(null);
  });
}

function toInt16(samples: Float32Array, from: number, to: number) {
  const out = new Int16Array(to - from);
  for (let i = from; i < to; i++) {
    const value = Math.max(-1, Math.min(1, samples[i]));
    out[i - from] = value < 0 ? value * 0x8000 : value * 0x7fff;
  }
  return out;
}

function bytesOf(chunk: { buffer: ArrayBufferLike; byteOffset: number; byteLength: number }) {
  return new Uint8Array(chunk.buffer, chunk.byteOffset, chunk.byteLength).slice();
}

// The sample rate the encoder writes at this bitrate. It lowers the rate at lower bitrates, and its own
// conversion from one rate to another produces silence, so audio is always handed to it at this rate.
function encoderRate(channels: number, kbps: number) {
  const encoder = new Mp3Encoder(channels, 44100, kbps);
  const quiet = new Int16Array(44100);
  const first = bytesOf(channels > 1 ? encoder.encodeBuffer(quiet, quiet) : encoder.encodeBuffer(quiet));
  const last = bytesOf(encoder.flush());
  const all = new Uint8Array(first.length + last.length);
  all.set(first, 0);
  all.set(last, first.length);
  return mpegSampleRate(all);
}

function channelsOf(buffer: AudioBuffer) {
  return Array.from({ length: Math.min(2, buffer.numberOfChannels) }, (_, index) => buffer.getChannelData(index));
}

// Re-encodes an audio file as a lighter MP3 inside the browser. Resolves to null when the file cannot be
// decoded here or the result would not be clearly smaller, so the caller keeps the original. Throws when
// the result does not sound like the original, so a bad copy is never stored.
export async function compressAudio(file: Blob, name: string, onProgress?: (percent: number) => void): Promise<File | null> {
  const bytes = await file.arrayBuffer();
  let rate = 44100;
  let buffer: AudioBuffer;
  try {
    buffer = await new OfflineAudioContext(2, 1, rate).decodeAudioData(bytes.slice(0));
  } catch {
    return null;
  }

  const stereo = buffer.numberOfChannels > 1;
  const kbps = stereo ? TARGET_KBPS : MONO_KBPS;
  if (!worthCompressing(file.size, buffer.duration, kbps)) return null;

  const wanted = encoderRate(stereo ? 2 : 1, kbps);
  if (!wanted) throw new Error('encoder');
  if (wanted !== rate) {
    rate = wanted;
    buffer = await new OfflineAudioContext(2, 1, rate).decodeAudioData(bytes.slice(0));
  }

  const source = channelsOf(buffer);
  const before = loudnessBySecond(source, rate);
  const [left, right] = source;
  const encoder = new Mp3Encoder(stereo ? 2 : 1, rate, kbps);
  const parts: Uint8Array<ArrayBuffer>[] = [];
  for (let at = 0; at < left.length; at += BLOCK) {
    const end = Math.min(left.length, at + BLOCK);
    const chunk = right
      ? encoder.encodeBuffer(toInt16(left, at, end), toInt16(right, at, end))
      : encoder.encodeBuffer(toInt16(left, at, end));
    if (chunk.length) parts.push(bytesOf(chunk));
    // The last few percent are the check that follows.
    onProgress?.(Math.round((end / left.length) * 95));
    await breathe();
  }
  const tail = encoder.flush();
  if (tail.length) parts.push(bytesOf(tail));

  const result = new File(parts, `${name.replace(/\.[^.]+$/, '') || 'audio'}.mp3`, { type: 'audio/mpeg' });
  if (result.size >= file.size * 0.9) return null;

  // Listen to the result before anyone else does: it must be written at the rate it was given,
  // and be as long and as loud as the original, second by second.
  if (!parts.length || mpegSampleRate(parts[0]) !== rate) throw new Error('rate');
  const decoded = await new OfflineAudioContext(2, 1, rate).decodeAudioData(await result.arrayBuffer());
  if (!sameSound(before, loudnessBySecond(channelsOf(decoded), rate))) throw new Error('sound');
  onProgress?.(100);
  return result;
}
