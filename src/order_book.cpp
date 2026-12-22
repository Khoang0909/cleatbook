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
  // book is untouched.
  std::list<Order> node{order};
  index_.emplace(order.id, node.begin());

  rest(node);
  return AddResult::Added;
}

SubmitResult OrderBook::submit_limit(const Order& order) {
  if (!is_valid_price(order.price)) return {.status = SubmitStatus::InvalidPrice};
  return match(order, /*rest_remainder=*/true);
}

SubmitResult OrderBook::submit_market(const MarketOrder& order) {
  const Price worst_price = order.side == Side::Buy ? kMaxPrice : kMinPrice;
  return match({order.id, order.owner, order.side, worst_price, order.quantity},
               /*rest_remainder=*/false);
}

SubmitResult OrderBook::match(const Order& taker, bool rest_remainder) {
  if (taker.quantity == 0) return {.status = SubmitStatus::InvalidQuantity};
  if (index_.contains(taker.id)) return {.status = SubmitStatus::DuplicateId};

  // Work out every trade before changing the book, so that running out of
  // memory can't leave an order half matched with its trades lost.
  SubmitResult result;
  Quantity remaining = taker.quantity;
  const auto take_from = [&](const PriceLevel& level) {
    for (const Order& maker : level.orders_) {
      if (remaining == 0) return;
      const Quantity quantity = std::min(remaining, maker.quantity);
      result.trades.push_back({.maker_id = maker.id,
                               .taker_id = taker.id,
                               .maker_owner = maker.owner,
                               .taker_owner = taker.owner,
                               .taker_side = taker.side,
                               .price = maker.price,
                               .quantity = quantity});
      remaining -= quantity;
    }
  };
  if (taker.side == Side::Buy) {
    for (Price p = best_ask_; p <= taker.price && remaining > 0; ++p) take_from(asks_[p]);
  } else {
    for (Price p = best_bid_; p >= taker.price && remaining > 0; --p) take_from(bids_[p]);
  }
  result.filled = taker.quantity - remaining;

  std::list<Order> node;
  if (remaining > 0 && rest_remainder) {
    node.push_back(taker);
    node.front().quantity = remaining;
    index_.emplace(taker.id, node.begin());
    result.rested = remaining;
  } else {
    result.cancelled = remaining;
  }

  // Nothing from here on allocates.
  for (const Trade& trade : result.trades) fill(trade.maker_id, trade.quantity);
  if (!node.empty()) rest(node);
  return result;
}

void OrderBook::fill(OrderId id, Quantity quantity) {
  Order& order = *index_.find(id)->second;
  if (quantity == order.quantity) {
    cancel(id);
    return;
  }
  order.quantity -= quantity;
  side_levels(order.side)[order.price].total_quantity_ -= quantity;
}

void OrderBook::rest(std::list<Order>& node) {
  const Order& order = node.front();
  PriceLevel& level = side_levels(order.side)[order.price];
  level.total_quantity_ += order.quantity;
  if (order.side == Side::Buy) {
    best_bid_ = std::max(best_bid_, order.price);
  } else {
    best_ask_ = std::min(best_ask_, order.price);
  }
  // splice doesn't throw and keeps the iterator in index_ valid.
  level.orders_.splice(level.orders_.end(), node);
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
