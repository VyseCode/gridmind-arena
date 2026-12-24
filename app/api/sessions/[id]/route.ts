import { collections } from '@/lib/persistence/mongo';
import { StoreError } from '@/lib/persistence/service';
import { storeError } from '@/lib/persistence/http';

type Context = { params: Promise<{ id: string }> };
export async function GET(request: Request, context: Context) {
  try {
    const { id } = await context.params;
    if (!/^[a-zA-Z0-9_-]{8,100}$/.test(id)) throw new StoreError('Invalid session ID');
    const { sessions, events } = await collections();
    const session = await sessions.findOne({ _id: id });
    if (!session) throw new StoreError('Session not found', 404);
    const url = new URL(request.url);
    const sequence = url.searchParams.get('sequence');
    if (sequence !== null) {
      const event = await events.findOne({ sessionId: id, sequence: Number(sequence) });
      if (!event) throw new StoreError('Move not found', 404);
      const side = url.searchParams.get('side');
      if (side && event.action?.pongDecisions) {
        const decision = event.action.pongDecisions.find(d => d.side === side);
        if (decision) event.action.trace = decision.trace;
      }
      return Response.json({ event, undone: event.kind === 'move' && !session.activeSequences.includes(event.sequence) });
    }
    const after = Math.max(0, Number(url.searchParams.get('after')) || 0);
    const entries = await events.find({ sessionId: id, sequence: { $gt: after } })
      .sort({ sequence: 1 }).limit(100).project({ 'action.trace': 0, 'action.pongDecisions.trace': 0 }).toArray();
    return Response.json({ session, events: entries.map(e => ({ ...e, undone: e.kind === 'move' && !session.activeSequences.includes(e.sequence) })),
      next: entries.length === 100 ? entries[entries.length - 1].sequence : null });
  } catch (error) { return storeError(error); }
}
export async function PATCH(_request: Request, context: Context) {
  try {
    const { id } = await context.params;
    const { sessions } = await collections();
    const now = new Date().toISOString();
    await sessions.updateOne({ _id: id, status: 'active' }, { $set: { status: 'abandoned', endedAt: now, updatedAt: now } });
    return Response.json({ ok: true });
  } catch (error) { return storeError(error); }
}
