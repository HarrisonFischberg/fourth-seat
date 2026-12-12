import test from 'node:test';
import assert from 'node:assert/strict';
import { createAreaFeed } from '../src/live/areaFeed.ts';
const area = 'aaaa0000-0000-4000-8000-000000000001';
const flush = () => new Promise((resolve) => setImmediate(resolve));
function setup() {
  const channels = [];
  const removed = [];
  const sdk = {
    channel(topic, options) {
      const record = {
        topic,
        options,
        on(type, filter, callback) {
          Object.assign(record, { type, filter, callback });
          return record;
        },
        subscribe(status) {
          record.status = status;
          return record;
        },
      };
      channels.push(record);
      return record;
    },
    async removeChannel(channel) {
      removed.push(channel);
    },
  };
  return { channels, removed, sdk, watch: createAreaFeed(sdk) };
}
test('private area notifications coalesce bursts and never forward message data', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const { channels, watch, removed } = setup();
  const calls = [];
  const stop = watch(area.toUpperCase(), (...args) => calls.push(args));
  await flush();
  const ch = channels[0];
  assert.equal(ch.topic, 'fs:area:' + area);
  assert.deepEqual(ch.options, { config: { private: true } });
  assert.equal(ch.type, 'broadcast');
  assert.deepEqual(ch.filter, { event: 'refresh' });
  ch.status('SUBSCRIBED');
  for (let i = 0; i < 50; i++) ch.callback({ ignored: i });
  t.mock.timers.tick(350);
  assert.deepEqual(calls, [[]]);
  ch.callback({});
  stop();
  stop();
  ch.callback({});
  t.mock.timers.tick(500);
  await flush();
  assert.deepEqual(calls, [[]]);
  assert.equal(removed.length, 1);
});
test('rapid resume waits for the previously active channel to close', async () => {
  const { channels, watch, sdk } = setup();
  const release = Promise.withResolvers();
  sdk.removeChannel = () => release.promise;
  const stop = watch(area, () => {});
  await flush();
  stop();
  const again = watch(area, () => {});
  await flush();
  assert.equal(channels.length, 1);
  release.resolve();
  await flush();
  assert.equal(channels.length, 2);
  again();
});
test('a canceled join and malformed topic never open a channel', async () => {
  const { channels, watch } = setup();
  assert.throws(() => watch('player', () => {}));
  watch(area, () => {})();
  await flush();
  assert.equal(channels.length, 0);
});
