#include <gtest/gtest.h>

#include "orderbook/order_book.hpp"

TEST(OrderBook, BuildsAndLinks) {
  EXPECT_STREQ(ob::version(), "0.1.0");
}
