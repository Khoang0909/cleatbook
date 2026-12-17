# Cleatbook

A play-money sports prediction market built on a C++20 limit order book and matching engine. The engine has price-time priority, limit and market orders and cancels, with unit tests and latency benchmarks. Live market features and an AI market maker come later (see Roadmap).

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
