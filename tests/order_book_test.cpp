#include "orderbook/order_book.hpp"

#include <gtest/gtest.h>

#include <cstdint>
#include <limits>
#include <map>
#include <optional>
#include <random>
#include <stdexcept>
#include <utility>
#include <vector>

namespace ob {
namespace {

constexpr UserId kAlice{1};
constexpr UserId kBob{2};

Order buy(std::uint64_t id, Price price, Quantity quantity = 10, UserId owner = kAlice) {
  return {OrderId{id}, owner, Side::Buy, price, quantity};
}

Order sell(std::uint64_t id, Price price, Quantity quantity = 10, UserId owner = kAlice) {
  return {OrderId{id}, owner, Side::Sell, price, quantity};
}

std::vector<OrderId> ids_at(const OrderBook& book, Side side, Price price) {
  std::vector<OrderId> ids;
  for (const Order& order : book.level(side, price).orders()) ids.push_back(order.id);
  return ids;
}

using Ids = std::vector<OrderId>;

TEST(OrderBook, StartsEmpty) {
  const OrderBook book;
  EXPECT_TRUE(book.empty());
  EXPECT_EQ(book.size(), 0u);
  EXPECT_EQ(book.best_bid(), std::nullopt);
  EXPECT_EQ(book.best_ask(), std::nullopt);
  EXPECT_TRUE(book.level(Side::Buy, 50).empty());
}

TEST(OrderBook, AddStoresEveryField) {
  OrderBook book;
  const Order order = buy(7, 42, 5, kBob);
  ASSERT_EQ(book.add(order), AddResult::Added);

  ASSERT_NE(book.find(OrderId{7}), nullptr);
  EXPECT_EQ(*book.find(OrderId{7}), order);
  EXPECT_EQ(book.size(), 1u);
  EXPECT_EQ(book.best_bid(), 42);
  EXPECT_EQ(book.best_ask(), std::nullopt);
}

TEST(OrderBook, LevelKeepsArrivalOrderAndTotal) {
  OrderBook book;
  ASSERT_EQ(book.add(buy(3, 40, 10)), AddResult::Added);
  ASSERT_EQ(book.add(buy(1, 40, 20, kBob)), AddResult::Added);
  ASSERT_EQ(book.add(buy(2, 40, 30)), AddResult::Added);

  EXPECT_EQ(ids_at(book, Side::Buy, 40), (Ids{OrderId{3}, OrderId{1}, OrderId{2}}));
  EXPECT_EQ(book.level(Side::Buy, 40).total_quantity(), 60u);
}

TEST(OrderBook, LevelTotalExceedsQuantityRange) {
  constexpr Quantity kMax = std::numeric_limits<Quantity>::max();
  OrderBook book;
  ASSERT_EQ(book.add(buy(1, 40, kMax)), AddResult::Added);
  ASSERT_EQ(book.add(buy(2, 40, kMax)), AddResult::Added);
  EXPECT_EQ(book.level(Side::Buy, 40).total_quantity(), 2 * std::uint64_t{kMax});
}

TEST(OrderBook, BestPricesAreHighestBidAndLowestAsk) {
  OrderBook book;
  for (const Order& order : {buy(1, 40), buy(2, 45), buy(3, 42), sell(4, 60), sell(5, 55), sell(6, 58)}) {
    ASSERT_EQ(book.add(order), AddResult::Added);
  }
  EXPECT_EQ(book.best_bid(), 45);
  EXPECT_EQ(book.best_ask(), 55);
}

TEST(OrderBook, PriceLimits) {
  OrderBook book;
  EXPECT_EQ(book.add(buy(1, kMinPrice)), AddResult::Added);
  EXPECT_EQ(book.add(sell(2, kMaxPrice)), AddResult::Added);
  for (const Price price : {kMinPrice - 1, kMaxPrice + 1, -5, std::numeric_limits<Price>::max()}) {
    EXPECT_EQ(book.add(buy(3, price)), AddResult::InvalidPrice) << price;
    EXPECT_EQ(book.add(sell(3, price)), AddResult::InvalidPrice) << price;
    EXPECT_THROW(book.level(Side::Buy, price), std::out_of_range) << price;
  }
  EXPECT_EQ(book.size(), 2u);
}

TEST(OrderBook, RejectsZeroQuantity) {
  OrderBook book;
  EXPECT_EQ(book.add(buy(1, 50, 0)), AddResult::InvalidQuantity);
  EXPECT_TRUE(book.empty());
}

TEST(OrderBook, RejectsDuplicateIdAndKeepsOriginal) {
  OrderBook book;
  ASSERT_EQ(book.add(buy(1, 40)), AddResult::Added);
  EXPECT_EQ(book.add(sell(1, 60, 5, kBob)), AddResult::DuplicateId);

  EXPECT_EQ(*book.find(OrderId{1}), buy(1, 40));
  EXPECT_EQ(book.best_ask(), std::nullopt);
  EXPECT_EQ(book.size(), 1u);
}

TEST(OrderBook, RejectsOrdersThatWouldTrade) {
  OrderBook book;
  ASSERT_EQ(book.add(buy(1, 45)), AddResult::Added);
  ASSERT_EQ(book.add(sell(2, 55)), AddResult::Added);

  EXPECT_EQ(book.add(buy(3, 55)), AddResult::WouldCross);
  EXPECT_EQ(book.add(buy(3, 60)), AddResult::WouldCross);
  EXPECT_EQ(book.add(sell(3, 45)), AddResult::WouldCross);
  EXPECT_EQ(book.add(sell(3, 40)), AddResult::WouldCross);
  EXPECT_EQ(book.size(), 2u);

  EXPECT_EQ(book.add(buy(3, 54)), AddResult::Added);
  EXPECT_EQ(book.best_bid(), 54);
}

TEST(OrderBook, CancelReturnsTheOrder) {
  OrderBook book;
  const Order order = sell(1, 60, 5, kBob);
  ASSERT_EQ(book.add(order), AddResult::Added);

  EXPECT_EQ(book.cancel(OrderId{1}), order);
  EXPECT_TRUE(book.empty());
  EXPECT_EQ(book.find(OrderId{1}), nullptr);
  EXPECT_EQ(book.best_ask(), std::nullopt);
  EXPECT_EQ(book.level(Side::Sell, 60).total_quantity(), 0u);
}

TEST(OrderBook, CancelUnknownOrAlreadyCancelled) {
  OrderBook book;
  EXPECT_EQ(book.cancel(OrderId{1}), std::nullopt);
  ASSERT_EQ(book.add(buy(1, 40)), AddResult::Added);
  ASSERT_TRUE(book.cancel(OrderId{1}).has_value());
  EXPECT_EQ(book.cancel(OrderId{1}), std::nullopt);
}

TEST(OrderBook, CancelFromFrontMiddleAndBack) {
  OrderBook book;
  for (std::uint64_t id = 1; id <= 5; ++id) ASSERT_EQ(book.add(buy(id, 40, 10)), AddResult::Added);

  ASSERT_TRUE(book.cancel(OrderId{3}));
  EXPECT_EQ(ids_at(book, Side::Buy, 40), (Ids{OrderId{1}, OrderId{2}, OrderId{4}, OrderId{5}}));
  ASSERT_TRUE(book.cancel(OrderId{1}));
  ASSERT_TRUE(book.cancel(OrderId{5}));
  EXPECT_EQ(ids_at(book, Side::Buy, 40), (Ids{OrderId{2}, OrderId{4}}));
  EXPECT_EQ(book.level(Side::Buy, 40).total_quantity(), 20u);
  EXPECT_EQ(book.best_bid(), 40);
}

TEST(OrderBook, BestPriceMovesToNextLevelWhenBestEmpties) {
  OrderBook book;
  for (const Order& order : {buy(1, 45), buy(2, 45), buy(3, 20), sell(4, 55), sell(5, 80)}) {
    ASSERT_EQ(book.add(order), AddResult::Added);
  }
  ASSERT_TRUE(book.cancel(OrderId{1}));
  EXPECT_EQ(book.best_bid(), 45);
  ASSERT_TRUE(book.cancel(OrderId{2}));
  EXPECT_EQ(book.best_bid(), 20);
  ASSERT_TRUE(book.cancel(OrderId{4}));
  EXPECT_EQ(book.best_ask(), 80);
}

TEST(OrderBook, ReusedIdJoinsTheBackOfTheQueue) {
  OrderBook book;
  ASSERT_EQ(book.add(buy(1, 40)), AddResult::Added);
  ASSERT_EQ(book.add(buy(2, 40)), AddResult::Added);
  ASSERT_TRUE(book.cancel(OrderId{1}));
  ASSERT_EQ(book.add(buy(1, 40)), AddResult::Added);
  EXPECT_EQ(ids_at(book, Side::Buy, 40), (Ids{OrderId{2}, OrderId{1}}));
}

// Compares the book with a plain map through a long random run.
TEST(OrderBook, AgreesWithSimpleModel) {
  OrderBook book;
  std::map<OrderId, Order> model;
  std::mt19937 rng(12345);
  const auto pick = [&rng](std::uint32_t count) { return static_cast<std::uint32_t>(rng() % count); };

  for (int step = 0; step < 5000; ++step) {
    std::optional<Price> bid;
    std::optional<Price> ask;
    for (const auto& [id, order] : model) {
      if (order.side == Side::Buy && (!bid || order.price > *bid)) bid = order.price;
      if (order.side == Side::Sell && (!ask || order.price < *ask)) ask = order.price;
    }
    ASSERT_EQ(book.best_bid(), bid);
    ASSERT_EQ(book.best_ask(), ask);
    ASSERT_EQ(book.size(), model.size());

    const OrderId id{pick(200)};
    if (pick(2) == 0) {
      const auto it = model.find(id);
      const std::optional<Order> expected =
          it == model.end() ? std::nullopt : std::optional<Order>(it->second);
      ASSERT_EQ(book.cancel(id), expected);
      model.erase(id);
    } else {
      const Order order{id, UserId{pick(5)}, pick(2) == 0 ? Side::Buy : Side::Sell,
                        kMinPrice + static_cast<Price>(pick(kMaxPrice)), 1 + pick(100)};
      const bool crosses = order.side == Side::Buy ? (ask && order.price >= *ask)
                                                   : (bid && order.price <= *bid);
      const AddResult expected = model.contains(id) ? AddResult::DuplicateId
                                 : crosses          ? AddResult::WouldCross
                                                    : AddResult::Added;
      ASSERT_EQ(book.add(order), expected);
      if (expected == AddResult::Added) model.emplace(id, order);
    }
  }

  std::map<std::pair<Side, Price>, std::uint64_t> totals;
  for (const auto& [id, order] : model) totals[{order.side, order.price}] += order.quantity;
  for (const Side side : {Side::Buy, Side::Sell}) {
    for (Price price = kMinPrice; price <= kMaxPrice; ++price) {
      const auto it = totals.find({side, price});
      EXPECT_EQ(book.level(side, price).total_quantity(), it == totals.end() ? 0u : it->second);
    }
  }
}

}  // namespace
}  // namespace ob
