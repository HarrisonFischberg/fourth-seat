import React, { useEffect, useRef, useState } from 'react';
import { AppState, Modal, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Check, Share2, X } from 'lucide-react-native';
import { Action, Chip, Mark, Tool, c, s } from './kit';
import { Divider } from './Enchantment';
import { canShareName, formatPlan, samePlan, type SharePlan } from '../domain/sharePlan';

type Props = { load: () => Promise<SharePlan>; demo?: boolean; disabled?: boolean };

export default function PlanShare({ load, demo = false, disabled = false }: Props) {
  const [plan, show] = useState<SharePlan>();
  const [selected, choose] = useState<number[]>([]);
  const [busy, wait] = useState(false);
  const [error, warn] = useState('');
  const epoch = useRef(0);
  const pending = useRef(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  function reset(message = '') {
    ++epoch.current;
    pending.current = false;
    clearTimeout(timer.current);
    wait(false);
    show(undefined);
    choose([]);
    warn(message);
  }
  useEffect(() => {
    const listener = AppState.addEventListener('change', (state) => {
      if (state !== 'active') reset();
    });
    return () => {
      ++epoch.current;
      clearTimeout(timer.current);
      listener.remove();
    };
  }, []);
  useEffect(() => {
    if (disabled) reset();
  }, [disabled]);

  const message = plan ? formatPlan(plan, selected, demo) : '';
  async function review() {
    if (pending.current || disabled || AppState.currentState !== 'active') return;
    const ticket = ++epoch.current;
    pending.current = true;
    wait(true);
    warn('');
    clearTimeout(timer.current);
    const start = performance.now();
    timer.current = setTimeout(() => {
      if (ticket === epoch.current) reset('Checking the plan took too long. Try again.');
    }, 10000);
    try {
      const fresh = await load();
      if (ticket !== epoch.current || AppState.currentState !== 'active') return;
      clearTimeout(timer.current);
      const elapsed = performance.now() - start;
      const remaining = Date.parse(fresh.end) - Date.parse(fresh.serverTime) - elapsed;
      if (!Number.isFinite(remaining) || remaining <= 0 || elapsed >= 10000) throw new Error();
      // Validate before retaining a preview. Never share a changed projection,
      // even if a previous seat number now has the same display name.
      const verified = formatPlan(fresh, selected, demo);
      if (!plan) {
        show(fresh);
        timer.current = setTimeout(
          () => {
            if (ticket === epoch.current) reset('Preview expired. Reopen it to check the latest plan.');
          },
          Math.min(60000, remaining),
        );
      } else if (!samePlan(plan, fresh) || verified !== message) {
        reset('The plan changed. Review the latest details before sharing.');
      } else {
        await Share.share({ message });
        if (ticket === epoch.current) reset();
      }
    } catch {
      if (ticket === epoch.current)
        reset('Could not verify or open this plan. Check your seat and connection.');
    } finally {
      if (ticket === epoch.current) {
        pending.current = false;
        wait(false);
      }
    }
  }
  return (
    <>
      <Action
        kind="soft"
        id="preview-plan"
        icon={Share2}
        title={busy ? 'Checking plan…' : 'Share my plans'}
        onPress={() => void review()}
        disabled={busy || disabled}
      />
      {!!error && (
        <Text style={[s.body, { color: c.gold }]} accessibilityRole="alert">
          {error}
        </Text>
      )}
      {plan && (
        <Modal visible animationType="none" onRequestClose={() => reset()}>
          <SafeAreaView style={{ flex: 1, backgroundColor: c.bg }}>
            <ScrollView contentContainerStyle={s.section}>
              <View style={s.split}>
                <View style={s.row}>
                  <Mark />
                  <Text style={s.tag}>{demo ? 'DEMO PLAN' : 'FOURTH SEAT'}</Text>
                </View>
                <Tool label="Close preview" icon={X} onPress={() => reset()} />
              </View>
              <Text style={s.title} accessibilityRole="header">
                Review your plan
              </Text>
              <View style={s.box}>
                <Text style={s.tag}>MESSAGE PREVIEW</Text>
                <Text testID="plan-message" style={s.body} accessibilityLiveRegion="polite">
                  {message}
                </Text>
              </View>
              <Divider />
              <Text style={s.h}>Include names</Text>
              <Text style={s.muted}>
                Optional. Only include players who agreed to share their names.
              </Text>
              <View style={s.wrap}>
                {plan.players
                  .filter((p) => canShareName(p.name))
                  .map(({ position, name }) => {
                    const active = selected.includes(position);
                    return (
                      <Chip
                        key={position}
                        title={name}
                        active={active}
                        icon={active ? Check : undefined}
                        onPress={() => {
                          if (pending.current) return;
                          choose((old) =>
                            old.includes(position)
                              ? old.filter((n) => n !== position)
                              : [...old, position],
                          );
                        }}
                      />
                    );
                  })}
              </View>
              {plan.players.some((p) => !canShareName(p.name)) && (
                <Text style={s.muted}>Some names are unavailable for sharing.</Text>
              )}
              <Text style={s.muted}>
                You choose the destination next. Copies sent outside Fourth Seat cannot be recalled.
              </Text>
              <Action
                id="open-plan-sheet"
                title={busy ? 'Rechecking…' : 'Open share sheet'}
                disabled={busy}
                icon={Share2}
                onPress={() => void review()}
              />
              <Action id="cancel-plan" title="Cancel" kind="bare" onPress={() => reset()} />
            </ScrollView>
          </SafeAreaView>
        </Modal>
      )}
    </>
  );
}
