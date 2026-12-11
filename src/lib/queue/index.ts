/**
 * One slot (spec M72, M77, §6 Queues): jobs run one at a time, in the order they came; the others
 * wait their turn. In memory, server side: a slot lives as long as the server process.
 */

export type Slot = {
  /**
   * Runs `job` once every job queued before it has finished (well or not), and answers its result.
   * `onWait` is called at once when the job has to wait its turn. A failed job frees the slot.
   */
  run<T>(job: () => T | Promise<T>, options?: { onWait?: () => void }): Promise<T>;
  /** True while a job runs or waits. */
  readonly busy: boolean;
};

export function createSlot(): Slot {
  let tail: Promise<unknown> = Promise.resolve();
  let pending = 0;
  return {
    get busy() {
      return pending > 0;
    },
    run(job, options = {}) {
      if (pending > 0) options.onWait?.();
      pending += 1;
      const result = tail.then(job);
      const free = () => {
        pending -= 1;
      };
      tail = result.then(free, free);
      return result;
    },
  };
}

const SLOTS = Symbol.for("photo-collage.slots");
type Registry = Map<string, Slot>;

/**
 * The process-wide slot for `key` ("export", "import"): kept on `globalThis`, so every copy of this
 * module (route bundles, dev reloads) shares it.
 */
export function sharedSlot(key: string): Slot {
  const global = globalThis as typeof globalThis & { [SLOTS]?: Registry };
  const slots = (global[SLOTS] ??= new Map());
  let slot = slots.get(key);
  if (!slot) {
    slot = createSlot();
    slots.set(key, slot);
  }
  return slot;
}
