'use client';

import { useSyncExternalStore } from 'react';

/**
 * One tiny shared store so the "Insight" card in the dashboard section can hand its decision to the Biome Pilot feed
 * above it. `approved` = just approved (sending), `sent` = delivered. Simulated: nothing leaves the browser.
 */
export type InsightStatus = 'idle' | 'approved' | 'sent' | 'ignored';

let status: InsightStatus = 'idle';
let timer: number | undefined;
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };

export function useInsightStatus(): InsightStatus {
  return useSyncExternalStore(subscribe, () => status, () => 'idle');
}

const reduced = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function approveInsight() {
  if (status === 'approved' || status === 'sent') return;
  window.clearTimeout(timer);
  if (reduced()) { status = 'sent'; emit(); return; }
  status = 'approved';
  emit();
  timer = window.setTimeout(() => { status = 'sent'; emit(); }, 1500);
}

export function ignoreInsight() {
  window.clearTimeout(timer);
  status = 'ignored';
  emit();
}

export function resetInsight() {
  window.clearTimeout(timer);
  status = 'idle';
  emit();
}
