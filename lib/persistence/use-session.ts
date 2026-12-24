'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { EventResult, GameConfig, GameKind, MoveAction } from './types';

type Context = { game: GameKind; config: GameConfig; board?: number[]; seed?: number };
type Operation = { kind: 'move'; action: MoveAction } | { kind: 'undo'; count: number }
  | { kind: 'settings'; config: GameConfig } | { kind: 'playback'; paused: boolean };
type Pending = { context: Context; operation: Operation; operationId: string; apply: (result: EventResult, retried: boolean) => void };
type SessionRef = { id: string; revision: number; created: boolean };
function id() { return globalThis.crypto?.randomUUID?.() ?? 'id_' + Date.now() + '_' + Math.random().toString(36).slice(2); }
async function post(url: string, body: unknown) {
  const response = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Unable to save to MongoDB.');
  return data;
}
export function usePersistentSession() {
  const session = useRef<SessionRef | null>(null);
  const pending = useRef<Pending | null>(null);
  const inFlight = useRef(false);
  const [busy, setBusy] = useState(false);
  const [saveError, setSaveError] = useState('');
  useEffect(() => {
    const close = () => {
      const current = session.current;
      if (current) void fetch('/api/sessions/' + current.id, { method: 'PATCH', keepalive: true }).catch(() => {});
    };
    const onPageHide = (event: PageTransitionEvent) => { if (!event.persisted) close(); };
    window.addEventListener('pagehide', onPageHide);
    return () => { window.removeEventListener('pagehide', onPageHide); close(); };
  }, []);
  const execute = useCallback(async (retried: boolean) => {
    const work = pending.current;
    if (!work || inFlight.current) return false;
    inFlight.current = true; setBusy(true); setSaveError('');
    if (!session.current) session.current = { id: id(), revision: 0, created: false };
    const current = session.current;
    try {
      if (!current.created) {
        await post('/api/sessions', { id: current.id, ...work.context });
        current.created = true;
      }
      const result = await post('/api/sessions/' + current.id + '/events', {
        ...work.operation, operationId: work.operationId, revision: current.revision,
      }) as EventResult;
      current.revision = result.session.revision;
      pending.current = null;
      work.apply(result, retried);
      return true;
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save to MongoDB.');
      return false;
    } finally { inFlight.current = false; setBusy(false); }
  }, []);
  const save = useCallback((context: Context, operation: Operation, apply: Pending['apply']) => {
    if (pending.current || inFlight.current) return Promise.resolve(false);
    pending.current = { context, operation, operationId: id(), apply };
    return execute(false);
  }, [execute]);
  const retry = useCallback(() => execute(true), [execute]);
  const reset = useCallback(() => {
    if (inFlight.current) return false;
    const previous = session.current;
    if (previous) {
      // A lost response can leave a created session behind. Closing it is safe even if creation failed.
      void fetch('/api/sessions/' + previous.id, { method: 'PATCH', keepalive: true }).catch(() => {});
    }
    session.current = null; pending.current = null; setSaveError('');
    return true;
  }, []);
  return { save, retry, reset, busy, saveError };
}
