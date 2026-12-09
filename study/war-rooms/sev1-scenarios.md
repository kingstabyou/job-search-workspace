# Production Incident War Rooms (5 Generic Sev-1 Engineering Simulations)

> General distributed-systems incident response drills anchored to a fictional **Northwind Order & Payments Platform**. Use with `python tools/dojo.py war-room --id 1..5`.
> In a live drill, read ONLY the **Alert & Symptom** first; talk through triage commands, root cause, immediate mitigation, and permanent architectural fix before checking the Coach Key.

---

## War Room 1: Connection Pool Starvation & Cascading Latency Storm

- **Alert & Symptom:** At 09:32 UTC, `order-api` p99 jumps from `45ms` to `12.4s`, HTTP 503 spikes to `38%`, and logs flood with `HikariPool-1 - Connection is not available, request timed out after 30000ms`. CPU is only `18%` on app pods, while Postgres `active` connections hit `100/100` (`idle in transaction` climbing).
- **Triage Steps (Ask Out Loud):**
  1. Inspect `pg_stat_activity` (`state`, `wait_event`, `now() - xact_start`) and Hikari metrics (`active`, `pending`, `acquire_time`).
  2. Capture a JVM thread dump (`jstack` / `jcmd Thread.print`) to spot threads holding DB connections while waiting on a slow downstream HTTP call inside `@Transactional`.
  3. Check recent deployments or traffic spikes (horizontal autoscaling multiplying `pods * maximumPoolSize > db max_connections`).
- **Root Cause Pattern:** Calling a slow third-party fraud/shipping HTTP API *inside* a `@Transactional` boundary holds a DB connection open for the entire HTTP timeout, exhausting the pool; compounded by `20 pods x 20 connections > Postgres max_connections`.
- **Mitigation & Permanent Fix:** Move external HTTP calls outside `@Transactional` (Transactional Outbox + async worker), add strict HTTP connect/read timeouts + bulkhead/circuit breaker, right-size Hikari pools (`~10` per pod) behind PgBouncer / RDS Proxy, and add alerts on `hikaricp_connections_pending > 0`.

---

## War Room 2: Container OOMKilled (Exit 137) at 65% Heap Utilization

- **Alert & Symptom:** During a daily bulk catalog import, `pricing-worker` pods restart every 6 minutes with Kubernetes `Last State: Terminated (OOMKilled, Exit Code 137)`. JVM Prometheus dashboards show Heap peaking at only `1.3 GiB` inside a `2 GiB` container limit.
- **Triage Steps:**
  1. Check `kubectl describe pod` (`Reason: OOMKilled`, `limits.memory: 2Gi`) and JVM flags (`-Xmx2g` vs `-XX:MaxRAMPercentage`).
  2. Enable Native Memory Tracking (`-XX:NativeMemoryTracking=summary`) and inspect Direct ByteBuffers, Metaspace, thread count (`num_threads * 1MB` stack), and XML/CSV DOM parser allocations.
- **Root Cause Pattern:** Linux cgroup OOM killer counts total container RSS (`Heap + Metaspace + Direct ByteBuffers + Thread Stacks + CodeCache + native libs`), not just Java heap. Setting `-Xmx` near the container limit leaves zero off-heap headroom; loading a whole batch file into DOM spikes native buffers.
- **Mitigation & Permanent Fix:** Use Guaranteed QoS (`requests == limits`), set `-XX:MaxRAMPercentage=70.0`, bound `-XX:MaxDirectMemorySize`, stream batch files record-by-record instead of DOM loading, and configure `startupProbe` + `readinessProbe` separately from `livenessProbe`.

---

## War Room 3: Kafka Consumer Rebalance Storm & Poison-Pill Stall

- **Alert & Symptom:** Consumer lag on `orders.events` climbs from `0` to `420,000` messages. Logs loop continuously on `CommitFailedException: Commit cannot be completed since the group has already rebalanced` while scaling from 6 to 12 replicas changes nothing.
- **Triage Steps:**
  1. Check partition count (`kafka-topics --describe`) — more replicas than partitions sit completely idle!
  2. Inspect `max.poll.records` (default `500`), `max.poll.interval.ms` (default `5m`), and per-record processing latency (N+1 DB lookups or a malformed poison-pill payload triggering infinite retries).
- **Root Cause Pattern:** Processing a 500-record poll batch (or retrying one poison pill) exceeds `max.poll.interval.ms`, causing the group coordinator to evict the consumer and trigger stop-the-world rebalances across the entire consumer group.
- **Mitigation & Permanent Fix:** Lower `max.poll.records` (e.g., `25–50`), switch to `CooperativeStickyAssignor`, isolate non-retryable deserialization/validation failures immediately to a Dead-Letter Topic (DLT) with bounded retry backoff, fix N+1 queries with batch reads, and ensure consumer writes are idempotent via a `processed_events` unique constraint.

---

## War Room 4: Redis Cache Stampede & Thundering Herd on Hot Key Expiry

- **Alert & Symptom:** Exactly at `00:00 UTC` every night, Postgres CPU spikes to `100%` for 4 minutes and `checkout-service` latency jumps `20x`, then recovers on its own.
- **Triage Steps:**
  1. Correlate timestamp with TTL expiry of shared reference/catalog keys (`TTL` set to midnight across thousands of keys simultaneously).
  2. Check cache miss rate (`keyspace_misses`) and identical concurrent SQL queries hammering Postgres (`pg_stat_statements`).
- **Root Cause Pattern:** Synchronized cache expiration causes hundreds of concurrent app threads to miss Redis simultaneously and execute the exact same expensive query against Postgres (cache stampede / dogpile effect).
- **Mitigation & Permanent Fix:** Add randomized TTL jitter (`base_ttl + random(0, 15%)`), use request coalescing / singleflight locks (Redis `SET NX PX` lease or atomic versioned pointer swap warmed asynchronously before expiry), serve stale-while-revalidate during refresh, and never place DB checks inside a K8s `livenessProbe`.

---

## War Room 5: Duplicate Charges Under Partial Payment Provider Timeout

- **Alert & Symptom:** After a 90-second network flap to the card processor, support reports 14 customers charged twice for the same checkout order, and 6 orders stuck in `PENDING` even though the customer's card was captured.
- **Triage Steps:**
  1. Check whether client/service retries reused the exact same `Idempotency-Key` header on every retry attempt.
  2. Inspect webhook delivery logs: did the `payment.captured` webhook arrive before the synchronous HTTP response timed out, or fail due to an out-of-order state transition?
- **Root Cause Pattern:** Retrying without a deterministic per-checkout `Idempotency-Key` created duplicate provider charges; updating order state outside a transactional outbox + lacking a reconciliation sweeper left timed-out captures stuck in `PENDING`.
- **Mitigation & Permanent Fix:** Enforce a unique client/order `idempotency_key` in Postgres AND pass it on every provider call, design an order/payment state machine accepting out-of-order webhook events idempotently, publish `PaymentCaptured` via a Transactional Outbox, and run a scheduled reconciliation job comparing local `PENDING` rows against provider settlement reports.
