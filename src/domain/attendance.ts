export type Attendance = {
  startsAt: number;
  confirmedIds: readonly string[];
  playedIds: readonly string[];
  cancelled?: boolean;
  countedAt?: number | null;
};
export type Attestation = {
  pod: Attendance;
  increment: 0 | 1;
};

// Local preview only. The aggregate increment must run in the same locked
// server transaction as a successful first transition to counted.
export function attestPlay(pod: Attendance, playerId: string, now: number): Attestation {
  if (!Number.isFinite(now) || !Number.isFinite(pod.startsAt) || now < pod.startsAt || pod.cancelled) {
    throw new Error('Only games that have started can be recorded');
  }
  const roster = new Set(pod.confirmedIds);
  if (roster.size !== 4 || pod.confirmedIds.length !== 4 || !roster.has(playerId) || roster.has('')) {
    throw new Error('Only a member of a confirmed pod can record play');
  }
  if (pod.countedAt != null) return { pod, increment: 0 };
  const played = new Set(pod.playedIds.filter((id) => roster.has(id)));
  played.add(playerId);
  const complete = played.size === 4;
  return {
    pod: { ...pod, playedIds: [...played], countedAt: complete ? now : null },
    increment: complete ? 1 : 0,
  };
}
