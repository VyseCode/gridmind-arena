import { FIELD_H, FIELD_W, PADDLE_H, PADDLE_W, PADDLE_X, BALL_R, type PongState } from '@/lib/pong/game';
export function PongField({ state }: { state: PongState }) {
  return <svg className="pong-field" viewBox={`0 0 ${FIELD_W} ${FIELD_H}`} role="img"
    aria-label={`Pong field, ${state.leftScore} to ${state.rightScore}`}>
    <defs><pattern id="pong-grid" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="#52667c" strokeOpacity=".23"/></pattern></defs>
    <rect width={FIELD_W} height={FIELD_H} fill="#111c29"/><rect width={FIELD_W} height={FIELD_H} fill="url(#pong-grid)"/>
    <path d="M400 0V480" stroke="#64778c" strokeWidth="3" strokeDasharray="12 12" opacity=".6"/>
    <circle cx="400" cy="240" r="77" fill="none" stroke="#52667c" strokeWidth="2" opacity=".5"/>
    <text x="340" y="66" textAnchor="middle" fill="#b8f477" fontSize="44" fontWeight="700">{state.leftScore}</text>
    <text x="460" y="66" textAnchor="middle" fill="#b4a2ff" fontSize="44" fontWeight="700">{state.rightScore}</text>
    <rect x={PADDLE_X} y={state.left-PADDLE_H/2} width={PADDLE_W} height={PADDLE_H} rx="5" fill="#b8f477"/>
    <rect x={FIELD_W-PADDLE_X-PADDLE_W} y={state.right-PADDLE_H/2} width={PADDLE_W} height={PADDLE_H} rx="5" fill="#b4a2ff"/>
    <circle cx={state.ball.x} cy={state.ball.y} r={BALL_R} fill="#f1f5fa"/>
  </svg>;
}
