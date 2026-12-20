// Reads the title, artist and cover picture from the ID3v2 tag at the start of an MP3 file.
export type Id3 = { title: string | null; artist: string | null; picture: { mime: string; data: Uint8Array } | null };

const MAX_TAG_BYTES = 4 * 1024 * 1024;

function syncsafe(bytes: Uint8Array, at: number) {
  return ((bytes[at] & 0x7f) << 21) | ((bytes[at + 1] & 0x7f) << 14) | ((bytes[at + 2] & 0x7f) << 7) | (bytes[at + 3] & 0x7f);
}

function plain(bytes: Uint8Array, at: number) {
  return ((bytes[at] << 24) | (bytes[at + 1] << 16) | (bytes[at + 2] << 8) | bytes[at + 3]) >>> 0;
}

function ascii(bytes: Uint8Array) {
  let value = '';
  for (let i = 0; i < bytes.length; i++) value += String.fromCharCode(bytes[i]);
  return value;
}

// Size in bytes of the whole tag, header included, or 0 when the file does not start with one.
export function id3Size(head: Uint8Array) {
  if (head.length < 10 || head[0] !== 0x49 || head[1] !== 0x44 || head[2] !== 0x33) return 0;
  return 10 + syncsafe(head, 6);
}

function decode(bytes: Uint8Array, encoding: number) {
  try {
    if (encoding === 1 || encoding === 2) {
      if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder('utf-16be').decode(bytes.subarray(2));
      if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes.subarray(2));
      return new TextDecoder(encoding === 2 ? 'utf-16be' : 'utf-16le').decode(bytes);
    }
    if (encoding === 3) return new TextDecoder('utf-8').decode(bytes);
    try {
      return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
    } catch {
      // Not UTF-8: Arabic tags written by older tools are usually Windows-1256.
      return new TextDecoder(bytes.some((byte) => byte >= 0xc0) ? 'windows-1256' : 'windows-1252').decode(bytes);
    }
  } catch {
    return '';
  }
}

// Download sites often put their own address or name in the tag; that is not a title or an artist.
function looksLikeWebsite(value: string) {
  return /https?:|www\.|\.(com|net|org|info|me|co|tv)\b|شبكة|موقع|منتدى|منتديات/i.test(value);
}

function text(body: Uint8Array) {
  if (body.length < 2) return null;
  const value = decode(body.subarray(1), body[0]).split('\u0000')[0].trim();
  return value && !looksLikeWebsite(value) ? value.slice(0, 120) : null;
}

function picture(body: Uint8Array, old: boolean) {
  if (body.length < 6) return null;
  const encoding = body[0];
  let mime: string;
  let at: number;
  if (old) {
    mime = ascii(body.subarray(1, 4)).toUpperCase() === 'PNG' ? 'image/png' : 'image/jpeg';
    at = 4;
  } else {
    const stop = body.indexOf(0, 1);
    if (stop === -1) return null;
    mime = ascii(body.subarray(1, stop)).toLowerCase();
    at = stop + 1;
  }
  at += 1;
  const wide = encoding === 1 || encoding === 2;
  let found = false;
  while (at < body.length) {
    if (body[at] === 0 && (!wide || body[at + 1] === 0)) { at += wide ? 2 : 1; found = true; break; }
    at += wide ? 2 : 1;
  }
  if (!found || at >= body.length) return null;
  if (mime === 'image/jpg' || mime === 'jpg' || mime === 'jpeg') mime = 'image/jpeg';
  if (mime === 'png') mime = 'image/png';
  if (mime !== 'image/jpeg' && mime !== 'image/png' && mime !== 'image/webp') return null;
  return { mime, data: body.slice(at) };
}

export function parseId3(tag: Uint8Array): Id3 {
  const result: Id3 = { title: null, artist: null, picture: null };
  const size = id3Size(tag);
  const version = tag[3];
  if (!size || version < 2 || version > 4) return result;
  const end = Math.min(tag.length, size);
  let at = 10;
  if (version > 2 && (tag[5] & 0x40)) at += version === 4 ? syncsafe(tag, 10) : plain(tag, 10) + 4;
  const idLength = version === 2 ? 3 : 4;
  const headLength = version === 2 ? 6 : 10;

  while (at + headLength <= end) {
    const id = ascii(tag.subarray(at, at + idLength));
    if (!/^[A-Z0-9]+$/.test(id)) break;
    const frameSize = version === 2
      ? (tag[at + 3] << 16) | (tag[at + 4] << 8) | tag[at + 5]
      : version === 4 ? syncsafe(tag, at + 4) : plain(tag, at + 4);
    const start = at + headLength;
    if (frameSize <= 0 || start + frameSize > end) break;
    const body = tag.subarray(start, start + frameSize);
    if (id === 'TIT2' || id === 'TT2') result.title = text(body);
    else if (id === 'TPE1' || id === 'TP1') result.artist = text(body);
    else if ((id === 'APIC' || id === 'PIC') && !result.picture) result.picture = picture(body, version === 2);
    at = start + frameSize;
  }
  return result;
}

// Reads only the tag at the start of the file, never the audio itself.
export async function readId3(file: Blob): Promise<Id3> {
  const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
  const size = id3Size(head);
  if (!size || size > MAX_TAG_BYTES) return { title: null, artist: null, picture: null };
  return parseId3(new Uint8Array(await file.slice(0, size).arrayBuffer()));
}
