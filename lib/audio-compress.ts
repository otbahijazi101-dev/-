import { Mp3Encoder } from '@breezystack/lamejs';
import { MONO_KBPS, TARGET_KBPS, worthCompressing } from './audio-math';

const RATE = 44100;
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

// Re-encodes an audio file as a lighter MP3 inside the browser. Resolves to null when the file
// cannot be decoded here or the result would not be clearly smaller, so the caller keeps the original.
export async function compressAudio(file: Blob, name: string, onProgress?: (percent: number) => void): Promise<File | null> {
  let buffer: AudioBuffer;
  try {
    buffer = await new OfflineAudioContext(2, 1, RATE).decodeAudioData(await file.arrayBuffer());
  } catch {
    return null;
  }

  const stereo = buffer.numberOfChannels > 1;
  const kbps = stereo ? TARGET_KBPS : MONO_KBPS;
  if (!worthCompressing(file.size, buffer.duration, kbps)) return null;

  const left = buffer.getChannelData(0);
  const right = stereo ? buffer.getChannelData(1) : null;
  const encoder = new Mp3Encoder(stereo ? 2 : 1, RATE, kbps);
  const parts: BlobPart[] = [];
  for (let at = 0; at < left.length; at += BLOCK) {
    const end = Math.min(left.length, at + BLOCK);
    const chunk = right
      ? encoder.encodeBuffer(toInt16(left, at, end), toInt16(right, at, end))
      : encoder.encodeBuffer(toInt16(left, at, end));
    if (chunk.length) parts.push(bytesOf(chunk));
    onProgress?.(Math.round((end / left.length) * 100));
    await breathe();
  }
  const tail = encoder.flush();
  if (tail.length) parts.push(bytesOf(tail));

  const result = new File(parts, `${name.replace(/\.[^.]+$/, '') || 'audio'}.mp3`, { type: 'audio/mpeg' });
  return result.size < file.size * 0.9 ? result : null;
}
