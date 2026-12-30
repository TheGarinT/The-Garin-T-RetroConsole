class Out extends AudioWorkletProcessor {
  constructor() { super(); this.q = []; this.o = 0; this.l = 0; this.port.onmessage = e => {
    if (e.data === 0) { this.q = []; this.o = 0; } else this.q.push(e.data); }; }
  process(_, outs) {
    const [L, R] = outs[0];
    for (let i = 0; i < L.length; i++) {
      if (!this.q.length) { L[i] = R[i] = (this.l *= 0.995); continue; }
      const b = this.q[0]; L[i] = this.l = b[this.o++]; R[i] = b[this.o++];
      if (this.o >= b.length) { this.q.shift(); this.o = 0; }
    }
    return true;
  }
}
registerProcessor('out', Out);
