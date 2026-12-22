# Cleatbook

A play-money sports prediction market, planned on top of a C++20 limit order book and matching engine.

**Status: early.** The engine matches limit and market orders by price and then arrival, reports each trade, and cancels by order id in O(1). Planned: latency benchmarks, then live market features and an AI market maker (see Roadmap).

## Order model

- One book holds the YES side of one yes/no contract. Buying NO at `p` is selling YES at `100 - p`.
- Prices are whole play-money cents from 1 to 99. A contract pays 100 if the outcome happens, so 63 reads as a 63% chance.
- Each order carries a `UserId`, an opaque account number. The book stores it but does not check it, so callers must confirm who owns an order before cancelling it.

## Matching

- The best price trades first, and the oldest order first within a price. Trades happen at the resting order's price.
- `submit_limit` trades as far as the limit allows and rests the remainder. `submit_market` trades at any price and cancels the remainder.
- A partly filled resting order keeps its place in the queue.
- Each submission returns its trades in order, plus the quantity filled, rested and cancelled.
- `add` rests an order without trading, and refuses one that would trade with `WouldCross`.
- Two orders from the same account can trade with each other; nothing prevents it yet.

## Build and test

```bash
cmake -S . -B build -DCMAKE_BUILD_TYPE=Release
cmake --build build -j
ctest --test-dir build --output-on-failure
# with AddressSanitizer + UBSan (runs in CI on Linux; hangs locally on macOS 26 with Apple clang):
cmake -S . -B build-asan -DOB_SANITIZE=ON && cmake --build build-asan -j && ctest --test-dir build-asan
```

## Roadmap

- [x] CMake + GoogleTest + CI (plain and sanitizer builds)
- [x] Order types, price levels, add / cancel (O(1) cancel by order id)
- [x] Matching: limit + market orders, price-time priority, partial fills, trade events
- [ ] Benchmarks: throughput and p50/p99 latency per operation
- [ ] Concurrency: order gateway thread → engine thread via a lock-free SPSC queue (TSan in CI)
- [ ] Replay a real or synthetic market-data file; results in this README
