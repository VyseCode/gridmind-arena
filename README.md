# Gridmind Arena

Gridmind Arena v0.9.0 is a local-first Next.js game lab for human and Ollama-powered play.

## Run locally

1. Start Ollama and install a local model. Start MongoDB locally, or run `docker compose up -d mongodb` if port 27017 is free.
2. Run `npm install`.
3. Optionally copy `.env.example` to `.env.local` and set `OLLAMA_BASE_URL`.
4. Run `npm run dev` and open [http://localhost:3000](http://localhost:3000).

MongoDB defaults to `mongodb://127.0.0.1:27017` and database `gridmind_arena`. Set `MONGODB_URI` and `MONGODB_DB` in `.env.local` to change them. Keep the database on a trusted local network.

The default Ollama endpoint is `http://127.0.0.1:11434`. Use an address reachable by the Next.js server when Ollama runs on another machine or outside a container. The model selector lists installed local models and excludes cloud models.

## Games

### Tic-tac-toe

Open [Tic-tac-toe](/games/tic-tac-toe) from the game library. Play against an agent or watch two agents compete. Choose X to move first or O to let the agent open. Easy allows any legal move, Medium prioritizes immediate wins and blocks, and Hard restricts moves to minimax-optimal choices. Matches support undo, restart, agent pause/resume, explanations and database-backed match history.

### Minesweeper

Open [Minesweeper](/games/minesweeper) for Player or Agent play. Choose Beginner, Intermediate or Expert. Click to reveal, right-click to flag, and click a revealed number to chord. Touch users can switch between Reveal and Flag tools. The first reveal and its neighbors are mine-free.

The agent receives only visible clues and flags. A bounded deduction solver identifies safe squares and mines, estimates risk when a guess is needed, and lets Ollama choose among the best candidates. Extended thinking is optional. Some boards require guesses. Turn on **Pure LLM** in Agent setup to send the visible grid directly to Ollama without solver suggestions or risk rankings. Invalid responses pause play instead of using a solver fallback. Pause, step, or change agent settings while paused. Moves, risk estimates and returned model traces are saved to MongoDB.

### Chess

Open [Chess](/games/chess) to play against an Ollama agent or watch two agents compete. Choose your color, difficulty, models and optional extended thinking. Legal moves, castling, en passant, promotion and game outcomes are validated by the chess rules engine. Agent matches can be paused to change settings without resetting the board. Moves, decisions and model traces are saved to MongoDB for review.

### Pong

Open [Pong](/games/pong) for Player vs Agent or Agent vs Agent. Move the left paddle with W/S, the arrow keys, or a pointer. First to the selected score wins. Choose Slowest (⅛×), Slow (½×), Normal (1×), or Fast (1.5×) ball speed. Enabling Pure LLM control selects Slowest by default. The speed can be changed while Agent vs Agent is paused.

Paddles track the predicted interception point in real time. Ollama chooses return direction asynchronously, so a slow model never stalls the rally. Extended thinking is opt-in and applies to the next strategy requests. Both modes save replayable court frames and returned agent traces to MongoDB. In Agent vs Agent, pause to change models, difficulty, or thinking and apply them to the current match.

**Pure LLM control** is optional and off by default. The model selects a paddle-center position from the latest ball coordinates. Requests run asynchronously while the court continues at 60 physics ticks per second. The paddle moves smoothly toward the latest position; it holds that target until the next response. No predictive controller takes over if the model is unavailable. Pure control requests only a compact JSON position, with no explanation. Extended thinking remains optional and can make updates less frequent.

### Tetris

Open [Tetris](/games/tetris) for solo play or autonomous Ollama play. Use the arrow keys to move and soft-drop, X/Z or the up arrow to rotate, Space to hard-drop, and C or Shift to hold. The playfield includes a ghost piece, hold slot, next queue, score, lines and levels. Completed rows highlight for one second before clearing in both play modes. On-screen controls are also available.

The agent searches reachable placements using the deterministic seven-bag queue, hold and wall kicks. Fast play uses a shallow beam search. **Extended thinking** enables deeper search and Ollama thinking on supported models. The search favors line clears, low stacks and fewer holes. It is bounded and heuristic, so it cannot guarantee perfect play for every sequence. Each locked piece and its action path are saved to MongoDB for replay.

### 2048

Open [2048](/games/2048) to slide and merge tiles. Use arrow keys, WASD, on-screen controls or swipes. Choose AI autoplay to let an Ollama model play. Pause, step, adjust speed, undo or restart. The agent can choose among legal moves using Easy, Medium or Hard guidance. Hard uses a heuristic lookahead over possible tile spawns. Continue playing after reaching 2048 until no moves remain.

Choose **Adaptive** or **Classic** under Decision strategy in 2048 AI autoplay. Classic restores the v0.2.0 policy, using the original shallow heuristic, a fixed 120-second timeout. Extended thinking is optional in both strategies. Adaptive remains the default.

With Extended thinking enabled, the adaptive 2048 agent has an adjustable maximum move time from 10 to 180 seconds. The decision monitor classifies the board as calm, elevated or critical using empty cells, legal directions and the risk of a terminal tile spawn. Calm and elevated boards receive 25% and 55% of the configured time, while critical boards can use the full budget.

The server runs a time-bounded, iterative lookahead over possible tile spawns. Hard mode searches up to 2, 4 or 10 moves according to pressure, retaining only completed search depths. With Extended thinking enabled, Ollama thinking is captured when the selected model advertises support. Search and model generation share the time budget. On timeout or model failure, the best completed search result is used and labeled as an engine fallback. The move log records elapsed time, pressure and completed depth. This is heuristic search, so it cannot guarantee a globally optimal 2048 solution.

Both games show short agent explanations and label rules-based explanations or engine fallbacks when Ollama is unavailable or returns an invalid move. Sessions and moves for all games are stored in MongoDB. The shared **History** screen shows session statistics, board replays, undo events, model breakdowns and expandable model traces. Browser-only Tic-tac-toe matches are imported when that game is opened. Existing browser records remain as a backup.

Ollama traces include the request, returned response, available thinking text and response metadata. Extended thinking is off by default for all games. Enable it in match setup and start a new match to allow longer Ollama reasoning on supported models. Tic-tac-toe applies the setting to both agents. With it off, models return short move explanations and 2048 uses shallow search with a fixed timeout. With it on, adaptive 2048 uses the deeper, risk-based search and time budget. Classic keeps its shallow search. Interrupted streams retain the text received before the interruption. Models may omit thinking or stop at their token/time limits, so unavailable text cannot be recovered. Engine fallbacks are labeled. A move is displayed only after its database write succeeds; a failed save can be retried.

### Live agent controls

During AI vs AI or AI autoplay, pause before editing agent settings. Attempts to edit while playback is running show a pause-first message. While paused, change thinking, model, difficulty, strategy, time budget or playback speed as available, then select **Apply to current game** and resume. The board is preserved. Changing between human and agent play modes requires a new game. Pause, resume and settings changes are recorded in the session history.

## Project layout

- `app/page.tsx` — landing page and game library
- `app/games/tic-tac-toe/`, `app/games/2048/` and `app/games/tetris/` — game screens
- `app/api/` — local model discovery and game-specific move endpoints
- `lib/tic-tac-toe/`, `lib/2048/` and `lib/tetris/` — rules, move selection and tests
- `lib/pong/` — fixed-step physics and interception planning
- `lib/chess/` — chess rules and agent search
- `lib/minesweeper/` — minefield rules and visible-clue deduction
- `lib/ollama.ts` — server-side Ollama connection and streaming trace capture
- `lib/persistence/` — MongoDB sessions, events, statistics and save handling
- `app/history/` — shared history and session review
- `components/` — shared navigation and branding

## Checks

```bash
npm run test
npm run lint
npx tsc --noEmit
npm run build
```

### MongoDB integration check

Run the app against a dedicated verification database, then run the smoke test in another shell.

```bash
MONGODB_DB=gridmind_verify_local npm run start -- --port 3002
GRIDMIND_TEST_DB=gridmind_verify_local GRIDMIND_TEST_URL=http://127.0.0.1:3002 npm run test:db
```

The test deletes only the sessions and events it creates. Build first with `npm run build`. If using a non-default MongoDB URI, set `MONGODB_URI` for both commands.

## Agent rooms

Open [Next door](/rooms) and press **Start chat** or **Step**. Lumi and Nori take turns texting from separate rooms. Each speaker receives up to 16 recent messages and chooses a reaction and reply through local Ollama. Select a name to see that phone’s perspective.

**Debug** pauses the chat. Choose a preset or custom topic, set a model per room, change pacing, or enable extended thinking. Applying a new topic clears the current transcript. The current thread and settings persist in this browser independently of the game database. Reloading leaves the conversation paused. Model errors pause the exchange for retry.

## Office

Open [The office](/office) to watch Lumi and Nori complete writing assignments using local Ollama models. Start a shift to process the sample queue, or add your own tasks and assign each to an employee. Completed assignments can be opened from the queue. Office settings select each model and optional extended thinking. The queue and results are saved in browser storage. Tasks produce text and do not perform external actions.

The Office now includes a WebGL 3D scene. Employees roam and play during free time, run to their assigned desks, and begin Ollama writing tasks after arriving. Use the camera controls to rotate and zoom. WebGL support is required for the scene.

The expanded office has 40 workstations across a decorated floor, with two assigned employee desks and 38 empty desks. The camera can focus on the employees or show the full floor.

Office workstations are scattered across the floor using a fixed random seed. This keeps the layout stable across reloads while leaving walking space around each desk.

Office characters use detailed camera-facing chibi artwork with standing, walking, and seated typing poses. The office geometry, navigation, lighting, and camera remain 3D.

The office loads Blender-exported reference-textured relief models with skeletal pose motion. Walking, typing, and play use matching pose meshes. These are stylized 2.5D models, with limited depth around the sides and back. Blender source scripts are in `scripts/blender`.
