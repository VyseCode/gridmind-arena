import { allowedDirections, DIRECTIONS, rankDirections, slide, validDirections, type TileDifficulty, type Direction } from '@/lib/2048/game';
import { localModels, ollamaUrl } from '@/lib/ollama';

export async function POST(request: Request) {
  let body: { board?: number[]; difficulty?: TileDifficulty; model?: string };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body || typeof body !== 'object') return Response.json({ error: 'Invalid body' }, { status: 400 });
  const { board, difficulty, model } = body;
  if (!Array.isArray(board) || board.length !== 16 || !board.every(v => Number.isSafeInteger(v) && (v === 0 || (v >= 2 && v <= 2**30 && Number.isInteger(Math.log2(v))))) ||
      !['easy','medium','hard'].includes(difficulty ?? '') || typeof model !== 'string' || !model) {
    return Response.json({ error: 'Invalid board or settings' }, { status: 400 });
  }
  const legal = validDirections(board);
  if (!legal.length) return Response.json({ error: 'No legal moves' }, { status: 400 });
  const allowed = allowedDirections(board, difficulty!);
  const ranks = rankDirections(board, difficulty!);
  const facts = allowed.map(d => `${d}: merge gain ${slide(board,d).gain}, heuristic score ${Math.round(ranks.find(r => r.direction === d)!.value)}`).join('\n');
  try {
    const models = await localModels();
    if (!models.some(m => m.name === model)) throw new Error('Model is not available locally');
    const response = await fetch(ollamaUrl() + '/api/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(120000)]),
      body: JSON.stringify({
        model, stream: false, think: false,
        format: { type: 'object', properties: {
          direction: { type: 'string', enum: allowed }, reason: { type: 'string' },
        }, required: ['direction','reason'] },
        options: { temperature: difficulty === 'easy' ? .9 : .2, num_predict: 110 },
        prompt: `Play 2048. Slide all tiles in one direction. Equal adjacent tiles merge once per move. Keep empty space and large tiles near a corner.\nBoard (0 is empty):\n${[0,4,8,12].map(i => board.slice(i,i+4).join(' ')).join('\n')}\nDifficulty: ${difficulty}. Allowed directions: ${allowed.join(', ')}.\nVerified move data:\n${facts}\nChoose an allowed direction. Explain in one short sentence why it is useful, using the move data. Return JSON with direction and reason.`,
      }),
    });
    if (!response.ok) throw new Error('Ollama request failed');
    const data = await response.json() as { response?: string };
    const move = JSON.parse(data.response ?? '') as { direction?: Direction; reason?: string };
    if (!move.direction || !DIRECTIONS.includes(move.direction) || !allowed.includes(move.direction)) throw new Error('Invalid direction');
    const reason = typeof move.reason === 'string' ? move.reason.trim().replace(/\s+/g, ' ').slice(0,240) : '';
    return Response.json({ direction: move.direction, actor: 'ollama', reason: reason || `This move merges tiles for ${slide(board,move.direction).gain} points and preserves space.`, reasonSource: reason ? 'model' : 'rules' });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    const direction = difficulty === 'easy' ? allowed[Math.floor(Math.random()*allowed.length)] : allowed[0];
    return Response.json({ direction, actor: 'engine', reason: `Heuristic fallback chose ${direction} for its board position.`, reasonSource: 'rules' });
  }
}
