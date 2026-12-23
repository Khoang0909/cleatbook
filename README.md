# Cleatbook

A play-money sports prediction market, planned on top of a C++20 limit order book and matching engine.

**[Try the clickable mockup](https://khoang0909.github.io/cleatbook/)** of the planned trading screen. It is a design demo with made-up games and prices, and it does not run on the C++ engine, which is still being built.

**Status: early.** The build, test and CI setup is done; the engine itself is being written now. Planned: price-time priority, limit and market orders, O(1) cancels, unit tests and latency benchmarks, then live market features and an AI market maker (see Roadmap).

## Design

[![A Cleatbook game page: the field is split between the Eagles at 62 and the Cowboys at 38, with an order form beside it](docs/design-preview.png)](https://www.figma.com/community/file/1717392594263975172)

**[Open the design on Figma Community](https://www.figma.com/community/file/1717392594263975172)**: the main screens on desktop and phone, plus the style guide and logo. The games, prices and players are sample data, and Cleatbook is not affiliated with the NFL or its teams.

## Build and test

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
# with AddressSanitizer + UBSan (runs in CI on Linux; hangs locally on macOS 26 with Apple clang):
cmake -S . -B build-asan -DOB_SANITIZE=ON && cmake --build build-asan -j && ctest --test-dir build-asan
```

## Market rules

[docs/market-rules.md](docs/market-rules.md) is a draft of how the play-money market works, with a worked example from order to payout. It opens with the choices still to be made.

## Roadmap

**Rules**

- [x] Price units (whole numbers from 1 to 99, paying 100) and order ownership (an account id on every order)
- [x] Weekly seasons, with everyone reset to 10,000 points and open bets finishing in the old season
- [ ] Agree the rest of the [market rules](docs/market-rules.md)

**Engine**

- [x] CMake + GoogleTest + CI (plain and sanitizer builds)
- [ ] Order types, price levels, add / cancel (O(1) cancel by order id)
- [ ] Matching: limit + market orders, price-time priority, partial fills, trade events
- [ ] Order ownership: account id on orders and trades, no trading with yourself
- [ ] Benchmarks: throughput and p50/p99 latency per operation
- [ ] Concurrency: order gateway thread → engine thread via a lock-free SPSC queue (TSan in CI)
- [ ] Replay a real or synthetic market-data file; results in this README

**Play-money market** (starts only after benchmarks and concurrency are done)

- [ ] Accounts and settlement ledger in Postgres: starting balances, and funds reserved for open orders and released on fill or cancel
- [ ] YES/NO contracts and positions, with tests that points are never created or lost
- [ ] Caps on what a player can lose or hold in one market, checked before an order reaches the book
- [ ] Market life cycle: open, pause, close, one book per market
- [ ] Payouts: final result, tie, postponed, cancelled; results confirmed by hand at first
- [ ] Weekly seasons, a leaderboard ranked by profit, and badges

**Live market features**

- [ ] WebSocket stream of book depth and trades
- [ ] Load test with many simulated clients
- [ ] Dashboard: price chart, depth and trade tape
- [ ] Replay of a recorded game's orders
- [ ] Game schedule and results feed, replacing results entered by hand (a guess, to be confirmed)
- [ ] Trading while a game is being played (a guess; still an open choice in the rules)

**AI market maker**

- [ ] Baseline bot: an ordinary account quoting both sides around a fair value from live odds, with inventory limits (check the odds API's terms first)
- [ ] AI that adjusts the fair value from news and explains each quote; risk caps stay in code, outside the AI's control
- [ ] Compare the AI with the baseline on replayed games
- [ ] Log tokens and cost for each AI decision
