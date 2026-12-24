import { fits, HEIGHT, PIECES, WIDTH, type TetrisState } from '@/lib/tetris/game';
import { planTetris } from '@/lib/tetris/planner';
import { generateWithTrace, localModels } from '@/lib/ollama';
import type { ModelTrace } from '@/lib/persistence/types';

export const runtime = 'nodejs';
function validState(s: TetrisState): boolean {
  return !!s && Array.isArray(s.board) && s.board.length === WIDTH*HEIGHT &&
    s.board.every(v => Number.isInteger(v) && v >= 0 && v <= 7) &&
    !!s.active && PIECES.includes(s.active.type) && Number.isInteger(s.active.rotation) && s.active.rotation >= 0 && s.active.rotation < 4 &&
    Number.isInteger(s.active.x) && Number.isInteger(s.active.y) && fits(s.board,s.active) &&
    (s.hold === null || PIECES.includes(s.hold)) && typeof s.holdUsed === 'boolean' &&
    Number.isInteger(s.seed) && s.seed >= 0 && s.seed <= 0xffffffff && Number.isSafeInteger(s.nextIndex) && s.nextIndex >= 1 &&
    Number.isSafeInteger(s.score) && s.score >= 0 && Number.isSafeInteger(s.lines) && s.lines >= 0 &&
    Number.isSafeInteger(s.level) && s.level >= 1 && Number.isSafeInteger(s.pieces) && s.pieces >= 0 && s.outcome === null;
}
export async function POST(request: Request) {
  let body: { state?: TetrisState; model?: string; extendedThinking?: boolean };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body || !validState(body.state!) || typeof body.model !== 'string' || !body.model || (body.extendedThinking !== undefined && typeof body.extendedThinking !== 'boolean')) {
    return Response.json({ error: 'Invalid Tetris state or model' }, { status: 400 });
  }
  const state = body.state!, extendedThinking = body.extendedThinking === true, model = body.model;
  const started = performance.now();
  const plan = planTetris(state,extendedThinking);
  if (!plan.placements.length) return Response.json({ error: 'No legal placement' }, { status: 400 });
  const best = plan.placements[0].value;
  const options = plan.placements.filter(p => p.value === best).slice(0,4);
  let trace: ModelTrace | undefined, modelThinking = false;
  const deadline = AbortSignal.timeout(extendedThinking ? 120000 : 15000);
  const signal = AbortSignal.any([request.signal, deadline]);
  const report = () => ({ pressure: 'tetris', budgetMs: extendedThinking ? 120000 : 15000,
    elapsedMs: Math.round(performance.now()-started), depth: plan.depth, nodes: plan.nodes,
    timedOut: deadline.aborted || plan.timedOut, modelThinking, extendedThinking });
  const fallback = () => Response.json({ path: options[0].path, actor: 'engine', reasonSource: 'rules',
    reason: `The placement search favors this move to keep the stack low and clear lines.`, decision: report(), trace });
  try {
    const models = await localModels(signal);
    const selected = models.find(m => m.name === model);
    if (!selected) return fallback();
    modelThinking = extendedThinking && !!selected.capabilities?.includes('thinking');
    const board = Array.from({ length: HEIGHT }, (_,y) => state.board.slice(y*WIDTH,(y+1)*WIDTH).map(v => v ? String(v) : '.').join('')).join('\n');
    const choices = options.map((p,i) => `${i+1}: ${p.path.join(', ')}; position value ${p.value}; lines cleared ${p.state.lines-state.lines}`).join('\n');
    let payload = { model, think: modelThinking,
      format: { type: 'object', properties: { choice: { type: 'integer', enum: options.map((_,i) => i+1) }, reason: { type: 'string' } }, required: ['choice','reason'] },
      options: { temperature: .1, num_predict: modelThinking ? 8192 : 110 },
      prompt: `Play Tetris. The board uses 0 for empty and 1-7 for piece colors. Current piece: ${state.active!.type}. Hold: ${state.hold ?? 'empty'}. Score: ${state.score}.\nBoard top to bottom:\n${board}\nA placement search over ${plan.depth} pieces found these equally ranked legal choices:\n${choices}\nSelect one choice and explain briefly how it supports survival or line clears. Return JSON with integer choice and reason.`,
    };
    let generated = await generateWithTrace(payload,signal);
    if (generated.status === 400 && modelThinking && !signal.aborted) {
      modelThinking = false; payload = { ...payload, think: false, options: { ...payload.options, num_predict: 110 } };
      generated = await generateWithTrace(payload,signal);
    }
    trace = generated.trace;
    if (!generated.ok) return fallback();
    const output = JSON.parse(String(trace.response.response ?? '')) as { choice?: number; reason?: string };
    if (!Number.isInteger(output.choice) || !options[output.choice!-1]) return fallback();
    const reason = typeof output.reason === 'string' ? output.reason.trim().slice(0,4000) : '';
    return Response.json({ path: options[output.choice!-1].path, actor: 'ollama', reason: reason || 'The search selected a strong placement.',
      reasonSource: reason ? 'model' : 'rules', decision: report(), trace });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return fallback();
  }
}
