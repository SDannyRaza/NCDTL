export const PACKET_BYTES = 200;
export const PREVIEW = {width: 80, height: 60};
export const STORAGE_BYTES = 16 * 1024 ** 2;

export function representativeFrame(width, height, seed = 0) {
  const bytes = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const u = x / width, v = y / height;
      const ridge = Math.sin(17 * u + 7 * v + seed) * .08 + Math.sin(40 * u - 12 * v) * .035;
      const water = Math.abs(u - (.54 + .105 * Math.sin(11 * v + seed))) < .022;
      const snow = v < .24 + ridge;
      bytes[y * width + x] = (water ? 54 : snow ? 210 : 130) + Math.floor(25 * Math.sin(80 * u + ridge + 50 * v) + 18 * Math.cos(15 * v));
    }
  }
  return bytes;
}

export function createReceiver(totalBytes) {
  const bytes = new Uint8Array(totalBytes);
  const accepted = new Uint8Array(totalBytes);
  let offset = 0, unique = 0;
  return {
    bytes,
    get offset() { return offset; },
    get unique() { return unique; },
    receive(at, chunk) {
      if (!Number.isInteger(at) || at < 0 || at + chunk.length > bytes.length) return 0;
      let added = 0;
      for (let i = 0; i < chunk.length; i++) {
        if (accepted[at + i]) continue;
        bytes[at + i] = chunk[i];
        accepted[at + i] = 1;
        added++;
      }
      unique += added;
      while (offset < bytes.length && accepted[offset]) offset++;
      return added;
    }
  };
}

export function transferSecond({source, receiver, bits, rate, priority, enabled, keepRemainder=false}) {
  if (!enabled) return 0;
  let credit = bits + Math.max(0, rate - priority * 8);
  while (receiver.offset < source.length) {
    const at = receiver.offset;
    const n = Math.min(PACKET_BYTES, source.length - at);
    if (credit < n * 8) break;
    receiver.receive(at, source.subarray(at, at + n));
    credit -= n * 8;
  }
  return receiver.offset === source.length && !keepRemainder ? 0 : credit;
}

export async function frameHashes(image, digest = contents => crypto.subtle.digest('SHA-256', contents)) {
  if (!image?.source || image.receiver?.length !== image.source.length) return null;
  const hex = bytes => Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, '0')).join('');
  const [source, received] = (await Promise.all([digest(image.source), digest(image.receiver)])).map(hex);
  return {source, received, valid: source === received};
}
