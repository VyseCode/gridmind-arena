import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChessMove, chessFromState, legalChessMoves, newChessState } from './game.ts';
function play(moves: string[]) {
  let state = newChessState();
  for (const move of moves) {
    const next = applyChessMove(state,move);
    assert.ok(next, `Illegal test move ${move} in ${state.fen}`);
    state = next;
  }
  return state;
}
test('starts with 20 legal moves and rejects invalid input', () => {
  const state = newChessState();
  assert.equal(legalChessMoves(state).length,20);
  assert.equal(applyChessMove(state,'e2e5'),null);
  assert.equal(applyChessMove(state,'e2e4q'),null);
  assert.equal(chessFromState({ ...state, fen: state.fen.replace(' w ',' b ') }),null);
});
test('checkmate ends the game', () => {
  const state = play(['f2f3','e7e5','g2g4','d8h4']);
  assert.equal(state.outcome,'black');
  assert.deepEqual(legalChessMoves(state),[]);
  assert.equal(applyChessMove(state,'e2e4'),null);
});
test('castling and en passant are legal UCI moves', () => {
  const castle = play(['e2e4','e7e5','g1f3','b8c6','f1c4','g8f6']);
  assert.ok(legalChessMoves(castle).includes('e1g1'));
  assert.ok(applyChessMove(castle,'e1g1'));
  const ep = play(['e2e4','a7a6','e4e5','d7d5']);
  assert.ok(legalChessMoves(ep).includes('e5d6'));
  const captured = applyChessMove(ep,'e5d6');
  assert.ok(captured); assert.equal(chessFromState(captured)?.get('d5'),undefined);
});
test('repetition survives serialization and prevents further moves', () => {
  const state = play(['g1f3','g8f6','f3g1','f6g8','g1f3','g8f6','f3g1','f6g8']);
  assert.equal(state.outcome,'draw');
  assert.equal(chessFromState(state)?.isThreefoldRepetition(),true);
  assert.deepEqual(legalChessMoves(state),[]);
});

test('hard search selects the immediate checkmate', async () => {
  const { searchChess } = await import('./search.ts');
  const state = play(['f2f3','e7e5','g2g4']);
  const search = searchChess(state,'hard');
  assert.ok(search);
  assert.ok(search.choices.some(c => c.uci === 'd8h4'));
  assert.equal(applyChessMove(state,'d8h4')?.outcome,'black');
});

test('promotion requires an explicit UCI suffix and supports underpromotion', () => {
  const state = play(['a2a4','h7h5','a4a5','h5h4','a5a6','h4h3','a6b7','h3g2']);
  assert.ok(legalChessMoves(state).includes('b7a8n'));
  assert.equal(applyChessMove(state,'b7a8'),null);
  const promoted = applyChessMove(state,'b7a8n');
  assert.ok(promoted);
  assert.deepEqual(chessFromState(promoted)?.get('a8'),{ color:'w', type:'n' });
});
