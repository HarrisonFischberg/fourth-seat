import type { SupabaseClient } from '@supabase/supabase-js';

// The SDK reuses channels with an identical topic. Serialize removal and
// subscription so a foreground transition cannot rebind a retiring channel.
export function createAreaFeed(sdk: Pick<SupabaseClient, 'channel' | 'removeChannel'>) {
  let queue = Promise.resolve();
  function schedule(task: () => Promise<void>) {
    queue = queue.then(task).catch(() => {
      /* Polling remains available without Realtime. */
    });
  }
  return function watch(area: string, refresh: () => void) {
    if (!/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(area))
      throw new Error('Invalid public area');
    let stopped = false;
    let channel: ReturnType<typeof sdk.channel> | undefined;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function signal() {
      if (stopped || timer !== undefined) return;
      // Coalesce seat, pod and venue changes. Ignore all message content.
      timer = setTimeout(() => {
        timer = undefined;
        if (!stopped) refresh();
      }, 350);
    }
    schedule(async () => {
      if (stopped) return;
      channel = sdk.channel('fs:area:' + area.toLowerCase(), { config: { private: true } });
      channel.on('broadcast', { event: 'refresh' }, signal).subscribe((status) => {
        if (status === 'SUBSCRIBED') signal();
      });
    });
    return () => {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      schedule(async () => {
        if (channel) await sdk.removeChannel(channel);
      });
    };
  };
}
