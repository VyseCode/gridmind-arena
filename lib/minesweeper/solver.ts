import { FLAG, HIDDEN, neighbors, type MineAction, type MineObservation } from './game.ts';

type Constraint = { cells: number[]; mines: number };
export type MineChoice = { action: MineAction; risk: number; certainty: 'safe' | 'mine' | 'estimate' | 'opening' };
export type MinePlan = { choices: MineChoice[]; nodes: number; limited: boolean; inconsistent: boolean };

// All deductions use visible clues and flags only. Component probabilities are local estimates.
export function solveMines(view: MineObservation, extended = false): MinePlan {
  const started = performance.now(), deadline = started + (extended ? 600 : 80);
  let nodes = 0, limited = false, inconsistent = false;
  const hidden = view.cells.flatMap((v,i) => v === HIDDEN ? [i] : []);
  if (view.outcome || !hidden.length) return { choices: [], nodes, limited, inconsistent };
  if (!view.started) {
    const center = Math.floor(view.rows/2)*view.cols+Math.floor(view.cols/2);
    const index = hidden.includes(center) ? center : hidden[0];
    return { choices: [{ action: { type: 'reveal', index }, risk: 0, certainty: 'opening' }], nodes, limited, inconsistent };
  }
  const constraints: Constraint[] = [];
  const keys = new Set<string>();
  function add(cells: number[], mines: number) {
    if (mines < 0 || mines > cells.length) { inconsistent = true; return; }
    if (!cells.length) return;
    cells.sort((a,b) => a-b);
    const key = cells.join(',') + ':' + mines;
    if (!keys.has(key)) { keys.add(key); constraints.push({ cells, mines }); }
  }
  view.cells.forEach((v,i) => {
    if (v < 0) return;
    const adj = neighbors(i,view.rows,view.cols);
    add(adj.filter(n => view.cells[n] === HIDDEN),v-adj.filter(n => view.cells[n] === FLAG).length);
  });
  const remaining = view.mineCount-view.cells.filter(v => v === FLAG).length;
  if (remaining < 0 || remaining > hidden.length) inconsistent = true;
  // Derive subset differences, including obvious safe squares and mines.
  for (let pass=0;pass<2 && constraints.length < 800;pass++) {
    const length = constraints.length;
    for (let i=0;i<length && constraints.length<800;i++) for (let j=0;j<length && constraints.length<800;j++) {
      const a=constraints[i], b=constraints[j];
      if (a.cells.length >= b.cells.length || !a.cells.every(c => b.cells.includes(c))) continue;
      add(b.cells.filter(c => !a.cells.includes(c)),b.mines-a.mines);
    }
    if (constraints.length === length) break;
  }
  if (inconsistent) return { choices: [], nodes, limited, inconsistent };
  const certain = new Map<number,number>();
  for (const c of constraints) if (c.mines === 0 || c.mines === c.cells.length)
    for (const i of c.cells) certain.set(i,c.mines === 0 ? 0 : 1);
  const makeChoices = (risks: Map<number,number>) => {
    const safe = hidden.filter(i => certain.get(i) === 0).map(index => ({ action: { type: 'reveal' as const,index }, risk: 0, certainty: 'safe' as const }));
    if (safe.length) return safe.slice(0,12);
    const mines = hidden.filter(i => certain.get(i) === 1).map(index => ({ action: { type: 'flag' as const,index }, risk: 1, certainty: 'mine' as const }));
    if (mines.length) return mines.slice(0,12);
    const guesses = hidden.map(index => ({ action: { type: 'reveal' as const,index }, risk: risks.get(index) ?? remaining/Math.max(1,hidden.length), certainty: 'estimate' as const }))
      .sort((a,b) => a.risk-b.risk || neighbors(b.action.index,view.rows,view.cols).filter(n => view.cells[n] === HIDDEN).length -
        neighbors(a.action.index,view.rows,view.cols).filter(n => view.cells[n] === HIDDEN).length);
    return guesses.filter(g => g.risk <= guesses[0].risk+0.000001).slice(0,8);
  };
  if (certain.size) return { choices: makeChoices(new Map()), nodes, limited, inconsistent };
  const frontier = new Set(constraints.flatMap(c => c.cells)), unseen = new Set(frontier);
  const risks = new Map<number,number>();
  while (unseen.size) {
    const first = unseen.values().next().value as number;
    const component = new Set<number>([first]), queue = [first]; unseen.delete(first);
    while (queue.length) {
      const n=queue.pop()!;
      for (const c of constraints) if (c.cells.includes(n)) for (const j of c.cells)
        if (!component.has(j)) { component.add(j); unseen.delete(j); queue.push(j); }
    }
    const vars = [...component].sort((a,b) => constraints.filter(c => c.cells.includes(b)).length-constraints.filter(c => c.cells.includes(a)).length);
    const rules = constraints.filter(c => c.cells.some(n => component.has(n)));
    const maxVars = extended ? 24 : 17, maxNodes = extended ? 900000 : 70000;
    let total = 0, interrupted = vars.length > maxVars;
    const counts = Array(vars.length).fill(0) as number[], values = Array(vars.length).fill(0) as number[];
    const positions = new Map(vars.map((v,i) => [v,i]));
    const indexed = rules.map(c => ({ indices: c.cells.map(v => positions.get(v)!), mines: c.mines }));
    const assigned = indexed.map(() => 0), left = indexed.map(c => c.indices.length);
    const membership = vars.map((_,i) => indexed.flatMap((c,j) => c.indices.includes(i) ? [j] : []));
    function visit(depth: number) {
      if (interrupted) return;
      nodes++;
      if (nodes >= maxNodes || ((nodes & 255) === 0 && performance.now() >= deadline)) { interrupted = true; return; }
      if (depth === vars.length) {
        total++;
        for (let i=0;i<values.length;i++) counts[i] += values[i];
        return;
      }
      for (const value of [0,1]) {
        values[depth] = value;
        let valid = true;
        for (const j of membership[depth]) {
          assigned[j] += value; left[j]--;
          if (assigned[j] > indexed[j].mines || assigned[j]+left[j] < indexed[j].mines) valid = false;
        }
        if (valid) visit(depth+1);
        for (const j of membership[depth]) { assigned[j] -= value; left[j]++; }
        if (interrupted) break;
      }
    }
    if (!interrupted) visit(0);
    if (interrupted) {
      limited = true;
      for (const v of vars) {
        const local = rules.filter(c => c.cells.includes(v));
        risks.set(v,local.length ? local.reduce((sum,c) => sum+c.mines/c.cells.length,0)/local.length : remaining/hidden.length);
      }
    } else if (!total) inconsistent = true;
    else vars.forEach((v,i) => {
      const risk=counts[i]/total; risks.set(v,risk);
      if (counts[i] === 0 || counts[i] === total) certain.set(v,risk);
    });
  }
  if (inconsistent) return { choices: [], nodes, limited, inconsistent };
  const outside = hidden.filter(i => !frontier.has(i));
  const expected = [...risks.values()].reduce((a,b) => a+b,0);
  const outsideRisk = Math.max(0,Math.min(1,(remaining-expected)/Math.max(1,outside.length)));
  for (const i of outside) risks.set(i,outsideRisk);
  return { choices: makeChoices(risks), nodes, limited, inconsistent };
}
