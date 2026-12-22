# Cleatbook

A play-money sports prediction market, planned on top of a C++20 limit order book and matching engine.

**Status: early.** The build, test and CI setup is done; the engine itself is being written now. Planned: price-time priority, limit and market orders, O(1) cancels, unit tests and latency benchmarks, then live market features and an AI market maker (see Roadmap).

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
- [ ] Agree the rest of the [market rules](docs/market-rules.md)

**Engine**

- [x] CMake + GoogleTest + CI (plain and sanitizer builds)
- [ ] Order types, price levels, add / cancel (O(1) cancel by order id)
- [ ] Matching: limit + market orders, price-time priority, partial fills, trade events
- [ ] Order ownership: account id on orders and trades, no trading with yourself
- [ ] Benchmarks: throughput and p50/p99 latency per operation
- [ ] Concurrency: order gateway thread → engine thread via a lock-free SPSC queue (TSan in CI)
- [ ] Replay a real or synthetic market-data file; results in this README

**Play-money market**

- [ ] Accounts: starting balances, funds reserved for open orders, released on fill or cancel
- [ ] YES/NO contracts and positions, with tests that points are never created or lost
- [ ] Market life cycle: open, pause, close, one book per market
- [ ] Payouts: final result, tie, postponed, cancelled; results confirmed by hand at first

**Live market features** (scope is a guess, to be confirmed)

- [ ] Server that accepts orders and streams prices, trades and balances
- [ ] Web page to browse games, trade and see positions
- [ ] Game schedule and results feed, replacing results entered by hand
- [ ] Trading while a game is being played

**AI market maker** (scope is a guess, to be confirmed)

- [ ] Baseline bot: an ordinary account quoting both sides around a fixed estimate, with position limits
- [ ] AI estimate of each game's chances to set the quotes, falling back to the baseline when it fails
- [ ] Simulated games to compare it with the baseline: profit or loss, spread and time quoted
