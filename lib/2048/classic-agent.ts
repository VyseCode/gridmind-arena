import 'server-only';
import { allowedDirections, DIRECTIONS, rankDirections, slide, type Direction, type TileBoard, type TileDifficulty } from './game';
import type { ModelTrace } from '../persistence/types';
import { generateWithTrace, localModels } from '../ollama';
import { CLASSIC_BUDGET_MS, type DecisionReport } from './planning';


// The v0.2.0 policy uses the original one-step heuristic or hard-mode spawn lookahead.
export async function classicMove(board: TileBoard, difficulty: TileDifficulty, model: string, requestSignal: AbortSignal, extendedThinking = false) {
  const started = performance.now();
  const deadline = AbortSignal.timeout(CLASSIC_BUDGET_MS);
  const signal = AbortSignal.any([requestSignal, deadline]);
  const allowed = allowedDirections(board, difficulty);
  const ranks = rankDirections(board, difficulty);
  const facts = allowed.map(d => `${d}: merge gain ${slide(board,d).gain}, heuristic score ${Math.round(ranks.find(r => r.direction === d)!.value)}`).join('\n');
  let modelThinking = false;
  let trace: ModelTrace | undefined;
  const report = (): DecisionReport => ({
    pressure: 'classic', budgetMs: CLASSIC_BUDGET_MS, elapsedMs: Math.round(performance.now() - started),
    depth: difficulty === 'hard' ? 2 : 1, nodes: 0, timedOut: deadline.aborted, modelThinking, extendedThinking,
  });
  try {
    const models = await localModels(signal);
    const selected = models.find(m => m.name === model);
    if (!selected) throw new Error('Model is not available locally');
    modelThinking = extendedThinking && !!selected.capabilities?.includes('thinking');
    let payload = {
        model, stream: false, think: modelThinking,
        format: { type: 'object', properties: {
          direction: { type: 'string', enum: allowed }, reason: { type: 'string' },
        }, required: ['direction','reason'] },
        options: { temperature: difficulty === 'easy' ? .9 : .2, num_predict: modelThinking ? 8192 : 110 },
        prompt: `Play 2048. Slide all tiles in one direction. Equal adjacent tiles merge once per move. Keep empty space and large tiles near a corner.\nBoard (0 is empty):\n${[0,4,8,12].map(i => board.slice(i,i+4).join(' ')).join('\n')}\nDifficulty: ${difficulty}. Allowed directions: ${allowed.join(', ')}.\nVerified move data:\n${facts}\nChoose an allowed direction. Explain in one short sentence why it is useful, using the move data. Return JSON with direction and reason.`,
    };
    let generated = await generateWithTrace(payload, signal);
    if (generated.status === 400 && modelThinking && !signal.aborted) {
      modelThinking = false;
      payload = { ...payload, think: false, options: { ...payload.options, num_predict: 110 } };
      generated = await generateWithTrace(payload, signal);
    }
    trace = generated.trace;
    if (!generated.ok) throw new Error('Ollama request failed or timed out');
    const data = trace.response;
    const move = JSON.parse(typeof data.response === 'string' ? data.response : '') as { direction?: Direction; reason?: string };
    if (!move.direction || !DIRECTIONS.includes(move.direction) || !allowed.includes(move.direction)) throw new Error('Invalid direction');
    const reason = typeof move.reason === 'string' ? move.reason.trim().replace(/\s+/g, ' ').slice(0,240) : '';
    return Response.json({
      direction: move.direction, actor: 'ollama',
      reason: reason || `This move merges tiles for ${slide(board,move.direction).gain} points and preserves space.`,
      reasonSource: reason ? 'model' : 'rules', decision: report(), trace,
    });
  } catch {
    if (requestSignal.aborted) return new Response(null, { status: 499 });
    const direction = difficulty === 'easy' ? allowed[Math.floor(Math.random()*allowed.length)] : allowed[0];
    return Response.json({
      direction, actor: 'engine', reason: `Heuristic fallback chose ${direction} for its board position.`,
      reasonSource: 'rules', decision: report(), trace,
    });
  }
}
