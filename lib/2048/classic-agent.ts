import 'server-only';
import { allowedDirections, DIRECTIONS, rankDirections, slide, type Direction, type TileBoard, type TileDifficulty } from './game';
import { localModels, ollamaUrl } from '../ollama';
import { CLASSIC_BUDGET_MS, type DecisionReport } from './planning';


// The v0.2.0 policy uses the original one-step heuristic or hard-mode spawn lookahead.
export async function classicMove(board: TileBoard, difficulty: TileDifficulty, model: string, requestSignal: AbortSignal) {
  const started = performance.now();
  const deadline = AbortSignal.timeout(CLASSIC_BUDGET_MS);
  const signal = AbortSignal.any([requestSignal, deadline]);
  const allowed = allowedDirections(board, difficulty);
  const ranks = rankDirections(board, difficulty);
  const facts = allowed.map(d => `${d}: merge gain ${slide(board,d).gain}, heuristic score ${Math.round(ranks.find(r => r.direction === d)!.value)}`).join('\n');
  const report = (): DecisionReport => ({
    pressure: 'classic', budgetMs: CLASSIC_BUDGET_MS, elapsedMs: Math.round(performance.now() - started),
    depth: difficulty === 'hard' ? 2 : 1, nodes: 0, timedOut: deadline.aborted, modelThinking: false,
  });
  try {
    const models = await localModels(signal);
    if (!models.some(m => m.name === model)) throw new Error('Model is not available locally');
    const response = await fetch(ollamaUrl() + '/api/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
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
    return Response.json({
      direction: move.direction, actor: 'ollama',
      reason: reason || `This move merges tiles for ${slide(board,move.direction).gain} points and preserves space.`,
      reasonSource: reason ? 'model' : 'rules', decision: report(),
    });
  } catch {
    if (requestSignal.aborted) return new Response(null, { status: 499 });
    const direction = difficulty === 'easy' ? allowed[Math.floor(Math.random()*allowed.length)] : allowed[0];
    return Response.json({
      direction, actor: 'engine', reason: `Heuristic fallback chose ${direction} for its board position.`,
      reasonSource: 'rules', decision: report(),
    });
  }
}
