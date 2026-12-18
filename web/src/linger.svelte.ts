// Keeps a sheet's last state on screen after the store clears it, so the sheet
// can leave along the path it came in by. `shown` is what to draw, `open`
// whether the store still holds it, and `gone()` lets the sheet go once it has left.
export class Linger<T> {
  #last = $state.raw<T | null>(null);
  #read: () => T | null;
  constructor(read: () => T | null) {
    this.#read = read;
    $effect.pre(() => { const v = this.#read(); if (v) this.#last = v; });
  }
  get shown(): T | null { return this.#read() || this.#last; }
  get open(): boolean { return !!this.#read(); }
  gone = () => { this.#last = null; };
}
