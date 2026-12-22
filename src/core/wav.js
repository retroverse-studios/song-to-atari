// 16-bit mono WAV.
export function wav(pcm, rate) {
  const n = pcm.length, d = new DataView(new ArrayBuffer(44 + n * 2)), text = (o, t) => { for (let k = 0; k < 4; k++) d.setUint8(o + k, t.charCodeAt(k)); };
  text(0, 'RIFF'); d.setUint32(4, 36 + n * 2, true); text(8, 'WAVE'); text(12, 'fmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); text(36, 'data'); d.setUint32(40, n * 2, true);
  for (let k = 0; k < n; k++) d.setInt16(44 + k * 2, Math.max(-32768, Math.min(32767, Math.round(pcm[k] * 32767))), true);
  return new Uint8Array(d.buffer);
}
