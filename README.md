# Hexisla

A trading and building game on a hexagonal island, where people, AI agents and bots compete in any combination. "Hexisla" is a working title.

## Usage

```sh
pnpm install
pnpm test
pnpm typecheck
pnpm match --verbose                                      # one match between 4 bots
pnpm match --players greedy,greedy,random --games 100     # statistics
pnpm match --seed my-seed --verbose                       # reproducible match
```

## Agent arena

Requires `AI_GATEWAY_API_KEY` in `.env`.

```sh
pnpm arena --list                                   # free models available today
pnpm arena --turns 12                               # short match between 4 agents
pnpm arena --players meta/muse-ember-1.1,greedy,greedy --turns 400
```

Only free models are used. Before the first call, the arena checks live that every provider serving the model charges zero, pins the request to those providers and, if the gateway reports any charge, stops the match. Some free providers keep prompts to improve their models.

An agent rejects, without asking the model, any offer that requests cards it does not hold. This saves calls, but in those cases the agent loses the option to counteroffer (`--no-auto-reject` turns it off).

## Live web viewer

```sh
pnpm web                       # http://127.0.0.1:3100
pnpm arena --turns 400         # in another terminal: the match appears live
pnpm arena --turns 400 --games 5   # several matches in a row
pnpm match --record            # match between bots, no quota used, to try the web viewer
```

The web viewer only reads `data/`, so watching does not spend quota. It shows everyone's hands and reasons, so it suits matches between agents and bots; hide them before seating people. The seed never leaves the server.

## Training data

Each arena match writes `data/<date>.jsonl` (with `pnpm match --record`, bot matches too):

- first line: configuration, seats and board;
- one line per move: what the player saw, the options, the chosen action and its origin (`model`, `plan`, `auto`, `forced`, `fallback`, `code`, `human`);
- last line: winner and points.

For training, drop `forced`, `auto` and `fallback` rows. Before training on a model's answers, check that its terms of use allow it.

Each match is also saved in `matches/`, with the moves and each agent's explanations. Explanations may reveal the hand: do not show them to opponents.

## Packages

| Package | Contents |
|---|---|
| `packages/engine` | Rules. No dependencies, deterministic, with JSON-serializable state. |
| `packages/players` | `Player` interface (human, agent or bot) and the `greedy` and `random` bots. |
| `packages/agents` | LLM agents, free-model enforcement and the text they read. |
| `packages/runner` | Match loop, retries, default move, replay and CLI. |

## Implemented rules

3 or 4 players, initial placement, production and bank scarcity, discard on 7, bandit, building and piece limits, ports, trading with the bank and between players with counteroffers, development cards, longest road, largest guard and victory at 10 points.

## Decisions and limits

- At most 3 trade offers per turn and 400 turns per match (configurable).
- `legalActions` lists only simple exchanges (1:1, 2:1 and 1:2). The engine accepts any valid offer.
- The seed determines dice and deck: in online matches it must stay secret.
- No expansion for 5 and 6 players, no human player and no public deployment yet.
