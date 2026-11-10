# Low-level design cases

Eight timed cases for **"run my low-level design mock"** (45 minutes, class-design discussion with code for the core path) and **"run my machine coding mock"** (75 minutes, working code). The course that teaches the method is the Low-Level Design lesson deck (`../lessons/low-level-design/`).

**This file is the coach's key. Don't read a case before you've been mocked on it.** The parking lot and Splitwise are worked in the deck, so they're never used as mock cases.

## How the coach runs one

1. Pick a case the log below doesn't show, or the one asked for. Give only the **Prompt**. Answer clarifying questions from **If asked**; anything not listed, decide sensibly and stay consistent.
2. Let the candidate drive. Interrupt only as an interviewer would: "why a class for that?", "where does that rule live?".
3. With about 10 minutes left, give the **Change request**. Then one **Probe**.
4. Score with the rubric, name the weakest line, and give one thing to redo. Log the result in `06-interview-prep/mock-log.md` (this file is shared and holds no results).
5. Suggest a feed rating for `lld-method`, `lld-classic` or `lld-machine` from what was shown (`python tools/question_feed.py rate`); set it only with the candidate's agreement.
6. Language is Java unless the candidate asks otherwise. In-memory only. No frameworks.

**Rubric, 100 points, pass 70**

| Part | Discussion mock | Machine coding mock |
| --- | ---: | ---: |
| Requirements and scope agreed before designing | 15 | 10 |
| Classes: right ones, one job each, good names | 20 | 15 |
| Seams: interfaces where change is likely, and no others | 15 | 10 |
| Core path correct (code or precise dry run) | 20 | 30 (must run) |
| Change request absorbed with small edits | 15 | 15 |
| Edge cases, tests, thread safety when probed | 10 | 15 (at least two tests) |
| Communication: narrates decisions, checks in, manages time | 5 | 5 |

Mark down: starting to code before asking anything; a "manager" class holding all the logic; inheritance where an enum would do; patterns with no problem behind them; `double` for money; code that doesn't run at the bell (machine coding).

---

## LLD-01 Library lending

- **Shape:** resource allocation. **Topics:** `lld-classic`, `lld-method`.
- **Prompt:** "Design a library system where members borrow and return books."
- **If asked:** several copies per title; a member may hold 5 books; loans last 14 days; late returns incur a fine per day; members can reserve a title when all copies are out. Out of scope: payments, search ranking, staff accounts.
- **A good answer lands on:** `Book` (title data) separate from `BookCopy` (the physical item with a status); `Member`; `Loan` (copy, member, due date); `Library` or `LendingService` coordinating; `FinePolicy` interface; a `Clock` passed in. Rules live where the data is: the limit of 5 on the member or the lending service, the copy's status on the copy.
- **Core path:** `borrow(memberId, titleId)`: check the limit, find an available copy, mark it, create the loan. `returnCopy(copyId)`: close the loan, compute the fine, offer the copy to the first reservation.
- **Change request:** "Premium members can hold 10 books for 21 days." Wanted: a `MembershipPlan` (enum with fields, or a small interface) consulted by the lending rule. Not wanted: a `PremiumMember` subclass.
- **Probe:** two members borrow the last copy at the same time. Wanted: the claim on the copy is atomic; the loser gets "none available".
- **Traps:** merging book and copy into one class; fines as `double`; no way to test due dates.

## LLD-02 Vending machine

- **Shape:** a machine with stages. **Topics:** `lld-classic`.
- **Prompt:** "Design a vending machine."
- **If asked:** coins and notes accepted; several products in numbered slots with a price and a count; it gives change; the user can cancel before choosing. Out of scope: card payments, remote monitoring.
- **A good answer lands on:** the state machine drawn first: IDLE, HAS_MONEY, DISPENSING, (OUT_OF_SERVICE). `VendingMachine` holding current state, inserted amount and an `Inventory`; `Slot` or `Product`; `Money` in cents; a `ChangeMaker`. Enum-and-checks is acceptable; the state pattern is justified if the candidate says why.
- **Core path:** insert money, select slot: reject if sold out or underpaid; dispense; return change; back to IDLE. Cancel returns the inserted amount.
- **Change request:** "Add a maintenance mode in which the operator can restock and no sales happen." Wanted: one new state and its allowed moves, with existing states untouched.
- **Probe:** the machine can't make exact change. Wanted: check before dispensing, refuse the sale and refund; mention that greedy change-making fails for some coin sets.
- **Traps:** boolean flags (`hasMoney`, `isDispensing`) instead of one state; dispensing before confirming change is possible.

## LLD-03 Elevator controller

- **Shape:** a machine with stages plus a scheduling rule. **Topics:** `lld-classic`.
- **Prompt:** "Design the control software for the elevators in a building."
- **If asked:** start with one elevator and 10 floors, then several elevators; hall buttons (up, down) and car buttons; no weight limits or fire mode.
- **A good answer lands on:** `Elevator` (current floor, direction, state: IDLE, MOVING, DOORS_OPEN; its set of stops); `Request` (floor, direction); `Controller` receiving requests and assigning them; a `DispatchStrategy` interface for which elevator takes a hall call; a `step()` or tick method that advances the simulation so it can be tested without real time.
- **Core path:** one elevator serving stops in its current direction, then reversing (the SCAN or "elevator" rule). Stops kept in two sorted sets, above and below.
- **Change request:** "Now there are four elevators." Wanted: only the dispatch strategy and the controller change; `Elevator` doesn't.
- **Probe:** how do you test it? Wanted: a tick-driven simulation with a fake clock; assert the order floors are visited.
- **Traps:** first-come-first-served stop order; real `Thread.sleep` in the design; one giant controller that moves the cars itself.

## LLD-04 Digital wallet

- **Shape:** money between people. **Topics:** `lld-classic`, `dist-idem`, `conc-race`.
- **Prompt:** "Design a wallet service where users hold a balance and send money to each other."
- **If asked:** one currency; top-up, transfer, view history; a balance may never go negative; in-memory. Out of scope: bank integration, fees, KYC.
- **A good answer lands on:** `Wallet` (id, balance in cents, guarded by its own rule); `Transaction` as an immutable record (id, from, to, amount, time, status); `WalletService.transfer(from, to, amount, requestId)`; a ledger list of transactions as the history; the invariant stated: money is neither created nor destroyed by a transfer.
- **Core path:** validate the amount, debit only if sufficient, credit, record the transaction. Insufficient funds is a domain exception, not a boolean buried in a log line.
- **Change request:** "The client retried after a timeout and the transfer happened twice." Wanted: an idempotency key (`requestId`) remembered with its result; a repeat returns the first outcome.
- **Probe:** A sends to B while B sends to A, on two threads. Wanted: lock both wallets in a fixed order (lower id first) to avoid deadlock, or a single-writer design; check-and-debit must be one atomic step.
- **Traps:** `double`; debit and credit not treated as one unit; mutable transaction records.

## LLD-05 In-memory message queue

- **Shape:** a data structure with rules. **Topics:** `lld-classic`, `conc-prodcons`, `msg-queues`.
- **Prompt:** "Design an in-memory publish-subscribe message queue, like a small Kafka inside one process."
- **If asked:** topics; many publishers; many subscribers per topic, each receiving every message in order; a subscriber can be added later and can reset its position. Out of scope: persistence, partitions, network.
- **A good answer lands on:** `Topic` holding an append-only list of `Message`; `Subscriber` interface (`onMessage`); a `Subscription` holding one subscriber's offset into the topic, so each consumer reads independently; a worker per subscription so a slow subscriber doesn't block others; `Broker` as the entry point.
- **Core path:** `publish(topic, message)` appends and signals; each subscription's worker reads from its offset, calls the subscriber, advances the offset.
- **Change request:** "A subscriber threw an exception. Don't lose the message and don't block the topic." Wanted: retry a few times with a delay, then move it to a dead-letter list; the offset advances only after success or dead-lettering.
- **Probe:** which parts are shared and changing? Wanted: the topic's list (many appenders, many readers) and each offset; a lock with a condition, or a concurrent structure plus `AtomicInteger` offsets; waiting in a `while` loop.
- **Traps:** one shared queue that subscribers compete for (that's a work queue, not pub-sub); calling subscribers on the publisher's thread.

## LLD-06 Meeting room booking

- **Shape:** resource allocation over time. **Topics:** `lld-classic`, `dc-booking`.
- **Prompt:** "Design a meeting room booking system for one office."
- **If asked:** rooms have a capacity; book a room for a time range; no overlapping bookings for a room; find a free room for a size and a time; cancel. Out of scope: recurring meetings, calendars, notifications.
- **A good answer lands on:** `Room`; `TimeSlot` as a value object with `overlaps(other)` (start < other.end and other.start < end); `Booking`; `BookingService`; per-room bookings kept sorted by start (a `TreeMap`) so the overlap check looks only at neighbours; a `RoomSelectionStrategy` (smallest room that fits).
- **Core path:** `book(roomId, slot, user)`: check the neighbours for overlap, insert. `findRoom(size, slot)`.
- **Change request:** "Add recurring weekly meetings." Wanted: expand into individual bookings up to a horizon, booked all-or-nothing; say why that's simpler than a recurrence rule in the overlap check.
- **Probe:** two people book the same room and time at once. Wanted: check and insert under one lock per room.
- **Traps:** the overlap test written wrong (touching ranges counted as clashes, or contained ranges missed); scanning every booking.

## LLD-07 Rate limiter library

- **Shape:** a data structure with rules. **Topics:** `dc-ratelimiter`, `dist-ratelimit`, `lld-classic`.
- **Prompt:** "Write a rate limiter class: at most N requests per client in any window of W seconds."
- **If asked:** in one process; many threads; clients identified by a string; needs to be accurate for a sliding window; memory should not grow for ever.
- **A good answer lands on:** a `RateLimiter` interface with `boolean allow(String clientId)`; implementations as strategies: fixed window counter, sliding window log (a deque of timestamps), token bucket; per-client state in a `ConcurrentHashMap`; a `Clock` passed in.
- **Core path:** sliding window log: drop timestamps older than the window, compare the size with N, add now if allowed.
- **Change request:** "Allow short bursts but keep the average rate." Wanted: a token bucket as a new implementation; nothing else changes.
- **Probe:** thread safety of one client's deque, and stale clients. Wanted: do the whole check-and-add inside `compute` on the map or under a per-client lock; evict idle clients.
- **Traps:** fixed window presented as sliding (double the limit at a boundary); `System.currentTimeMillis()` scattered through the code.

## LLD-08 Snake and Ladder

- **Shape:** board game. **Topics:** `lld-classic`, `lld-machine`. Best as a first machine coding mock.
- **Prompt:** "Build Snake and Ladder for 2 to 4 players. It must run and print each move."
- **If asked:** a 10 by 10 board; snakes and ladders given as pairs; one die; exact roll needed to finish; first to 100 wins.
- **A good answer lands on:** `Board` (size, a map from cell to destination covering both snakes and ladders); `Player`; `Dice` behind an interface so tests can supply fixed rolls; `Game` with the turn loop and win check.
- **Core path:** roll, move, apply a jump if the cell has one, check for a win, next player.
- **Change request:** "Two dice, and a double gives another turn." Wanted: a new `Dice` implementation returning a roll object; a small edit in the turn loop.
- **Probe:** how do you test a game with randomness? Wanted: inject the dice; one test where a ladder is taken, one for the exact-finish rule.
- **Traps:** separate classes for `Snake` and `Ladder` with identical behaviour; `Random` created inside the game.

