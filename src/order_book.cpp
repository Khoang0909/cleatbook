#include "orderbook/order_book.hpp"

#include <algorithm>
#include <stdexcept>

namespace ob {

namespace {

bool is_valid_price(Price price) { return price >= kMinPrice && price <= kMaxPrice; }

}  // namespace

AddResult OrderBook::add(const Order& order) {
  if (!is_valid_price(order.price)) return AddResult::InvalidPrice;
  if (order.quantity == 0) return AddResult::InvalidQuantity;
  if (index_.contains(order.id)) return AddResult::DuplicateId;

  const bool is_buy = order.side == Side::Buy;
  if (is_buy ? order.price >= best_ask_ : order.price <= best_bid_) {
    return AddResult::WouldCross;
  }

  // Both allocations happen before the level changes, so if either throws the
  // book is untouched. splice doesn't throw and keeps the iterator valid.
  std::list<Order> node{order};
  index_.emplace(order.id, node.begin());

  PriceLevel& level = side_levels(order.side)[order.price];
  level.orders_.splice(level.orders_.end(), node);
  level.total_quantity_ += order.quantity;

  if (is_buy) {
    best_bid_ = std::max(best_bid_, order.price);
  } else {
    best_ask_ = std::min(best_ask_, order.price);
  }
  return AddResult::Added;
}

std::optional<Order> OrderBook::cancel(OrderId id) {
  const auto entry = index_.find(id);
  if (entry == index_.end()) return std::nullopt;

  const Order order = *entry->second;
  PriceLevel& level = side_levels(order.side)[order.price];
  level.orders_.erase(entry->second);
  level.total_quantity_ -= order.quantity;
  index_.erase(entry);

  // Only moves when the best level just emptied.
  if (order.side == Side::Buy) {
    while (best_bid_ > 0 && bids_[best_bid_].empty()) --best_bid_;
  } else {
    while (best_ask_ < kPayout && asks_[best_ask_].empty()) ++best_ask_;
  }
  return order;
}

const Order* OrderBook::find(OrderId id) const {
  const auto entry = index_.find(id);
  return entry == index_.end() ? nullptr : &*entry->second;
}

std::optional<Price> OrderBook::best_bid() const {
  if (best_bid_ == 0) return std::nullopt;
  return best_bid_;
}

std::optional<Price> OrderBook::best_ask() const {
  if (best_ask_ == kPayout) return std::nullopt;
  return best_ask_;
}

const PriceLevel& OrderBook::level(Side side, Price price) const {
  if (!is_valid_price(price)) throw std::out_of_range("ob::OrderBook::level: price");
  return (side == Side::Buy ? bids_ : asks_)[price];
}

}  // namespace ob
