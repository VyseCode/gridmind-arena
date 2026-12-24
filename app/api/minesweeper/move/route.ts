import { HIDDEN, FLAG, PRESETS, type MineObservation } from '@/lib/minesweeper/game';
import { solveMines } from '@/lib/minesweeper/solver';
import { generateWithTrace, localModels } from '@/lib/ollama';

function validView(v: MineObservation): boolean {
  if (!v || !Array.isArray(v.cells) || !Object.values(PRESETS).some(p => p.rows === v.rows && p.cols === v.cols && p.mines === v.mineCount)) return false;
  return v.cells.length === v.rows*v.cols && v.cells.every(n => Number.isInteger(n) && (n === HIDDEN || n === FLAG || n >= 0 && n <= 8)) &&
    typeof v.started === 'boolean' && !v.outcome;
}
export async function POST(request: Request) {
  let body: { view?: MineObservation; model?: string; extendedThinking?: boolean };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  if (!body || !validView(body.view!) || typeof body.model !== 'string' || !body.model || body.model.length > 200 ||
    (body.extendedThinking !== undefined && typeof body.extendedThinking !== 'boolean')) {
    return Response.json({ error: 'Invalid visible board or model' }, { status: 400 });
  }
  const view = body.view!, extended = body.extendedThinking === true, model = body.model;
  const started = performance.now(), plan = solveMines(view,extended);
  if (!plan.choices.length) return Response.json({ error: plan.inconsistent ? 'Visible clues and flags are inconsistent.' : 'No moves remain.' }, { status: 409 });
  const fallback = plan.choices[0], deadline = AbortSignal.timeout(extended ? 120000 : 10000);
  const signal = AbortSignal.any([request.signal,deadline]);
  const explanation = (index: number) => {
    const c = plan.choices[index];
    return c.certainty === 'opening' ? 'The opening square and its neighbors are guaranteed safe.'
      : c.certainty === 'safe' ? 'The visible clues prove this square is safe.'
      : c.certainty === 'mine' ? 'The visible clues identify this square as a mine.'
      : `This square has an estimated ${Math.round(c.risk*100)}% mine risk, among the lowest available.`;
  };
  const report = (thinking: boolean) => ({ pressure: 'minesweeper', budgetMs: extended ? 120000 : 10000,
    elapsedMs: Math.round(performance.now()-started), depth: 0, nodes: plan.nodes,
    timedOut: deadline.aborted, modelThinking: thinking, extendedThinking: extended });
  let trace;
  try {
    const selected = (await localModels(signal)).find(m => m.name === model);
    if (!selected) throw new Error('Model unavailable');
    let thinking = extended && !!selected.capabilities?.includes('thinking');
    const choices = plan.choices.map((c,i) => `${i}: ${c.action.type} square ${c.action.index} (${c.certainty}, risk ${Math.round(c.risk*100)}%)`).join('\n');
    const rows = Array.from({length:view.rows},(_,r) => view.cells.slice(r*view.cols,(r+1)*view.cols).map(n => n === HIDDEN ? '.' : n === FLAG ? 'F' : String(n)).join(' ')).join('\n');
    let payload = { model, think: thinking, options: { temperature: 0, num_predict: thinking ? 8192 : 100 },
      format: { type: 'object', properties: { choice: { type: 'integer', enum: plan.choices.map((_,i) => i) }, reason: { type: 'string' } }, required: ['choice','reason'] },
      prompt: `Play Minesweeper using only visible clues. Board (${view.rows}x${view.cols}, ${view.mineCount} mines; . hidden, F flagged):\n${rows}\nAllowed choices:\n${choices}\nSelect one choice by index. Explain briefly using the visible clues. Return JSON with choice and reason.` };
    let generated = await generateWithTrace(payload,signal);
    if (generated.status === 400 && thinking && !signal.aborted) {
      thinking = false; payload = { ...payload, think: false, options: { temperature: 0, num_predict: 100 } };
      generated = await generateWithTrace(payload,signal);
    }
    trace = generated.trace;
    if (!generated.ok) throw new Error('Model failed');
    const output = JSON.parse(String(trace.response.response)) as { choice?: number; reason?: string };
    if (!Number.isInteger(output.choice) || !plan.choices[output.choice!]) throw new Error('Invalid choice');
    const reason = typeof output.reason === 'string' ? output.reason.trim().slice(0,400) : '';
    return Response.json({ mineAction: plan.choices[output.choice!].action, actor: 'ollama', model,
      reason: reason || explanation(output.choice!), reasonSource: reason ? 'model' : 'rules', trace,
      risk: plan.choices[output.choice!].risk, decision: report(thinking) });
  } catch {
    if (request.signal.aborted) return new Response(null,{status:499});
    return Response.json({ mineAction: fallback.action, actor: 'engine', model, reason: explanation(0),
      reasonSource: 'rules', trace, risk: fallback.risk, decision: report(false) });
  }
}
