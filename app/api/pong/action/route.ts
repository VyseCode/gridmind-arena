import { BALL_SPEEDS, ballSpeedScale, type BallSpeed, FIELD_H, FIELD_W, PADDLE_H, type PongState, type Side } from '@/lib/pong/game';
import { localModels, ollamaUrl } from '@/lib/ollama';

export async function POST(request: Request) {
  let body: { state?: PongState; side?: Side; model?: string; extendedThinking?: boolean; ballSpeed?: BallSpeed };
  try { body = await request.json(); } catch { return Response.json({ error: 'Invalid JSON' }, { status: 400 }); }
  const s = body?.state, side = body?.side;
  if (!s || !side || !['left','right'].includes(side) || typeof body.model !== 'string' || !body.model ||
    !s.ball || ![s.ball.x,s.ball.y,s.ball.vx,s.ball.vy,s.left,s.right,s.tick,s.leftScore,s.rightScore,s.serveTicks].every(Number.isFinite) ||
    s.ball.x < -40 || s.ball.x > FIELD_W+40 || s.ball.y < 0 || s.ball.y > FIELD_H || s.outcome ||
    (body.extendedThinking !== undefined && typeof body.extendedThinking !== 'boolean') ||
    (body.ballSpeed !== undefined && !BALL_SPEEDS.includes(body.ballSpeed))) {
    return Response.json({ error: 'Invalid Pong state or model' }, { status: 400 });
  }
  const started = performance.now(), deadline = AbortSignal.timeout(body.extendedThinking ? 120000 : 20000);
  const signal = AbortSignal.any([request.signal,deadline]);
  try {
    const selected = (await localModels(signal)).find(m => m.name === body.model);
    if (!selected) return Response.json({ error: 'Selected local model is unavailable.' }, { status: 503 });
    let thinking = body.extendedThinking === true && !!selected.capabilities?.includes('thinking');
    const low = PADDLE_H/2, high = FIELD_H-low;
    let payload = {
      model: body.model, stream: false, think: thinking, keep_alive: '10m',
      options: { temperature: 0, num_predict: thinking ? 8192 : 16 },
      format: { type: 'object', properties: { y: { type: 'integer', minimum: low, maximum: high } }, required: ['y'] },
      prompt: `Pong ${side} paddle. Field 800x480, y increases downward. Ball x=${s.ball.x}, y=${s.ball.y}, vx=${s.ball.vx * ballSpeedScale(body.ballSpeed)}, vy=${s.ball.vy * ballSpeedScale(body.ballSpeed)}. Paddle center y=${s[side]}. Choose the next paddle center y (${low}-${high}) to intercept the ball. Return only {"y":integer}.`,
    };
    const generate = () => fetch(ollamaUrl() + '/api/generate', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal, body: JSON.stringify(payload),
    });
    let response = await generate();
    if (response.status === 400 && thinking && !signal.aborted) {
      thinking = false;
      payload = { ...payload, think: false, options: { temperature: 0, num_predict: 16 } };
      response = await generate();
    }
    if (!response.ok) throw new Error('Model request failed');
    const data = await response.json() as Record<string, unknown>;
    const output = JSON.parse(String(data.response)) as { y?: number };
    if (!Number.isInteger(output.y) || output.y! < low || output.y! > high) throw new Error('Invalid paddle position');
    return Response.json({ side, paddleY: output.y, actor: 'ollama', model: body.model,
      trace: { request: payload, response: data }, decision: { pressure: 'pong', budgetMs: body.extendedThinking ? 120000 : 20000,
        elapsedMs: Math.round(performance.now()-started), depth: 0, nodes: 0, timedOut: false,
        modelThinking: thinking, extendedThinking: body.extendedThinking === true } });
  } catch {
    if (request.signal.aborted) return new Response(null, { status: 499 });
    return Response.json({ error: 'Model position unavailable. The paddle holds its last target while Ollama retries.' }, { status: 503 });
  }
}
