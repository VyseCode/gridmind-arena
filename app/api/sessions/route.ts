import type { GameKind } from '@/lib/persistence/types';
import { collections } from '@/lib/persistence/mongo';
import { createSession, StoreError } from '@/lib/persistence/service';
import { storeError } from '@/lib/persistence/http';

export async function POST(request: Request) {
  try {
    const body = await request.json();
    if (!body || typeof body !== 'object') throw new StoreError('Invalid session');
    const session = await createSession(body.id, body.game, body.config, body.board, 'live', undefined, body.seed);
    return Response.json({ session });
  } catch (error) { return storeError(error); }
}
export async function GET(request: Request) {
  try {
    const url = new URL(request.url);
    const game = url.searchParams.get('game');
    if (game && game !== '2048' && game !== 'tic-tac-toe' && game !== 'tetris' && game !== 'pong' && game !== 'chess' && game !== 'minesweeper') throw new StoreError('Invalid game');
    const page = Math.max(0, Math.min(100000, Number.parseInt(url.searchParams.get('page') || '0') || 0));
    const filter = game ? { game: game as GameKind } : {};
    const { sessions, metrics } = await collections();
    const [items, total, aggregates] = await Promise.all([
      sessions.find(filter).sort({ createdAt: -1 }).skip(page * 30).limit(30).project({ activeSequences: 0, initialState: 0, state: 0 }).toArray(),
      sessions.countDocuments(filter),
      sessions.aggregate([
        { $match: filter },
        { $group: { _id: '$game', sessions: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status','completed'] }, 1, 0] } },
          moves: { $sum: '$stats.moves' }, agentMoves: { $sum: '$stats.agentMoves' },
          bestLines: { $max: { $ifNull: ['$stats.peakLines','$stats.lines'] } }, bestScore: { $max: { $ifNull: ['$stats.peakScore','$stats.score'] } }, highestTile: { $max: { $ifNull: ['$stats.peakTile','$stats.highestTile'] } },
          mineWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','won'] }, 1, 0] } },
          mineLosses: { $sum: { $cond: [{ $eq: ['$stats.outcome','lost'] }, 1, 0] } },
          whiteWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','white'] }, 1, 0] } },
          blackWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','black'] }, 1, 0] } },
          leftWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','left'] }, 1, 0] } },
          rightWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','right'] }, 1, 0] } },
          xWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','X'] }, 1, 0] } },
          oWins: { $sum: { $cond: [{ $eq: ['$stats.outcome','O'] }, 1, 0] } },
          draws: { $sum: { $cond: [{ $eq: ['$stats.outcome','draw'] }, 1, 0] } } } },
      ]).toArray(),
    ]);
    if (!game || game === '2048') {
      const legacy = await metrics.findOne({ _id: '2048-browser-best' });
      if (legacy) {
        const tile = aggregates.find(a => a._id === '2048');
        if (tile) tile.bestScore = Math.max(tile.bestScore ?? 0, legacy.bestScore);
        else aggregates.push({ _id: '2048', sessions: 0, completed: 0, moves: 0, agentMoves: 0,
          bestScore: legacy.bestScore, highestTile: 0, mineWins: 0, mineLosses: 0, whiteWins: 0, blackWins: 0, leftWins: 0, rightWins: 0, xWins: 0, oWins: 0, draws: 0 });
      }
    }
    return Response.json({ items, total, aggregates, page });
  } catch (error) { return storeError(error); }
}
