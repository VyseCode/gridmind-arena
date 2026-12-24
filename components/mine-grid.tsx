'use client';
import { Bomb, Flag as FlagIcon, X } from 'lucide-react';
import { EXPLODED, FLAG, HIDDEN, MINE, WRONG_FLAG, type MineAction, type MinesState } from '@/lib/minesweeper/game';

export function MineGrid({ state, onAction, flagMode = false, highlight }: {
  state: Pick<MinesState, 'cells' | 'cols'>; onAction?: (action: MineAction) => void; flagMode?: boolean; highlight?: number;
}) {
  return <div className="mine-grid-scroll"><div className="mine-grid" role="group" aria-label="Minesweeper board"
    style={{ gridTemplateColumns: `repeat(${state.cols}, minmax(22px, 1fr))`, minWidth: state.cols*24, width: `min(100%, ${state.cols === 9 ? 414 : state.cols === 16 ? 560 : 800}px)` }}>
    {state.cells.map((v,i) => {
      const hidden = v === HIDDEN, flagged = v === FLAG;
      const label = hidden ? 'Hidden' : flagged ? 'Flagged' : v === MINE ? 'Mine' : v === EXPLODED ? 'Exploded mine' : v === WRONG_FLAG ? 'Incorrect flag' : v === 0 ? 'Empty' : `${v} adjacent mines`;
      const click = () => {
        if (!onAction) return;
        onAction({ index: i, type: hidden || flagged ? flagMode ? 'flag' : flagged ? 'flag' : 'reveal' : v >= 0 ? 'chord' : 'reveal' });
      };
      return <button key={i} type="button" disabled={!onAction} aria-label={`Row ${Math.floor(i/state.cols)+1}, column ${i%state.cols+1}: ${label}`}
        className={['mine-cell', hidden || flagged ? 'mine-covered' : 'mine-open', 'mine-v-' + v, highlight === i ? 'mine-highlight' : ''].join(' ')}
        onClick={click} onContextMenu={e => { e.preventDefault(); onAction?.({ type: 'flag', index: i }); }}>
        {flagged ? <FlagIcon size={15} fill="currentColor"/> : v === MINE || v === EXPLODED ? <Bomb size={16} fill="currentColor"/> : v === WRONG_FLAG ? <X size={16}/> : v > 0 ? v : ''}
      </button>;
    })}
  </div></div>;
}
