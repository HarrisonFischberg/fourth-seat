import 'react-native-url-polyfill/auto';
import { AppState } from 'react-native';
import { createClient, isAuthSessionMissingError, type SupabaseClient } from '@supabase/supabase-js';
import { readLocal, writeLocal, clearLocal } from '../data/local';
import { createAreaFeed } from './areaFeed';
import { requestId } from './requestId';

export { requestId };

const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
// Only use a project origin and a public client key. Plain HTTP is restricted to
// development loopback, including the Android emulator's host address.
const hosted = /^https:\/\/[a-z0-9-]{1,48}\.supabase\.co\/?$/i.test(url);
const local =
  typeof __DEV__ !== 'undefined' &&
  __DEV__ &&
  /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2):[0-9]{1,5}\/?$/.test(url);
export const liveConfigured = (hosted || local) && /^sb_publishable_[A-Za-z0-9_-]{16,}$/.test(key);
const storageKey =
  'fs.auth.' +
  url
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '')
    .replace(':', '-');

export class LiveError extends Error {
  constructor(
    public readonly code: string,
    message: string,
  ) {
    super(message);
    this.name = 'LiveError';
  }
}

const unavailable = () => new LiveError('unavailable', 'This item is no longer available.');
const network = () => new LiveError('network', 'Could not reach the service. Check your connection.');
const signedOut = () => new LiveError('signed_out', 'Sign in again to continue.');
const messages: Record<string, string> = {
  ineligible: 'An active adult profile is required.',
  stale_version: 'This changed on another device. Refresh before trying again.',
  request_conflict: 'This request has already been used. Refresh to see the latest changes.',
  invalid_profile: 'Check your profile details.',
  invalid_deck: 'Enter a deck name and a bracket from 1 to 5.',
  invalid_window: 'Choose an available time.',
  invalid_intent: 'Check your deck and game preferences.',
  hold_expired: 'Your seat hold expired. Check for an open seat.',
  full: 'The table is full.',
  teacher_required: 'The last seat needs a teacher.',
  incompatible: 'Your current preferences do not match this table.',
  already_seated: 'You already have a seat here.',
  must_confirm_departure: 'Confirm leaving your shared games before blocking.',
  rate_limited: 'Please wait before trying again.',
  invalid_message: 'Enter a message of up to 1,000 characters.',
  invalid_reason: 'Enter a reason of up to 500 characters.',
};

function serviceError(code: string, status: number) {
  if (status === 401) return signedOut();
  if (status === 429) code = 'rate_limited';
  if (Object.prototype.hasOwnProperty.call(messages, code)) return new LiveError(code, messages[code]!);
  if (!status || status >= 500) return network();
  return unavailable();
}

// Instantiate only on explicit use. Importing the demo never restores a live
// session. The adapter's keys are project-specific, including SDK suffixes.
function connect() {
  let retired = false;
  const sdk = createClient(url, key, {
    auth: {
      storageKey,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
      storage: {
        getItem: (k) => (retired ? null : readLocal<string>(k)),
        setItem: (k, v) => (retired ? undefined : writeLocal(k, v)),
        removeItem: (k) => (retired ? undefined : clearLocal(k)),
      },
    },
  });
  function refresh(active: boolean) {
    if (retired) return;
    const task = active ? sdk.auth.startAutoRefresh() : sdk.auth.stopAutoRefresh();
    // User actions always recheck the session with the server.
    void task.catch(() => undefined);
  }
  const subscription = AppState.addEventListener('change', (state) => refresh(state === 'active'));
  if (AppState.currentState !== 'active') refresh(false);
  return {
    sdk,
    watch: createAreaFeed(sdk),
    async dispose() {
      retired = true;
      subscription.remove();
      try {
        await sdk.auth.dispose();
      } finally {
        await clearLocal(storageKey);
      }
    },
  };
}

let instance: ReturnType<typeof connect> | undefined;
let signingOut: Promise<void> | undefined;
function client() {
  if (!liveConfigured)
    throw new LiveError('not_configured', 'Live play is not configured on this device.');
  if (signingOut) throw signedOut();
  return (instance ??= connect()).sdk;
}

// Reject late results from a retired client. Never expose raw provider errors,
// which can contain request metadata or a portion of a submitted record.
async function useClient<T>(operation: (sdk: SupabaseClient) => Promise<T>): Promise<T> {
  const sdk = client();
  try {
    const result = await operation(sdk);
    if (signingOut || instance?.sdk !== sdk) throw signedOut();
    return result;
  } catch (error) {
    if (error instanceof LiveError) throw error;
    throw network();
  }
}

// Configure the approved mail template to contain {{ .Token }} before enabling OTP.
export async function startEmail(email: string): Promise<void> {
  return useClient(async (sdk) => {
    const { error } = await sdk.auth.signInWithOtp({ email: email.trim() });
    if (error)
      throw error.status === 429
        ? serviceError('', 429)
        : new LiveError(
            'email_failed',
            'Could not send a sign-in code. Check the address and try again.',
          );
  });
}

export async function verifyEmail(email: string, code: string): Promise<string> {
  return useClient(async (sdk) => {
    const { data, error } = await sdk.auth.verifyOtp({
      type: 'email',
      email: email.trim(),
      token: code.trim(),
    });
    if (error || !data.session || !data.user?.email_confirmed_at || data.user.is_anonymous) {
      if (data.session) await sdk.auth.signOut({ scope: 'local' });
      throw error?.status === 429
        ? serviceError('', 429)
        : new LiveError('verification_failed', 'This code was not accepted. Request a new code.');
    }
    // A verified identity still needs fs_me or fs_put_me before adult-only access.
    return data.user.id;
  });
}

export async function currentUser(): Promise<string | null> {
  return useClient(async (sdk) => {
    const { data, error } = await sdk.auth.getUser();
    if (isAuthSessionMissingError(error)) return null;
    if (error) throw serviceError('', error.status ?? 0);
    return data.user?.email_confirmed_at && !data.user.is_anonymous ? data.user.id : null;
  });
}

export async function rpc<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!/^fs_[a-z_]+$/.test(name)) throw unavailable();
  return useClient(async (sdk) => {
    // Postgres derives the actor and enforces eligibility on each operation.
    const { data, error, status } = await sdk.rpc(name, args);
    if (error) throw serviceError(error.message, status);
    return data as T;
  });
}

async function endSession(active: ReturnType<typeof connect>) {
  const { sdk } = active;
  let remoteFailure = false;
  try {
    try {
      const { data, error } = await sdk.auth.getSession();
      if (error) remoteFailure = true;
      if (data.session) {
        const stopped = await sdk.rpc('fs_set_presence', { area: null, request: requestId() });
        if (stopped.error && stopped.error.message !== 'ineligible') remoteFailure = true;
      }
    } catch {
      remoteFailure = true;
    }
    try {
      const { error } = await sdk.auth.signOut({ scope: 'local' });
      if (error) remoteFailure = true;
    } catch {
      remoteFailure = true;
    }
  } finally {
    instance = undefined;
    try {
      await active.dispose();
    } catch {
      throw new LiveError(
        'local_cleanup_failed',
        'Could not clear this device. Unlock it and retry sign-out.',
      );
    }
  }
  if (remoteFailure)
    throw new LiveError(
      'sign_out_incomplete',
      'Signed out on this device. Server sign-out could not be confirmed. Map visibility may remain until it expires.',
    );
}

export async function signOut(): Promise<void> {
  if (signingOut) return signingOut;
  client();
  signingOut = endSession(instance!).finally(() => {
    signingOut = undefined;
  });
  return signingOut;
}

// Only identifies a locally stored, unexpired session for offline viewing.
// Never use this identity to authorize a server operation.
export function offlineOwner() {
  return useClient(async (sdk) => {
    const {
      data: { session },
    } = await sdk.auth.getSession();
    if (
      !session?.expires_at ||
      session.expires_at * 1000 <= Date.now() ||
      !session.user.email_confirmed_at ||
      session.user.is_anonymous
    )
      return null;
    return session.user.id;
  });
}

export function accountScope(id: string) {
  return storageKey + '.' + id;
}

// Caller must be foregrounded and signed in. The topic is a public area,
// independent of whether the player has opted into temporary visibility.
export function watchArea(area: string, refresh: () => void) {
  const active = instance;
  if (!active || signingOut) return () => {};
  return active.watch(area, () => {
    if (instance === active && !signingOut) refresh();
  });
}
