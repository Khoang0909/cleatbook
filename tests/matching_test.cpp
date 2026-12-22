#include <gtest/gtest.h>

#include <algorithm>
#include <cstdint>
#include <limits>
#include <optional>
#include <random>
#include <vector>

#include "orderbook/order_book.hpp"

namespace ob {
namespace {

constexpr UserId kMaker{1};
constexpr UserId kTaker{2};

Order buy(std::uint64_t id, Price price, Quantity quantity, UserId owner = kMaker) {
  return {OrderId{id}, owner, Side::Buy, price, quantity};
}

Order sell(std::uint64_t id, Price price, Quantity quantity, UserId owner = kMaker) {
  return {OrderId{id}, owner, Side::Sell, price, quantity};
}

MarketOrder market(std::uint64_t id, Side side, Quantity quantity) {
  return {OrderId{id}, kTaker, side, quantity};
}

Trade trade(std::uint64_t maker, std::uint64_t taker, Side taker_side, Price price,
            Quantity quantity) {
  return {OrderId{maker}, OrderId{taker}, kMaker, kTaker, taker_side, price, quantity};
}

using Trades = std::vector<Trade>;

void rest_all(OrderBook& book, const std::vector<Order>& orders) {
  for (const Order& order : orders) ASSERT_EQ(book.add(order), AddResult::Added);
}

void expect_result(const SubmitResult& result, const Trades& trades, Quantity filled,
                   Quantity rested, Quantity cancelled) {
  EXPECT_EQ(result.status, SubmitStatus::Accepted);
  EXPECT_EQ(result.trades, trades);
  EXPECT_EQ(result.filled, filled);
  EXPECT_EQ(result.rested, rested);
  EXPECT_EQ(result.cancelled, cancelled);
}

TEST(Matching, LimitThatDoesNotCrossRests) {
  OrderBook book;
  rest_all(book, {buy(1, 45, 10), sell(2, 55, 10)});

  expect_result(book.submit_limit(buy(3, 54, 5, kTaker)), {}, 0, 5, 0);
  expect_result(book.submit_limit(sell(4, 55, 5, kTaker)), {}, 0, 5, 0);
  EXPECT_EQ(book.best_bid(), 54);
  EXPECT_EQ(book.best_ask(), 55);
  EXPECT_EQ(*book.find(OrderId{3}), buy(3, 54, 5, kTaker));
}

TEST(Matching, LimitTradesAtItsExactLimit) {
  OrderBook book;
  rest_all(book, {buy(1, 45, 10), sell(2, 55, 10)});

  expect_result(book.submit_limit(buy(3, 55, 10, kTaker)), {trade(2, 3, Side::Buy, 55, 10)}, 10, 0,
                0);
  expect_result(book.submit_limit(sell(4, 45, 10, kTaker)), {trade(1, 4, Side::Sell, 45, 10)}, 10,
                0, 0);
  EXPECT_TRUE(book.empty());
}

TEST(Matching, TakerGetsTheRestingPrice) {
  OrderBook book;
  rest_all(book, {buy(1, 45, 10), sell(2, 55, 10)});

  expect_result(book.submit_limit(buy(3, 70, 4, kTaker)), {trade(2, 3, Side::Buy, 55, 4)}, 4, 0, 0);
  expect_result(book.submit_limit(sell(4, 20, 4, kTaker)), {trade(1, 4, Side::Sell, 45, 4)}, 4, 0,
                0);
}

TEST(Matching, OldestOrderAtAPriceTradesFirst) {
  OrderBook book;
  rest_all(book, {sell(9, 55, 5), sell(3, 55, 5), sell(6, 55, 5)});

  expect_result(book.submit_limit(buy(10, 55, 12, kTaker)),
                {trade(9, 10, Side::Buy, 55, 5), trade(3, 10, Side::Buy, 55, 5),
                 trade(6, 10, Side::Buy, 55, 2)},
                12, 0, 0);
}

TEST(Matching, BestPriceTradesFirst) {
  OrderBook book;
  rest_all(book, {sell(1, 60, 5), sell(2, 55, 5), buy(3, 40, 5), buy(4, 45, 5)});

  expect_result(book.submit_limit(buy(5, 60, 6, kTaker)),
                {trade(2, 5, Side::Buy, 55, 5), trade(1, 5, Side::Buy, 60, 1)}, 6, 0, 0);
  expect_result(book.submit_limit(sell(6, 40, 6, kTaker)),
                {trade(4, 6, Side::Sell, 45, 5), trade(3, 6, Side::Sell, 40, 1)}, 6, 0, 0);
}

TEST(Matching, PartlyFilledMakerKeepsItsPlace) {
  OrderBook book;
  rest_all(book, {sell(1, 55, 10), sell(2, 55, 10)});

  expect_result(book.submit_limit(buy(3, 55, 4, kTaker)), {trade(1, 3, Side::Buy, 55, 4)}, 4, 0, 0);
  EXPECT_EQ(book.find(OrderId{1})->quantity, 6u);
  EXPECT_EQ(book.level(Side::Sell, 55).total_quantity(), 16u);

  expect_result(book.submit_limit(buy(4, 55, 7, kTaker)),
                {trade(1, 4, Side::Buy, 55, 6), trade(2, 4, Side::Buy, 55, 1)}, 7, 0, 0);
}

TEST(Matching, SweepStopsAtTheLimitAndRestsTheRemainder) {
  OrderBook book;
  rest_all(book, {sell(1, 50, 5), sell(2, 52, 5), sell(3, 54, 5)});

  expect_result(book.submit_limit(buy(4, 53, 20, kTaker)),
                {trade(1, 4, Side::Buy, 50, 5), trade(2, 4, Side::Buy, 52, 5)}, 10, 10, 0);
  EXPECT_EQ(*book.find(OrderId{4}), buy(4, 53, 10, kTaker));
  EXPECT_EQ(book.level(Side::Buy, 53).total_quantity(), 10u);
  EXPECT_EQ(book.best_bid(), 53);
  EXPECT_EQ(book.best_ask(), 54);
}

TEST(Matching, MarketOrderFillsAcrossPrices) {
  OrderBook book;
  rest_all(book, {buy(1, kMinPrice, 5), buy(2, 45, 5), sell(3, 55, 5), sell(4, kMaxPrice, 5)});

  expect_result(book.submit_market(market(5, Side::Buy, 8)),
                {trade(3, 5, Side::Buy, 55, 5), trade(4, 5, Side::Buy, kMaxPrice, 3)}, 8, 0, 0);
  expect_result(book.submit_market(market(6, Side::Sell, 8)),
                {trade(2, 6, Side::Sell, 45, 5), trade(1, 6, Side::Sell, kMinPrice, 3)}, 8, 0, 0);
}

TEST(Matching, MarketRemainderIsCancelled) {
  OrderBook book;
  rest_all(book, {sell(1, 55, 5)});

  expect_result(book.submit_market(market(2, Side::Buy, 8)), {trade(1, 2, Side::Buy, 55, 5)}, 5, 0,
                3);
  EXPECT_TRUE(book.empty());
  EXPECT_EQ(book.best_bid(), std::nullopt);
}

TEST(Matching, MarketOrderOnAnEmptyBook) {
  OrderBook book;
  expect_result(book.submit_market(market(1, Side::Buy, 8)), {}, 0, 0, 8);
  expect_result(book.submit_market(market(2, Side::Sell, 8)), {}, 0, 0, 8);
  EXPECT_TRUE(book.empty());
}

TEST(Matching, CancelAfterFills) {
  OrderBook book;
  rest_all(book, {sell(1, 55, 5), sell(2, 55, 5)});
  expect_result(book.submit_market(market(3, Side::Buy, 7)),
                {trade(1, 3, Side::Buy, 55, 5), trade(2, 3, Side::Buy, 55, 2)}, 7, 0, 0);

  EXPECT_EQ(book.cancel(OrderId{1}), std::nullopt);
  EXPECT_EQ(book.cancel(OrderId{2}), sell(2, 55, 3));
  EXPECT_EQ(book.level(Side::Sell, 55).total_quantity(), 0u);
  EXPECT_EQ(book.best_ask(), std::nullopt);
}

TEST(Matching, RejectedOrdersChangeNothing) {
  OrderBook book;
  rest_all(book, {sell(1, 55, 5)});
  const auto expect_rejected = [&](const SubmitResult& result, SubmitStatus status) {
    EXPECT_EQ(result.status, status);
    EXPECT_TRUE(result.trades.empty());
    EXPECT_EQ(result.filled + result.rested + result.cancelled, 0u);
    EXPECT_EQ(book.size(), 1u);
    EXPECT_EQ(*book.find(OrderId{1}), sell(1, 55, 5));
  };

  expect_rejected(book.submit_limit(buy(2, kMaxPrice + 1, 5)), SubmitStatus::InvalidPrice);
  expect_rejected(book.submit_limit(sell(2, kMinPrice - 1, 5)), SubmitStatus::InvalidPrice);
  expect_rejected(book.submit_limit(buy(2, 55, 0)), SubmitStatus::InvalidQuantity);
  expect_rejected(book.submit_market(market(2, Side::Buy, 0)), SubmitStatus::InvalidQuantity);
  expect_rejected(book.submit_limit(buy(1, 55, 5)), SubmitStatus::DuplicateId);
  expect_rejected(book.submit_market(market(1, Side::Buy, 5)), SubmitStatus::DuplicateId);
}

TEST(Matching, LargestQuantity) {
  constexpr Quantity kMax = std::numeric_limits<Quantity>::max();
  OrderBook book;
  rest_all(book, {sell(1, 55, kMax), sell(2, 55, kMax)});

  expect_result(book.submit_market(market(3, Side::Buy, kMax)), {trade(1, 3, Side::Buy, 55, kMax)},
                kMax, 0, 0);
  EXPECT_EQ(book.level(Side::Sell, 55).total_quantity(), kMax);
}

// Matches by scanning a list of orders kept in arrival order.
class SimpleModel {
 public:
  bool contains(OrderId id) const { return find(id) != orders_.end(); }

  std::optional<Order> cancel(OrderId id) {
    const auto it = find(id);
    if (it == orders_.end()) return std::nullopt;
    const Order order = *it;
    orders_.erase(it);
    return order;
  }

  SubmitResult submit(Order taker, bool is_market) {
    SubmitResult result;
    while (taker.quantity > 0) {
      auto best = orders_.end();
      for (auto it = orders_.begin(); it != orders_.end(); ++it) {
        if (it->side == taker.side) continue;
        const bool buying = taker.side == Side::Buy;
        if (!is_market && (buying ? it->price > taker.price : it->price < taker.price)) continue;
        if (best == orders_.end() || (buying ? it->price < best->price : it->price > best->price)) {
          best = it;
        }
      }
      if (best == orders_.end()) break;
      const Quantity quantity = std::min(taker.quantity, best->quantity);
      result.trades.push_back(
          {best->id, taker.id, best->owner, taker.owner, taker.side, best->price, quantity});
      result.filled += quantity;
      taker.quantity -= quantity;
      best->quantity -= quantity;
      if (best->quantity == 0) orders_.erase(best);
    }
    (is_market ? result.cancelled : result.rested) = taker.quantity;
    if (!is_market && taker.quantity > 0) orders_.push_back(taker);
    return result;
  }

  std::vector<Order> at(Side side, Price price) const {
    std::vector<Order> found;
    for (const Order& order : orders_) {
      if (order.side == side && order.price == price) found.push_back(order);
    }
    return found;
  }

 private:
  std::vector<Order>::const_iterator find(OrderId id) const {
    return std::find_if(orders_.begin(), orders_.end(),
                        [id](const Order& order) { return order.id == id; });
  }

  std::vector<Order> orders_;
};

void expect_same_book(const OrderBook& book, const SimpleModel& model) {
  std::size_t size = 0;
  std::optional<Price> bid;
  std::optional<Price> ask;
  for (Price price = kMinPrice; price <= kMaxPrice; ++price) {
    for (const Side side : {Side::Buy, Side::Sell}) {
      const PriceLevel& level = book.level(side, price);
      const std::vector<Order> expected = model.at(side, price);
      ASSERT_EQ(std::vector<Order>(level.orders().begin(), level.orders().end()), expected);
      std::uint64_t total = 0;
      for (const Order& order : expected) total += order.quantity;
      ASSERT_EQ(level.total_quantity(), total);
      size += expected.size();
      if (expected.empty()) continue;
      if (side == Side::Buy) bid = price;
      if (side == Side::Sell && !ask) ask = price;
    }
  }
  ASSERT_EQ(book.size(), size);
  ASSERT_EQ(book.best_bid(), bid);
  ASSERT_EQ(book.best_ask(), ask);
  if (bid && ask) ASSERT_LT(*bid, *ask);
}

TEST(Matching, AgreesWithSimpleModel) {
  OrderBook book;
  SimpleModel model;
  std::mt19937 rng(2024);
  const auto pick = [&rng](std::uint32_t count) {
    return static_cast<std::uint32_t>(rng() % count);
  };

  int trades = 0;
  for (int step = 0; step < 5000; ++step) {
    SCOPED_TRACE(step);
    const OrderId id{pick(300)};
    const std::uint32_t action = pick(10);
    if (action < 3) {
      ASSERT_EQ(book.cancel(id), model.cancel(id));
    } else {
      const bool is_market = action == 3;
      // Prices near the middle, so that orders often meet.
      const Order order{id, UserId{pick(5)}, pick(2) == 0 ? Side::Buy : Side::Sell,
                        40 + static_cast<Price>(pick(20)), 1 + pick(100)};
      const SubmitResult result =
          is_market ? book.submit_market({order.id, order.owner, order.side, order.quantity})
                    : book.submit_limit(order);
      if (model.contains(id)) {
        ASSERT_EQ(result.status, SubmitStatus::DuplicateId);
      } else {
        const SubmitResult expected = model.submit(order, is_market);
        ASSERT_EQ(result.status, SubmitStatus::Accepted);
        ASSERT_EQ(result.trades, expected.trades);
        ASSERT_EQ(result.filled, expected.filled);
        ASSERT_EQ(result.rested, expected.rested);
        ASSERT_EQ(result.cancelled, expected.cancelled);
        ASSERT_EQ(std::uint64_t{result.filled} + result.rested + result.cancelled, order.quantity);
        trades += static_cast<int>(result.trades.size());
      }
    }
    ASSERT_NO_FATAL_FAILURE(expect_same_book(book, model));
  }
  EXPECT_GT(trades, 1000);
}

}  // namespace
}  // namespace ob
