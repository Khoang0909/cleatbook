#pragma once

#include <array>
#include <cstddef>
#include <cstdint>
#include <list>
#include <optional>
#include <unordered_map>
#include <vector>

#include "orderbook/types.hpp"

namespace ob {

enum class AddResult : std::uint8_t {
  Added,
  InvalidPrice,     // outside [kMinPrice, kMaxPrice]
  InvalidQuantity,  // zero
  DuplicateId,      // an order with this id is already resting
  WouldCross,       // would trade against the other side; use submit_limit
};

enum class SubmitStatus : std::uint8_t {
  Accepted,
  InvalidPrice,     // outside [kMinPrice, kMaxPrice]
  InvalidQuantity,  // zero
  DuplicateId,      // an order with this id is already resting
};

// What happened to a submitted order. If accepted, filled + rested + cancelled
// is the submitted quantity; otherwise all three are zero.
struct SubmitResult {
  SubmitStatus status = SubmitStatus::Accepted;
  std::vector<Trade> trades{};  // in execution order
  Quantity filled = 0;
  Quantity rested = 0;
  Quantity cancelled = 0;
};

// All resting orders at one price on one side, oldest first.
class PriceLevel {
 public:
  const std::list<Order>& orders() const { return orders_; }
  std::uint64_t total_quantity() const { return total_quantity_; }
  bool empty() const { return orders_.empty(); }

 private:
  friend class OrderBook;

  std::list<Order> orders_;
  std::uint64_t total_quantity_ = 0;
};

// Resting limit orders for one contract, matched by price and then arrival. The
// best bid is always below the best ask. Orders with the same owner can trade
// with each other. Not thread-safe.
class OrderBook {
 public:
  OrderBook() = default;

  // The id index points into the levels, so a copy would refer to the original.
  OrderBook(const OrderBook&) = delete;
  OrderBook& operator=(const OrderBook&) = delete;

  // Trades as much as the limit price allows and rests the remainder. If it
  // throws, the book is unchanged.
  [[nodiscard]] SubmitResult submit_limit(const Order& order);

  // Trades at any price and cancels the remainder. If it throws, the book is
  // unchanged.
  [[nodiscard]] SubmitResult submit_market(const MarketOrder& order);

  // Rests the order without trading, or refuses it if it would trade. It goes
  // behind every other order at its price. The book is unchanged unless the
  // result is Added. O(1) on average.
  [[nodiscard]] AddResult add(const Order& order);

  // Removes a resting order and returns it, or nullopt if the id is not
  // resting. Any caller may cancel any id, so check ownership first. O(1) on
  // average, plus a scan of at most kMaxPrice levels when the best level empties.
  std::optional<Order> cancel(OrderId id);

  // The resting order, or nullptr. Valid until that order leaves the book.
  const Order* find(OrderId id) const;

  std::optional<Price> best_bid() const;
  std::optional<Price> best_ask() const;

  // The level at a price, which may be empty. Throws std::out_of_range if the
  // price is outside [kMinPrice, kMaxPrice].
  const PriceLevel& level(Side side, Price price) const;

  std::size_t size() const { return index_.size(); }
  bool empty() const { return index_.empty(); }

 private:
  // Prices are few and bounded, so each side is an array indexed by price.
  // Slots 0 and kPayout never hold orders; they mark "no bid" and "no ask".
  using Levels = std::array<PriceLevel, kPayout + 1>;

  Levels& side_levels(Side side) { return side == Side::Buy ? bids_ : asks_; }

  // Matches an order whose price is already valid.
  SubmitResult match(const Order& taker, bool rest_remainder);

  // Takes quantity from a resting order, removing it once nothing is left.
  void fill(OrderId id, Quantity quantity);

  // Moves the one order in `node`, already in index_, to the back of its level.
  void rest(std::list<Order>& node);

  Levels bids_;
  Levels asks_;
  Price best_bid_ = 0;
  Price best_ask_ = kPayout;
  std::unordered_map<OrderId, std::list<Order>::iterator> index_;
};

}  // namespace ob
