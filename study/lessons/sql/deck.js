/* SQL and databases from the ground up, to senior interview depth. Running example: a small bank database where
   customers hold accounts and send transfers. Written 2026-11-14 (backlog B-07, master upskill hub gap).
   General knowledge only: nothing here is a claim about anyone's work. */
const DECK = {
  key: "sql",
  title: "SQL and Databases",
  eyebrow: "SQL, transactions, locking and schema design · interview depth",
  h1: "SQL and Databases",
  search: "LEFT JOIN, isolation, SELECT FOR UPDATE…",
  intro: [
    "<b>Read the seven lessons in order.</b> One example runs through all of them: a bank database with customers, accounts and transfers. About 10 minutes each.",
    "<b>After each lesson, practise its cards.</b> Write the query on paper, or say it aloud, before you flip.",
    "<b>Short of time?</b> Lessons 5 (transactions) and 6 (locking) decide most bank and payments rounds. Lesson 3 (window functions) decides most SQL coding screens."
  ],
  more: [
    {h: "How SQL is asked", items: [
      "<b>Coding screen (15 to 25 min):</b> a two- or three-table schema, then 'customers with no transfers', 'second-highest balance per branch', 'running balance'. Joins, GROUP BY with HAVING, and one window function.",
      "<b>Trick questions:</b> NOT IN with a NULL, COUNT(*) vs COUNT(column), how many rows a LEFT JOIN returns, WHERE vs HAVING.",
      "<b>Mechanism:</b> 'why is this query slow', 'what does this isolation level allow', 'two requests debit one account at once'. Name the mechanism, then the fix and its cost.",
      "<b>Design:</b> model a ledger, change a column without downtime, scale reads, SQL or NoSQL for this case."
    ]},
    {h: "Answering honestly", items: [
      "Say what you have used, as your record shows it, then what you have studied. If your production work was on one database, say which, and say where another behaves differently ('Oracle never gives dirty reads; in SQL Server READ UNCOMMITTED can').",
      "Practice queries on SQLite or a local Postgres are practice. 'I tried this on a local Postgres to see the plan' is a strong answer on its own."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'quiz me on SQL'</b> for fresh queries to write, or run the 60-minute SQL mock repo test: <code>.\\start-mock.ps1 sql</code> in interview-prep."}
};

const MODS = [
  {id:"join", name:"Tables, keys and joins", short:"Joins", min:10, sum:"Primary and foreign keys, inner and left joins, rows that multiply, NOT IN vs NOT EXISTS, the order SQL really runs in."},
  {id:"agg", name:"Grouping and aggregates", short:"Grouping", min:9, sum:"GROUP BY, COUNT(*) vs COUNT(col), WHERE vs HAVING, finding duplicates, subqueries."},
  {id:"win", name:"Window functions", short:"Windows", min:11, sum:"OVER and PARTITION BY, ROW_NUMBER vs RANK vs DENSE_RANK, top N per group, running totals, LAG."},
  {id:"idx", name:"Indexes and query plans", short:"Indexes", min:11, sum:"B-tree indexes, composite order, covering indexes, why an index is skipped, reading a plan, bind variables."},
  {id:"tx", name:"Transactions and isolation", short:"Transactions", min:12, sum:"ACID, the read anomalies, the four isolation levels, MVCC, write skew, what each database defaults to."},
  {id:"lock", name:"Locking and concurrent updates", short:"Locking", min:12, sum:"The double spend, the conditional UPDATE, SELECT FOR UPDATE, optimistic versions, deadlocks, upserts, the pool."},
  {id:"design", name:"Schema design and growing the database", short:"Design", min:12, sum:"Normalising, money and constraints, a ledger, migrations without downtime, replicas, partitions and shards, NoSQL."}
];

const LESSONS = {
join: [
 {h:"Three tables", b:[
  "Our bank has customers, their accounts, and transfers between accounts. Each customer has many accounts; each transfer moves money from one account to another.",
  {code:"customers(id, name, city)\naccounts(id, customer_id, branch, balance, opened_on)\ntransfers(id, from_acct, to_acct, amount, created_at, status)"},
  "Every table has a column that names each row uniquely: <code>id</code>. That is the <b>primary key</b>. <code>accounts.customer_id</code> holds a customer's id: it points at another table's primary key. That is a <b>foreign key</b>, and with a constraint the database refuses an account whose customer doesn't exist.",
  {ex:"Interviewers start here because every later question (joins, locks, indexes) is about how these columns are used."}], w:["pk","fk"]},
 {h:"Inner join: only matches", b:[
  "To list each account with its owner's name, match rows where <code>accounts.customer_id = customers.id</code>:",
  {code:"SELECT c.name, a.id, a.balance\nFROM customers c\nJOIN accounts a ON a.customer_id = c.id;"},
  "That is an <b>inner join</b>: a row comes out only when both sides match. A customer with no account disappears from the result. An account whose customer_id is NULL disappears too.",
  "Think of it as: for every pair of rows, keep the pair if the ON condition is true."], w:["inner"]},
 {h:"Left join: keep everyone on the left", b:[
  "Now: every customer, with their accounts if they have any. A <b>left join</b> keeps every row of the left table; where nothing matches, the right side's columns come back as NULL.",
  {code:"SELECT c.name, a.id\nFROM customers c\nLEFT JOIN accounts a ON a.customer_id = c.id;"},
  "Customers with no accounts: keep the left join and test for the NULL.",
  {code:"SELECT c.name\nFROM customers c\nLEFT JOIN accounts a ON a.customer_id = c.id\nWHERE a.id IS NULL;"},
  "The trap: a condition on the right table in WHERE (<code>WHERE a.branch = 'Dubai'</code>) throws the NULL rows away and turns the left join back into an inner one. Put it in ON instead.",
  {ex:"Right join is a left join written the other way round. Full outer join keeps unmatched rows from both sides."}], w:["left","outer"]},
 {h:"Rows that multiply", b:[
  "Join customers to accounts and to transfers in one query, and a customer with 3 accounts and 10 transfers can come back as 30 rows. Each join multiplies rows by the number of matches. This is <b>fan-out</b>.",
  "It is why <code>SUM(a.balance)</code> over such a join comes out too large: each balance is counted once per transfer row.",
  "The fix: aggregate each child table in its own subquery first, then join the totals, one row per customer each.",
  {ex:"The stock question: 'table A has 3 rows, table B has 4, how many rows does the join return?' Answer: it depends on the matches. Inner: from 0 to 12. Left: at least 3. A cross join: exactly 12."}], w:["fanout","cross"]},
 {h:"NOT IN and the NULL trap", b:[
  "Customers who never sent a transfer. A natural first try:",
  {code:"SELECT name FROM customers\nWHERE id NOT IN (SELECT a.customer_id FROM accounts a\n                 JOIN transfers t ON t.from_acct = a.id);"},
  "If the subquery returns even one NULL, this returns <b>no rows at all</b>. SQL has three truth values: true, false and unknown. <code>5 NOT IN (1, NULL)</code> means <code>5 &lt;&gt; 1 AND 5 &lt;&gt; NULL</code>, and anything compared with NULL is unknown, so the whole test is never true. This is <b>three-valued logic</b>.",
  "<code>NOT EXISTS</code> has no such trap and is what to write. Finding rows with no match this way is called an <b>anti-join</b>.",
  {code:"SELECT c.name FROM customers c\nWHERE NOT EXISTS (\n  SELECT 1 FROM accounts a JOIN transfers t ON t.from_acct = a.id\n  WHERE a.customer_id = c.id);"}], w:["tvl","antijoin"]},
 {h:"The order SQL really runs in", b:[
  "You write SELECT first, but the database reads the query in a different order: <b>FROM and JOIN, then WHERE, then GROUP BY, then HAVING, then SELECT, then ORDER BY, then LIMIT</b>. This is the <b>logical execution order</b>.",
  "It explains three classic errors. A column alias from SELECT can't be used in WHERE: WHERE runs first. WHERE can't filter on <code>COUNT(*)</code>: groups don't exist yet, so that goes in HAVING. ORDER BY can use the alias: it runs after SELECT.",
  {ex:"How joins are asked: inner vs left with a count of rows, customers with no accounts, NOT IN with a NULL. The trap is the right-table filter in WHERE. Senior framing: 'I'd write NOT EXISTS for anti-joins, because NOT IN silently returns nothing once a NULL appears.'"}], w:["order"]}
],
agg: [
 {h:"One row per group", b:[
  "How much money does each branch hold? Collapse all accounts of a branch into one row:",
  {code:"SELECT branch, COUNT(*) AS accounts, SUM(balance) AS total\nFROM accounts\nGROUP BY branch;"},
  "<b>GROUP BY</b> makes one output row per distinct value. Functions such as <code>COUNT</code>, <code>SUM</code>, <code>AVG</code>, <code>MIN</code> and <code>MAX</code> each turn a group's many values into one. They are <b>aggregate functions</b>.",
  "Every column in SELECT must be either in GROUP BY or inside an aggregate. Oracle and Postgres refuse <code>SELECT branch, customer_id, SUM(balance) ... GROUP BY branch</code>: which customer_id would it show?"], w:["groupby","aggregate"]},
 {h:"COUNT(*) and NULLs", b:[
  "<code>COUNT(*)</code> counts rows. <code>COUNT(closed_on)</code> counts rows where closed_on is not NULL. <code>COUNT(DISTINCT customer_id)</code> counts different customers.",
  "Every aggregate except COUNT(*) skips NULLs. So <code>AVG(bonus)</code> is the average of the people who have a bonus, not of everyone. If NULL means zero for your question, write <code>AVG(COALESCE(bonus, 0))</code>.",
  {ex:"A favourite trick: a table of 10 rows where 3 have NULL in a column. COUNT(*) is 10, COUNT(col) is 7."}], w:["coalesce"]},
 {h:"WHERE filters rows, HAVING filters groups", b:[
  "Branches holding more than a million, counting only active accounts:",
  {code:"SELECT branch, SUM(balance) AS total\nFROM accounts\nWHERE status = 'ACTIVE'       -- rows, before grouping\nGROUP BY branch\nHAVING SUM(balance) > 1000000;  -- groups, after"},
  "<b>HAVING</b> runs after GROUP BY, so it can test aggregates. Anything that could go in WHERE should: filtering early means fewer rows to group."], w:["having"]},
 {h:"Finding duplicates", b:[
  "A bug created two customers with the same email. Find them:",
  {code:"SELECT email, COUNT(*)\nFROM customers\nGROUP BY email\nHAVING COUNT(*) > 1;"},
  "To delete the extra copies and keep the oldest, number the rows inside each email with a window function (lesson 3) and delete every row numbered above 1. Then add a <b>unique constraint</b> on email so it can't happen again: the query cleans up, the constraint prevents."], w:["unique"]},
 {h:"Subqueries", b:[
  "A query inside a query. Accounts holding more than the average balance:",
  {code:"SELECT id, balance FROM accounts\nWHERE balance > (SELECT AVG(balance) FROM accounts);"},
  "Accounts holding more than the average <i>of their own branch</i>: the inner query now refers to the outer row, so it is evaluated for each one. That is a <b>correlated subquery</b>.",
  {code:"SELECT a.id FROM accounts a\nWHERE a.balance > (SELECT AVG(b.balance) FROM accounts b\n                   WHERE b.branch = a.branch);"},
  "Modern optimisers often turn it into a join. A window function (<code>AVG(balance) OVER (PARTITION BY branch)</code>) reads the table once and is usually the cleaner answer.",
  {ex:"How grouping is asked: total per group, groups above a threshold, duplicates, COUNT with NULLs. The trap is an aggregate in WHERE. Senior framing: 'Filter in WHERE when you can, HAVING only for conditions on the aggregate.'"}], w:["correlated"]}
],
win: [
 {h:"Aggregates without collapsing", b:[
  "GROUP BY gives one row per branch and loses the accounts. Often you want every account <i>and</i> its branch's total next to it. That is a <b>window function</b>: an aggregate computed over a set of rows related to the current one, with no rows removed.",
  {code:"SELECT id, branch, balance,\n       SUM(balance) OVER (PARTITION BY branch) AS branch_total\nFROM accounts;"},
  "<code>OVER</code> marks it as a window. <b>PARTITION BY</b> says which rows belong together, like GROUP BY but without collapsing. No PARTITION BY means the whole result is one window."], w:["window","partition"]},
 {h:"Numbering rows", b:[
  "Number each branch's accounts from the richest down:",
  {code:"SELECT id, branch, balance,\n  ROW_NUMBER() OVER (PARTITION BY branch ORDER BY balance DESC) AS rn,\n  RANK()       OVER (PARTITION BY branch ORDER BY balance DESC) AS rnk,\n  DENSE_RANK() OVER (PARTITION BY branch ORDER BY balance DESC) AS drnk\nFROM accounts;"},
  "With balances 900, 700, 700, 500 they give:",
  {ul:["<b>ROW_NUMBER</b>: 1, 2, 3, 4. Ties broken arbitrarily: every row gets its own number.","<b>RANK</b>: 1, 2, 2, 4. Ties share a rank, then a gap.","<b>DENSE_RANK</b>: 1, 2, 2, 3. Ties share, no gap."]},
  {ex:"Which one matters: 'second-highest balance' with ties means DENSE_RANK = 2. 'Exactly one row per branch' means ROW_NUMBER = 1."}], w:["rownum","rank","denserank"]},
 {h:"Top N per group", b:[
  "The two largest accounts in each branch. A window function can't go in WHERE (it runs at SELECT time, lesson 1), so compute it in a subquery and filter outside:",
  {code:"SELECT id, branch, balance FROM (\n  SELECT a.*, ROW_NUMBER() OVER (PARTITION BY branch ORDER BY balance DESC) AS rn\n  FROM accounts a\n) x\nWHERE rn &lt;= 2;"},
  "This shape answers a whole family: nth highest salary per department, latest transfer per account, first login per user. Change the ORDER BY and the filter.",
  "Removing duplicates (lesson 2) is the same shape: number each email's rows by created date and delete where rn > 1."], w:[]},
 {h:"Running balance", b:[
  "An account's balance after each transfer, in time order. With ORDER BY inside OVER, SUM adds up the rows from the first to the current one:",
  {code:"SELECT id, created_at, amount,\n  SUM(amount) OVER (PARTITION BY acct ORDER BY created_at\n                    ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW) AS running\nFROM entries;"},
  "The rows a window function looks at for each row are its <b>frame</b>. With ORDER BY and no frame written, the default includes every row with the same ORDER BY value too, so two entries at the same timestamp jump together. Writing <code>ROWS BETWEEN ...</code> makes it exact.",
  {ex:"A 7-day moving average is the same with <code>ROWS BETWEEN 6 PRECEDING AND CURRENT ROW</code>, over one row per day."}], w:["frame"]},
 {h:"Looking at the previous row", b:[
  "How long between one transfer and the next on an account? <b>LAG</b> reads a column from the previous row of the window; LEAD reads the next.",
  {code:"SELECT id, created_at,\n  created_at - LAG(created_at) OVER (PARTITION BY from_acct ORDER BY created_at) AS gap\nFROM transfers;"},
  "Uses: change from last month, detecting a jump in a balance, finding gaps in a sequence of ids, sessions (a new session when the gap is over 30 minutes).",
  {ex:"How windows are asked: nth highest per group, running totals, difference from the previous row, de-duplicating. The trap is filtering on the window function in the same query's WHERE. Senior framing: 'I'd use DENSE_RANK if ties should share a place, and say so before writing it.'"}], w:["lag"]}
],
idx: [
 {h:"Why a query is slow", b:[
  "<code>SELECT * FROM transfers WHERE from_acct = 42</code> on 200 million rows. With nothing to help, the database reads every row and checks each one. That is a <b>full table scan</b>.",
  "An <b>index</b> is a separate, sorted structure of one or more columns, with a pointer back to each row. Like the index at the back of a book: find 42 in the sorted list, then go straight to those pages.",
  "Almost every relational database uses a <b>B-tree</b> for this: a shallow, balanced tree, so finding a value takes three or four page reads even for millions of rows. It is sorted, so it serves equality, ranges (<code>BETWEEN</code>, <code>&gt;</code>) and ORDER BY."], w:["fullscan","index","btree"]},
 {h:"Composite indexes and column order", b:[
  "An index on <code>(from_acct, created_at)</code> is sorted by account, then by date within each account. It serves:",
  {ul:["<code>WHERE from_acct = 42</code>","<code>WHERE from_acct = 42 AND created_at > :d</code>","<code>WHERE from_acct = 42 ORDER BY created_at DESC</code> (no sort needed)"]},
  "It does not serve <code>WHERE created_at > :d</code> alone, just as a phone book sorted by surname can't find everyone called Ali. This is the <b>leftmost prefix</b> rule.",
  "Order the columns by how queries filter: equality columns first, then the range or sort column. An index on several columns is a <b>composite index</b>."], w:["composite","prefix"]},
 {h:"Covering indexes and the cost of writes", b:[
  "After finding the entries, the database still fetches each row from the table to read the other columns. If the index already holds every column the query needs, it can skip the table entirely. That is a <b>covering index</b>.",
  "Indexes are not free. Every INSERT, UPDATE and DELETE must update every index on the table, and each takes space. A table with ten indexes writes slowly.",
  {ex:"Senior trade-off: index for the queries you actually run, check the plan, and drop indexes nothing uses. A busy transfers table might have the primary key, (from_acct, created_at) and (to_acct, created_at), and little else."}], w:["covering"]},
 {h:"Why the index is skipped", b:[
  "You add an index and the plan still shows a full scan. The common reasons:",
  {ul:["<b>A function on the column:</b> <code>WHERE UPPER(email) = :e</code> or <code>TRUNC(created_at) = :d</code>. The index holds email, not UPPER(email). Write a range on the raw column, or create a function-based index.","<b>A type mismatch:</b> comparing a VARCHAR column with a number makes the database convert every row.","<b>A leading wildcard:</b> <code>LIKE '%son'</code> can't use the sorted order; <code>LIKE 'son%'</code> can.","<b>Low selectivity:</b> <code>WHERE status = 'DONE'</code> matches 95% of rows; a scan is cheaper than 95% random lookups, and the optimiser is right.","<b>Stale statistics:</b> the optimiser thinks the table is small."]},
  "A condition the index can serve is called <b>sargable</b>."], w:["sargable","selectivity"]},
 {h:"Reading the plan", b:[
  "Never guess. Ask the database what it will do: <code>EXPLAIN</code> (Postgres, MySQL) or <code>EXPLAIN PLAN FOR</code> then <code>DBMS_XPLAN</code> (Oracle). Postgres's <code>EXPLAIN ANALYZE</code> also runs it and shows real times and row counts. The output is the <b>query plan</b>.",
  "What to look for: a full scan on a big table where you expected an index lookup; estimated rows far from actual rows (stale statistics); a sort or hash on millions of rows; a nested loop running millions of times.",
  {ex:"From Java the same query may still be slow because it runs 1,001 times: one for the list, one per row. That is the N+1 problem from the Spring deck, and the plan of a single query won't show it. Count the queries too."}], w:["plan"]},
 {h:"Bind variables", b:[
  "From Java, send the query with placeholders and the values separately:",
  {code:"PreparedStatement ps = conn.prepareStatement(\n  \"SELECT balance FROM accounts WHERE id = ?\");\nps.setLong(1, accountId);"},
  "Two reasons. <b>Safety:</b> a value can never become SQL, which stops <b>SQL injection</b> (<code>\"... WHERE id = \" + input</code> lets an input of <code>1 OR 1=1</code> through). <b>Speed:</b> the database parses and plans one statement and reuses it; Oracle in particular suffers when every literal makes a new statement in its shared pool.",
  {ex:"How indexes are asked: what an index is, composite order, why it isn't used, how you'd find a slow query. The trap is 'add an index on every column'. Senior framing: 'I'd read the plan first, then index for the access path, and weigh the write cost.'"}], w:["bind","sqli"]}
],
tx: [
 {h:"All or nothing", b:[
  "Nadia sends 500 to Omar: subtract from her account, add to his. If the server dies between the two updates, 500 has vanished.",
  {code:"BEGIN;\nUPDATE accounts SET balance = balance - 500 WHERE id = 1;\nUPDATE accounts SET balance = balance + 500 WHERE id = 2;\nCOMMIT;"},
  "A <b>transaction</b> groups statements so they succeed or fail together. The guarantees are named <b>ACID</b>:",
  {ul:["<b>Atomicity:</b> all of it or none of it (a crash rolls back).","<b>Consistency:</b> constraints hold before and after.","<b>Isolation:</b> concurrent transactions don't see each other's half-done work, to a degree you choose.","<b>Durability:</b> once COMMIT returns, it survives a crash (it is in the log on disk)."]}], w:["tx","acid"]},
 {h:"What can go wrong between two transactions", b:[
  "Two transactions run at once. Depending on isolation, one can see the other in these ways:",
  {ul:["<b>Dirty read:</b> reading a change the other hasn't committed, which may then roll back.","<b>Non-repeatable read:</b> reading a row twice and getting different values, because the other committed in between.","<b>Phantom read:</b> running the same query twice and getting new rows, because the other inserted some.","<b>Lost update:</b> both read balance 1,000, both write their own result; one write silently overwrites the other."]},
  "Each is called an <b>anomaly</b>. The isolation level decides which ones can happen."], w:["dirty","nonrepeat","phantom","lostupd"]},
 {h:"The four isolation levels", b:[
  "The SQL standard defines four <b>isolation levels</b>, each ruling out more anomalies:",
  {ul:["<b>Read uncommitted:</b> dirty reads allowed.","<b>Read committed:</b> you only see committed data, but a second read may differ.","<b>Repeatable read:</b> rows you have read don't change under you.","<b>Serializable:</b> the result is as if transactions ran one at a time."]},
  "Defaults: Oracle, Postgres and SQL Server use read committed; MySQL InnoDB uses repeatable read. Oracle offers only read committed and serializable, and never dirty reads.",
  {ex:"The key point for a bank: read committed, the common default, does <i>not</i> stop the lost update. Two read-then-write transactions can both pass. Lesson 6 is about that."}], w:["isolation","serializable"]},
 {h:"How readers avoid blocking: MVCC", b:[
  "In Oracle and Postgres, a reader never waits for a writer. When a row is updated, the database keeps the old version too. A reader sees the version that was committed when its statement (read committed) or transaction (repeatable read) began.",
  "That is <b>multi-version concurrency control</b>. Writers still block other writers on the same row: the second UPDATE waits for the first to commit or roll back.",
  "The cost: old versions take space and must be cleaned up (undo in Oracle, VACUUM in Postgres). A very long transaction keeps old versions alive; in Oracle a long report can fail with ORA-01555 'snapshot too old'.",
  {ex:"Bridge from Oracle: undo segments are where the old versions live. The concept is the same in Postgres; only the storage differs."}], w:["mvcc"]},
 {h:"Write skew", b:[
  "A rule: a customer's two accounts together must stay above zero. Two withdrawals run at once, one from each account. Each reads both balances, sees 100 in total, and withdraws 80 from its own account. Each update touches a different row, so neither waits. Both commit: the total is now minus 60.",
  "This is <b>write skew</b>: two transactions read the same data, then write different rows, and together they break a rule that each checked. Repeatable read in most databases doesn't stop it; serializable does.",
  "Fixes: run that transaction serializable and retry when it fails; or lock the rows you read (<code>SELECT ... FOR UPDATE</code> on both accounts); or turn the rule into something one row or one constraint can hold.",
  {ex:"How transactions are asked: ACID in plain words, the anomalies, which level your database uses, and 'can this double-spend'. The trap is thinking read committed prevents lost updates. Senior framing: 'Higher isolation costs throughput and retries, so I'd use read committed and protect the one invariant with a conditional update or a lock.'"}], w:["skew"]}
],
lock: [
 {h:"The double spend", b:[
  "Nadia has 1,000. She taps Pay twice on two phones, 800 each time. Two requests run this code at once:",
  {code:"balance = SELECT balance FROM accounts WHERE id = 1;   -- both read 1000\nif (balance >= 800)\n  UPDATE accounts SET balance = :balance - 800 WHERE id = 1;"},
  "Both pass the check, both write 200. 1,600 left, the balance says 200. This is the lost update from lesson 5, and read committed allows it. There are three standard fixes."], w:[]},
 {h:"Fix 1: check and change in one statement", b:[
  "Let the database do the check inside the update:",
  {code:"UPDATE accounts\nSET balance = balance - 800\nWHERE id = 1 AND balance >= 800;"},
  "A single UPDATE locks the row while it runs. The second request waits, then re-reads the committed balance (200), the WHERE no longer matches, and it updates <b>0 rows</b>. The application reads the row count: 1 means paid, 0 means insufficient funds.",
  "This is the <b>conditional update</b>. It needs no extra locks or version columns and is usually the best answer when the whole rule fits in one row.",
  {ex:"In JPA it is a <code>@Modifying @Query</code> returning an int. The Spring deck and the practice bank both ask about it."}], w:["condupd"]},
 {h:"Fix 2: lock the row first", b:[
  "When the decision needs more than one statement (read the account, call a fraud check, then update), lock the row as you read it:",
  {code:"BEGIN;\nSELECT balance FROM accounts WHERE id = 1 FOR UPDATE;  -- others wait here\n-- check, then\nUPDATE accounts SET balance = balance - 800 WHERE id = 1;\nCOMMIT;"},
  "That is <b>pessimistic locking</b>: assume a conflict and prevent it. <code>FOR UPDATE NOWAIT</code> fails at once instead of waiting; <code>SKIP LOCKED</code> skips rows another transaction holds, which is how many workers take jobs from one table without colliding.",
  "The cost: others wait, and the lock lasts until COMMIT. Never hold it across a network call: a slow fraud service then blocks every payment on that account, and holds a connection from the pool the whole time."], w:["pessimistic","forupdate","skiplocked"]},
 {h:"Fix 3: detect the conflict", b:[
  "Add a version number to the row. Read it with the data; update only if it hasn't changed, and bump it:",
  {code:"UPDATE accounts SET balance = :new, version = version + 1\nWHERE id = 1 AND version = :readVersion;"},
  "If 0 rows changed, someone else got there first: re-read and retry, or tell the user. That is <b>optimistic locking</b>: assume conflicts are rare, and detect them instead of preventing them. JPA does it for you with a <code>@Version</code> field and an <code>OptimisticLockException</code>.",
  {ex:"Choosing: optimistic when conflicts are rare and the user can retry (editing a profile); pessimistic or a conditional update when they are frequent (one hot account) or the retry is expensive."}], w:["optimistic","version"]},
 {h:"Deadlocks", b:[
  "Transfer A moves money from account 1 to 2: it locks 1, then asks for 2. Transfer B, at the same moment, moves from 2 to 1: it locks 2, then asks for 1. Each waits for the other forever. That is a <b>deadlock</b>.",
  "Databases detect it and kill one of the two (Oracle: ORA-00060), which must retry.",
  "Prevention: always lock in the same order, for example the lower account id first, whichever way the money goes. Keep transactions short, so fewer locks are held at once.",
  {code:"long first = Math.min(from, to), second = Math.max(from, to);\nlock(first); lock(second);"}], w:["deadlock"]},
 {h:"Insert or update, and the pool", b:[
  "Recording an idempotency key: insert it if new, otherwise read what is there. Checking first and then inserting races, just like the balance. Let the unique constraint decide: insert, and treat a duplicate-key error as 'already there'. Or use the database's single-statement form: <code>MERGE</code> in Oracle, <code>INSERT ... ON CONFLICT</code> in Postgres. This is an <b>upsert</b>.",
  "Every transaction holds a database connection until it ends. The application keeps a fixed number of them (HikariCP's default is 10): the <b>connection pool</b>. Long transactions, or locks waiting on each other, use them all up, and every new request waits for a free connection and times out, even ones that don't touch the busy rows.",
  {ex:"How locking is asked: 'two requests debit one account', optimistic vs pessimistic, deadlocks, SKIP LOCKED for a job table. The trap is a check in Java followed by an update. Senior framing: 'Put the invariant where the database enforces it: a conditional update, a unique constraint, or a row lock that is held briefly.'"}], w:["upsert","pool"]}
],
design: [
 {h:"Each fact in one place", b:[
  "Suppose transfers stored the sender's name and city on every row. Nadia moves to Abu Dhabi, and now 4,000 rows say Dubai and one says Abu Dhabi. Storing a fact once, and pointing to it by key, avoids this. That is <b>normalisation</b>.",
  "In plain words, the usual target (third normal form): every column in a table describes that table's key, the whole key, and nothing but the key. The customer's city belongs to customers, not to transfers.",
  "Copying data back in on purpose, to save joins on a hot read path, is <b>denormalisation</b>. It is a trade: faster reads, and the duty to keep the copies in step. Reporting databases are often built this way on purpose: a central table of facts (transfers) with descriptive tables around it, a star schema."], w:["normal","denormal","star"]},
 {h:"Money, keys and constraints", b:[
  "Money is never a floating-point number: 0.1 + 0.2 isn't exactly 0.3 in binary. Use <code>NUMBER(19,4)</code> or <code>DECIMAL</code>, or whole minor units (fils, cents) in a 64-bit integer, and keep the currency beside it.",
  "Let the database enforce what must always be true: NOT NULL, foreign keys, unique keys, <code>CHECK (amount > 0)</code>. Application code has bugs and more than one service may write; a <b>constraint</b> holds for all of them.",
  {ex:"Two other questions you'll meet: soft delete (a deleted_at column instead of removing the row; every query must then filter it) and finding a schema's tables and columns, which every database exposes as tables: <code>information_schema</code> in Postgres and MySQL, <code>USER_TABLES</code> and <code>USER_TAB_COLUMNS</code> in Oracle."}], w:["constraint","catalog"]},
 {h:"A ledger, not just a balance", b:[
  "A single balance column, updated in place, can't answer 'how did it get to 200?' Banks keep a <b>ledger</b>: an append-only table of entries, each a debit or credit to one account, never updated or deleted. A transfer writes two entries in one transaction, one minus and one plus, that sum to zero. That is <b>double-entry</b> bookkeeping.",
  {code:"entries(id, transfer_id, account_id, amount, created_at)\n-- transfer 77: (77, acct 1, -500) and (77, acct 2, +500)"},
  "The balance is the sum of an account's entries. To keep reads fast, also store it on the account and update it in the same transaction, guarded by the conditional update from lesson 6. A mistake is corrected by a new reversing entry, never by editing an old one, so the history stays an audit trail."], w:["ledger","doubleentry"]},
 {h:"Changing the schema with no downtime", b:[
  "Rename <code>accounts.branch</code> to <code>branch_code</code> while the service runs on 10 servers. During a rolling deploy old and new code run together, so a straight rename breaks the old code at once.",
  "Do it in steps, each safe with both versions running. This is <b>expand and contract</b>:",
  {ul:["Expand: add the new column. New code writes both, still reads the old.","Backfill the new column in small batches (one huge UPDATE locks and bloats).","Switch reads to the new column.","Contract: once no code uses the old column, drop it, in a later release."]},
  "Schema changes go in versioned migration files run by a tool such as <b>Flyway</b> or Liquibase, so every environment gets the same changes in the same order.",
  {ex:"Oracle and Postgres can add a nullable column instantly. Adding an index to a large live table should be done online (<code>CREATE INDEX CONCURRENTLY</code> in Postgres, <code>ONLINE</code> in Oracle)."}], w:["expand","migration"]},
 {h:"More reads: replicas", b:[
  "Statements and reports are swamping the database. Add copies that receive every change from the primary and serve reads only. They are <b>read replicas</b>.",
  "The catch: copying takes time, from milliseconds to seconds under load. Nadia pays, then opens her history, which reads a replica that hasn't got the payment yet. That delay is <b>replication lag</b>.",
  "Fixes: read your own recent writes from the primary (for a few seconds after a write, or for that screen); send anything that decides money (the balance check) to the primary always; show 'pending' rather than nothing."], w:["replica","replag"]},
 {h:"More data: partitions and shards", b:[
  "The transfers table reaches billions of rows. Split it by month inside one database: queries for this month touch only that piece, and an old month is dropped in one step. That is <b>partitioning</b>.",
  "When one server can no longer take the writes, split the data across several databases, for example by customer id. That is <b>sharding</b>. It costs a lot: a transfer between customers on two shards is no longer one local transaction, joins across shards are gone, and moving data when you add a shard is a project. Do it last.",
  {ex:"Order of steps, cheapest first: better queries and indexes, a bigger server, read replicas and a cache, partitioning, then sharding."}], w:["partitioning","sharding"]},
 {h:"SQL or NoSQL", b:[
  "NoSQL is a family: <b>key-value</b> (Redis, DynamoDB: get and put by key), <b>document</b> (MongoDB: one JSON document per record), <b>wide-column</b> (Cassandra: huge write rates spread over many servers), <b>graph</b> (Neo4j: relationships first).",
  "They give up some of what a relational database offers (joins, multi-row transactions, ad-hoc queries) to gain scale-out or a data shape that fits. Many offer eventual consistency, described as BASE: basically available, soft state, eventually consistent.",
  "For a ledger and balances, relational wins: you need transactions and constraints. For a session store, a feed, or device events at huge volume, NoSQL often fits.",
  {ex:"How design is asked: normalise this, model a ledger, change a column live, scale reads, SQL or NoSQL. The trap is choosing NoSQL 'because it scales' without saying what is lost. Senior framing: 'I'd start relational for anything that moves money, and add a specialised store for one access pattern when the numbers say so.'"}], w:["nosql","base"]}
]
};

const GLOSS = [
["pk","Primary key","primary keys?","The column (or columns) that names each row of a table uniquely. Never NULL, never repeated.","join"],
["fk","Foreign key","foreign keys?","A column holding another table's primary key. With a constraint, the database refuses a value that doesn't exist there.","join"],
["inner","Inner join","inner joins?","A join that returns a row only when both sides match.","join"],
["left","Left join","left (outer )?joins?","A join that keeps every row of the left table, with NULLs where the right side has no match.","join"],
["outer","Full outer join","full outer joins?|right joins?","Right join: a left join written the other way round. Full outer: keeps unmatched rows from both sides.","join"],
["fanout","Fan-out","fan-out","Rows multiplying when a join matches many rows, which inflates sums over the join.","join"],
["cross","Cross join","cross joins?|cartesian product","Every row of one table paired with every row of the other: 3 rows and 4 rows give 12.","join"],
["tvl","Three-valued logic","three-valued logic","SQL's true, false and unknown. Any comparison with NULL is unknown, which WHERE treats as not true.","join"],
["antijoin","Anti-join","anti-joins?","Finding rows with no match in another table. Write it with NOT EXISTS or a LEFT JOIN with IS NULL.","join"],
["order","Logical execution order","logical execution order","FROM and JOIN, WHERE, GROUP BY, HAVING, SELECT, ORDER BY, LIMIT: the order a query is evaluated in, not written in.","join"],
["groupby","GROUP BY","GROUP BY","Collapses rows into one row per distinct value of the listed columns.","agg",true],
["aggregate","Aggregate function","aggregate functions?|aggregates?","COUNT, SUM, AVG, MIN, MAX: turn many values into one. All but COUNT(*) skip NULLs.","agg"],
["coalesce","COALESCE","COALESCE","Returns the first argument that isn't NULL: COALESCE(bonus, 0) treats a missing bonus as zero.","agg",true],
["having","HAVING","HAVING","Filters groups after GROUP BY, so it can test aggregates. WHERE filters rows before.","agg",true],
["unique","Unique constraint","unique constraints?","A rule that no two rows share a value (or combination) in the given columns.","agg"],
["correlated","Correlated subquery","correlated subquer(y|ies)","A subquery that refers to the outer query's current row, so it is evaluated once per row.","agg"],
["window","Window function","window functions?","A function computed over rows related to the current row (OVER ...), without collapsing them into one.","win"],
["partition","PARTITION BY","PARTITION BY","Inside OVER: which rows belong to the same window. Like GROUP BY without collapsing.","win",true],
["rownum","ROW_NUMBER","ROW_NUMBER","Numbers rows 1, 2, 3 within each window. Ties get different numbers.","win",true],
["rank","RANK","RANK","Ties share a rank, then the next rank skips: 1, 2, 2, 4.","win",true],
["denserank","DENSE_RANK","DENSE_RANK","Ties share a rank with no gap after: 1, 2, 2, 3.","win",true],
["frame","Window frame","window frames?|frames?","Which rows of the window a function sees for the current row, set with ROWS BETWEEN ... AND ...","win"],
["lag","LAG and LEAD","LAG|LEAD","Read a column from the previous (LAG) or next (LEAD) row of the window.","win",true],
["fullscan","Full table scan","full (table )?scans?","Reading every row of the table to find the matches.","idx"],
["index","Index","indexes|index","A separate sorted structure of some columns, pointing to rows, so lookups don't read the whole table.","idx"],
["btree","B-tree","B-trees?","The usual index structure: a shallow balanced tree. Serves equality, ranges and sorting.","idx"],
["composite","Composite index","composite index(es)?","An index on several columns, sorted by the first, then the second within it, and so on.","idx"],
["prefix","Leftmost prefix","leftmost prefix","A composite index can only be used from its first column onwards.","idx"],
["covering","Covering index","covering index(es)?","An index holding every column a query needs, so the table itself isn't read.","idx"],
["sargable","Sargable","sargable","A condition an index can serve: the indexed column alone on one side, no function wrapped round it.","idx"],
["selectivity","Selectivity","selectivity","How few rows a condition matches. Low selectivity (most rows match) makes an index lookup slower than a scan.","idx"],
["plan","Query plan","query plans?|execution plans?|EXPLAIN","How the database will run a query: which indexes, which join methods, in what order. Shown by EXPLAIN.","idx"],
["bind","Bind variable","bind variables?|placeholders?","A ? in the SQL whose value is sent separately. Prevents injection and lets the plan be reused.","idx"],
["sqli","SQL injection","SQL injection","Input that becomes part of the SQL text because it was concatenated in, changing what the query does.","idx"],
["tx","Transaction","transactions?","Statements that succeed or fail together, ended by COMMIT or ROLLBACK.","tx"],
["acid","ACID","ACID","Atomicity, consistency, isolation, durability: the guarantees of a database transaction.","tx",true],
["dirty","Dirty read","dirty reads?","Reading another transaction's change before it commits; it may roll back.","tx"],
["nonrepeat","Non-repeatable read","non-repeatable reads?","Reading the same row twice in one transaction and getting different values.","tx"],
["phantom","Phantom read","phantom reads?|phantoms?","Running the same query twice and getting new rows that another transaction inserted.","tx"],
["lostupd","Lost update","lost updates?","Two transactions read the same value and both write; one write silently overwrites the other.","tx"],
["isolation","Isolation level","isolation levels?","How much concurrent transactions are shielded from each other: read uncommitted, read committed, repeatable read, serializable.","tx"],
["serializable","Serializable","serializable","The strictest level: the result is as if transactions ran one after another. Costs waits or retries.","tx"],
["mvcc","MVCC","MVCC|multi-version concurrency control","Keeping old row versions so readers see a consistent snapshot without waiting for writers.","tx",true],
["skew","Write skew","write skew","Two transactions read the same data, write different rows, and together break a rule each one checked.","tx"],
["condupd","Conditional update","conditional updates?","An UPDATE whose WHERE also checks the rule (balance >= amount); the row count says whether it happened.","lock"],
["pessimistic","Pessimistic locking","pessimistic locking|pessimistic locks?","Locking rows when you read them so nobody else can change them until you commit.","lock"],
["forupdate","SELECT FOR UPDATE","FOR UPDATE","Reads rows and locks them until the transaction ends. NOWAIT fails instead of waiting.","lock",true],
["skiplocked","SKIP LOCKED","SKIP LOCKED","With FOR UPDATE: skip rows another transaction has locked. Lets many workers take jobs from one table.","lock",true],
["optimistic","Optimistic locking","optimistic locking|optimistic locks?","No lock on read; the write checks the row is unchanged (a version number) and fails if it isn't.","lock"],
["version","Version column","version columns?|@Version","A number bumped on every update; an update that expects the old number finds 0 rows if someone else changed it.","lock"],
["deadlock","Deadlock","deadlocks?","Two transactions each holding a lock the other needs. The database kills one.","lock"],
["upsert","Upsert","upserts?|MERGE","Insert if the row is new, otherwise update, in one statement: MERGE in Oracle, ON CONFLICT in Postgres.","lock"],
["pool","Connection pool","connection pools?","A fixed set of open database connections the application borrows and returns. HikariCP in Spring Boot.","lock"],
["normal","Normalisation","normali[sz]ation|normali[sz]ed?|third normal form","Storing each fact once and pointing to it by key, so a change is made in one place.","design"],
["denormal","Denormalisation","denormali[sz]ation|denormali[sz]ed?","Copying data into another table on purpose to save joins, at the cost of keeping copies in step.","design"],
["star","Star schema","star schemas?","A reporting design: one central table of facts with descriptive tables around it.","design"],
["constraint","Constraint","constraints?","A rule the database enforces on every write: NOT NULL, foreign key, unique, CHECK.","design"],
["catalog","System catalog","information_schema|system catalog|USER_TABLES","Tables the database keeps about itself: which tables and columns exist.","design"],
["ledger","Ledger","ledgers?","An append-only record of every debit and credit. Balances are derived from it; mistakes are reversed, not edited.","design"],
["doubleentry","Double-entry","double-entry","Every movement written as a debit and a matching credit that sum to zero.","design"],
["expand","Expand and contract","expand and contract","Changing a schema in steps that each work with old and new code: add, backfill, switch, then remove.","design"],
["migration","Migration tool","Flyway|Liquibase","Runs versioned schema-change scripts in order, the same in every environment.","design"],
["replica","Read replica","read replicas?|replicas?","A copy of the database that receives every change from the primary and serves reads.","design"],
["replag","Replication lag","replication lag","The delay before a replica has a change the primary already committed.","design"],
["partitioning","Partitioning","partitioning|partitioned","Splitting one table into pieces (say by month) inside one database.","design"],
["sharding","Sharding","sharding|shards?","Splitting data across several databases, each holding part of it, for example by customer id.","design"],
["nosql","NoSQL","NoSQL|key-value|wide-column|document stores?","Databases that drop some relational features (joins, multi-row transactions) for scale or a different data shape.","design",true],
["base","BASE","BASE","Basically available, soft state, eventually consistent: the trade many NoSQL stores make instead of ACID.","design",true]
];

const CARDS = [
{id:"jo01",m:"join",q:"customers has 5 rows; 2 of them have no accounts; the other 3 have 2 accounts each. How many rows from customers INNER JOIN accounts? From LEFT JOIN?",a:["Inner: 6 (3 customers × 2). Left: 8 (the 6, plus one row with NULLs for each of the 2 customers with no accounts)."]},
{id:"jo02",m:"join",q:"Write: customers who have no account.",a:[{code:"SELECT c.* FROM customers c\nWHERE NOT EXISTS (SELECT 1 FROM accounts a WHERE a.customer_id = c.id);"},"Or LEFT JOIN accounts and WHERE a.id IS NULL."]},
{id:"jo03",m:"join",q:"A LEFT JOIN from customers to accounts with WHERE a.branch = 'Dubai' returns no customers without accounts. Why, and the fix?",a:["The WHERE runs after the join and rejects the NULL rows (NULL = 'Dubai' is unknown), so it behaves like an inner join. Move the condition into the ON clause."]},
{id:"jo04",m:"join",q:"x NOT IN (SELECT y FROM t) returns no rows though you expect many. What is in t?",a:["At least one NULL in y. Comparing with NULL is unknown, so NOT IN is never true. Use NOT EXISTS."]},
{id:"jo05",m:"join",q:"SUM(a.balance) per customer comes out three times too high after you joined transfers too. Why and fix?",a:["Fan-out: each account row repeats once per matching transfer. Aggregate accounts and transfers separately in subqueries, then join the totals."]},
{id:"jo06",m:"join",q:"Why can't WHERE use an alias defined in SELECT, while ORDER BY can?",a:["Logical order: WHERE runs before SELECT, ORDER BY after it."]},
{id:"jo07",m:"join",q:"Table A has 3 rows and B has 4. Range of row counts for an inner join, and the count for a cross join?",a:["Inner: 0 to 12, depending on matches. Cross join: exactly 12."]},
{id:"jo08",m:"join",q:"What does a foreign key constraint protect against, and what does it cost?",a:["A child row pointing at a parent that doesn't exist, and deleting a parent that still has children. Cost: a check on every insert, update and delete (index the foreign key column, or deletes on the parent scan the child table)."]},
{id:"ag01",m:"agg",q:"A table has 10 rows, 3 with NULL in bonus. COUNT(*), COUNT(bonus), and what does AVG(bonus) divide by?",a:["10, 7, and AVG divides by 7: NULLs are skipped."]},
{id:"ag02",m:"agg",q:"Write: emails that appear more than once in customers, with how many times.",a:[{code:"SELECT email, COUNT(*) FROM customers\nGROUP BY email HAVING COUNT(*) > 1;"}]},
{id:"ag03",m:"agg",q:"WHERE SUM(balance) > 1000 fails. Why, and what goes there instead?",a:["WHERE runs before grouping, so there is no SUM yet. Use HAVING SUM(balance) > 1000 after GROUP BY."]},
{id:"ag04",m:"agg",q:"SELECT branch, customer_id, SUM(balance) FROM accounts GROUP BY branch. What happens?",a:["Error in Oracle and Postgres: customer_id is neither grouped nor aggregated, so there is no single value to show."]},
{id:"ag05",m:"agg",q:"Write: accounts whose balance is above their own branch's average.",a:[{code:"SELECT id FROM (\n  SELECT id, balance, AVG(balance) OVER (PARTITION BY branch) AS avg_b\n  FROM accounts) x\nWHERE balance > avg_b;"},"A correlated subquery also works."]},
{id:"ag06",m:"agg",q:"You found duplicate customers by email. What do you do so it never happens again?",a:["Clean up (keep one per email), then add a unique constraint on email. The constraint holds for every writer; a check in code races."]},
{id:"ag07",m:"agg",q:"Count customers per city, including cities whose count is 0, from a cities table.",a:[{code:"SELECT ci.name, COUNT(c.id)\nFROM cities ci LEFT JOIN customers c ON c.city = ci.name\nGROUP BY ci.name;"},"COUNT(c.id), not COUNT(*): COUNT(*) would count the NULL row as 1."]},
{id:"wi01",m:"win",q:"Balances 900, 700, 700, 500. ROW_NUMBER, RANK and DENSE_RANK in descending order?",a:["ROW_NUMBER 1, 2, 3, 4. RANK 1, 2, 2, 4. DENSE_RANK 1, 2, 2, 3."]},
{id:"wi02",m:"win",q:"Write: the second-highest balance in each branch, where ties share a place.",a:[{code:"SELECT branch, balance FROM (\n  SELECT branch, balance,\n    DENSE_RANK() OVER (PARTITION BY branch ORDER BY balance DESC) AS r\n  FROM accounts) x\nWHERE r = 2;"}]},
{id:"wi03",m:"win",q:"Write: the latest transfer of every account.",a:[{code:"SELECT * FROM (\n  SELECT t.*, ROW_NUMBER() OVER (PARTITION BY from_acct ORDER BY created_at DESC) rn\n  FROM transfers t) x\nWHERE rn = 1;"}]},
{id:"wi04",m:"win",q:"Why does WHERE ROW_NUMBER() OVER (...) = 1 fail?",a:["Window functions are computed at SELECT time, after WHERE. Compute it in a subquery or CTE and filter outside."]},
{id:"wi05",m:"win",q:"Write a running balance per account from entries(acct, created_at, amount).",a:[{code:"SUM(amount) OVER (PARTITION BY acct ORDER BY created_at\n  ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)"}]},
{id:"wi06",m:"win",q:"Two entries share a timestamp and the running total jumps by both at once. Why?",a:["With ORDER BY and no frame, the default frame (RANGE) includes peer rows with the same ORDER BY value. Write ROWS BETWEEN ... or add a tie-breaker such as id to the ORDER BY."]},
{id:"wi07",m:"win",q:"How do you find the time since the previous transfer on the same account?",a:["created_at - LAG(created_at) OVER (PARTITION BY from_acct ORDER BY created_at)."]},
{id:"wi08",m:"win",q:"GROUP BY or a window function: 'every account with its branch total beside it'?",a:["Window: SUM(balance) OVER (PARTITION BY branch). GROUP BY would collapse the accounts."]},
{id:"wi09",m:"win",q:"Delete duplicate customers by email, keeping the earliest created.",a:["Number rows with ROW_NUMBER() OVER (PARTITION BY email ORDER BY created_at), then delete the ids where the number is above 1."]},
{id:"ix01",m:"idx",q:"Index on (from_acct, created_at). Which of these use it: WHERE from_acct = 7; WHERE created_at > :d; WHERE from_acct = 7 ORDER BY created_at?",a:["First and third (the third needs no sort). The second can't: it skips the leading column."]},
{id:"ix02",m:"idx",q:"WHERE TRUNC(created_at) = DATE '2026-11-14' does a full scan despite an index on created_at. Fix?",a:["Write a range on the raw column: created_at >= DATE '2026-11-14' AND created_at < DATE '2026-11-15'. Or a function-based index on TRUNC(created_at)."]},
{id:"ix03",m:"idx",q:"An index on status, where 95% of rows are DONE. Why does WHERE status = 'DONE' ignore it?",a:["Low selectivity: reading 95% of rows through the index is slower than scanning. The optimiser is right. It would use it for the rare status."]},
{id:"ix04",m:"idx",q:"Why not index every column?",a:["Every write must update every index, they take space, and the optimiser has more to choose from. Index the access paths you run."]},
{id:"ix05",m:"idx",q:"What is a covering index?",a:["One that holds all the columns a query needs, so the table isn't read at all."]},
{id:"ix06",m:"idx",q:"A query is slow. Your first three steps?",a:["Get its plan (EXPLAIN / DBMS_XPLAN) with real numbers if possible; compare estimated and actual rows; look for full scans of big tables, big sorts, nested loops over many rows. Also check how many times the application runs it (N+1)."]},
{id:"ix07",m:"idx",q:"Two reasons to use PreparedStatement with ? instead of building the SQL string.",a:["Values can't become SQL, so no injection. The database reuses one parsed plan instead of a new statement per value."]},
{id:"ix08",m:"idx",q:"LIKE 'sam%' vs LIKE '%sam' on an indexed name column?",a:["The first can use the index (a range in sorted order). The second can't: it doesn't know where to start."]},
{id:"tx01",m:"tx",q:"ACID, one plain sentence each.",a:["Atomic: all or nothing. Consistent: constraints hold. Isolated: concurrent work doesn't see half-done work. Durable: committed survives a crash."]},
{id:"tx02",m:"tx",q:"Define dirty read, non-repeatable read and phantom read.",a:["Reading uncommitted changes; reading one row twice with different values; one query twice with new rows."]},
{id:"tx03",m:"tx",q:"Default isolation level of Oracle, Postgres and MySQL InnoDB?",a:["Read committed, read committed, repeatable read."]},
{id:"tx04",m:"tx",q:"Does read committed prevent a lost update on a balance read in Java and then written back?",a:["No. Both transactions read the committed value and both write. Use a conditional update, a row lock or a version check."]},
{id:"tx05",m:"tx",q:"How does Oracle let a report read while payments update the same rows?",a:["MVCC: the reader sees the committed versions as of its statement start, built from undo. Readers don't block writers or the reverse."]},
{id:"tx06",m:"tx",q:"A long report fails with ORA-01555. What happened?",a:["Snapshot too old: the undo needed to rebuild old versions was overwritten while the query ran. Shorter queries, more undo retention, or run it on a replica."]},
{id:"tx07",m:"tx",q:"Give an example of write skew and one fix.",a:["Two withdrawals from two accounts of one customer each check the combined balance, then each updates its own account; together they go negative. Fix: serializable with retry, or lock both rows with FOR UPDATE."]},
{id:"tx08",m:"tx",q:"Why not run everything serializable?",a:["More waiting and more transactions failing that must be retried, so lower throughput. Protect the specific invariant instead."]},
{id:"lo01",m:"lock",q:"Write the debit that can't overspend, and say how the code knows it worked.",a:[{code:"UPDATE accounts SET balance = balance - :amt\nWHERE id = :id AND balance >= :amt;"},"Rows affected: 1 means debited, 0 means insufficient funds (or no such account)."]},
{id:"lo02",m:"lock",q:"Optimistic vs pessimistic locking: what each does and when to pick it.",a:["Optimistic: no lock, check a version on write, retry on conflict; when conflicts are rare. Pessimistic: lock on read (FOR UPDATE); when conflicts are frequent or a retry is costly."]},
{id:"lo03",m:"lock",q:"Why never hold SELECT FOR UPDATE across a call to a fraud service?",a:["The lock and the connection are held for the whole call. A slow service blocks every payment on that account and drains the connection pool."]},
{id:"lo04",m:"lock",q:"Two transfers between accounts 1 and 2 in opposite directions deadlock. Prevention?",a:["Lock in a fixed order, e.g. lower account id first, whatever the direction. Keep transactions short. Retry the victim."]},
{id:"lo05",m:"lock",q:"Ten workers take jobs from a jobs table without taking the same job. How?",a:["SELECT ... FROM jobs WHERE status = 'NEW' ... FOR UPDATE SKIP LOCKED, then mark the job taken in the same transaction."]},
{id:"lo06",m:"lock",q:"Saving an idempotency key: why not 'SELECT, and INSERT if missing'?",a:["Two requests can both see it missing and both insert. Rely on a unique constraint (catch the duplicate error) or a single MERGE / ON CONFLICT."]},
{id:"lo07",m:"lock",q:"JPA throws OptimisticLockException. What happened and what do you do?",a:["Another transaction updated the row after you read it (the @Version changed). Re-read and retry, or report the conflict to the user."]},
{id:"lo08",m:"lock",q:"Requests that don't touch the busy account also start timing out. Why?",a:["Transactions waiting on locks hold their connections, the pool runs out, and every request waits for a connection."]},
{id:"lo09",m:"lock",q:"Pessimistic lock with NOWAIT: what changes?",a:["If the row is already locked the statement fails at once instead of waiting, so the caller can retry later or answer 'busy'."]},
{id:"de01",m:"design",q:"Why not store the customer's city on every transfer row?",a:["When the city changes, thousands of copies disagree. Store it once in customers (normalised) and join; copy it only on purpose for a hot read path."]},
{id:"de02",m:"design",q:"Which column type for money, and why not FLOAT?",a:["DECIMAL / NUMBER(19,4), or an integer of minor units, with the currency. Binary floats can't hold 0.1 exactly, so sums drift."]},
{id:"de03",m:"design",q:"Model a ledger for transfers. What is never allowed?",a:["An entries table: one row per debit or credit, two per transfer summing to zero, written in one transaction. Never update or delete an entry; correct with a reversing entry."]},
{id:"de04",m:"design",q:"Rename a column on a live service with rolling deploys. Steps?",a:["Add the new column; write both; backfill in batches; read the new; later release drops the old. Expand and contract, in migration scripts (Flyway)."]},
{id:"de05",m:"design",q:"After paying, a customer's history doesn't show the payment for 2 seconds. Cause and fixes?",a:["Replication lag: history reads a replica. Read recent own writes from the primary, show pending, or route that screen to the primary."]},
{id:"de06",m:"design",q:"Partitioning vs sharding?",a:["Partitioning splits a table inside one database (easy, local transactions stay). Sharding splits data across databases (scales writes, loses cross-shard transactions and joins)."]},
{id:"de07",m:"design",q:"Name four NoSQL families with one use each.",a:["Key-value (sessions, cache), document (product catalogue), wide-column (huge event or sensor writes), graph (relationships, fraud rings)."]},
{id:"de08",m:"design",q:"SQL or NoSQL for account balances? Defend it.",a:["SQL: multi-row transactions, constraints and the conditional update keep money correct. Scale reads with replicas and caches first."]},
{id:"de09",m:"design",q:"How do you list the columns of a table in Oracle? In Postgres?",a:["Oracle: USER_TAB_COLUMNS (or ALL_TAB_COLUMNS). Postgres: information_schema.columns."]},
{id:"de10",m:"design",q:"Cheapest to most expensive: five ways to handle more load on a database.",a:["Better queries and indexes; a bigger server; read replicas and a cache; partitioning; sharding."]}
];
