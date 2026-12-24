import { ACTION_TICKS, FIELD_H, FIELD_W, type PaddleAction, type PongState, type Side } from '@/lib/pong/game';
import { generateWithTrace, localModels } from '@/lib/ollama';

export async function POST(request: Request) {
  let body: { state?: PongState; side?: Side; model?: string; extendedThinking?: boolean };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const s = body?.state, side = body?.side;
  if (!s || !side || !['left','right'].includes(side) || typeof body.model !== 'string' || !body.model ||
    !s.ball || ![s.ball.x,s.ball.y,s.ball.vx,s.ball.vy,s.left,s.right,s.tick,s.leftScore,s.rightScore,s.serveTicks].every(Number.isFinite) ||
    s.ball.x < -40 || s.ball.x > FIELD_W+40 || s.ball.y < 0 || s.ball.y > FIELD_H || s.outcome ||
    (body.extendedThinking !== undefined && typeof body.extendedThinking !== 'boolean')) {
    return Response.json({ error: 'Invalid Pong state or model' }, { status: 400 });
  }
  const started = performance.now(), deadline = AbortSignal.timeout(body.extendedThinking ? 120000 : 20000);
  const signal = AbortSignal.any([request.signal,deadline]);
  try {
    const selected = (await localModels(signal)).find(m => m.name === body.model);
    if (!selected) return Response.json({ error: 'Selected local model is unavailable. Pure LLM play is paused.' }, { status: 503 });
    let thinking = body.extendedThinking === true && !!selected.capabilities?.includes('thinking');
    let payload = { model: body.model, think: thinking, options: { temperature: .1, num_predict: thinking ? 8192 : 100 },
      format: { type: 'object', properties: { action: { type: 'string', enum: ['up','down','hold'] }, reason: { type: 'string' } }, required: ['action','reason'] },
      prompt: `You directly control the ${side} paddle in Pong. Choose one action: up, down, or hold. It will be held for ${ACTION_TICKS} physics ticks. There is no automatic tracking. Field 800x480, origin top left, paddle centers at left=${s.left}, right=${s.right}. Ball position (${s.ball.x}, ${s.ball.y}), velocity (${s.ball.vx}, ${s.ball.vy}) per tick. Serve delay ${s.serveTicks} ticks. Score ${s.leftScore}:${s.rightScore}. Choose the action that best returns the ball. Return JSON with action and a short reason.` };
    let generated = await generateWithTrace(payload,signal);
    if (generated.status === 400 && thinking && !signal.aborted) {
      thinking = false; payload = { ...payload, think: false, options: { ...payload.options, num_predict: 100 } };
      generated = await generateWithTrace(payload,signal);
    }
    if (!generated.ok) return Response.json({ error: 'The model did not return an action in time. Pure LLM play is paused.' }, { status: 503 });
    const output = JSON.parse(String(generated.trace.response.response)) as { action?: PaddleAction; reason?: string };
    if (!output.action || !['up','down','hold'].includes(output.action)) return Response.json({ error: 'The model returned an invalid paddle action.' }, { status: 502 });
    return Response.json({ side, paddleAction: output.action, actor: 'ollama', model: body.model,
      reason: typeof output.reason === 'string' ? output.reason.slice(0,400) : 'Selected a paddle action.',
      trace: generated.trace, decision: { pressure: 'pong', budgetMs: body.extendedThinking ? 120000 : 20000,
        elapsedMs: Math.round(performance.now()-started), depth: 0, nodes: 0, timedOut: false,
        modelThinking: thinking, extendedThinking: body.extendedThinking === true } });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return Response.json({ error: 'Pure LLM control requires a responding local model. Check Ollama and resume to retry.' }, { status: 503 });
  }
}
