// Deterministic stand-in for node:crypto createHash (only used for idempotency keys).
export function createHash(_alg: string) {
  let s = "";
  const h = {
    update(v: string) {
      s += v;
      return h;
    },
    digest(_enc: string) {
      let out = "";
      for (let seed = 0; out.length < 64; seed++) {
        let x = 0x811c9dc5 ^ seed;
        for (let i = 0; i < s.length; i++) x = Math.imul(x ^ s.charCodeAt(i), 0x01000193);
        out += (x >>> 0).toString(16).padStart(8, "0");
      }
      return out;
    },
  };
  return h;
}
