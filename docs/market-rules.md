# Market rules (draft)

These are the rules for Cleatbook's play-money market: what is traded, what an order costs, and who gets paid when a game ends. None of it is built yet.

Anything marked **[guess]** is a proposed default that Kenneth has not confirmed. The [choices still to make](#choices-to-make) are listed first.

## Decided

Kenneth confirmed these on 22 December 2026:

- **Price units.** Prices are whole numbers from 1 to 99, and a winning contract pays 100. A price reads as a percent chance, and all money stays in integers.
- **Order ownership.** Every order carries its owner's account id into the engine. The matching loop needs the owner to stop an account trading with itself.
- **Weekly seasons.** Play runs in weekly seasons, and every player starts each one with the same balance. The amount is still choice 4 below.

## Choices to make

| # | Choice | Draft uses | Main alternative | Why the draft picks it |
|---|---|---|---|---|
| 1 | Game cancelled or not played in time | Pay out at the last trade price | Pay 50 to each side, or refund what everyone paid | See [why not a refund](#why-not-a-refund). |
| 2 | Postponement window | 48 hours from the original start | A week, or until the game is played | Points are not stuck for long. Too short if games are often moved by several days. |
| 3 | Tied game | "Will the home team win?" resolves No | Pay 50 to each side | It is the literal answer to the question. |
| 4 | Starting balance for each season | 10,000 points | Any other amount, such as 1,000 or 100,000 | It covers 100 contracts even at the highest prices. |
| 5 | Trading during the game | Not in the first version; trading closes at the start | Trade until the final whistle | In-play trading needs a fast score feed, or players watching live beat everyone else. |
| 6 | Which sport first | Not chosen; the rules avoid sport-specific terms | n/a | It affects ties, shortened games and choice 2. |
| 7 | Markets still unsettled when a season ends | They finish in the old season and never touch the new balance | Settle them all at the last trade price when the season ends | See [seasons](#seasons). Results stay real, but last week's standings can stay provisional for a few days. |

## Contracts

- A market asks one yes/no question about one game, such as "Will the home team win?".
- A **YES** contract pays 100 points if the answer is yes and 0 if it is no. A **NO** contract pays the reverse.
- One YES and one NO always pay 100 points together.
- The result is the league's official final result, including overtime. **[guess]**
- Contracts are whole numbers. An order is for 1 to 10,000 contracts. **[guess]**

## Prices and points

- The only unit is the **point**; the name is a **[guess]**. Prices, balances and payouts are integers, so nothing is ever rounded.
- A limit price is a whole number from 1 to 99. A YES price of 62 implies about a 62% chance.
- A YES price of `p` is the same as a NO price of `100 - p`.
- Points have no cash value. They cannot be bought, redeemed or sent to another account.
- There are no fees. **[guess]**

## Orders

Each market has one book, priced in YES. The four things a player can do become its two sides:

| Player action | Goes in the book as | Backed by |
|---|---|---|
| Buy YES at `p` | bid at `p` | `p` points per contract |
| Sell NO at `n` | bid at `100 - n` | the NO contracts being sold |
| Sell YES at `p` | ask at `p` | the YES contracts being sold |
| Buy NO at `n` | ask at `100 - n` | `n` points per contract |

- Matching is by price, then time. A trade happens at the resting order's price.
- A limit order rests until it is filled, cancelled, or the market closes or pauses.
- A market order fills what it can at once, and the rest is cancelled. It never rests.
- A player can sell only contracts they hold. To bet against YES without holding any, buy NO.

### Who owns an order

- Every order belongs to exactly one account for its whole life. The order carries that account's id into the engine, and each trade reports both account ids.
- The engine treats the id as a plain label. It never sees balances. The account layer checks and reserves funds before an order reaches the engine. **[guess]**
- Only the owner can cancel an order. The one exception is the system cancelling every order when a market closes or pauses, which includes the end of a season.
- An account cannot trade with itself. If an incoming order would match the same account's resting order, the rest of the incoming order is cancelled. **[guess]**
- The AI market maker is an ordinary account with its own id and the same rules.

## Balances and reserved funds

- Every player gets 10,000 points for each season, and no top-ups during it. **[guess: choice 4]**
- Someone who joins partway through a season gets the same full amount. **[guess]**
- The AI market maker gets 1,000,000 points for each season, so that is the most it can lose in one. **[guess]**
- Each market will cap what a player can lose or hold in it. The account layer checks the caps before an order reaches the book. The amounts are not chosen yet.
- An account's points are either **available** or **reserved** for open orders. Neither can go below zero, so there is no borrowing.

| Event | What happens |
|---|---|
| Buy order placed | Price × quantity moves from available to reserved. If available is too low, the order is rejected. |
| Market buy placed | 99 × quantity is reserved, because that is the worst possible price. What is not spent is released at once. **[guess]** |
| Sell order placed | The contracts are locked so they cannot be sold twice. No points are reserved. |
| Buy order filled | The trade price leaves reserved. If it is better than the limit, the difference returns to available. |
| Sell order filled | The contracts leave the account and the trade price is added to available. |
| Order cancelled | Whatever is still reserved or locked for the unfilled part is released. |

## Positions

A position is the number of YES and NO contracts an account holds in one market.

Points paid for contracts sit in that market's **pot**. The pot always holds exactly 100 points for each YES/NO pair in existence, so every payout is already funded. What a trade does depends on who meets:

| Bid side | Ask side | Contracts | Pot |
|---|---|---|---|
| Buy YES | Buy NO | A new pair is created | Gains 100 per pair |
| Buy YES | Sell YES | YES changes hands | No change |
| Sell NO | Buy NO | NO changes hands | No change |
| Sell NO | Sell YES | A pair is destroyed | Pays out 100 per pair |

If an account ends up with both YES and NO, each pair is cashed in for 100 points straight away. A contract locked behind a sell order is left alone until it is unlocked. **[guess]**

Two checks must hold after every event, and make good tests:

1. The number of YES contracts equals the number of NO contracts, and the pot equals 100 times that number.
2. Within each season, available points + reserved points + all pots = all points granted for that season.

## Seasons

A season lasts one week. The day and hour it starts are not chosen yet. The weekly reset is decided; how it works below is a **[guess: choice 7]**.

- **Each season has its own balances.** A reset does not edit or remove old points. It opens a new balance for every account and grants the starting amount. Points never move between seasons.
- **A market belongs to the season its game was first scheduled to start in**, even if the game is then postponed. It opens for trading no earlier than that season starts.
- **When a season ends, all its open orders are cancelled** and their points or contracts are released within that season. No market from that season trades again.
- **Positions are kept until the market settles.** The payout goes to the old season's balance, so it changes last week's standings and not this week's money.
- **Standings are provisional until the season's last market settles.** Players are ranked by profit, which is final balance minus starting balance. The market maker is not ranked.

**Postponed games.** Suppose a game is due an hour before the season ends and is postponed by a day. Its market is paused, and the season ends before the game is played. The market does not reopen, but it still pays by the final result, because the game started within the 48-hour window. In the slowest case, a game starts 48 hours late, is stopped, and waits another 48 hours for an official result. Standings are then final a little over four days into the next season, once someone confirms the result.

**The two checks still hold.** Cancelling orders at the season's end changes no contracts or pots. A new grant counts only toward the new season's total, and a late payout moves points from an old pot to an old balance. This is why the market maker is funded each season: a single grant shared across seasons would move points between them.

Carrying positions into the new season would break the equal start, because last week's winners would receive extra points on top of the fresh balance.

## Market life cycle and payouts

| State | Trading | Next |
|---|---|---|
| Open | Yes | Closed when the game starts or the season ends; paused if the game is postponed |
| Paused | No; open orders are cancelled, positions are kept | Open again once a new time inside the window is confirmed, if the season has not ended. If it has, closed. With no new time inside the window, settled |
| Closed | No; open orders are cancelled, positions are kept | Settled |
| Settled | No; the pot is paid out and the market is final | None |

| What happens to the game | YES pays | NO pays |
|---|---|---|
| Ends, answer is yes | 100 | 0 |
| Ends, answer is no | 0 | 100 |
| Ends in a tie, for a "will this team win?" market **[guess: choice 3]** | 0 | 100 |
| Postponed, and starts within 48 hours of the original start **[guess: choice 2]** | By the final result | By the final result |
| Postponed beyond 48 hours, or cancelled **[guess: choice 1]** | Last trade price `s` | `100 - s` |
| Stopped partway, and the league declares an official result within 48 hours of stopping **[guess]** | By that result | By that result |
| Stopped partway, with no official result within 48 hours of stopping **[guess]** | Last trade price `s` | `100 - s` |

- "Last trade price" is the YES price of the market's last trade before it paused or closed. Nobody can hold a position without a trade, so one always exists when there is something to pay.
- A person confirms each result in the first version. An automatic feed comes later. **[guess]**
- A market settles once. Later corrections by the league do not change payouts. **[guess]**
- If a game starts earlier than listed, trades made before the market was closed still stand. **[guess]**

### Why not a refund

Refunding what everyone paid sounds fairest, but it can break the no-borrowing rule. Suppose a player buys at 30, sells at 70, and spends the 40-point profit in another market. If this game is then cancelled, the refund has to take back 40 points the player may no longer have.

Paying at the last trade price never takes points back, and `s + (100 - s)` always empties the pot exactly. Its weakness is that one odd trade in a quiet market can set the payout. Averaging the last few trades would reduce that, at the cost of a rounding rule.

For comparison, Kalshi's [CFL game contract](https://kalshi-public-docs.s3.amazonaws.com/contract_terms/CFLGAME.pdf) also uses a 48-hour window, then settles at a fair price that Kalshi determines. For a tie with no separate tie market, it pays each side half.

## Worked example

Market: "Will the Rovers beat the City?" Ana and Ben each start with 10,000 points, and the book is empty.

1. **Ana places Buy YES, 10 contracts at 62.** This reserves 10 × 62 = 620 points. It rests as a bid at 62.
2. **Ben places Buy NO, 6 contracts at 40.** This reserves 6 × 40 = 240 points. It enters the book as an ask at 100 − 40 = 60.
3. **They trade 6 contracts at 62**, because Ben's ask of 60 crosses Ana's bid and Ana's order was there first.
   - Ana pays 6 × 62 = 372. Her other 4 contracts stay in the book with 248 points reserved.
   - Ben pays 6 × 38 = 228, not 240. The 12 points he saved are released.
   - The pot now holds 372 + 228 = 600 points, which is 100 for each of the 6 pairs.
4. **The game starts.** The market closes, Ana's last 4 contracts are cancelled, and her 248 points are released.
5. **The Rovers win.** Ana's 6 YES contracts pay 600 points. Ben's NO contracts pay nothing.

| After step | Ana available | Ana reserved | Ben available | Ben reserved | Pot | Total |
|---|---:|---:|---:|---:|---:|---:|
| Start | 10,000 | 0 | 10,000 | 0 | 0 | 20,000 |
| 1. Ana's order | 9,380 | 620 | 10,000 | 0 | 0 | 20,000 |
| 2. Ben's order, before matching | 9,380 | 620 | 9,760 | 240 | 0 | 20,000 |
| 3. Trade | 9,380 | 248 | 9,772 | 0 | 600 | 20,000 |
| 4. Game starts | 9,628 | 0 | 9,772 | 0 | 600 | 20,000 |
| 5. Rovers win | 10,228 | 0 | 9,772 | 0 | 0 | 20,000 |

Ana gains 228 points and Ben loses 228. Other endings, from step 4:

| Ending | Ana receives | Ben receives | Ana's balance | Ben's balance |
|---|---:|---:|---:|---:|
| Rovers lose or tie | 0 | 600 | 9,628 | 10,372 |
| Cancelled, or not played within 48 hours | 6 × 62 = 372 | 6 × 38 = 228 | 10,000 | 10,000 |

Both players break even on a cancellation here only because theirs was the last trade. If later trades had moved the price, one would gain what the other lost.
