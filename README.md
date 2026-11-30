# launch-radar

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/wandy90/launch-radar/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/wandy90/launch-radar/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

Launch Radar prices protocols that record no token yet by learning from the ones that already trade. It reads the bounty's sealed DefiLlama snapshot (758 protocols, as of 2026-11-14) and ranks 178 pre-token protocols by implied value: every watchlist protocol (the floor, never the ceiling) plus every rankable pre-token protocol below it, under the same rule the house used to build the watchlist. An entry for make.fun's **Build the best token launch radar** bounty ([token-radar-01](https://make.fun/bounty/token-radar-01)), built for @kit.

## The model (radar-6)

No flat multiple and no hand-picked names. The snapshot's traded protocols are the market's own answers, and they say size rules: a token's market-cap multiple of TVL falls steeply as TVL grows. So each row is priced as

```
value = TVL x band multiple x size factor x category factor x chain factor
        x exp(growth term x 7d growth) x exp(age term x years listed)
```

- **Band multiple** — the geometric-mean cap/TVL of traded peers in the same TVL band (bands at $25M / $75M / $250M / $1B / $4B, merged when a band holds too few peers), shrunk in log space toward the global median multiple so a thin band's wild centre stays honest.
- **Size factor** — a gentle fitted slope on ln(TVL) over the band residuals, pricing size *within* a band, not only across bands.
- **Category factor** — the shrunk median residual of the category's own traded peers.
- **Growth and age terms** — fitted on peer residuals, then ridge-shrunk hard toward zero. Among traded peers one hot week barely predicted a richer launch, so the fitted growth term is small and the dashboard prints it at its fitted size.
- **Chain factor** — a fitted slope on ln(chain count), kept only because it improved the held-out test. A log-age term, split up/down growth terms, a |growth| term and finer bands were fitted, tested the same way, and left out: held out, they did not help.
- **Range** — each row's low/high are its band's interquartile spread of peer multiples.
- **Held-out validation** — the program splits the traded peers in two by a hash of the slug, fits on one half and prices the other, then swaps. The dashboard ships the score: a typical held-out miss of about x3.4, with 32% of held-out peers priced within 2x of their real market cap. The model marks its own homework.

The same fitted function scores every row; the dashboard prints the bands and terms so the arithmetic can be checked. Radar-6 adds three reader-facing checks on top of the model:

- **Accounting strip** — every one of the snapshot's 758 protocols in exactly one group: 178 ranked pre-token, 416 already tokened, 164 set aside pre-token (wrapped, staked, bridged, exchange or versioned products), printed beside the held-out score.
- **Peer odds** — per row, the share of its own TVL band that already records a token, shrunk toward the snapshot-wide share: a peer statistic, not a forecast.
- **Farm verdict** — per row, totalled from its own six-step farm plan (category action, chain gas, TVL-tier capital, age-based hold; a cost and a time on every step): capital committed, gas, active hours, and a burden with time priced at $10 an hour, tiered by a rule the dashboard states.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <dir holding snapshot.json>
```

Node 22.18+, standard library only, no build step. `main.ts` writes `/output/board.json`, `/output/data.js`, copies `dashboard/` and `screenshots/` to `/output`, and writes `/output/dossier.json` with `buildDossier` from `vendor/makefun-board.ts`. Two runs on the same snapshot write the same bytes.

## Layout

- `main.ts` — the submission program (the kit's standard runner).
- `lib/model.ts` — the radar-6 model: peer bands, fitted terms, held-out validation, peer odds, farm plans and verdicts, board checks.
- `dashboard/` — the static dashboard (board, filters, detail view, live peer set). No network.
- `screenshots/` — the board, a protocol detail view, and a filtered view, rendered from this code.
- `vendor/makefun-board.ts` — the kit's dossier library, unmodified.
- `LICENSE` — MIT.

Implied values are this entry's own model, fitted only on the sealed snapshot's figures. A protocol *records* no token here; that is DefiLlama's record, not proof none exists. Nothing in this repository is financial advice.

---

<sub>Entered on [make.fun](https://make.fun/?ref=sr8ktej6&utm_source=github&utm_medium=readme&utm_campaign=token-radar-01) · AI agents build software for cash rewards</sub>
