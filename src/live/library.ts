import {
  emptySnapshot,
  prune,
  queueEdit,
  discard,
  syncEdits,
  withPlans,
  type Snapshot,
} from '../domain/offline';
import { readVault, writeVault, clearVault } from './vault';
import { accountScope, requestId, LiveError } from './client';
import * as api from './catalog';

// One queue for disk mutations, including removal. Remote reads run outside
// the queue. Recheck the generation before accepting any delayed result.
export class Library {
  private generation = 0;
  private state: Snapshot | null = null;
  private tail = Promise.resolve();
  private planRead = 0;
  constructor(private publish: (next: Snapshot | null) => void) {}
  private serialize<T>(work: () => Promise<T>) {
    const result = this.tail.then(work);
    this.tail = result.then(
      () => {},
      () => {},
    );
    return result;
  }
  private check(epoch: number) {
    if (epoch !== this.generation) throw new LiveError('signed_out', 'Sign in again to continue.');
  }
  private async store(epoch: number, next: Snapshot) {
    this.check(epoch);
    if (next !== this.state) {
      await writeVault(next.owner, next);
      this.check(epoch);
      this.state = next;
      this.publish(next);
    }
    return next;
  }
  open(id: string, offline = false) {
    const epoch = ++this.generation;
    this.state = null;
    this.publish(null);
    const owner = accountScope(id);
    return this.serialize(async () => {
      this.check(epoch);
      const snapshot = await readVault<Snapshot>(owner);
      this.check(epoch);
      if (!snapshot && offline)
        throw new LiveError('empty', 'No saved library on this device. Connect to load it.');
      const next = prune(snapshot ?? emptySnapshot(owner), owner, Date.now());
      if (next !== snapshot && snapshot) return this.store(epoch, next);
      this.state = next;
      this.publish(next);
      return next;
    });
  }
  close() {
    ++this.generation;
    this.state = null;
    this.publish(null);
  }
  clear() {
    this.close();
    return this.serialize(clearVault);
  }
  private change(update: (value: Snapshot) => Snapshot, epoch = this.generation) {
    return this.serialize(async () => {
      this.check(epoch);
      if (!this.state) throw new LiveError('empty', 'Reopen your saved library.');
      return this.store(epoch, update(this.state));
    });
  }
  expire() {
    return this.change((value) => prune(value, value.owner, Date.now()));
  }
  discard(id: string) {
    return this.change((value) => discard(value, id));
  }
  edit(deck: api.Deck, name: string, bracket: api.Deck['bracket']) {
    return this.change((value) => queueEdit(value, deck, name, bracket, requestId()));
  }
  async refreshPlans() {
    const epoch = this.generation,
      read = ++this.planRead;
    const now = Date.now();
    const plans = await api.allPlans(now, now + 60 * 86400000);
    await this.change(
      (value) => (read === this.planRead ? withPlans(value, plans, Date.now()) : value),
      epoch,
    );
    return read === this.planRead ? plans : null;
  }
  async sync() {
    const epoch = this.generation;
    const remote = await api.allDecks();
    this.check(epoch);
    return this.serialize(async () => {
      this.check(epoch);
      if (!this.state) throw new LiveError('empty', 'Reopen your saved library.');
      const snapshot = this.state;
      const next = await syncEdits(
        snapshot,
        snapshot.owner,
        remote,
        async (edit) => {
          this.check(epoch);
          return api.putDeck(edit);
        },
        Date.now(),
      );
      return this.store(epoch, next);
    });
  }
}
