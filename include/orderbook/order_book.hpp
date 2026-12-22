#pragma once

#include <cstdint>

namespace ob {

enum class Side : std::uint8_t { Buy, Sell };

struct Order {
    std::uint64_t id;
    std::uint64_t account_id;
    Side side;
    std::uint8_t price;      // invariant: 1..99
    std::uint32_t quantity;
};

const char* version();

}  // namespace ob
