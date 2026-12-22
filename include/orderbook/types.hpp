#pragma once

#include <cstdint>

namespace ob {

// Distinct types, so an order id can't be passed where a user id is expected.
enum class OrderId : std::uint64_t {};
enum class UserId : std::uint64_t {};

// Whole play-money cents per contract. A contract pays kPayout if the outcome
// happens and 0 if not, so the price reads as a percent chance and only prices
// strictly between 0 and kPayout can trade.
using Price = std::int32_t;
inline constexpr Price kPayout = 100;
inline constexpr Price kMinPrice = 1;
inline constexpr Price kMaxPrice = kPayout - 1;

// Number of contracts.
using Quantity = std::uint32_t;

// Sides of the YES contract. Buying NO at p is selling YES at kPayout - p, so
// one book serves both halves of a yes/no market.
enum class Side : std::uint8_t { Buy, Sell };

// A limit order. `owner` is an opaque account id: the book stores it and hands
// it back, and never checks it.
struct Order {
  OrderId id{};
  UserId owner{};
  Side side{};
  Price price{};
  Quantity quantity{};

  bool operator==(const Order&) const = default;
};

// An order with no price limit. It takes what is available and never rests.
struct MarketOrder {
  OrderId id{};
  UserId owner{};
  Side side{};
  Quantity quantity{};
};

// One match. The maker was resting in the book and sets the price; the taker is
// the incoming order.
struct Trade {
  OrderId maker_id{};
  OrderId taker_id{};
  UserId maker_owner{};
  UserId taker_owner{};
  Side taker_side{};
  Price price{};
  Quantity quantity{};

  bool operator==(const Trade&) const = default;
};

}  // namespace ob
