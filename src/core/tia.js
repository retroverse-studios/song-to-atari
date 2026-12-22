// The TIA's two sound channels: a port of 6502.ts's PCMChannel and PCMAudio mixing table
// (MIT, Christian Speckner). Each channel has AUDC (tone), AUDF (pitch divider) and AUDV
// (volume), driving a 4-bit pulse counter and a 5-bit noise counter.
export class Channel {
  constructor() { this.audc = 0; this.audf = 0; this.audv = 0; this.clk = false; this.noiseFeedback = false; this.noiseBit4 = false; this.hold = false; this.div = 0; this.noise = 0; this.pulse = 0; }
  phase0() {
    if (this.clk) {
      this.noiseBit4 = !!(this.noise & 1);
      switch (this.audc & 3) {
        case 0: case 1: this.hold = false; break;
        case 2: this.hold = (this.noise & 0x1e) !== 2; break;
        case 3: this.hold = !this.noiseBit4; break;
      }
      this.noiseFeedback = (this.audc & 3) === 0
        ? !!((this.pulse ^ this.noise) & 1) || !(this.noise !== 0 || this.pulse !== 0x0a) || !(this.audc & 0x0c)
        : !!(((this.noise & 4) ? 1 : 0) ^ (this.noise & 1)) || this.noise === 0;
    }
    this.clk = this.div === this.audf;
    if (this.div === this.audf || this.div === 0x1f) this.div = 0; else this.div++;
  }
  phase1() {
    let pulseFeedback = false;
    if (this.clk) {
      switch (this.audc >>> 2) {
        case 0: pulseFeedback = !!(((this.pulse & 2) ? 1 : 0) ^ (this.pulse & 1)) && this.pulse !== 0x0a && !!(this.audc & 3); break;
        case 1: pulseFeedback = !(this.pulse & 8); break;
        case 2: pulseFeedback = !this.noiseBit4; break;
        case 3: pulseFeedback = !(!!(this.pulse & 2) || !(this.pulse & 0x0e)); break;
      }
      this.noise >>>= 1;
      if (this.noiseFeedback) this.noise |= 0x10;
      if (!this.hold) { this.pulse = ~(this.pulse >>> 1) & 7; if (pulseFeedback) this.pulse |= 8; }
    }
    return (this.pulse & 1) * this.audv;
  }
}

// Both channels' outputs summed (0-30) to a level, as the console's output stage mixes them.
export const MIX = new Float32Array(31);
for (let v = 0; v <= 30; v++) MIX[v] = (v / 30) * (30 + 30) / (30 + v);
