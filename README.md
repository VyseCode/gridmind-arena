# Gridmind Arena

Gridmind Arena v0.3.1 is a local-first Next.js game lab for human and Ollama-powered play.

## Run locally

1. Start Ollama and install a local model.
2. Run `npm install`.
3. Optionally copy `.env.example` to `.env.local` and set `OLLAMA_BASE_URL`.
4. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

The default endpoint is `http://127.0.0.1:11434`. Use an address reachable by the Next.js server when Ollama runs on another machine or outside a container. The model selector lists installed local models and excludes cloud models.

## Games

### Tic-tac-toe

Open [Tic-tac-toe](/games/tic-tac-toe) from the game library. Play against an agent or watch two agents compete. Choose X to move first or O to let the agent open. Easy allows any legal move, Medium prioritizes immediate wins and blocks, and Hard restricts moves to minimax-optimal choices. Matches support undo, restart, agent pause/resume, explanations and browser-local match history.

### 2048

Open [2048](/games/2048) to slide and merge tiles. Use arrow keys, WASD, on-screen controls or swipes. Choose AI autoplay to let an Ollama model play. Pause, step, adjust speed, undo or restart. The agent can choose among legal moves using Easy, Medium or Hard guidance. Hard uses a heuristic lookahead over possible tile spawns. Continue playing after reaching 2048 until no moves remain.

Choose **Adaptive** or **Classic** under Decision strategy in 2048 AI autoplay. Classic restores the v0.2.0 policy, using the original shallow heuristic, a fixed 120-second timeout and disabled model thinking. Adaptive remains the default.

The adaptive 2048 agent has an adjustable maximum move time from 10 to 180 seconds. The decision monitor classifies the board as calm, elevated or critical using empty cells, legal directions and the risk of a terminal tile spawn. Calm and elevated boards receive 25% and 55% of the configured time, while critical boards can use the full budget.

The server runs a time-bounded, iterative lookahead over possible tile spawns. Hard mode searches up to 2, 4 or 10 moves according to pressure, retaining only completed search depths. Critical positions also enable Ollama thinking when the selected model advertises support. Search and model generation share the time budget. On timeout or model failure, the best completed search result is used and labeled as an engine fallback. The move log records elapsed time, pressure and completed depth. This is heuristic search, so it cannot guarantee a globally optimal 2048 solution.

Both games show short agent explanations and label rules-based explanations or engine fallbacks when Ollama is unavailable or returns an invalid move. The 2048 best score and completed Tic-tac-toe matches are stored in the browser.

## Project layout

- `app/page.tsx` — landing page and game library
- `app/games/tic-tac-toe/` and `app/games/2048/` — game screens
- `app/api/` — local model discovery and game-specific move endpoints
- `lib/tic-tac-toe/` and `lib/2048/` — rules, move selection and tests
- `lib/ollama.ts` — server-side Ollama connection
- `components/` — shared navigation and branding

## Checks

```bash
npm run test
npm run lint
npx tsc --noEmit
npm run build
```
