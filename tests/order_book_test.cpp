#include <gtest/gtest.h>

#include "orderbook/order_book.hpp"

TEST(OrderBook, BuildsAndLinks) {
  EXPECT_STREQ(ob::version(), "0.1.0");
}

TEST(Order, FieldsRoundTrip) {
  ob::Order bid{1, 42, ob::Side::Buy, 55, 10};
  EXPECT_EQ(bid.id, 1u);
  EXPECT_EQ(bid.account_id, 42u);
  EXPECT_EQ(bid.side, ob::Side::Buy);
  EXPECT_EQ(bid.price, 55u);
  EXPECT_EQ(bid.quantity, 10u);

  ob::Order ask{2, 43, ob::Side::Sell, 60, 5};
  EXPECT_EQ(ask.side, ob::Side::Sell);
  EXPECT_NE(bid.side, ask.side);
}
