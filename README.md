# Cleatbook

A play-money sports prediction market, planned on top of a C++20 limit order book and matching engine.

**[Try the clickable mockup](https://khoang0909.github.io/cleatbook/)** of the planned trading screen. It is a design demo with made-up games and prices, and it does not run on the C++ engine, which is still being built.

**Status: early.** The build, test and CI setup is done; the engine itself is being written now. Planned: price-time priority, limit and market orders, O(1) cancels, unit tests and latency benchmarks, then live market features and an AI market maker (see Roadmap).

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
- [ ] Order types, price levels, add / cancel (O(1) cancel by order id)
- [ ] Matching: limit + market orders, price-time priority, partial fills, trade events
- [ ] Benchmarks: throughput and p50/p99 latency per operation
- [ ] Concurrency: order gateway thread → engine thread via a lock-free SPSC queue (TSan in CI)
- [ ] Replay a real or synthetic market-data file; results in this README
