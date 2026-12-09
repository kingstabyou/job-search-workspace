/* Threads and Spring Boot from zero, taught through the two practice projects:
   ~/dev/java-concurrency-lab and ~/dev/spring-microservices-demos. Running example: Sara (5000 AED) and Omar (300 AED).
   General knowledge only: the projects are a study lab, nothing here is a claim about anyone's work. */
const DECK = {
  key: "labtut",
  title: "Threads and Spring Labs",
  eyebrow: "From zero · taught through your two lab projects",
  h1: "Threads and Spring, from your labs",
  search: "synchronized, @Transactional, @Async…",
  intro: [
    "<b>Ten short lessons, about 6 minutes each.</b> Lessons 1 to 4 teach threads with the concurrency lab. Lessons 5 to 10 teach Spring Boot and its annotations with the microservices demo. Every step names the class to open in IntelliJ if you want to see it run.",
    "<b>One story runs through all of it:</b> Sara has 5000 AED, Omar has 300 AED, and money moves between them.",
    "<b>Short on time?</b> Do lessons 1, 2, 5, 6 and 7. They cover the questions asked most: races, locks, beans, REST endpoints and @Transactional.",
    "<b>After each lesson, do its cards.</b> Say the answer aloud before you flip."
  ],
  more: [
    {h: "Where this sits", items: [
      "This deck follows the two projects. For the same topics in more depth, use the <b>Java and Concurrency</b> and <b>Spring and JPA</b> decks.",
      "Both projects have a README with a guided tour. Find the teaching comments in the demo with Find in Files → <code>LEARN:</code>."
    ]},
    {h: "Saying it honestly", items: [
      "Both projects are practice. Say 'I built a lab to practise this', not 'we did this at work'.",
      "Java 21+ features (virtual threads), Kafka and the five HTTP clients are study, not production experience."
    ]}
  ],
  desk: {h: "At a desk", p: "The one-page review with every measured number is the Lab Gist. Ask Claude <b>'quiz me on the labs'</b> for follow-up questions."}
};

const MODS = [
  {id:"thr", name:"Threads and the lost deposit", short:"Races", min:7, sum:"What a thread is, why two deposits can lose money, synchronized, atomics and volatile. Lab stops 1 and 2."},
  {id:"lock", name:"Check-then-act, deadlock and limits", short:"Locks", min:7, sum:"Why a safe check plus a safe write isn't safe, optimistic vs pessimistic, deadlock, Semaphore. Stops 3, 4 and 8."},
  {id:"pool", name:"Pools, futures and queues", short:"Pools", min:7, sum:"Thread pools and how they fail, CompletableFuture fan-out, BlockingQueue, ThreadLocal. Stops 5, 6, 7 and 9."},
  {id:"vt", name:"Virtual threads and keeping order", short:"Virtual", min:6, sum:"Platform vs virtual threads, pinning, parallel streams, per-account ordering. Stops 10, 11 and 12."},
  {id:"boot", name:"Spring Boot from zero: beans and annotations", short:"Spring basics", min:8, sum:"What Spring does for you, @SpringBootApplication, @Service and friends, injection, settings, and the proxy."},
  {id:"web", name:"A REST endpoint, annotation by annotation", short:"REST", min:7, sum:"account-service's controller, validation, errors as problem details, and the correlation-id filter."},
  {id:"data", name:"Saving data: JPA, @Transactional and locking", short:"Data", min:7, sum:"Entities, repositories, transactions, @Version, idempotency keys, and why no transaction wraps an HTTP call."},
  {id:"spthr", name:"Threads inside Spring", short:"Spring threads", min:6, sum:"@Async and its executor, the self-call trap, MDC on another thread, @Scheduled, virtual threads on Tomcat."},
  {id:"calls", name:"Services calling services", short:"HTTP clients", min:7, sum:"One interface and five clients, timeouts and retries, circuit breakers, the gateway."},
  {id:"kafka", name:"Kafka in Spring", short:"Kafka", min:6, sum:"Topics, partitions and keys, sending and listening, retries and the dead-letter topic, the outbox."}
];

const LESSONS = {
thr: [
 {h:"Two cashiers, one balance", b:[
  "A <b>thread</b> is one line of work moving through your code. A Java program can run many at the same time, and a web server like Tomcat gives every incoming request its own.",
  "Threads have their own local variables, but they share the objects in memory. So if two threads touch Sara's account object, they touch the <i>same</i> balance. That is <b>shared state</b>, and it's where every problem in the next four lessons comes from.",
  {ex:"Sara has 5000 AED. Her salary (1000) and a refund (200) arrive at the same moment, on two threads. The right answer is 6200. Lesson 1 is about why you sometimes get 5200."},
  "Open <code>t01_race/RaceInTheDebugger</code> in the concurrency lab: it is exactly this story, in 20 lines."], w:["thread","shared-state"]},
 {h:"Why a deposit can vanish", b:[
  "<code>balance += amount</code> looks like one step, but the processor does three: <b>read</b> the balance, <b>add</b>, <b>write</b> it back.",
  {code:"long read = balance;           // salary reads 5000, refund reads 5000\nlong updated = read + amount;  // 6000 and 5200\nbalance = updated;             // salary writes 6000, then refund writes 5200"},
  "Both threads read 5000 before either wrote. The last write wins, and 1000 AED disappears. That is a <b>race condition</b>, and this kind is called a <b>lost update</b>. An operation that can't be split like this is <b>atomic</b>; <code>+=</code> isn't.",
  {ex:"The lab's <code>LostUpdateDemo</code>: 8 threads × 100,000 deposits lost 641,931 of them. A normal run of <code>RaceInTheDebugger</code> prints 6200, because races are rare. With 'Suspend: Thread' breakpoints you can make it print 5200 every time."}], w:["race","lost-update","atomic"]},
 {h:"Fix 1: one at a time, with synchronized", b:[
  "Put <code>synchronized</code> on the method. Every object has a built-in lock, its <b>monitor</b>. A thread must hold it to enter, so only one thread at a time runs the method. The others wait (the debugger shows them as MONITOR or BLOCKED).",
  {code:"public synchronized void deposit(long fils) { balance += fils; }\npublic synchronized long balance() { return balance; }"},
  "The guarded code is the <b>critical section</b>. Notice the read is synchronized too: the lock also makes sure the reader sees the latest value (more on that in step 5).",
  "<code>ReentrantLock</code> does the same job as a separate object, with extras: <code>tryLock(timeout)</code> to give up instead of waiting forever. Always unlock in <code>finally</code>.",
  {ex:"<code>LostUpdateDemo.SynchronizedAccount</code> and <code>LockAccount</code>: 0 lost."}], w:["synchronized","monitor","critical-section","reentrantlock"]},
 {h:"Fix 2: atomics, without a lock", b:[
  "For a single number there's a lighter tool. <code>AtomicLong.addAndGet(1000)</code> does the read, add and write as one indivisible step.",
  "Inside, it uses <b>CAS</b> (compare-and-swap), one processor instruction: 'if the value is still 5000, make it 6000; if someone changed it, tell me'. On failure it re-reads and tries again. Nobody waits on a lock.",
  {code:"AtomicLong balance = new AtomicLong(5000);\nbalance.addAndGet(1000);   // safe from any number of threads"},
  "<code>LongAdder</code> spreads a busy counter over several cells and adds them up when read. Under heavy contention it's faster than AtomicLong, but it suits counters only, not balances you check.",
  {ex:"Rule of thumb: one value → an atomic. Several fields that must change together (debit one account, credit another) → a lock."}], w:["atomic-class","cas"]},
 {h:"Visibility: the flag nobody sees", b:[
  "A different bug. A worker loops <code>while (!stop)</code>. Main sets <code>stop = true</code>. The worker can loop <i>forever</i>: each core may keep its own copy of the value, and the JIT may read it once and never again.",
  "Making a write seen by other threads is <b>visibility</b>. Mark the field <code>volatile</code>: every read gets the latest write. Java's rule for 'this write is seen by that read' is called <b>happens-before</b>. Unlocking a monitor, writing a volatile and starting a thread all create it.",
  {ex:"Trap: volatile gives visibility, <b>not</b> atomicity. <code>VolatileAccount</code> in the lab still lost 513,591 deposits, because <code>+=</code> is still read, add, write. Open <code>t02_visibility/VisibilityDemo</code> to see the loop that never stops."}], w:["volatile","visibility","happens-before"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'Is <code>count++</code> thread-safe?', 'What does volatile do?', 'synchronized vs ReentrantLock?'",
   "<b>The trap:</b> 'Just make it volatile.' The answer: that fixes visibility, not the read-add-write.",
   "<b>How to reproduce a race:</b> a stress test with a start gate (all threads released together), or debugger breakpoints set to Suspend: Thread."
  ]},
  {ex:"Senior framing: 'I pick the smallest tool. Don't share the data if I can avoid it. If I must, an atomic for one value, a lock when several fields change together, and I keep the critical section short.'"},
  "Everything here works the same in Java 8 and 11."], w:[]}
],
lock: [
 {h:"Check, then act", b:[
  "Omar has 300 AED. A debit does: <i>if the balance is at least 50, take 50</i>. Twenty debit threads run at once.",
  {code:"if (balance >= 50) {   // two threads both see 50 here...\n    balance -= 50;     // ...and both take it: -50\n}"},
  "Each line alone might be safe, but the <i>pair</i> isn't. Between the check and the act, another thread can act. This is <b>check-then-act</b>, the most common race in real code.",
  "The fix: the check and the act must be one atomic step. Put both inside one <code>synchronized</code> block, or use a CAS loop (next steps).",
  {ex:"<code>t03_checkthenact/CheckThenActDemo</code>: balance −50 in about 1 run in 3. Fixed: exactly 6 debits succeed and the balance ends at 0."}], w:["check-then-act"]},
 {h:"A thread-safe map isn't enough", b:[
  "<code>ConcurrentHashMap</code> is safe for each single call. But 'if the key isn't there, put it' is two calls, so two threads can both find it missing.",
  {code:"// BROKEN: two calls\nif (!sent.containsKey(key)) { sent.put(key, send()); }\n// FIXED: one atomic call\nsent.computeIfAbsent(key, k -> send());"},
  "<code>computeIfAbsent</code>, <code>merge</code> and <code>putIfAbsent</code> do the check and the write as one operation.",
  {ex:"Lab: the same Idempotency-Key on 16 threads was sent 5 times; with <code>computeIfAbsent</code>, once. A plain <code>HashMap</code> filled from many threads kept only 46,748 of 80,000 entries."}], w:["concurrenthashmap","computeifabsent"]},
 {h:"Optimistic vs pessimistic", b:[
  "There are two ways to stop two debits clashing.",
  {ul:[
   "<b>Pessimistic:</b> lock first, then work. Others wait. That's <code>synchronized</code>.",
   "<b>Optimistic:</b> work without a lock, and at the end check that nobody changed the value. If someone did, re-read and retry. That's the CAS loop in the lab's <code>CasWallet</code>."
  ]},
  "Optimistic wins when clashes are rare (no waiting). Pessimistic wins when they're frequent (no wasted retries).",
  {ex:"Remember this pair. It comes back in lesson 7 inside the database: <code>@Version</code> is optimistic, <code>SELECT … FOR UPDATE</code> is pessimistic. Same idea, different place."}], w:["optimistic","pessimistic"]},
 {h:"Deadlock: two transfers, stuck forever", b:[
  "A transfer locks both accounts. Sara→Omar locks Sara, then Omar. At the same moment Omar→Sara locks Omar, then Sara. Each holds one lock and waits for the other, forever. That's a <b>deadlock</b>.",
  "It needs four conditions together: exclusive locks, holding one while waiting for another, no way to take a lock away, and a circular wait. Break any one and it can't happen.",
  {code:"Account first  = a.id() < b.id() ? a : b;   // always lock the lower id first\nAccount second = a.id() < b.id() ? b : a;\nsynchronized (first) { synchronized (second) { move(a, b, amount); } }"},
  "That's <b>lock ordering</b>: it breaks the circle. The other fix is <code>tryLock</code> with a timeout and a random back-off.",
  {ex:"Run <code>04 Deadlock (hang for a thread dump)</code>, click the camera icon: the <b>thread dump</b> says 'Found one Java-level deadlock' and shows who holds what."}], w:["deadlock","lock-ordering","thread-dump"]},
 {h:"Limiting how many: Semaphore", b:[
  "Core banking allows only 3 sessions at once. With no limit, the lab opened 20.",
  "A <b>Semaphore</b> holds a number of permits. <code>acquire()</code> takes one (waiting if none are left), <code>release()</code> gives it back, always in <code>finally</code>. <code>tryAcquire(50, MILLISECONDS)</code> gives up quickly instead, so a caller gets a fast 'busy' answer.",
  {code:"Semaphore sessions = new Semaphore(3);\nif (!sessions.tryAcquire(50, MILLISECONDS)) throw new Busy();\ntry { callCoreBanking(); } finally { sessions.release(); }"},
  "Capping how much of a system one caller can use is a <b>bulkhead</b>. A <b>read-write lock</b> is the other synchronizer in stop 8: many readers at once, one writer alone.",
  {ex:"<code>t08_synchronizers/SynchronizersDemo</code>: max 3 sessions; 17 callers turned away fast; reads 23 ms under a read lock vs 206 ms under synchronized."}], w:["semaphore","bulkhead","readwritelock"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'Two threads debit the same account, what can go wrong?', 'What is a deadlock and how do you prevent it?', 'How would you find one in production?'",
   "<b>The trap:</b> 'I used ConcurrentHashMap, so it's thread-safe.' Not when you make two calls on it.",
   "<b>Finding a deadlock:</b> take a thread dump (<code>jstack</code>, or IntelliJ's camera icon). It names the threads and locks."
  ]},
  {ex:"Senior framing: 'For transfers I lock in a fixed order, by account id, so a cycle can't form. If I can't control the order, tryLock with a timeout and a retry.'"}], w:[]}
],
pool: [
 {h:"Why not a new thread per job", b:[
  "Every <code>new Thread()</code> is a real operating-system thread, with its own memory for its stack (about 1 MB). Creating thousands is slow and can crash the program.",
  "A <b>thread pool</b> keeps a fixed set of threads and a queue of tasks. Threads take a task, finish it, take the next. In Java that's an <b>ExecutorService</b>.",
  {code:"ExecutorService pool = Executors.newFixedThreadPool(8);\nFuture&lt;Long&gt; f = pool.submit(() -> fetchBalance(1));\nlong balance = f.get();   // waits for the result"},
  "<code>submit</code> returns a <b>Future</b>: a receipt for a result that isn't ready yet. <code>get()</code> waits for it."], w:["thread-pool","executorservice","future"]},
 {h:"How pools fail quietly", b:[
  "Two traps in stop 5. First, <code>Executors.newFixedThreadPool</code> has an <b>unbounded queue</b>. If tasks arrive faster than they finish, they pile up in memory until the program runs out. The lab had 99,992 tasks waiting.",
  "Second, an exception inside <code>submit()</code> is stored in the Future. If nobody calls <code>get()</code>, nobody ever sees it.",
  {code:"new ThreadPoolExecutor(8, 8, 0, SECONDS,\n    new ArrayBlockingQueue<>(100),              // bounded queue\n    new ThreadPoolExecutor.CallerRunsPolicy()); // full? the caller runs it"},
  "With a bounded queue and <code>CallerRunsPolicy</code>, a full pool makes the caller do the work itself, which slows the caller down. That's <b>back-pressure</b>: the lab's queue never passed 100, and 369 tasks ran on the caller.",
  {ex:"Sizing: CPU-heavy work ≈ number of cores. Work that waits on I/O can use more threads."}], w:["bounded-queue","callerruns","backpressure"]},
 {h:"CompletableFuture: three calls at once", b:[
  "A statement needs the balance, the transactions and an FX rate. Called one after another they add up (910 ms). Started together, the total is the slowest one (404 ms). Calling several things at once is a <b>fan-out</b>.",
  {code:"var bal = CompletableFuture.supplyAsync(() -> balance(id), ioPool);\nvar txs = CompletableFuture.supplyAsync(() -> transactions(id), ioPool);\nvar stmt = bal.thenCombine(txs, Statement::new)\n    .orTimeout(2, SECONDS)\n    .exceptionally(e -> Statement.review());   // fallback\nstmt.join();"},
  "<code>supplyAsync</code> starts work, <code>thenCombine</code> joins two results, <code>orTimeout</code> stops waiting, <code>exceptionally</code> gives a fallback.",
  {ex:"Always pass your own executor. Without one it runs on the shared <b>commonPool</b>, which has only (cores − 1) threads: 210 blocking calls took 1042 ms there, 140 ms on the lab's own pool."}], w:["completablefuture","commonpool","fan-out"]},
 {h:"Producer and consumer: a queue between threads", b:[
  "One thread receives payments, four workers post them. A <b>BlockingQueue</b> sits between them: <code>put()</code> adds, <code>take()</code> waits until there is something to take.",
  "The broken version in stop 7: workers used <code>poll()</code> and quit when the queue looked empty for a moment. Only 99 of 500 payments were posted.",
  "The fix: workers <code>take()</code>, and the producer finishes by putting one special 'stop' item per worker, a <b>poison pill</b>. A worker that takes it exits. 500 of 500.",
  {ex:"If you know ActiveMQ: it's the same shape as a queue with consumers, inside one JVM. An empty queue doesn't mean the work is done."}], w:["blockingqueue","poison-pill"]},
 {h:"ThreadLocal: a value per thread, and its leak", b:[
  "A <b>ThreadLocal</b> holds a separate value for each thread. Logging's <b>MDC</b> uses one: put the correlation id in once, and every log line on that thread prints it.",
  "The trap: pool threads are reused. If request 1 sets Sara's correlation id and never removes it, request 2 on the same thread logs as Sara. Always clean up in <code>finally</code>.",
  {code:"MDC.put(\"correlationId\", id);\ntry { chain.doFilter(req, res); }\nfinally { MDC.remove(\"correlationId\"); }"},
  {ex:"Stop 9 also shows a shared <code>SimpleDateFormat</code>: it isn't thread-safe, giving 5,234 wrong dates and 2,461 exceptions in 16,000 calls. <code>DateTimeFormatter</code> is immutable, so it's safe to share."}], w:["threadlocal","mdc"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'How do you size a thread pool?', 'What happens when the pool is full?', 'Future vs CompletableFuture?', 'How do you call three services in parallel?'",
   "<b>The trap:</b> <code>newFixedThreadPool</code> looks bounded, but its queue isn't.",
   "<b>Another trap:</b> blocking I/O on the commonPool, or in a parallel stream."
  ]},
  {ex:"Senior framing: 'In production I give each kind of work its own bounded pool with named threads and a rejection policy, and I set a timeout on every future.'"}], w:[]}
],
vt: [
 {h:"Waiting is expensive for normal threads", b:[
  "Most backend work is waiting: for the database, for another service. A normal Java thread, a <b>platform thread</b>, is an operating-system thread, and it stays occupied while it waits.",
  {ex:"Stop 10: 10,000 tasks that each wait 100 ms, on 200 platform threads, take 5410 ms. The threads can only do 200 at a time, so it takes 50 rounds."},
  "Adding more platform threads helps only up to a point: each costs memory, and the operating system has to juggle them."], w:["platform-thread"]},
 {h:"Virtual threads (Java 21)", b:[
  "A <b>virtual thread</b> is managed by the JVM, not the operating system, and costs very little, so you can have millions. When one waits for I/O, the JVM lifts it off the real thread it was running on, its <b>carrier thread</b>, and runs another virtual thread there.",
  {code:"try (var ex = Executors.newVirtualThreadPerTaskExecutor()) {\n    for (int i = 0; i < 10_000; i++) ex.submit(() -> callBank());\n}"},
  {ex:"The same 10,000 tasks: 199 ms. You write normal blocking code; you don't have to rewrite it as reactive code."},
  "What they don't do: make CPU work faster. If the work is calculation, you still have only as many cores as you have. Virtual threads make waiting cheap, nothing more."], w:["virtual-thread","carrier"]},
 {h:"Pinning: when a virtual thread can't let go", b:[
  "On Java 21, if a virtual thread blocks while inside a <code>synchronized</code> block, it can't be lifted off its carrier. It holds the carrier while it waits. That's <b>pinning</b>, and with enough of it you're back to a small thread pool.",
  {ex:"Lab, Java 21: the pinned version took 1052 ms. A Java Flight Recorder (<b>JFR</b>) recording showed 20 <code>jdk.VirtualThreadPinned</code> events of about 105 ms each. With <code>ReentrantLock</code> instead: 112 ms."},
  "Java 24 fixed this for <code>synchronized</code>. On Java 25 the same code took 110 ms with 0 pinned events.",
  "Run <code>10 Pinning on JDK 21 + JFR recording</code>, then the JDK 25 one, and open the two <code>.jfr</code> files to compare."], w:["pinning","jfr"]},
 {h:"Parallel streams: easy to misuse", b:[
  "<code>list.parallelStream()</code> splits the work over the commonPool. It's useful for pure calculation on a lot of data: 200 million numbers took 661 ms in sequence, 74 ms in parallel.",
  "It breaks when the stream writes to something shared:",
  {code:"// BROKEN: ArrayList isn't thread-safe\nids.parallelStream().forEach(results::add);   // 17,813 of 100,000 kept\n// FIXED: let the stream collect\nList<Long> results = ids.parallelStream().toList();"},
  {ex:"Use a <b>parallel stream</b> for CPU work with no shared state. Never use one for I/O calls: it ties up the commonPool everyone else uses."}], w:["parallel-stream"]},
 {h:"Keeping each account's payments in order", b:[
  "Payments for one account must be applied in order. On a plain 8-thread pool, any thread takes any payment, so a later payment can finish first. The lab saw 14 out of order.",
  "The fix is <b>striping</b>: 8 lanes, each a single thread. A payment goes to lane <code>accountId % 8</code>. All of Sara's payments share one lane, so they run in order, while different accounts still run in parallel.",
  {ex:"<code>t12_capstone/StripedPaymentProcessor</code>: 0 out of order. It's the same idea as Kafka sending every message with the same key to the same partition (lesson 10)."}], w:["striping"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'What are virtual threads and when would you use them?', 'Do they make code faster?', 'What is pinning?'",
   "<b>The trap:</b> 'Virtual threads make everything faster.' They help when work waits on I/O, not when it calculates. The bottleneck usually moves to the database pool.",
   "<b>Ordering:</b> 'How do you process events in parallel but keep per-customer order?' Partition by the customer key."
  ]},
  {ex:"Honest framing: virtual threads arrived in Java 21. Say you've studied and measured them in a lab; don't say you've shipped them."}], w:[]}
],
boot: [
 {h:"What Spring actually does for you", b:[
  "Without Spring, <code>main</code> builds everything by hand: <code>new AccountService(new AccountRepository(dataSource), …)</code>. In a big app that wiring becomes hundreds of lines.",
  "Spring does it for you. At start-up it finds your classes, creates one object of each, and passes each one the others it needs. Each object Spring manages is a <b>bean</b>. The thing that holds them all is the <b>application context</b> (the container).",
  "Handing an object what it needs, instead of letting it create them, is <b>dependency injection</b>. It's also called inversion of control: the framework builds the objects, not your code.",
  {ex:"Why it matters: <code>AccountService</code> just says 'I need an AccountRepository'. In a test you pass a fake one; in production Spring passes the real one."}], w:["bean","application-context","dependency-injection"]},
 {h:"@SpringBootApplication: the one on main", b:[
  {code:"@SpringBootApplication\npublic class AccountServiceApplication {\n    public static void main(String[] args) {\n        SpringApplication.run(AccountServiceApplication.class, args);\n    }\n}"},
  "That one annotation is three in one:",
  {ul:[
   "<code>@Configuration</code>: this class may define beans.",
   "<code>@ComponentScan</code>: look through this package and below for classes to make into beans. This is <b>component scanning</b>.",
   "<code>@EnableAutoConfiguration</code>: set up whatever the libraries on the classpath need."
  ]},
  "<b>Auto-configuration</b> is the 'Boot' in Spring Boot. It sees spring-web, so it starts Tomcat on port 8080. It sees H2, so it creates a database connection. You override any of it in <code>application.yml</code>."], w:["springbootapplication","component-scan","auto-configuration"]},
 {h:"Marking classes as beans", b:[
  "Component scanning picks up classes with one of these annotations. They all make a bean; the name says the role:",
  {ul:[
   "<code>@Component</code>: a general bean (the demo's <code>CorrelationIdFilter</code>).",
   "<code>@Service</code>: business logic (<code>AccountService</code>, <code>PaymentService</code>).",
   "<code>@Repository</code>: data access. Spring Data repositories get it automatically.",
   "<code>@RestController</code>: handles HTTP requests (next lesson)."
  ]},
  "When you need to build the object yourself, for example to set its options, write a method in a <code>@Configuration</code> class and mark it <code>@Bean</code>:",
  {code:"@Configuration\npublic class AsyncConfig {\n    @Bean\n    public ThreadPoolTaskExecutor plainExecutor() { ... }\n}"}], w:["component","service-ann","repository-ann","configuration-bean"]},
 {h:"Constructor injection", b:[
  {code:"@Service\npublic class AccountService {\n    private final AccountRepository accounts;\n    private final HoldRepository holds;\n\n    public AccountService(AccountRepository accounts, HoldRepository holds) {\n        this.accounts = accounts;\n        this.holds = holds;\n    }\n}"},
  "Spring sees one constructor and passes in the matching beans. That's <b>constructor injection</b>, and with one constructor you don't need <code>@Autowired</code>. The fields can be <code>final</code>, and a test can just call <code>new AccountService(fakeRepo, fakeHolds)</code>.",
  "If two beans fit the same type, Spring can't choose and fails at start-up. You name the one you want with <code>@Qualifier(\"…\")</code>, or take a <code>List</code> of all of them. payment-service's <code>AccountClients</code> receives all five HTTP clients and picks one per request."], w:["constructor-injection","autowired","qualifier"]},
 {h:"Settings, profiles and conditions", b:[
  "Settings live in <code>application.yml</code>: the port, the database URL, timeouts. Code reads them with <code>@Value(\"${accounts.base-url}\")</code>, or a typed class marked <code>@ConfigurationProperties</code> (the demo's <code>AccountsProperties</code>).",
  "A <b>profile</b> is a named set of settings that override the rest. <code>application-ide.yml</code> applies only when the <code>ide</code> profile is active, and switches account-service to a file database. payment-service's <code>kafka</code> profile turns Kafka on.",
  "<code>@ConditionalOnProperty</code> creates a bean only when a setting has a given value:",
  {code:"@Component\n@ConditionalOnProperty(name = \"demo.kafka.enabled\", havingValue = \"true\")\nclass KafkaPaymentEvents implements PaymentEvents { ... }"},
  {ex:"With Kafka off, the other implementation (<code>LoggingPaymentEvents</code>) is created instead. The code that uses <code>PaymentEvents</code> never knows which one it got."}], w:["application-yml","profile","configurationproperties","conditionalonproperty"]},
 {h:"The proxy: Spring's hidden wrapper", b:[
  "For <code>@Transactional</code>, <code>@Async</code>, <code>@Retry</code> and <code>@CircuitBreaker</code>, Spring doesn't hand out your object as it is. It hands out a <b>proxy</b>: a generated subclass that does the extra work (open a transaction, switch threads, retry) and then calls your method. This technique is <b>AOP</b>.",
  "The consequence is asked in nearly every Spring interview. Only calls that come <i>through</i> the proxy get the extra behaviour. Inside the class, <code>this.otherMethod()</code> calls your object directly, so the annotation on <code>otherMethod</code> does nothing. That's the <b>self-invocation</b> trap.",
  {ex:"See it: debug account-service with a breakpoint in <code>AccountService.placeHold</code>. The call stack shows <code>TransactionInterceptor</code> between the controller and your method. That frame is the proxy."},
  "The demo also hit this: reading a <i>field</i> of a proxied bean returned the proxy's own empty field. Call methods on beans, never fields."], w:["proxy","aop","self-invocation"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'What is dependency injection?', '@Component vs @Service vs @Bean?', 'Why constructor injection?', 'What does @SpringBootApplication do?', 'How does auto-configuration work?'",
   "<b>The trap:</b> a <code>@Transactional</code> method called from another method in the same class has no transaction.",
   "<b>Bean scope:</b> beans are singletons by default, one shared instance. So a field in a bean is shared state across all request threads (lesson 1)."
  ]},
  {ex:"Senior framing: 'I use constructor injection so dependencies are explicit and tests need no Spring, and I keep beans stateless because they're shared by every request thread.'"}], w:[]}
],
web: [
 {h:"The controller: turning a URL into a method call", b:[
  {code:"@RestController\n@RequestMapping(\"/v1/accounts\")\npublic class AccountController {\n    private final AccountService service;\n    public AccountController(AccountService service) { this.service = service; }\n\n    @GetMapping(\"/{id}\")\n    public AccountView get(@PathVariable(\"id\") long id) {\n        return service.get(id);\n    }\n}"},
  {ul:[
   "<code>@RestController</code>: this bean handles HTTP, and what each method returns is written back as JSON.",
   "<code>@RequestMapping</code> on the class: every path here starts with <code>/v1/accounts</code>.",
   "<code>@GetMapping(\"/{id}\")</code>: GET <code>/v1/accounts/1</code> calls this method.",
   "<code>@PathVariable</code>: the <code>1</code> from the URL becomes <code>id</code>."
  ]},
  "The conversion between Java objects and JSON is done by <b>Jackson</b>, set up by auto-configuration.",
  {ex:"Notice how thin it is: no logic, it just hands over to the service. Interviewers like hearing that."}], w:["restcontroller","requestmapping","getmapping","pathvariable","jackson"]},
 {h:"POST: placing a hold", b:[
  {code:"@PostMapping(\"/{id}/holds\")\npublic ResponseEntity<HoldResponse> placeHold(\n        @PathVariable(\"id\") long id,\n        @RequestHeader(\"Idempotency-Key\") String key,\n        @Valid @RequestBody HoldRequest request) {\n    HoldResponse r = service.placeHold(id, request, key);\n    return ResponseEntity.status(r.replayed() ? HttpStatus.OK : HttpStatus.CREATED)\n            .body(r);\n}"},
  {ul:[
   "<code>@PostMapping</code>: handles POST, used to create something.",
   "<code>@RequestHeader</code>: reads an HTTP header; it's required unless you say otherwise.",
   "<code>@RequestBody</code>: turns the JSON body into a <code>HoldRequest</code>.",
   "<code>ResponseEntity</code>: lets you choose the status code and headers, not just the body."
  ]},
  {ex:"First call: 201 Created. The same call again with the same key: 200 OK, replayed, not charged twice. Try it with requests 4 and 5 in <code>requests.http</code>."}], w:["postmapping","requestheader","requestbody","responseentity"]},
 {h:"Checking the input", b:[
  {code:"public record HoldRequest(\n        @NotNull @Positive @Digits(integer = 17, fraction = 2) BigDecimal amount,\n        @NotBlank String paymentRef) { }"},
  "These are <b>Bean Validation</b> annotations. <code>@Valid</code> on the parameter makes Spring check them <i>before</i> your method runs. If any fail, your method is never called and the client gets a 400 with the field errors.",
  "The body is a Java <b>record</b>: a small immutable class with its constructor, getters, equals and hashCode written for you (Java 16+). Request and response shapes like this are <b>DTOs</b>.",
  {ex:"Two rules interviewers check. Never return the database entity itself; return a DTO, so the API doesn't change when the table does. Money is <code>BigDecimal</code>, never <code>double</code>, and compared with <code>compareTo</code>."}], w:["valid","bean-validation","record","dto"]},
 {h:"Errors, in one place", b:[
  "Services throw business exceptions, such as <code>InsufficientFundsException</code>. One class turns them into HTTP answers:",
  {code:"@RestControllerAdvice\npublic class ApiExceptionHandler extends ResponseEntityExceptionHandler {\n    @ExceptionHandler(InsufficientFundsException.class)\n    ProblemDetail insufficientFunds(InsufficientFundsException e) {\n        return ProblemDetail.forStatusAndDetail(HttpStatus.UNPROCESSABLE_ENTITY, e.getMessage());\n    }\n}"},
  "<code>@RestControllerAdvice</code> applies to every controller; each <code>@ExceptionHandler</code> handles one kind of exception. <code>ProblemDetail</code> is the standard error body (RFC 9457, <code>application/problem+json</code>), so every error has the same shape.",
  {ul:[
   "<b>Status codes</b> used in the demo: 200 OK, 201 Created, 400 bad input, 404 not found, 409 conflict (a clash, or a reused key), 422 can't do it (not enough money), 503 try later."
  ]}], w:["restcontrolleradvice","exceptionhandler","problemdetail","status-codes"]},
 {h:"A filter for every request: the correlation id", b:[
  "A <b>filter</b> runs before and after every request, around the controller. account-service has one that gives each request an id and puts it on every log line:",
  {code:"@Component\n@Order(Ordered.HIGHEST_PRECEDENCE)\npublic class CorrelationIdFilter extends OncePerRequestFilter {\n    protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res, FilterChain chain) ... {\n        String id = req.getHeader(\"X-Correlation-Id\");\n        if (id == null || id.isBlank()) id = UUID.randomUUID().toString();\n        MDC.put(\"correlationId\", id);\n        try { chain.doFilter(req, res); }\n        finally { MDC.remove(\"correlationId\"); }\n    }\n}"},
  "The <b>correlation id</b> comes in as a header, goes into the MDC (lesson 3), and is passed on to the next service. Then one search for it finds the request in all four services' logs.",
  {ex:"The <code>finally</code> is lesson 3's ThreadLocal leak, fixed: Tomcat reuses threads."}], w:["filter","correlation-id"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'Walk me through a REST endpoint', '@Controller vs @RestController?', '@PathVariable vs @RequestParam?' (a query string like <code>?client=feign</code> is <code>@RequestParam</code>), 'How do you validate input?', 'How do you handle errors globally?'",
   "<b>The traps:</b> returning an entity; using <code>double</code> for money; 500 errors for business failures.",
   "<b>Status codes:</b> know 201 vs 200, 400 vs 422, 409, 503."
  ]},
  {ex:"Senior framing: 'Controllers stay thin. Validation happens at the edge with @Valid, business rules live in the service, and one advice class turns exceptions into problem details, so clients get one error format.'"}], w:[]}
],
data: [
 {h:"An entity: a class that is a table row", b:[
  {code:"@Entity\n@Table(name = \"accounts\")\npublic class Account {\n    @Id private Long id;\n    private String owner;\n    @Column(precision = 19, scale = 2) private BigDecimal balance;\n    @Version private long version;\n    protected Account() { }   // for Hibernate\n}"},
  "<code>@Entity</code> says each object is a row in a table. <code>@Id</code> marks the primary key, and <code>@Column</code> fine-tunes a column. <b>JPA</b> is the standard and Hibernate is the library that does the work: it writes the SQL.",
  "Hibernate needs a no-argument constructor to build objects from rows; <code>protected</code> keeps your own code from using it.",
  {ex:"The domain rule lives on the <b>entity</b>: <code>account.hold(amount)</code> throws <code>InsufficientFundsException</code> if the balance is too low, then subtracts."}], w:["entity","jpa"]},
 {h:"Repositories: queries without SQL", b:[
  {code:"public interface AccountRepository extends JpaRepository<Account, Long> { }\n\npublic interface HoldRepository extends JpaRepository<Hold, Long> {\n    Optional<Hold> findByIdempotencyKey(String key);\n}"},
  "You write only the interface. Spring Data creates the bean at start-up. <b>JpaRepository</b> already gives you <code>findById</code>, <code>findAll</code>, <code>save</code>, <code>delete</code>.",
  "<code>findByIdempotencyKey</code> is a <b>derived query</b>: Spring reads the method name and writes <code>select … where idempotency_key = ?</code> for you. For anything complex you write <code>@Query</code>.",
  {ex:"A bug the demo hit: a repository interface nested inside another class isn't found by default. Keep them top-level."}], w:["jparepository","derived-query"]},
 {h:"@Transactional: all or nothing", b:[
  {code:"@Transactional\npublic HoldResponse placeHold(long accountId, HoldRequest req, String key) {\n    // 1. replay check: same key seen before? return the stored hold\n    Account account = accounts.findById(accountId).orElseThrow(...);\n    account.hold(req.amount());          // 2. change the object\n    Hold hold = holds.saveAndFlush(new Hold(...));   // 3. insert the hold\n    return HoldResponse.of(hold, false);\n}"},
  "The proxy (lesson 5) starts a database transaction before the method and commits after. If a <code>RuntimeException</code> escapes, it <b>rolls back</b>: the balance change and the hold both disappear.",
  "Notice there's no <code>accounts.save(account)</code>. Hibernate remembers what it loaded and, at commit, writes an UPDATE for anything that changed. That's <b>dirty checking</b>.",
  {ex:"Read methods use <code>@Transactional(readOnly = true)</code>, which tells Hibernate it can skip dirty checking."}], w:["transactional","rollback","dirty-checking"]},
 {h:"Two debits at once: @Version", b:[
  "<code>@Version</code> adds a counter to the row, and Hibernate puts it in every UPDATE:",
  {code:"UPDATE accounts SET balance = 4500, version = 1\nWHERE id = 1 AND version = 0;"},
  "If another transaction already changed the row, the version is now 1, the WHERE matches nothing and <b>0 rows</b> are updated. Hibernate throws <code>OptimisticLockingFailureException</code>, and the exception handler returns 409. That's <b>optimistic</b> locking from lesson 2, in the database.",
  "The pessimistic version is <code>SELECT … FOR UPDATE</code> (in JPA, <code>@Lock(PESSIMISTIC_WRITE)</code>). It locks the row when reading, and anyone else who wants it waits.",
  {ex:"Try it by hand: <code>ide/two-consoles-locking.sql</code> with two database consoles. Optimistic: 1 row, then 0 rows. Pessimistic: the second console waited 1503 ms until the first committed."}], w:["version-ann","select-for-update"]},
 {h:"Idempotency key: the unique constraint is the guard", b:[
  "A client times out and retries the payment. Without protection, Sara pays twice. So every POST carries an <b>idempotency key</b>, and the hold row stores it.",
  "<code>placeHold</code> first looks the key up: found with the same request, it returns the stored hold (200, replayed). Found with a different amount, it returns 409. That lookup is the fast path.",
  "But two identical requests in the same millisecond both miss the lookup. What really stops them is a <b>unique constraint</b> on the column: the second insert fails with <code>DataIntegrityViolationException</code>, which becomes a 409.",
  {code:"@Table(name = \"holds\", uniqueConstraints =\n    @UniqueConstraint(columnNames = \"idempotency_key\"))"},
  {ex:"payment-service passes the same key to account-service, so a retry is safe end to end."}], w:["idempotency-key","unique-constraint"]},
 {h:"Why no @Transactional around the HTTP call", b:[
  "<code>PaymentService.create</code> calls account-service over HTTP, then saves the payment. It is deliberately <i>not</i> <code>@Transactional</code>. There are two reasons.",
  {ul:[
   "A transaction holds a database connection. Waiting on the network with it open soon uses up the connection pool.",
   "A rollback can't undo the other service's work anyway. Its hold was committed in its own database."
  ]},
  "Across services you undo work with a new action instead: release the hold if the payment fails. A chain of steps, each with an undo step, is a <b>saga</b>.",
  {ex:"The demo also shows the crash gap: if payment-service dies after the hold but before saving, the hold exists without a payment. Name the gap; lesson 10 shows the outbox for the event side of it."}], w:["saga"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'What does @Transactional do?', 'When doesn't it roll back?' (checked exceptions, by default; and self-calls), 'Optimistic vs pessimistic locking?', 'How do you make a POST idempotent?', 'What is the N+1 problem?' (loading a list, then one query per item: fix with a join fetch)",
   "<b>The traps:</b> self-invocation; a transaction around a remote call; trusting a lookup without a unique constraint."
  ]},
  {ex:"Senior framing: 'Keep transactions short and local to one database. Use @Version where clashes are rare, a row lock for a hot row, and a unique constraint as the real idempotency guard.'"}], w:[]}
],
spthr: [
 {h:"@Async: run this on another thread", b:[
  "Put <code>@EnableAsync</code> on the main class, then mark a method <code>@Async</code>. Calling it returns at once, and the work runs on a pool thread.",
  {code:"@Async(\"plainExecutor\")\npublic CompletableFuture<Where> whereAmI() {\n    return CompletableFuture.completedFuture(Where.now());\n}"},
  "The name says which pool. The lab defines its pools as beans in <code>AsyncConfig</code>:",
  {code:"ThreadPoolTaskExecutor ex = new ThreadPoolTaskExecutor();\nex.setCorePoolSize(4); ex.setMaxPoolSize(4);\nex.setQueueCapacity(50);                 // bounded\nex.setThreadNamePrefix(\"plain-\");\nex.setRejectedExecutionHandler(new ThreadPoolExecutor.CallerRunsPolicy());"},
  {ex:"That's lesson 3's bounded pool, as a Spring bean. Boot's default <code>@Async</code> executor has an unbounded queue, so define your own."}], w:["enableasync","async-ann","threadpooltaskexecutor"]},
 {h:"The self-call trap, seen live", b:[
  "In spring-concurrency, <code>ReportService</code> calls its own <code>@Async</code> method with <code>this.slowPart()</code>. Call <code>/async/self-invocation</code>: the 'async' work ran on the <code>http-nio</code> request thread. It never went async, because <code>this</code> isn't the proxy.",
  "Call <code>/async/via-bean</code>: the same kind of method on another bean, <code>AsyncWorker</code>, runs on <code>plain-1</code>.",
  {ex:"The same rule as <code>@Transactional</code> in lesson 5: an annotation that works through a proxy is ignored on a self-call. Fix it by moving the method to another bean."}], w:["self-invocation"]},
 {h:"The MDC doesn't follow you to another thread", b:[
  "The MDC is a ThreadLocal (lesson 3). When work moves to a pool thread, that thread has its own empty MDC. <code>/async/mdc-lost</code> shows the correlation id as null on the pool thread.",
  "A <code>TaskDecorator</code> wraps each task: it copies the caller's MDC when the task is submitted, sets it on the pool thread, and restores the old one afterwards.",
  {code:"ex.setTaskDecorator(task -> {\n    Map<String, String> ctx = MDC.getCopyOfContextMap();\n    return () -> { MDC.setContextMap(ctx); try { task.run(); } finally { MDC.clear(); } };\n});"},
  {ex:"<code>/async/mdc-kept</code>: <code>kept-1</code> on <code>mdc-1</code>. The same is true of the security context and the transaction: none of them follow you onto another thread."}], w:["taskdecorator"]},
 {h:"When an @Async method fails", b:[
  "An <code>@Async void</code> method that throws: the caller already got its answer (<code>/async/fire-and-forget-error</code> returns 200). The exception has nowhere to go.",
  "Spring passes it to an <code>AsyncUncaughtExceptionHandler</code>. The lab's logs it with 'alert on this: nobody else will see it'. Better still, return <code>CompletableFuture</code>, so the caller can see the failure."], w:["asyncuncaught"]},
 {h:"@Scheduled: jobs on a timer", b:[
  "<code>@EnableScheduling</code>, then <code>@Scheduled</code> on a method:",
  {ul:[
   "<code>fixedRate = 2000</code>: start every 2 s.",
   "<code>fixedDelay = 2000</code>: wait 2 s after each run ends.",
   "<code>cron = \"0 0 2 * * *\"</code>: at 02:00 every day."
  ]},
  "By default all scheduled jobs share one thread, <code>scheduling-1</code>. The lab's reconciliation job runs every 2 s but takes 3 s, so the runs queue up behind each other instead of overlapping (run <code>S4</code>).",
  {ex:"In production, two copies of the app both run the job. <b>ShedLock</b> uses a database row so only one copy runs each time."}], w:["scheduled","shedlock"]},
 {h:"Virtual threads in Spring Boot", b:[
  "With Java 21 and Boot 3.2+, one setting gives every request its own virtual thread:",
  {code:"spring:\n  threads:\n    virtual:\n      enabled: true"},
  {ex:"The lab caps <b>Tomcat</b> at 20 threads. 200 requests that each wait 500 ms took 5220 ms on platform threads and 674 ms on virtual threads. Run <code>S1</code>, then <code>S3 load client</code>; then <code>S2</code> and <code>S3</code> again."},
  "The catch: if each request then uses the database, the connection pool (often 10) becomes the limit. Virtual threads move the bottleneck; they don't remove it."], w:["tomcat-threads"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'How does @Async work?', 'Why didn't my @Async method run asynchronously?', 'How do you pass the correlation id to an async thread?', 'What happens to @Scheduled with two instances?'",
   "<b>The traps:</b> self-invocation; the default unbounded executor; exceptions lost from <code>@Async void</code>."
  ]},
  {ex:"Senior framing: 'Every @Async gets a named, bounded executor with a TaskDecorator for the MDC, and returns a future so failures are visible. Scheduled jobs that must run once get ShedLock.'"}], w:[]}
],
calls: [
 {h:"One interface, five ways to call", b:[
  "payment-service must ask account-service for Sara's account and place a hold. The business code sees only an interface:",
  {code:"public interface AccountClient {\n    AccountView getAccount(long accountId);\n    HoldResponse placeHold(long accountId, HoldRequest req, String idempotencyKey);\n}"},
  "Five classes implement it, one per HTTP client Spring offers. Each turns HTTP failures into the same business exceptions: <code>AccountNotFoundException</code> for a 404, <code>InsufficientFundsException</code> for a 422, <code>AccountsUnavailableException</code> for a timeout or 503.",
  {ex:"<code>PaymentService</code> never knows which client ran. One contract test runs all five against a fake server (WireMock) and expects identical results. Pick one per request with <code>?client=feign</code>."}], w:["accountclient"]},
 {h:"RestClient, and its older and reactive siblings", b:[
  {code:"return rest.get()\n        .uri(\"/v1/accounts/{id}\", accountId)\n        .retrieve()\n        .body(AccountView.class);"},
  "<code>RestClient</code> (Spring 6.1, 2023) is fluent and blocking: the thread waits for the answer. It's the default choice for new blocking code. Errors are handled once, in a status handler set when the client is built.",
  {ul:[
   "<code>RestTemplate</code>: the old one-method-per-verb client. Still everywhere, now in maintenance mode.",
   "<code>WebClient</code>: reactive. It returns a <code>Mono</code> (a future value) instead of waiting, which makes many parallel calls easy."
  ]},
  {ex:"Fan-out of 3 accounts with account-service slowed to 1 s: a RestClient loop took 3054 ms, parallel WebClient calls 1029 ms."}], w:["restclient","resttemplate","webclient"]},
 {h:"Declarative clients: write only the interface", b:[
  "<code>@HttpExchange</code> (Spring 6) and OpenFeign (Spring Cloud) work the same way: you describe the call as an interface and Spring generates a proxy that does the HTTP.",
  {code:"@HttpExchange(url = \"/v1/accounts\")\npublic interface AccountHttpApi {\n    @GetExchange(\"/{id}\")\n    AccountView getAccount(@PathVariable(\"id\") long id);\n}\n\n@FeignClient(name = \"account-service\", url = \"${accounts.base-url}\")\npublic interface AccountFeignApi {\n    @GetMapping(\"/v1/accounts/{id}\")\n    AccountView getAccount(@PathVariable(\"id\") long id);\n}"},
  "Notice they mirror the controller from lesson 6: the same paths and the same <code>@PathVariable</code>, describing a call you make instead of one you receive. Feign needs <code>@EnableFeignClients</code> on main.",
  {ex:"A bug the demo hit: Feign calls started a new trace id downstream until the <code>feign-micrometer</code> library was added."}], w:["httpexchange","feignclient"]},
 {h:"Timeouts and retries", b:[
  "Every remote call needs a <b>timeout</b>; without one, a hung service hangs your threads too. Here the read timeout is 2 s.",
  "<b>Retry</b> only what is safe and might succeed next time: a timeout or a 503. Never retry a 400 or a 422; the answer won't change. A POST is safe to retry only because the idempotency key makes a repeat harmless.",
  {ex:"Retries multiply waiting. With account-service slowed to 3 s, RestClient with 3 tries took 6.7 s. Through the gateway that call fails with 504, because the gateway's own 5 s timeout fires first. Rule: timeout × attempts must be less than your caller's timeout."},
  "Try it: request 9 in <code>requests.http</code> slows account-service down, then request 2 times all five clients."], w:["timeout","retry-ann"]},
 {h:"Circuit breaker: stop calling a broken service", b:[
  {code:"@Retry(name = \"accounts\")\n@CircuitBreaker(name = \"accounts\", fallbackMethod = \"circuitOpen\")\npublic AccountView getAccount(long accountId) { ... }"},
  "Resilience4j's <b>circuit breaker</b> counts recent failures. Past a threshold it goes OPEN: calls fail straight away, in about 0 ms, without touching the sick service. After a wait (10 s here) it goes HALF_OPEN and lets a few calls through to test. If they succeed, it's CLOSED again.",
  "The <b>fallback</b> runs when the circuit is open. In the demo it fails honestly with a clear 'unavailable' error, which becomes 503 + Retry-After. A fallback must never pretend a payment worked.",
  {ex:"Request 11 makes account-service fail every time. Call request 2 a few times, then read <code>/actuator/circuitbreakers</code>: OPEN."}], w:["circuit-breaker","resilience4j","fallback"]},
 {h:"The gateway: one front door", b:[
  "Clients never call the services directly. They call the <b>API gateway</b> (Spring Cloud Gateway) on port 8080, which forwards each call.",
  "A <b>route</b> is an id, a target URI, predicates (when it applies) and filters (what it changes):",
  {code:"- id: payments\n  uri: http://localhost:8082\n  predicates: [ Path=/api/payments/** ]\n  filters:\n    - RewritePath=/api/payments(?<rest>.*), /v1/payments${rest}\n    - name: CircuitBreaker\n      args: { name: accounts, fallbackUri: forward:/fallback/accounts }"},
  {ex:"Errors are translated one level up. account-service's 404 becomes payment-service's 422 ('can't pay from an account that doesn't exist'); its 503 or a timeout becomes 503 + Retry-After. A gateway bug worth knowing: its breaker counted only exceptions, not 5xx responses, until <code>statusCodes</code> was set."}], w:["api-gateway","route"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'How do your services talk to each other?', 'RestTemplate vs WebClient vs RestClient?', 'Feign vs @HttpExchange?', 'What happens when a downstream service is slow?', 'Explain the circuit breaker states'",
   "<b>The traps:</b> no timeout; retrying a non-idempotent POST; retries that add up past the caller's timeout."
  ]},
  {ex:"Senior framing: 'RestClient or @HttpExchange for new blocking code, WebClient for reactive apps or big fan-outs. Every call has a timeout. Retries only for idempotent, transient failures, behind a circuit breaker, with a fallback that fails honestly.'"}], w:[]}
],
kafka: [
 {h:"Kafka in one picture (from ActiveMQ)", b:[
  "You know ActiveMQ: a producer sends to a queue, a consumer takes the message, and it's gone. Kafka is different in three ways.",
  {ul:[
   "A <b>topic</b> is split into <b>partitions</b>. Each partition is an ordered log, and messages <i>stay</i> after they're read (for days).",
   "Each consumer remembers its position in each partition, its <b>offset</b>. It can re-read from any point.",
   "Consumers with the same <code>groupId</code> form a <b>consumer group</b>. Each partition goes to one member, so the group shares the work."
  ]},
  "The <b>message key</b> picks the partition: the same key always goes to the same one. payment-service uses the account id as the key, so Sara's events stay in order. That's lesson 4's striping."], w:["topic","partition","offset","consumer-group","message-key"]},
 {h:"Sending: KafkaTemplate", b:[
  {code:"ProducerRecord<String, Object> msg =\n    new ProducerRecord<>(\"payments.events\", String.valueOf(event.accountId()), event);\nmsg.headers().add(\"X-Correlation-Id\", cid.getBytes(UTF_8));\nkafka.send(msg).whenComplete((result, error) -> { ... });"},
  "<code>KafkaTemplate</code> is the Spring bean that sends. <code>send</code> returns a future, so the code logs success (with partition and offset) or failure when it completes. The correlation id travels as a header.",
  "Producer settings: <code>acks=all</code> waits until every in-sync copy of the partition has the message; idempotence stops a producer retry from writing it twice.",
  {ex:"<code>PaymentEvents</code> has two implementations chosen by <code>@ConditionalOnProperty</code> (lesson 5): Kafka with the <code>kafka</code> profile, otherwise one that only logs."}], w:["kafkatemplate","acks"]},
 {h:"Receiving: @KafkaListener", b:[
  {code:"@KafkaListener(topics = \"payments.events\", groupId = \"notification-service\")\n@Transactional\npublic void onPaymentEvent(@Payload PaymentEvent event, ...) {\n    if (processed.existsById(event.eventId())) return;   // seen it: skip\n    notifications.save(new Notification(event));\n    processed.save(new ProcessedEvent(event.eventId()));\n}"},
  "Spring calls this method for every message. Kafka's guarantee is <b>at-least-once</b>: after a crash or a rebalance, the same message can arrive twice.",
  "So the consumer must be an <b>idempotent consumer</b>: it stores each event id in a <code>processed_events</code> table, in the same transaction as the work, and skips ids it has seen.",
  {ex:"<code>POST /demo/kafka/duplicate</code> sends one event twice: one notification, and a 'Duplicate event … skipping' log line."}], w:["kafkalistener","at-least-once","idempotent-consumer"]},
 {h:"When processing fails: retries, then the DLT", b:[
  "notification-service's <code>DefaultErrorHandler</code> retries a failed message twice, 500 ms apart. If it still fails, the message goes to the <b>dead-letter topic</b> <code>payments.events-dlt</code>, with the reason in its headers, and the consumer moves on.",
  {ul:[
   "Errors that will never succeed (an invalid amount) skip the retries and go straight to the DLT.",
   "A <b>poison message</b> that can't even be turned from bytes into an object is caught by <code>ErrorHandlingDeserializer</code>. Without it, the consumer would fail on the same message forever and the partition would stop."
  ]},
  {ex:"Try <code>/demo/kafka/poison</code> and <code>/invalid</code>, then <code>GET /api/dead-letters</code>. <code>fail-next?count=2</code> then a payment shows two retries, then success."}], w:["defaulterrorhandler","dlt","poison-message"]},
 {h:"The dual write, and the outbox", b:[
  "payment-service saves the payment in its database, then sends the event to Kafka. Those are two systems, with no transaction across both. If the service crashes between them, the payment exists and the event never goes out. That's the <b>dual write</b> problem.",
  "The fix is the <b>transactional outbox</b>. In the same database transaction as the payment, insert the event into an <code>outbox</code> table. A separate relay reads that table and publishes to Kafka: a scheduled job, or <b>CDC</b> (Debezium reading the database log).",
  "The relay can send an event twice, which is why the consumer from step 3 is idempotent.",
  {ex:"The outbox isn't built in the demo yet. Say it as 'I would', and name it as the next thing you'd add."}], w:["dual-write","outbox","cdc"]},
 {h:"How it's asked", b:[
  {ul:[
   "<b>Stock questions:</b> 'Kafka vs a JMS queue like ActiveMQ?', 'How do you keep order?' (key → partition), 'What is a consumer group?', 'What happens if a consumer fails?', 'How do you avoid processing twice?', 'What is the outbox pattern?'",
   "<b>The traps:</b> 'Kafka is exactly-once, so I don't need idempotency.' Design for at-least-once. And a consumer stuck forever on one bad message."
  ]},
  {ex:"Honest framing: 'At work I used ActiveMQ. I've built Kafka in a practice project: keyed by account for order, an idempotent consumer, retries and a dead-letter topic.'"}], w:[]}
]
};

const GLOSS = [
["thread","Thread","threads?","One line of work running through the code. Many can run at once and they share objects in memory.","thr"],
["shared-state","Shared state","shared state","Data that more than one thread can read and change, like one account object used by two requests.","thr"],
["race","Race condition","race conditions?|races?","A bug where the result depends on which thread happens to run first.","thr"],
["lost-update","Lost update","lost updates?","Two threads read the same value, both change it, and the second write wipes out the first.","thr"],
["atomic","Atomic","atomic|atomicity","Done as one indivisible step: no other thread can see it half done.","thr"],
["synchronized","synchronized","synchronized","Java keyword: only one thread at a time may run the marked code for the same object. Also makes changes visible.","thr",true],
["monitor","Monitor","monitors?|MONITOR","The built-in lock every Java object has, used by synchronized.","thr"],
["critical-section","Critical section","critical sections?","The code that only one thread may run at a time.","thr"],
["reentrantlock","ReentrantLock","ReentrantLock","A lock object: like synchronized, plus tryLock with a timeout. Unlock in finally.","thr",true],
["atomic-class","AtomicLong / LongAdder","AtomicLong|LongAdder","Classes that change one number safely without a lock, using CAS.","thr",true],
["cas","CAS (compare-and-swap)","CAS|compare-and-swap","'If the value is still X, set it to Y, otherwise tell me.' One processor instruction; retry on failure.","thr",true],
["volatile","volatile","volatile","Field keyword: every read sees the latest write. Gives visibility, not atomicity.","thr",true],
["visibility","Visibility","visibility","Whether one thread's write is seen by another thread. Not guaranteed without volatile or a lock.","thr"],
["happens-before","Happens-before","happens-before","Java's rule for when one thread's write is guaranteed visible to another's read.","thr"],
["check-then-act","Check-then-act","check-then-act","Checking a condition, then acting on it, as two steps another thread can slip between.","lock"],
["concurrenthashmap","ConcurrentHashMap","ConcurrentHashMap","A map that's safe for single calls from many threads. Two calls in a row still aren't atomic.","lock",true],
["computeifabsent","computeIfAbsent","computeIfAbsent","Map method that checks for a key and adds it as one atomic step.","lock",true],
["optimistic","Optimistic locking","optimistic locking|optimistic","Don't lock; at the end check nobody changed the value, and retry if they did. CAS, @Version.","lock"],
["pessimistic","Pessimistic locking","pessimistic locking|pessimistic","Lock first so nobody else can change it, then work. synchronized, SELECT FOR UPDATE.","lock"],
["deadlock","Deadlock","deadlocks?|deadlocked","Threads each holding a lock the other needs, so all wait forever.","lock"],
["lock-ordering","Lock ordering","lock ordering|lock order","Always taking locks in the same order (such as lower account id first) so a deadlock can't form.","lock"],
["thread-dump","Thread dump","thread dumps?","A snapshot of every thread: what it's running and which lock it holds or waits for.","lock"],
["semaphore","Semaphore","semaphores?|Semaphore","A counter of permits that limits how many threads do something at once.","lock"],
["bulkhead","Bulkhead","bulkheads?","A cap on how much of a resource one caller or feature can use, so one problem doesn't sink everything.","lock"],
["readwritelock","Read-write lock","read-write locks?|ReadWriteLock|read lock","A lock that lets many readers in at once but only one writer, alone.","lock"],
["thread-pool","Thread pool","thread pools?","A fixed set of reusable threads plus a queue of tasks waiting for them.","pool"],
["executorservice","ExecutorService","ExecutorService|Executors","Java's thread-pool interface (and the factory class Executors).","pool",true],
["future","Future","Futures?","A handle to a result that isn't ready yet. get() waits for it.","pool",true],
["bounded-queue","Bounded queue","bounded queues?|unbounded queues?|unbounded","A queue with a size limit. An unbounded one can grow until memory runs out.","pool"],
["callerruns","CallerRunsPolicy","CallerRunsPolicy","When the pool and its queue are full, the thread that submitted the task runs it itself.","pool",true],
["backpressure","Back-pressure","back-pressure","Slowing the sender down when the receiver can't keep up, instead of piling work up.","pool"],
["completablefuture","CompletableFuture","CompletableFuture","A future you can chain: combine results, add timeouts and fallbacks.","pool",true],
["commonpool","commonPool","commonPool|common pool","The JVM-wide shared pool (cores minus 1 threads) used by default by parallel streams and supplyAsync.","pool"],
["fan-out","Fan-out","fan-out","Starting several calls at the same time and combining the results.","pool"],
["blockingqueue","BlockingQueue","BlockingQueue|blocking queues?","A thread-safe queue whose take() waits for an item and whose put() can wait for space.","pool"],
["poison-pill","Poison pill","poison pills?","A special 'stop' item put on a work queue to tell a worker thread to exit.","pool"],
["threadlocal","ThreadLocal","ThreadLocals?","A variable with a separate value for each thread. Must be cleared on reused pool threads.","pool",true],
["mdc","MDC","MDC","Logging's per-thread map (Mapped Diagnostic Context): values in it, like a correlation id, appear on every log line.","pool",true],
["platform-thread","Platform thread","platform threads?","A normal Java thread, backed one-to-one by an operating-system thread.","vt"],
["virtual-thread","Virtual thread","virtual threads?","A cheap thread managed by the JVM (Java 21+). While it waits on I/O it gives up its carrier.","vt"],
["carrier","Carrier thread","carrier threads?|carriers?","The real platform thread a virtual thread runs on at any moment.","vt"],
["pinning","Pinning","pinning|pinned","A virtual thread stuck to its carrier while it waits (on Java 21, blocking inside synchronized).","vt"],
["jfr","JFR","JFR","Java Flight Recorder: a low-overhead recording of what the JVM did, opened in IntelliJ or with the jfr tool.","vt",true],
["parallel-stream","Parallel stream","parallel streams?|parallelStream","A stream that splits its work over the commonPool. For CPU work with no shared state.","vt"],
["striping","Striping","striping|striped|lanes?","Sending each key (an account id) to a fixed single-thread lane, so one key's work stays in order.","vt"],
["bean","Bean","beans?","An object that Spring creates and manages. By default there's one shared instance.","boot"],
["application-context","Application context","application context|container","Spring's container: it creates all the beans and wires them together.","boot"],
["dependency-injection","Dependency injection","dependency injection|inversion of control","Giving an object the objects it needs from outside instead of it creating them.","boot"],
["springbootapplication","@SpringBootApplication","SpringBootApplication","Annotation on the main class: @Configuration + @ComponentScan + @EnableAutoConfiguration.","boot",true],
["component-scan","Component scanning","component scanning|component scan|ComponentScan","Spring searching your packages for annotated classes to make into beans.","boot"],
["auto-configuration","Auto-configuration","auto-configuration|EnableAutoConfiguration","Spring Boot setting up beans for the libraries it finds on the classpath, like Tomcat or a data source.","boot"],
["component","@Component","Component","Marks a class as a bean. @Service, @Repository and @RestController are special kinds of it.","boot",true],
["service-ann","@Service","Service","A @Component for business logic.","boot",true],
["repository-ann","@Repository","Repository","A @Component for data access; also translates database exceptions.","boot",true],
["configuration-bean","@Configuration / @Bean","Configuration","A class whose @Bean methods build beans by hand, when you need to set their options.","boot",true],
["constructor-injection","Constructor injection","constructor injection","Spring passing a bean's dependencies through its constructor. Fields can be final; tests need no Spring.","boot"],
["autowired","@Autowired","Autowired","Asks Spring to inject a dependency. Not needed on a class's only constructor.","boot",true],
["qualifier","@Qualifier","Qualifier","Names which bean you want when more than one bean fits the type.","boot",true],
["application-yml","application.yml","application\\.yml|application-ide\\.yml","The settings file: ports, database URL, timeouts. Overridable per profile and by environment variables.","boot"],
["profile","Profile","profiles?","A named set of settings (and beans) switched on together, like 'ide' or 'kafka'.","boot"],
["configurationproperties","@ConfigurationProperties","ConfigurationProperties","Binds a block of settings onto a typed Java class.","boot",true],
["conditionalonproperty","@ConditionalOnProperty","ConditionalOnProperty","Create this bean only if a setting has a given value.","boot",true],
["proxy","Proxy","prox(y|ies)","A generated wrapper Spring hands out instead of your bean, adding transactions, async, retries and so on.","boot"],
["aop","AOP","AOP","Aspect-oriented programming: adding behaviour around methods without changing them. Spring does it with proxies.","boot",true],
["self-invocation","Self-invocation","self-invocation|self-calls?","A bean calling its own method via this, which skips the proxy and its annotations.","boot"],
["restcontroller","@RestController","RestController","A bean that handles HTTP requests and writes return values as JSON.","web",true],
["requestmapping","@RequestMapping","RequestMapping","Sets the path prefix (or method) for a controller's endpoints.","web",true],
["getmapping","@GetMapping","GetMapping","Maps an HTTP GET on a path to a method.","web",true],
["pathvariable","@PathVariable","PathVariable","Takes a value from the URL path, like the 1 in /v1/accounts/1.","web",true],
["jackson","Jackson","Jackson","The library that turns Java objects into JSON and back.","web",true],
["postmapping","@PostMapping","PostMapping","Maps an HTTP POST, used to create something.","web",true],
["requestheader","@RequestHeader","RequestHeader","Takes a value from an HTTP header.","web",true],
["requestbody","@RequestBody","RequestBody","Turns the JSON request body into a Java object.","web",true],
["responseentity","ResponseEntity","ResponseEntity","A response with its status code and headers, not just a body.","web",true],
["valid","@Valid","Valid","Runs the Bean Validation checks on a parameter before the method; failure gives 400.","web",true],
["bean-validation","Bean Validation","Bean Validation|NotNull|NotBlank|Positive","Annotations like @NotNull and @Positive that declare what valid input looks like.","web",true],
["record","Record","records?","A short immutable Java class (16+) with constructor, accessors, equals and hashCode generated.","web"],
["dto","DTO","DTOs?","Data transfer object: the shape sent over the wire, separate from the database entity.","web",true],
["restcontrolleradvice","@RestControllerAdvice","RestControllerAdvice","A class whose handlers apply to every controller, used for error handling.","web",true],
["exceptionhandler","@ExceptionHandler","ExceptionHandler","Marks the method that turns one kind of exception into an HTTP response.","web",true],
["problemdetail","Problem details","ProblemDetail|problem details|problem\\+json","The standard JSON error body (RFC 9457): type, title, status, detail.","web"],
["status-codes","Status codes","status codes?","The HTTP result number: 2xx worked, 4xx the caller's fault, 5xx the server's fault.","web"],
["filter","Filter","filters?|OncePerRequestFilter","Code that runs before and after every request, around the controller (or around a gateway route).","web"],
["correlation-id","Correlation id","correlation ids?|X-Correlation-Id","An id carried by one request through every service, so all their logs can be searched together.","web"],
["entity","Entity","entit(y|ies)","A class mapped to a database table; each object is one row.","data"],
["jpa","JPA / Hibernate","JPA|Hibernate","JPA is Java's standard for mapping objects to tables; Hibernate is the library that does it.","data",true],
["jparepository","JpaRepository","JpaRepository","Spring Data interface that gives findById, save, findAll and more with no code.","data",true],
["derived-query","Derived query","derived quer(y|ies)","A query Spring Data writes from a method name, like findByIdempotencyKey.","data"],
["transactional","@Transactional","Transactional","Runs the method in a database transaction: commit at the end, roll back on a runtime exception.","data",true],
["rollback","Rollback","roll(s|ed)? back|rollbacks?","Undoing every change made in a transaction.","data"],
["dirty-checking","Dirty checking","dirty checking","Hibernate noticing changed objects and writing UPDATEs at commit, with no save call.","data"],
["version-ann","@Version","Version","A counter column checked in every UPDATE: 0 rows updated means someone else changed the row.","data",true],
["select-for-update","SELECT … FOR UPDATE","FOR UPDATE","SQL that locks the rows it reads until the transaction ends; others wait.","data",true],
["idempotency-key","Idempotency key","idempotency[- ]keys?|Idempotency-Key","A unique id sent with a request, so a repeat of it is recognised and not done twice.","data"],
["unique-constraint","Unique constraint","unique constraints?","A database rule that no two rows may share a value. The real guard against duplicates.","data"],
["saga","Saga","sagas?","A chain of local transactions across services, each with an undo step if a later one fails.","data"],
["enableasync","@EnableAsync","EnableAsync","Switches on the proxy that runs @Async methods on another thread.","spthr",true],
["async-ann","@Async","Async","Run this method on a pool thread; the caller continues at once.","spthr",true],
["threadpooltaskexecutor","ThreadPoolTaskExecutor","ThreadPoolTaskExecutor","Spring's configurable thread pool bean: core and max size, queue capacity, thread names.","spthr",true],
["taskdecorator","TaskDecorator","TaskDecorator","Wraps each task given to a Spring pool, for example to copy the MDC onto the pool thread.","spthr",true],
["asyncuncaught","AsyncUncaughtExceptionHandler","AsyncUncaughtExceptionHandler","Receives exceptions thrown by @Async void methods, which no caller can see.","spthr",true],
["scheduled","@Scheduled","Scheduled|EnableScheduling","Runs a method on a timer: fixedRate, fixedDelay or cron.","spthr",true],
["shedlock","ShedLock","ShedLock","A library that uses a database row so only one app instance runs a scheduled job.","spthr",true],
["tomcat-threads","Tomcat","Tomcat","The web server inside Spring Boot. By default it serves each request on one of its pool threads (200 max).","spthr",true],
["accountclient","AccountClient","AccountClient","The demo's interface for calling account-service; five classes implement it.","calls",true],
["restclient","RestClient","RestClient","Spring 6.1's fluent, blocking HTTP client. The default for new blocking code.","calls",true],
["resttemplate","RestTemplate","RestTemplate","Spring's original HTTP client. Still common, now in maintenance mode.","calls",true],
["webclient","WebClient","WebClient|Mono","Spring's reactive HTTP client; returns Mono or Flux instead of waiting.","calls",true],
["httpexchange","@HttpExchange","HttpExchange|GetExchange|PostExchange","Spring 6's declarative client: an annotated interface, implemented by a proxy.","calls",true],
["feignclient","OpenFeign","FeignClient|OpenFeign|Feign","Spring Cloud's older declarative client; reuses @GetMapping and friends.","calls",true],
["timeout","Timeout","timeouts?","How long to wait for a reply before giving up. Every remote call needs one.","calls"],
["retry-ann","Retry","retr(y|ies|ied)","Trying a failed call again. Only for safe (idempotent) and temporary failures.","calls"],
["circuit-breaker","Circuit breaker","circuit breakers?|CircuitBreaker","Stops calling a failing service for a while: CLOSED, OPEN (fail fast), HALF_OPEN (test).","calls"],
["resilience4j","Resilience4j","Resilience4j","The library behind @Retry, @CircuitBreaker, @Bulkhead and @RateLimiter.","calls",true],
["fallback","Fallback","fallbacks?|fallbackMethod","What runs instead when a call fails or the circuit is open. Should fail honestly.","calls"],
["api-gateway","API gateway","api-gateway|gateway","The single front door that routes client calls to services and applies shared filters.","calls"],
["route","Route","routes?","A gateway rule: id, target URI, when it applies (predicates) and what it changes (filters).","calls"],
["topic","Topic","topics?","A named stream of Kafka messages, split into partitions.","kafka"],
["partition","Partition","partitions?","One ordered log within a topic. Order is guaranteed only inside a partition.","kafka"],
["offset","Offset","offsets?","A message's position in its partition; consumers track the next one to read.","kafka"],
["consumer-group","Consumer group","consumer groups?|groupId","Consumers sharing one groupId; each partition is read by one member.","kafka"],
["message-key","Message key","message keys?","The value that picks a message's partition: same key, same partition, same order.","kafka"],
["kafkatemplate","KafkaTemplate","KafkaTemplate","Spring's bean for sending Kafka messages.","kafka",true],
["acks","acks=all","acks","Producer setting: acks=all waits until every in-sync copy has the message.","kafka"],
["kafkalistener","@KafkaListener","KafkaListener","Marks the method Spring calls for each message on a topic.","kafka",true],
["at-least-once","At-least-once","at-least-once","Delivery guarantee: nothing is lost, but a message may arrive more than once.","kafka"],
["idempotent-consumer","Idempotent consumer","idempotent consumers?","A consumer that records what it has processed and skips repeats.","kafka"],
["defaulterrorhandler","DefaultErrorHandler","DefaultErrorHandler","Spring Kafka's handler: retry with a back-off, then hand the message to the dead-letter topic.","kafka",true],
["dlt","Dead-letter topic","DLT|dead-letter topics?","Where messages go after they fail every retry, with the reason, for a person to look at.","kafka",true],
["poison-message","Poison message","poison messages?","A message that fails every time (often unreadable). Unhandled, it blocks its partition.","kafka"],
["dual-write","Dual write","dual writes?","Writing to two systems (database and Kafka) with no transaction across both, so one can succeed alone.","kafka"],
["outbox","Transactional outbox","outbox","Save the event in an outbox table in the same transaction as the data; a relay publishes it later.","kafka"],
["cdc","CDC","CDC|Debezium","Change data capture: reading the database's own change log (Debezium) to publish events.","kafka",true]
];

const CARDS = [
// thr
{id:"t01",m:"thr",q:"Why can two simultaneous deposits to Sara's 5000 AED end at 5200 instead of 6200?",a:["balance += x is read, add, write. Both threads read 5000 before either writes, and the last write (5200) wins. A lost update."]},
{id:"t02",m:"thr",q:"Does making balance volatile fix it?",a:["No. volatile makes every read see the latest write (visibility), but read-add-write is still three steps. The lab's volatile version still lost 513,591 deposits."]},
{id:"t03",m:"thr",q:"What two things does synchronized give you?",a:["Mutual exclusion (one thread at a time per object) and visibility (changes made under the lock are seen by the next holder)."]},
{id:"t04",m:"thr",q:"AtomicLong or a lock?",a:["AtomicLong for one value. A lock when several fields must change together, like a debit and a credit."]},
{id:"t05",m:"thr",q:"What is CAS?",a:["Compare-and-swap: 'if it's still X, set Y, else tell me'. On failure, re-read and retry. Atomics use it; nobody waits on a lock."]},
{id:"t06",m:"thr",q:"A worker loops while(!stop). Main sets stop = true and the worker never stops. Why, and the fix?",a:["Visibility: the worker may never re-read the field. Make it <code>volatile</code> (or read it under a lock)."]},
{id:"t07",m:"thr",q:"ReentrantLock over synchronized: what does it add?",a:["tryLock with a timeout, fairness, interruptible waits, and several conditions. You must unlock in finally."]},
{id:"t08",m:"thr",q:"How do you make a race show up on purpose?",a:["A stress test with many threads released together by a start gate (CountDownLatch), or debugger breakpoints set to Suspend: Thread, then resume the threads in the bad order."]},
// lock
{id:"l01",m:"lock",q:"if (balance >= 50) balance -= 50; on 20 threads with 300 AED. What can happen?",a:["Check-then-act: two threads pass the check before either subtracts, so the balance goes negative. The check and the act must be one atomic step."]},
{id:"l02",m:"lock",q:"I used ConcurrentHashMap. Is containsKey then put safe?",a:["No. Each call is safe, the pair isn't. Use <code>computeIfAbsent</code>, <code>putIfAbsent</code> or <code>merge</code>."]},
{id:"l03",m:"lock",q:"Optimistic vs pessimistic locking, and when to use each?",a:["Pessimistic: lock first, others wait; use when clashes are frequent. Optimistic: no lock, check for a change at the end and retry; use when clashes are rare."]},
{id:"l04",m:"lock",q:"Sara→Omar and Omar→Sara transfers at once hang forever. Why, and two fixes?",a:["Deadlock: each holds one account's lock and waits for the other. Fix: lock in account-id order, or tryLock with a timeout and random back-off."]},
{id:"l05",m:"lock",q:"How do you find a deadlock in a running app?",a:["Take a thread dump (jstack or IntelliJ's camera icon). It reports 'Found one Java-level deadlock' with each thread's held and wanted lock."]},
{id:"l06",m:"lock",q:"Core banking allows 3 sessions. How do you enforce it and fail fast?",a:["A <code>Semaphore(3)</code>: tryAcquire with a short timeout, release in finally. That's a bulkhead."]},
{id:"l07",m:"lock",q:"What are the four conditions for deadlock?",a:["Exclusive locks, hold and wait, no pre-emption, circular wait. Break one (usually circular wait, by ordering)."]},
// pool
{id:"p01",m:"pool",q:"What's dangerous about Executors.newFixedThreadPool?",a:["Its queue is unbounded. If tasks arrive faster than they finish, they pile up until memory runs out."]},
{id:"p02",m:"pool",q:"What does CallerRunsPolicy do, and why is it useful?",a:["When the pool and queue are full, the submitting thread runs the task itself. It slows the producer down: back-pressure instead of failure or unlimited growth."]},
{id:"p03",m:"pool",q:"A task given to submit() throws. Who sees the exception?",a:["Nobody, unless someone calls get() on the Future, which then throws ExecutionException."]},
{id:"p04",m:"pool",q:"How do you call three services in parallel and combine them, with a timeout and a fallback?",a:["supplyAsync for each on your own executor, thenCombine or allOf to join, orTimeout, exceptionally for the fallback."]},
{id:"p05",m:"pool",q:"Why not run blocking calls on the commonPool?",a:["It's shared by the whole JVM and has only cores − 1 threads. Blocking calls starve everything else, including parallel streams."]},
{id:"p06",m:"pool",q:"How does a consumer thread know the producer has finished?",a:["The producer puts a poison pill (a special stop item) per consumer. An empty queue alone doesn't mean done."]},
{id:"p07",m:"pool",q:"Request 2 logs with request 1's correlation id. Why?",a:["The MDC is a ThreadLocal and the pool thread was reused without clearing it. Remove it in finally."]},
{id:"p08",m:"pool",q:"How would you size a pool for CPU work vs work that waits on I/O?",a:["CPU work: about the number of cores. I/O work: more, roughly cores × (1 + wait time / compute time). Then measure."]},
// vt
{id:"v01",m:"vt",q:"What problem do virtual threads solve?",a:["Threads that sit waiting on I/O. A waiting virtual thread gives up its carrier, so millions can wait cheaply."]},
{id:"v02",m:"vt",q:"Will virtual threads speed up a CPU-heavy calculation?",a:["No. They make waiting cheap; CPU work is still limited by the number of cores."]},
{id:"v03",m:"vt",q:"What is pinning, and what fixed it?",a:["On Java 21 a virtual thread blocking inside synchronized holds its carrier. Use ReentrantLock on 21; Java 24 fixed synchronized."]},
{id:"v04",m:"vt",q:"ids.parallelStream().forEach(list::add) on an ArrayList. What happens?",a:["Lost and corrupted entries (17,813 of 100,000 in the lab). Collect with <code>toList()</code> instead."]},
{id:"v05",m:"vt",q:"Process payments in parallel but keep each account's payments in order. How?",a:["Stripe by account id: lane = id % N, each lane single-threaded. Kafka does the same with key → partition."]},
{id:"v06",m:"vt",q:"You switch to virtual threads and the database becomes the bottleneck. Why?",a:["More requests now run at once, but the connection pool is still small. The limit moves to the pool; add a semaphore or size it."]},
// boot
{id:"b01",m:"boot",q:"What is dependency injection, in one sentence?",a:["An object is given the objects it needs (by Spring, through its constructor) instead of creating them itself."]},
{id:"b02",m:"boot",q:"What three annotations does @SpringBootApplication combine?",a:["@Configuration, @ComponentScan, @EnableAutoConfiguration."]},
{id:"b03",m:"boot",q:"@Component vs @Service vs @Bean?",a:["@Component and @Service mark a class to be found by scanning (@Service names its role). @Bean is a method in a @Configuration class that builds the object yourself."]},
{id:"b04",m:"boot",q:"Why prefer constructor injection?",a:["Dependencies are explicit and final, the object is never half-built, and tests can use new without Spring. No @Autowired needed on a single constructor."]},
{id:"b05",m:"boot",q:"Two beans implement PaymentEvents. How does Spring pick?",a:["It fails unless told: @Qualifier, @Primary, inject a List of all, or create only one with @ConditionalOnProperty, as the demo does."]},
{id:"b06",m:"boot",q:"Why does a @Transactional method called via this.save() get no transaction?",a:["The transaction is added by a proxy around the bean. this calls the real object directly and skips the proxy."]},
{id:"b07",m:"boot",q:"What is a profile?",a:["A named set of settings and beans, like 'ide' or 'kafka', switched on with spring.profiles.active."]},
{id:"b08",m:"boot",q:"Beans are singletons. What does that mean for a field in a @Service?",a:["One instance serves every request thread, so a mutable field is shared state. Keep beans stateless."]},
// web
{id:"w01",m:"web",q:"@Controller vs @RestController?",a:["@RestController = @Controller + @ResponseBody: return values are written as JSON instead of naming a view."]},
{id:"w02",m:"web",q:"@PathVariable vs @RequestParam vs @RequestHeader vs @RequestBody?",a:["Path segment (/accounts/1), query string (?client=feign), HTTP header (Idempotency-Key), JSON body."]},
{id:"w03",m:"web",q:"What happens when a @Valid body fails a check?",a:["The method never runs; Spring throws MethodArgumentNotValidException and returns 400 with the field errors."]},
{id:"w04",m:"web",q:"Why return a DTO instead of the entity?",a:["The API stays stable when the table changes, nothing internal leaks, and no lazy-loading surprises during JSON writing."]},
{id:"w05",m:"web",q:"Omar has 300 and pays 500. Which status, and why not 400?",a:["422 Unprocessable: the request is well-formed but the business rule says no. 400 is for malformed input."]},
{id:"w06",m:"web",q:"How do you handle errors in one place?",a:["A @RestControllerAdvice class with @ExceptionHandler methods returning ProblemDetail (RFC 9457 problem+json)."]},
{id:"w07",m:"web",q:"201 vs 200 on a POST?",a:["201 Created when something new was made (with a Location header); 200 when it was a replay of an earlier request."]},
{id:"w08",m:"web",q:"How does one request get the same id in four services' logs?",a:["A filter reads or creates X-Correlation-Id, puts it in the MDC, clears it in finally, and every HTTP client passes the header on."]},
// data
{id:"d01",m:"data",q:"What does @Transactional do, step by step?",a:["The proxy starts a transaction, calls your method, commits if it returns, rolls back if a RuntimeException escapes."]},
{id:"d02",m:"data",q:"When doesn't @Transactional roll back?",a:["On a checked exception (by default), when the call is a self-call (no proxy), on a non-public method, or when you catch the exception yourself."]},
{id:"d03",m:"data",q:"Why is there no save(account) call after account.hold(amount)?",a:["Dirty checking: Hibernate tracks loaded entities and writes an UPDATE for changes at commit."]},
{id:"d04",m:"data",q:"Two debits on Sara's account commit at once with @Version. What happens?",a:["The second UPDATE ... WHERE version = 0 matches 0 rows, Hibernate throws OptimisticLockingFailureException, and the handler returns 409 (or the code retries)."]},
{id:"d05",m:"data",q:"Two identical POSTs with the same Idempotency-Key in the same millisecond. What stops a double charge?",a:["The unique constraint on idempotency_key: the second insert fails (DataIntegrityViolationException → 409). The lookup alone can't."]},
{id:"d06",m:"data",q:"Why isn't PaymentService.create @Transactional around the HTTP call?",a:["It would hold a DB connection while waiting on the network, and a rollback can't undo the other service's committed hold anyway."]},
{id:"d07",m:"data",q:"What is findByIdempotencyKey?",a:["A derived query: Spring Data writes the SQL from the method name."]},
{id:"d08",m:"data",q:"What is the N+1 problem?",a:["Loading N parents, then one extra query per parent for its children. Fix with a join fetch or an entity graph."]},
// spthr
{id:"s01",m:"spthr",q:"What two things do you need for @Async to work?",a:["@EnableAsync, and calling the method through another bean (the proxy). Ideally also name an executor bean."]},
{id:"s02",m:"spthr",q:"An @Async method runs on the request thread. Why?",a:["It was called from inside its own class with this, which skips the proxy."]},
{id:"s03",m:"spthr",q:"The correlation id is null in an @Async method. Fix?",a:["A TaskDecorator on the executor that copies the MDC to the pool thread and clears it afterwards."]},
{id:"s04",m:"spthr",q:"An @Async void method throws. What does the caller see?",a:["Nothing; it already returned. The exception goes to AsyncUncaughtExceptionHandler. Return CompletableFuture to make it visible."]},
{id:"s05",m:"spthr",q:"fixedRate vs fixedDelay?",a:["fixedRate: start every N ms (runs queue if one is slow, on the single scheduling thread). fixedDelay: wait N ms after each run ends."]},
{id:"s06",m:"spthr",q:"Your @Scheduled job runs twice in production. Why, and the fix?",a:["Two app instances each run it. ShedLock (a lock row in the database) lets only one run."]},
{id:"s07",m:"spthr",q:"How do you turn on virtual threads in Spring Boot, and what changes?",a:["spring.threads.virtual.enabled=true (Java 21, Boot 3.2+). Tomcat serves each request on a virtual thread."]},
// calls
{id:"c01",m:"calls",q:"RestTemplate, WebClient, RestClient: which for new blocking code?",a:["RestClient. RestTemplate is in maintenance mode; WebClient is for reactive apps or large fan-outs."]},
{id:"c02",m:"calls",q:"@HttpExchange vs OpenFeign?",a:["Both are annotated interfaces implemented by a proxy. @HttpExchange is built into Spring 6; Feign is Spring Cloud's older one, feature-complete, and needs feign-micrometer for tracing."]},
{id:"c03",m:"calls",q:"Which failures should you retry?",a:["Only temporary ones on idempotent calls: timeouts, connection errors, 503. Never 400 or 422."]},
{id:"c04",m:"calls",q:"Read timeout 2 s, 3 attempts, caller timeout 5 s. Problem?",a:["Up to 6 s plus back-off, more than the caller waits, so it fails with 504 anyway. Keep timeout × attempts below the caller's timeout."]},
{id:"c05",m:"calls",q:"Explain the circuit breaker's three states.",a:["CLOSED: calls go through and failures are counted. OPEN: calls fail at once without calling. HALF_OPEN: after a wait, a few test calls decide whether it closes again."]},
{id:"c06",m:"calls",q:"What should a fallback for a payment do?",a:["Fail honestly: a clear 'unavailable' error (503 + Retry-After). Never pretend the payment succeeded."]},
{id:"c07",m:"calls",q:"account-service returns 404 for the account. What should payment-service return?",a:["422: from the payment's point of view the request can't be carried out. Translate errors one level up; don't pass the 404 through."]},
{id:"c08",m:"calls",q:"What is a gateway route made of?",a:["An id, a target URI, predicates (when it applies, like Path=/api/payments/**) and filters (RewritePath, CircuitBreaker…)."]},
// kafka
{id:"k01",m:"kafka",q:"Kafka vs an ActiveMQ queue: two big differences?",a:["Kafka keeps messages after they're read (consumers track offsets and can replay), and it scales by partitions, with order only inside a partition."]},
{id:"k02",m:"kafka",q:"How do you keep Sara's events in order?",a:["Use the account id as the message key: the same key always goes to the same partition."]},
{id:"k03",m:"kafka",q:"What is a consumer group?",a:["Consumers sharing a groupId. Each partition is read by one member, so they split the work."]},
{id:"k04",m:"kafka",q:"Why must a Kafka consumer be idempotent?",a:["Delivery is at-least-once: after a crash or rebalance a message can come again. Record processed event ids in the same transaction and skip repeats."]},
{id:"k05",m:"kafka",q:"A message fails every time. What should happen?",a:["Retry a few times with a back-off (DefaultErrorHandler), then send it to the dead-letter topic with the reason, and move on."]},
{id:"k06",m:"kafka",q:"What is the dual-write problem, and the fix?",a:["Saving to the DB and publishing to Kafka without one transaction: a crash between leaves them out of step. Fix: a transactional outbox plus a relay or CDC."]},
{id:"k07",m:"kafka",q:"What does acks=all mean?",a:["The producer's send succeeds only when every in-sync copy of the partition has the message."]}
];
