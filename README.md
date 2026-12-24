# Gridmind Arena

A local-first tic-tac-toe playground built with Next.js and Ollama.

## Run locally

1. Start Ollama and make sure you have a local model installed.
2. Run `npm install`.
3. Optionally copy `.env.example` to `.env.local` and set `OLLAMA_BASE_URL`.
4. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

The default Ollama endpoint is `http://127.0.0.1:11434`. If Ollama runs on another machine or outside a container, set the URL to an address reachable by the Next.js server. The model selector lists installed local models from Ollama. Cloud-tagged models are excluded.

## Playing

- **Player vs AI** — choose X to move first or O to let the agent open. Select an empty square on your turn. X always moves first.
- **AI vs AI** — choose a model for each side, then start a match. Pause or resume the match at any time.
- Choose a difficulty and press **Start new match** to apply setup changes.
- **Easy** lets the model choose any legal move. **Medium** prioritizes immediate wins and blocks. **Hard** restricts choices to minimax-optimal moves, favoring faster wins and slower losses.
- Each agent receives the board, its mark, difficulty guidance, and allowed cells in a structured prompt. Ollama returns a JSON move and a short explanation in its own words. The latest explanation appears on the board and all explanations are saved in the move log. If the model omits its explanation, the app supplies a rules-based explanation.
- If Ollama is unavailable or returns an invalid response, a local game engine supplies a legal move. The move log explicitly identifies engine fallbacks.
- Completed matches are kept in browser local storage, up to 100 matches. No database is required.

## Checks

```bash
npm run test
npm run lint
npx tsc --noEmit
npm run build
```

## Structure

- `app/page.tsx` — responsive arena, setup, playback and history
- `app/api/models/route.ts` — local Ollama model discovery
- `app/api/move/route.ts` — validated move requests and prompts
- `lib/game.ts` — rules, difficulty constraints and minimax
- `lib/ollama.ts` — server-side Ollama connection
