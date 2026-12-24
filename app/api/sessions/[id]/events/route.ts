import { mutateSession, StoreError } from '@/lib/persistence/service';
import { storeError } from '@/lib/persistence/http';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (!body || !['move','undo','settings','playback'].includes(body.kind)) throw new StoreError('Invalid event');
    const mutation = body.kind === 'move' ? { kind: 'move' as const, action: body.action }
      : body.kind === 'undo' ? { kind: 'undo' as const, count: body.count }
      : body.kind === 'settings' ? { kind: 'settings' as const, config: body.config }
      : { kind: 'playback' as const, paused: body.paused };
    const result = await mutateSession(id, body.operationId, body.revision, mutation);
    return Response.json(result);
  } catch (error) { return storeError(error); }
}
