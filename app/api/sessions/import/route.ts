import { createSession, mutateSession, StoreError } from '@/lib/persistence/service';
import { storeError } from '@/lib/persistence/http';
import type { Match } from '@/lib/tic-tac-toe/game';

export async function POST(request: Request) {
  try {
    const match = await request.json() as Match;
    if (!match || typeof match.id !== 'string' || !Array.isArray(match.moves) || match.moves.length > 9) throw new StoreError('Invalid legacy match');
    const id = 'legacy_' + match.id.replace(/[^a-zA-Z0-9_-]/g, '').slice(0,80);
    let session = await createSession(id, 'tic-tac-toe', match.config, undefined, 'legacy', match.date);
    for (let i = 0; i < match.moves.length; i++) {
      const result = await mutateSession(id, 'legacy_move_' + String(i).padStart(3,'0'), i, { kind: 'move', action: match.moves[i] });
      session = result.session;
    }
    return Response.json({ id: session._id });
  } catch (error) { return storeError(error); }
}
