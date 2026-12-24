import { mutateSession, StoreError } from '@/lib/persistence/service';
import { storeError } from '@/lib/persistence/http';

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    if (!body || (body.kind !== 'move' && body.kind !== 'undo')) throw new StoreError('Invalid event');
    const mutation = body.kind === 'move' ? { kind: 'move' as const, action: body.action } : { kind: 'undo' as const, count: body.count };
    const result = await mutateSession(id, body.operationId, body.revision, mutation);
    return Response.json(result);
  } catch (error) { return storeError(error); }
}
