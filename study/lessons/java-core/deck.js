/* Core Java and concurrency from the ground up, through Java 25. Running example: a small order service that keeps
   orders in memory. General knowledge only: nothing here is a claim about anyone's work. */
const DECK = {
  key: "javacore",
  title: "Java and Concurrency",
  eyebrow: "Core Java interview depth · Java 8 to 25",
  h1: "Java and Concurrency",
  search: "hashCode, volatile, virtual thread…",
  intro: [
    "<b>Read the eight lessons in order.</b> You've written Java for years; these rebuild the <i>explanations</i> interviewers ask for, from the ground up. About 10 minutes each.",
    "<b>After each lesson, practise its cards.</b> Say the answer aloud, as you would to an interviewer, before you flip.",
    "<b>Lessons 5 and 6 are the ones that decide senior rounds.</b> If time is short, do 1 to 3 quickly and spend it there."
  ],
  more: [
    {h: "How core Java is asked", items: [
      "<b>Rapid-fire (10 to 15 min):</b> equals and hashCode, HashMap internals, String, exceptions, what changed since Java 8.",
      "<b>Explain the mechanism:</b> 'What happens inside put()?', 'Why is this code not thread-safe?' One-word answers score low; the mechanism scores.",
      "<b>Read this code:</b> a snippet with a bug in equality, collections or threads. Say the cause, the effect in production, the fix.",
      "<b>Senior follow-ups:</b> 'How would you size that thread pool?', 'When would virtual threads not help?', 'How did you find the memory leak?'"
    ]},
    {h: "Answering honestly about versions", items: [
      "Say which versions you've used in production exactly as your record shows, then what you've studied beyond that: 'In production I worked on Java 8 and 11. I've studied 17 to 25 and can explain records, sealed types and virtual threads, but I haven't shipped them.'",
      "That answer is stronger than a vague 'yes, I know Java 21'. The follow-up questions find the difference anyway."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'quiz me on core Java'</b> or <b>'quiz me on concurrency'</b> for fresh questions with follow-ups, or <b>'run my bug-fix mock'</b> for broken snippets. The dense reference is the Java Language Recap page."}
};

const MODS = [
  {id:"run", name:"How Java runs, and where things live", short:"Memory basics", min:9, sum:"Bytecode and the JVM, stack and heap, references, strings and equality."},
  {id:"obj", name:"Objects that behave", short:"Objects", min:10, sum:"equals and hashCode, immutability, records, enums, sealed types, interfaces."},
  {id:"coll", name:"Collections from the inside", short:"Collections", min:11, sum:"What ArrayList and HashMap do inside, how to choose, iterators and generics."},
  {id:"fn", name:"Exceptions, lambdas and streams", short:"Streams", min:9, sum:"Checked and unchecked, try-with-resources, lambdas, stream pipelines, Optional."},
  {id:"thr", name:"Threads and shared data", short:"Threads", min:12, sum:"Races, synchronized, volatile, atomics, locks, deadlock and blocking queues."},
  {id:"exec", name:"Pools, futures and virtual threads", short:"Executors", min:12, sum:"Thread pools and how they fail, CompletableFuture, concurrent collections, virtual threads."},
  {id:"jvm", name:"Memory and garbage collection", short:"JVM and GC", min:9, sum:"How the heap is cleaned, how a Java program still leaks, and how to investigate."},
  {id:"new", name:"From Java 8 to Java 25", short:"Java 9 to 25", min:9, sum:"What each long-term release added, in the order to talk about it."}
];

const LESSONS = {
run: [
 {h:"From source file to running program", b:[
  "You write <code>Order.java</code>. The compiler, <code>javac</code>, turns it into <code>Order.class</code>, which holds <b>bytecode</b>: instructions for an imaginary computer, not for your real processor.",
  "The <b>JVM</b> (Java Virtual Machine) is the program that runs bytecode. It starts by interpreting it, one instruction at a time. It watches which methods run often, and compiles those into real machine code while the program is running. That part is the <b>JIT</b> compiler ('just in time').",
  {ex:"Two things follow, and both are asked. The same .class file runs on any machine with a JVM. And a Java service is slow just after start and speeds up as the JIT does its work, which is why people talk about 'warm-up'."}], w:["bytecode","jvm","jit"]},
 {h:"Two areas of memory", b:[
  "Each thread has its own <b>stack</b>. Every method call puts a frame on it holding that call's local variables; the frame is thrown away when the method returns. It's fast and private to the thread.",
  "Objects live in the <b>heap</b>, one area shared by all threads. <code>new Order()</code> makes an object in the heap. The local variable on the stack holds only a <b>reference</b> to it: in effect, its address.",
  {code:"void handle() {\n  int qty = 500;                 // the number itself, on the stack\n  Order o = new Order(qty);      // 'o' on the stack points to an object in the heap\n}"},
  {ex:"Errors map to the areas: recursion that never ends gives <code>StackOverflowError</code>; too many live objects gives <code>OutOfMemoryError: Java heap space</code>."}], w:["stack","heap","reference"]},
 {h:"Java always passes by value", b:[
  "When you call a method, Java copies the argument. For an <code>int</code>, it copies the number. For an object, it copies the <i>reference</i>. So the method gets its own pointer to the same object.",
  {code:"void change(Order o) {\n  o.setQty(600);         // changes the caller's object: same object\n  o = new Order(1);      // only re-points the local copy; caller is unaffected\n}"},
  {ex:"The stock question is 'is Java pass-by-reference?'. The answer is no: it's <b>pass-by-value</b>, and for objects the value is a reference. That's why a method can modify the object you gave it but can't make your variable point somewhere else."}], w:["pass-by-value"]},
 {h:"Primitives and their wrappers", b:[
  "Java has eight primitive types (<code>int</code>, <code>long</code>, <code>double</code>, <code>boolean</code>…) that hold plain values. Each has a wrapper class (<code>Integer</code>, <code>Long</code>…) so the value can go where an object is required, such as inside a <code>List</code>.",
  "Java converts between them for you. That's <b>autoboxing</b>, and it has two traps.",
  {code:"Integer a = 127, b = 127;   a == b   // true: small values are cached\nInteger c = 128, d = 128;   c == d   // false: two different objects\n\nInteger count = map.get(key);         // null if absent\nint n = count;                        // NullPointerException"},
  {ex:"Rule: compare wrappers with <code>equals</code>, never <code>==</code>. And unboxing a null throws."}], w:["autoboxing"]},
 {h:"Strings", b:[
  "A <code>String</code> can't be changed after it's created. Every 'change' makes a new String. That makes strings safe to share between threads and safe as map keys.",
  "Text written directly in code is kept once in a shared table, the <b>string pool</b>. Two identical literals are the same object. A String built at runtime is a different object with the same contents.",
  {code:"String a = \"OPEN\";\nString b = \"OPEN\";\nString c = new String(\"OPEN\");\na == b        // true: same pooled object\na == c        // false: different objects\na.equals(c)   // true: same contents"},
  {ex:"Joining strings in a loop with <code>+</code> creates a new object each time; use <code>StringBuilder</code>. And a password is often kept in a <code>char[]</code>, because a String can't be wiped and stays in memory until collected."}], w:["string-pool"]},
 {h:"== against equals", b:[
  "For primitives, <code>==</code> compares the values. For objects, <code>==</code> asks 'are these the very same object?'. It compares references.",
  "<code>equals()</code> asks 'do these mean the same thing?'. Each class decides what that means. If a class doesn't define it, it inherits the version from <code>Object</code>, which just uses <code>==</code>.",
  {ex:"So two <code>Order</code> objects with the same id are 'not equal' until you write <code>equals</code> for the class. The next lesson is about doing that correctly, because getting it wrong breaks <code>HashMap</code> and <code>HashSet</code>."}], w:["equals"]}
],

obj: [
 {h:"The equals and hashCode contract", b:[
  "<code>hashCode()</code> returns an int that hash-based collections use to decide where to file an object. The rule tying it to <code>equals</code>, the <b>contract</b>, is one sentence:",
  {ex:"If two objects are equal, they must return the same hash code."},
  "The other direction isn't required: unequal objects may share a hash code. That's called a <b>collision</b>, and collections cope with it.",
  {code:"@Override public boolean equals(Object o) {\n  return o instanceof Order other && id.equals(other.id);\n}\n@Override public int hashCode() { return Objects.hash(id); }"},
  "Override both or neither, and build both from the same fields."], w:["hashcode","contract","collision"]},
 {h:"What breaks when you get it wrong", b:[
  {ul:[
   "<b>equals without hashCode.</b> Two equal orders get different hash codes, land in different places, and a <code>HashSet</code> happily holds both. <code>map.get(sameOrder)</code> returns null.",
   "<b>A key that changes.</b> You put an object in a <code>HashMap</code>, then change a field that feeds its hash code. The map looks for it in the new place and never finds it. The entry is still there, unreachable: a memory leak.",
   "<b>hashCode that returns a constant.</b> Legal, but everything lands in one place and lookups become slow."]},
  {ex:"Take-away to say aloud: map keys should be immutable, which is why <code>String</code> and <code>Long</code> make good keys."}], w:[]},
 {h:"Immutable objects", b:[
  "An <b>immutable</b> object can't change after it's built. To write one by hand:",
  {ul:[
   "make the class <code>final</code> so nobody can subclass it and add mutability,",
   "make every field <code>private final</code>, set in the constructor,",
   "no setters,",
   "copy any mutable thing you're given or hand out (a list, a date): this is a <b>defensive copy</b>."]},
  {code:"public final class Basket {\n  private final List<String> items;\n  public Basket(List<String> items) { this.items = List.copyOf(items); }\n  public List<String> items() { return items; }   // already unmodifiable\n}"},
  {ex:"Why bother: safe to share between threads with no locks, safe as map keys, and no surprises from a far-away change. <code>final</code> on a variable only stops reassignment; it doesn't freeze the object it points to."}], w:["immutable","defensive-copy","final"]},
 {h:"Records", b:[
  "Since Java 16, a <b>record</b> writes that boilerplate for you. One line gives a final class with private final fields, a constructor, accessors, and <code>equals</code>, <code>hashCode</code> and <code>toString</code> built from all the fields.",
  {code:"record Order(String id, int qty, String status) {\n  Order {                                   // compact constructor: validate here\n    if (qty <= 0) throw new IllegalArgumentException(\"qty must be positive\");\n  }\n}"},
  "Use records for data carriers: request and response objects, value objects, map keys.",
  {ex:"Limits to know: a record can't extend a class, its fields can't be reassigned, and it's only as immutable as its contents: a record holding a mutable <code>List</code> can still have that list changed. JPA entities shouldn't be records, because JPA needs a no-argument constructor and settable fields."}], w:["record"]},
 {h:"Enums and sealed types", b:[
  "An <b>enum</b> is a type with a fixed list of instances. Each can carry fields and methods. Compare them with <code>==</code>.",
  "A <b>sealed</b> interface or class (Java 17) lists exactly which types may implement it. Nobody else can. Together with records it models 'one of these cases, each with its own data'.",
  {code:"sealed interface Result permits Filled, Rejected { }\nrecord Filled(int qty, long price) implements Result { }\nrecord Rejected(String reason) implements Result { }\n\nString describe(Result r) {\n  return switch (r) {                       // no default needed: the compiler knows all cases\n    case Filled f   -> \"Filled \" + f.qty();\n    case Rejected x -> \"Rejected: \" + x.reason();\n  };\n}"},
  {ex:"The <code>case Filled f</code> form is <b>pattern matching</b>: test the type and bind a variable in one step. Add a third case to <code>Result</code> and every such switch fails to compile until it's handled."}], w:["enum","sealed","pattern-matching"]},
 {h:"Interface or abstract class?", b:[
  {ul:[
   "An <b>interface</b> says what a type can do. A class can implement many. Since Java 8 it can carry <code>default</code> methods with a body, but it can't hold per-object state.",
   "An <b>abstract class</b> is a half-finished class. It can have fields and constructors, and a class can extend only one."]},
  "Choose an interface for a capability several unrelated classes may share (<code>Comparable</code>, <code>PricingPolicy</code>). Choose an abstract class when subclasses genuinely share state and code.",
  {ex:"The usual follow-up: two interfaces both give a default method with the same signature. The class must override it and choose, or it won't compile. And the four words to have ready: encapsulation, abstraction, inheritance, polymorphism, each with a one-line example."}], w:["interface","abstract-class"]}
],

coll: [
 {h:"ArrayList and LinkedList", b:[
  "An <code>ArrayList</code> keeps its items in an array. Reading item <code>i</code> is instant. Adding at the end is instant, except when the array is full: then it makes a bigger one (about 1.5 times) and copies everything across. Inserting or removing in the middle shifts everything after it.",
  "A <code>LinkedList</code> is a chain of nodes, each pointing to the next and previous. Adding at either end is instant. Reaching item <code>i</code> means walking the chain.",
  {ex:"In practice <code>ArrayList</code> wins nearly always, even for inserts, because an array sits together in memory and processors are fast at that. For a queue or stack use <code>ArrayDeque</code>. Saying 'I'd default to ArrayList and measure' is the senior answer."}], w:["arraylist"]},
 {h:"Inside a HashMap: buckets", b:[
  "A <code>HashMap</code> holds an array of slots called <b>buckets</b>, 16 to start. To store a key:",
  {ul:[
   "call the key's <code>hashCode()</code> and mix its bits,",
   "use that number to pick a bucket,",
   "if the bucket is empty, put the entry there,",
   "if not, walk the entries already there, comparing with <code>equals</code>. Found the same key: replace its value. Not found: add a new entry to the bucket."]},
  "<code>get</code> does the same walk. So with a good hash code, most buckets hold zero or one entry and lookups take the same short time however big the map is. That's what O(1) means here.",
  {ex:"This is why the contract matters: <code>hashCode</code> finds the bucket, <code>equals</code> finds the entry inside it."}], w:["bucket"]},
 {h:"Inside a HashMap: growing and crowded buckets", b:[
  "As entries pile up, buckets get crowded and lookups slow. So the map tracks how full it is. When the number of entries passes capacity times the <b>load factor</b> (0.75 by default, so 12 of 16), it doubles the array and moves every entry to its new bucket. That's a <b>resize</b>, and it's the expensive moment.",
  "Since Java 8, a bucket that still collects more than 8 entries (in a table of at least 64) turns its chain into a balanced tree. Lookup in that bucket goes from walking a list to O(log n). This is <b>treeification</b>.",
  {ex:"Things to add when asked: one null key is allowed; iteration order isn't guaranteed and can change after a resize; if you know the size, give an initial capacity to avoid repeated resizing; and a plain <code>HashMap</code> must not be written by several threads."}], w:["load-factor","resize","treeification"]},
 {h:"Choosing a map or set", b:[
  {ul:[
   "<code>HashMap</code>: fastest; no order.",
   "<code>LinkedHashMap</code>: keeps insertion order (or access order, which is how a simple LRU cache is built).",
   "<code>TreeMap</code>: keeps keys sorted, using a red-black tree. Operations are O(log n). Gives you 'first key', 'keys between A and B'.",
   "<code>HashSet</code>: a <code>HashMap</code> underneath, using only the keys. <code>TreeSet</code> and <code>LinkedHashSet</code> follow the same pairing.",
   "<code>ConcurrentHashMap</code>: for several threads (lesson 6)."]},
  {ex:"<code>TreeMap</code> orders keys by <code>Comparable</code> (the class's own <code>compareTo</code>) or a <code>Comparator</code> you pass in. If <code>compareTo</code> says two keys are equal, the tree treats them as one key, whatever <code>equals</code> says."}], w:["treemap","comparator"]},
 {h:"Changing a collection while looping over it", b:[
  {code:"for (Order o : orders) {\n  if (o.isCancelled()) orders.remove(o);   // ConcurrentModificationException\n}"},
  "The loop uses an iterator. The collection counts its changes, and the iterator checks that count on each step. If something changed the list behind its back, it throws at once. That behaviour is <b>fail-fast</b>. Note it happens with a single thread.",
  {code:"orders.removeIf(Order::isCancelled);       // the clean fix"},
  {ex:"The concurrent collections behave differently. <code>CopyOnWriteArrayList</code> iterates over a snapshot and never throws; <code>ConcurrentHashMap</code>'s iterators tolerate changes and may or may not show them. That's called weakly consistent, or loosely 'fail-safe'."}], w:["fail-fast"]},
 {h:"Generics", b:[
  "<b>Generics</b> let a class work with a type chosen later: <code>List&lt;Order&gt;</code>. The compiler then rejects <code>list.add(\"text\")</code> and you need no casts.",
  "The types exist only at compile time. The compiler checks them, then removes them: at runtime it's just a <code>List</code>. This is <b>type erasure</b>, and it explains the odd limits: no <code>new T()</code>, no <code>instanceof List&lt;Order&gt;</code>, no generic arrays.",
  "A <code>List&lt;Integer&gt;</code> is <i>not</i> a <code>List&lt;Number&gt;</code>, or you could add a Double to it. To accept a family of types, use a <b>wildcard</b>:",
  {ul:[
   "<code>List&lt;? extends Number&gt;</code>: you can read Numbers out, but not add.",
   "<code>List&lt;? super Integer&gt;</code>: you can add Integers in."]},
  {ex:"The memory aid is <b>PECS</b>: producer extends, consumer super."}], w:["generics","type-erasure","wildcard"]},
 {h:"Picking the right collection, aloud", b:[
  "Interviewers often ask 'which collection would you use?'. Answer with the question you'd ask yourself:",
  {ul:[
   "Look up by key? A map. Need order? <code>LinkedHashMap</code> or <code>TreeMap</code>.",
   "No duplicates? A set.",
   "Process in arrival order? <code>ArrayDeque</code> as a queue.",
   "Always take the smallest or most urgent next? <code>PriorityQueue</code> (a heap: O(log n) to add and remove, not sorted when iterated).",
   "Shared between threads? A concurrent collection, chosen by read and write mix.",
   "Must never change? <code>List.of(...)</code>, <code>Map.of(...)</code>, or <code>List.copyOf</code>."]},
  {ex:"Then give the cost: 'lookups O(1), but no ordering' or 'sorted, at O(log n)'. Naming the trade-off is what lifts the answer."}], w:["priorityqueue"]}
],

fn: [
 {h:"Checked and unchecked exceptions", b:[
  "Everything thrown extends <code>Throwable</code>, in two branches. <code>Error</code> is for the JVM itself failing (out of memory); you don't catch it. <code>Exception</code> is yours.",
  {ul:[
   "<b>Checked exceptions</b> (<code>IOException</code>, <code>SQLException</code>): the compiler forces the caller to catch them or declare <code>throws</code>. Meant for failures a caller could reasonably handle.",
   "<b>Unchecked exceptions</b> (anything under <code>RuntimeException</code>: <code>NullPointerException</code>, <code>IllegalArgumentException</code>): no compiler check. Usually a bug or a broken rule."]},
  {ex:"Modern practice, and Spring's, leans unchecked: throw a specific runtime exception and handle it in one place at the edge. Things to say you avoid: catching <code>Exception</code> and doing nothing, using exceptions for normal flow, and losing the original cause when wrapping."}], w:["checked-exception","unchecked-exception"]},
 {h:"finally and try-with-resources", b:[
  "A <code>finally</code> block runs whether the <code>try</code> finished normally or threw. It was the place to close files and connections. It's easy to get wrong, so Java 7 added <b>try-with-resources</b>.",
  {code:"try (Connection con = dataSource.getConnection();\n     PreparedStatement ps = con.prepareStatement(sql)) {\n  ...\n}   // both closed here, in reverse order, even if an exception was thrown"},
  "Anything that implements <code>AutoCloseable</code> can go in the brackets.",
  {ex:"Traps asked in code-reading rounds: a <code>return</code> inside <code>finally</code> overrides the try's return and swallows its exception; and <code>finally</code> doesn't run if the JVM exits. Forgetting to close a connection is the classic way to drain a connection pool."}], w:["try-with-resources"]},
 {h:"Lambdas", b:[
  "A <b>lambda</b> is a short way to write a function as a value: <code>o -&gt; o.qty() &gt; 1000</code>. It can be passed anywhere a <b>functional interface</b> is expected, meaning an interface with exactly one abstract method.",
  {ul:[
   "<code>Predicate&lt;T&gt;</code>: takes a T, returns boolean.",
   "<code>Function&lt;T,R&gt;</code>: takes a T, returns an R.",
   "<code>Consumer&lt;T&gt;</code>: takes a T, returns nothing.",
   "<code>Supplier&lt;T&gt;</code>: takes nothing, returns a T."]},
  "<code>Order::qty</code> is a method reference: the same thing as <code>o -&gt; o.qty()</code>.",
  {ex:"A lambda can read local variables from around it only if they're never reassigned: 'effectively final'. It captures the value, not the variable."}], w:["lambda","functional-interface"]},
 {h:"Streams", b:[
  "A <b>stream</b> is a pipeline over a collection: a source, some steps that transform, and one final step that produces a result.",
  {code:"List<String> bigOpenIds = orders.stream()\n    .filter(o -> o.status().equals(\"OPEN\"))    // keep some\n    .filter(o -> o.qty() > 1000)\n    .map(Order::id)                              // transform\n    .sorted()\n    .toList();                                   // final step"},
  "The middle steps are <b>lazy</b>: nothing runs until the final step asks for results. A stream can be used once, and it never changes the source collection.",
  {ex:"Common follow-ups: <code>map</code> turns each item into one item, <code>flatMap</code> turns each into several and flattens them. Don't change outside variables from inside a stream. <code>parallelStream()</code> splits work across a shared pool and only pays off for large, CPU-heavy, independent work; never use it for database or network calls."}], w:["stream","lazy"]},
 {h:"Grouping with collectors", b:[
  "The coding question asked most on streams is 'group and count' or 'group and sum'.",
  {code:"Map<String, Long> countByStatus = orders.stream()\n    .collect(Collectors.groupingBy(Order::status, Collectors.counting()));\n\nMap<String, Integer> qtyByStatus = orders.stream()\n    .collect(Collectors.groupingBy(Order::status, Collectors.summingInt(Order::qty)));\n\nMap<String, Order> byId = orders.stream()\n    .collect(Collectors.toMap(Order::id, o -> o));   // throws on a duplicate key"},
  "<code>groupingBy</code> takes how to make the key, then what to do with each group. It's the stream version of SQL's GROUP BY.",
  {ex:"Practise three by hand until they flow: count per group, the largest item per group (<code>Collectors.maxBy</code>), and character frequency in a string. They come up again and again."}], w:["collector"]},
 {h:"Optional", b:[
  "<code>Optional&lt;T&gt;</code> is a box that either holds a value or is empty. As a return type it tells the caller in the signature that there may be no result, so they can't forget to handle it.",
  {code:"Optional<Order> found = repo.findById(id);\nString status = found.map(Order::status).orElse(\"UNKNOWN\");\nOrder o = found.orElseThrow(() -> new NotFoundException(id));"},
  {ex:"Rules of use: return it from methods; don't use it for fields or parameters; don't call <code>get()</code> without checking; and note that <code>orElse(x)</code> always evaluates <code>x</code>, while <code>orElseGet(() -&gt; x)</code> only does when empty."}], w:["optional"]}
],

thr: [
 {h:"What a thread is", b:[
  "A <b>thread</b> is one path of execution through your program: its own stack, its own 'where am I now'. A server handles many requests at once by running many threads. All of them share the same heap, so they can all reach the same objects.",
  "That sharing is the whole problem. Two threads reading the same data is fine. Trouble starts when at least one of them <i>writes</i>.",
  {ex:"Framing to use in any concurrency answer: 'What data is shared, and who changes it?' If nothing shared is changed, there's nothing to protect."}], w:["thread"]},
 {h:"The race", b:[
  "The order service counts orders:",
  {code:"private int count = 0;\nvoid onOrder() { count++; }"},
  "<code>count++</code> looks like one step. It's three: read count, add one, write it back. Two threads can both read 41, both add one, both write 42. One order was never counted, and no error was raised.",
  "A bug where the outcome depends on how threads happen to interleave is a <b>race condition</b>. This particular kind, where an update vanishes, is a <b>lost update</b>.",
  {ex:"Races don't show in normal testing. They show under load, rarely, and can't be reproduced on demand. That's why interviewers care that you can spot them by reading."}], w:["race-condition","lost-update"]},
 {h:"synchronized", b:[
  "Mark the method <code>synchronized</code> and only one thread at a time can be inside it for that object. The others wait.",
  {code:"synchronized void onOrder() { count++; }\nsynchronized int count() { return count; }"},
  "Every Java object carries a built-in <b>lock</b> (also called its monitor). A synchronized method takes the lock on <code>this</code>; a <code>synchronized (obj) { }</code> block takes it on whatever object you name. The thread releases it on leaving, even by exception.",
  {ex:"Details that get asked: it protects only if <i>every</i> access to the data goes through the same lock, reads included. A thread can re-enter a lock it already holds (it's reentrant). And keep the locked part short: never do a network call while holding a lock."}], w:["synchronized","lock"]},
 {h:"volatile and visibility", b:[
  "A second, stranger problem. For speed, each thread may keep its own cached copy of a field. One thread sets <code>running = false</code>; another thread, looping on <code>while (running)</code>, never sees it and never stops. That's a <b>visibility</b> problem.",
  {code:"private volatile boolean running = true;"},
  "<b>volatile</b> tells the JVM: every read of this field must see the latest write by any thread.",
  {ex:"The trap, asked constantly: volatile fixes visibility, not races. <code>volatile int count; count++</code> is still three steps and still loses updates. Use volatile for a flag written by one thread and read by others. <code>synchronized</code> gives you both visibility and one-at-a-time."}], w:["volatile","visibility"]},
 {h:"Atomic classes", b:[
  "For a single counter or reference, a lock is more than you need. <code>AtomicInteger</code>, <code>AtomicLong</code> and <code>AtomicReference</code> update in one indivisible step, with no lock.",
  {code:"private final AtomicInteger count = new AtomicInteger();\nvoid onOrder() { count.incrementAndGet(); }"},
  "They work by <b>compare-and-swap</b> (CAS), an instruction the processor provides: 'if the value is still 41, make it 42; otherwise tell me it changed'. If it changed, the code reads again and retries. Nobody waits for a lock.",
  {ex:"An operation that can't be seen half-done is called <b>atomic</b>. Limits: one variable at a time. If two fields must change together, you're back to a lock. For a counter hit by many threads, <code>LongAdder</code> is faster still."}], w:["compare-and-swap","atomic"]},
 {h:"Explicit locks", b:[
  "<code>ReentrantLock</code> does the job of <code>synchronized</code> with more control.",
  {code:"private final ReentrantLock lock = new ReentrantLock();\nvoid update() {\n  lock.lock();\n  try { ... }\n  finally { lock.unlock(); }     // always in finally\n}"},
  {ul:[
   "<code>tryLock(timeout)</code>: give up instead of waiting forever.",
   "It can be made fair: longest-waiting thread goes first.",
   "A <code>ReadWriteLock</code> lets many readers in together but only one writer, which helps when reads far outnumber writes."]},
  {ex:"Default to <code>synchronized</code> for simple cases; reach for an explicit lock when you need a timeout, fairness or separate read and write locks. Forgetting <code>unlock()</code> in <code>finally</code> is the bug interviewers plant."}], w:["reentrantlock","readwritelock"]},
 {h:"Deadlock", b:[
  {code:"// Thread 1: transfer(a, b)        // Thread 2: transfer(b, a)\nsynchronized (from) {\n  synchronized (to) { ... }\n}"},
  "Thread 1 holds the lock on <code>a</code> and waits for <code>b</code>. Thread 2 holds <code>b</code> and waits for <code>a</code>. Neither can ever continue. That's a <b>deadlock</b>.",
  {ul:[
   "<b>Prevent:</b> always take locks in one fixed order (lower account id first).",
   "Or hold only one lock at a time; or use <code>tryLock</code> with a timeout and back off.",
   "<b>Detect:</b> take a thread dump (<code>jstack</code> or <code>jcmd &lt;pid&gt; Thread.print</code>). The JVM prints 'Found one Java-level deadlock' and names the threads and locks."]},
  {ex:"Related words: in a <i>livelock</i> threads keep reacting to each other and make no progress; in <i>starvation</i> one thread never gets its turn."}], w:["deadlock","thread-dump"]},
 {h:"Handing work between threads", b:[
  "One set of threads receives orders; another set processes them. They need a safe hand-off point. That's the <b>producer-consumer</b> pattern, and the tool is a <b>BlockingQueue</b>.",
  {code:"BlockingQueue<Order> queue = new ArrayBlockingQueue<>(1000);\n\nqueue.put(order);            // producer: waits if the queue is full\nOrder next = queue.take();   // consumer: waits if the queue is empty"},
  "The queue does all the locking. A bounded queue also gives you <b>backpressure</b> for free: when consumers fall behind, producers are slowed instead of memory filling up.",
  {ex:"If asked to build one by hand, it's a lock with two conditions ('not full', 'not empty'), and the waiting must sit in a <code>while</code> loop, not an <code>if</code>, because a thread can wake up when the condition is no longer true. In real code, use the library class and say so."}], w:["producer-consumer","blockingqueue","backpressure"]}
],

exec: [
 {h:"Why pools exist", b:[
  "Creating a thread is costly: each ordinary thread is backed by an operating-system thread and reserves about a megabyte of stack. Creating one per task, thousands of times a second, wastes time and can exhaust memory.",
  "A <b>thread pool</b> keeps a fixed set of threads alive and feeds them tasks from a queue. In Java you get one through an <b>ExecutorService</b>.",
  {code:"ExecutorService pool = Executors.newFixedThreadPool(8);\nFuture<Report> f = pool.submit(() -> buildReport(day));\nReport r = f.get();          // waits for the result\npool.shutdown();"},
  {ex:"You submit tasks; the pool decides which thread runs them. A <code>Future</code> is a handle to a result that isn't ready yet."}], w:["thread-pool","executorservice","future"]},
 {h:"What's inside a pool", b:[
  "A <code>ThreadPoolExecutor</code> has four settings that decide its behaviour under load: a core size, a maximum size, a queue, and what to do when everything is full.",
  {ul:[
   "Tasks go to core threads first.",
   "When those are busy, tasks wait in the queue.",
   "Only when the queue is <i>full</i> are extra threads created, up to the maximum.",
   "When that's full too, the <b>rejection policy</b> runs: throw, drop, or run the task in the caller's own thread."]},
  {ex:"The trap: <code>Executors.newFixedThreadPool</code> uses an unbounded queue. Under overload nothing is rejected; tasks pile up until memory runs out. In production, build the executor yourself with a bounded queue and a chosen rejection policy. 'Caller runs' slows the submitter down, which is backpressure again."}], w:["rejection-policy"]},
 {h:"Sizing a pool, and how pools fail", b:[
  "How many threads? It depends on what the tasks do.",
  {ul:[
   "<b>CPU-bound</b> work (calculating): about one thread per core. More just adds switching.",
   "<b>I/O-bound</b> work (waiting on a database or HTTP call): many more than cores, because threads spend most of their time waiting. Then measure."]},
  "The classic failure is <b>pool exhaustion</b>. A downstream service slows down. Every thread in the pool is stuck waiting on it. New requests queue, time out, and the whole service looks dead, though its CPU is idle.",
  {ex:"Defences to name: a timeout on every outbound call; a separate pool per dependency so one slow service can't take all the threads (a bulkhead); never block a pool thread waiting for another task in the same pool. A thread dump showing every thread parked in the same call is how you recognise it."}], w:["pool-exhaustion","bulkhead"]},
 {h:"CompletableFuture", b:[
  "<code>Future.get()</code> blocks: your thread sits and waits. A <b>CompletableFuture</b> lets you say what should happen <i>when</i> the result arrives, and combine several, without blocking.",
  {code:"CompletableFuture<Price> price = CompletableFuture.supplyAsync(() -> pricing.get(id), pool);\nCompletableFuture<Stock> stock = CompletableFuture.supplyAsync(() -> inventory.get(id), pool);\n\nCompletableFuture<Quote> quote = price\n    .thenCombine(stock, Quote::new)                 // when both are done\n    .orTimeout(2, TimeUnit.SECONDS)\n    .exceptionally(ex -> Quote.unavailable());      // on any failure"},
  {ul:[
   "<code>thenApply</code>: transform the result. <code>thenCompose</code>: chain another async call.",
   "<code>allOf</code>: wait for many. <code>exceptionally</code> or <code>handle</code>: deal with errors."]},
  {ex:"Two things to say: always pass your own executor, because the default is a small shared pool meant for CPU work; and an exception inside a stage doesn't appear anywhere unless you handle it or join the future."}], w:["completablefuture"]},
 {h:"Concurrent collections", b:[
  "<code>ConcurrentHashMap</code> is the map for several threads. Reads take no lock. A write locks only the one bucket it touches, so writers to different buckets don't wait for each other. It allows no null keys or values.",
  {code:"map.computeIfAbsent(key, k -> new ArrayList<>());   // atomic\nmap.merge(status, 1, Integer::sum);                 // atomic count\n\nif (!map.containsKey(key)) map.put(key, v);         // NOT atomic: two calls"},
  "Each single method is atomic. A sequence of calls isn't: another thread can get in between. Use the combined methods.",
  {ex:"Others to name: <code>CopyOnWriteArrayList</code> copies the whole array on every write, so it suits lists read constantly and changed rarely (listeners). <code>Collections.synchronizedMap</code> puts one lock around everything: safe but slow under contention."}], w:["concurrenthashmap","copyonwrite"]},
 {h:"Virtual threads", b:[
  "Java 21 added a second kind of thread. An ordinary thread, now called a <b>platform thread</b>, is tied to an operating-system thread for its whole life, so you can have a few thousand at most.",
  "A <b>virtual thread</b> is managed by the JVM. It runs on a platform thread only while it's doing work. When it blocks on a database or network call, the JVM parks it and gives that platform thread to another virtual thread. You can have millions.",
  {code:"try (var executor = Executors.newVirtualThreadPerTaskExecutor()) {\n  executor.submit(() -> handle(request));     // one cheap thread per task\n}\n// Spring Boot 3.2+: spring.threads.virtual.enabled=true"},
  {ex:"What it buys: simple one-thread-per-request code that scales like asynchronous code, for I/O-heavy services. What it doesn't: nothing gets faster, and CPU-bound work gains nothing, because that's limited by cores."}], w:["platform-thread","virtual-thread"]},
 {h:"Virtual threads: the fine print", b:[
  {ul:[
   "<b>Don't pool them.</b> They're cheap; create one per task. Pooling exists to ration expensive threads.",
   "<b>Something else still needs limiting.</b> Ten thousand virtual threads will happily open ten thousand database calls. Limit access to the scarce thing with a <code>Semaphore</code> or the connection pool.",
   "<b>Pinning.</b> In Java 21, a virtual thread that blocked inside a <code>synchronized</code> block couldn't be parked, and held its platform thread. Java 24 removed that limit for <code>synchronized</code>; it remains for native calls.",
   "<b>ThreadLocal</b> works but is costly with millions of threads. Scoped values (final in Java 25) are the replacement."]},
  {ex:"The honest interview line if you haven't shipped them: 'I've studied virtual threads and can explain when they help; I haven't run them in production.' Then explain pinning. That's a credible answer."}], w:["pinning","semaphore"]}
],

jvm: [
 {h:"Garbage collection: the idea", b:[
  "You never free memory in Java. The <b>garbage collector</b> (GC) does it. Its rule is simple: an object is alive if something can still reach it.",
  "It starts from the <b>GC roots</b> (local variables of running threads, static fields) and follows every reference. Anything it can reach stays. Everything else is garbage, and its space is reused.",
  {ex:"Note what this isn't: it isn't counting references. Two objects that point only at each other are both unreachable and both collected. And setting a variable to null doesn't delete anything; it just removes one path to the object."}], w:["garbage-collector","gc-roots"]},
 {h:"Young and old", b:[
  "Most objects die young: a request comes in, objects are made, the response goes out, and they're garbage. Collectors exploit that by splitting the heap into <b>generations</b>.",
  {ul:[
   "New objects go in the <b>young generation</b>. It's collected often and quickly (a minor GC), because most of it is already dead.",
   "Objects that survive several rounds are moved to the <b>old generation</b>, collected less often and at more cost."]},
  "Class definitions live outside the heap in <b>metaspace</b>.",
  {ex:"While part of a collection runs, application threads are paused. That's a <b>stop-the-world</b> pause, and it's what people mean by 'GC pauses' hurting response times."}], w:["generations","metaspace","stop-the-world"]},
 {h:"The collectors by name", b:[
  {ul:[
   "<b>G1</b>: the default since Java 9. Splits the heap into regions, collects the emptiest first, and aims for a pause target you set. The sensible choice for most services.",
   "<b>ZGC</b> and <b>Shenandoah</b>: do nearly all their work while the application runs. Pauses stay under a millisecond even on very large heaps. For latency-sensitive systems. ZGC is generational since Java 21.",
   "<b>Parallel</b>: maximum throughput, longer pauses. For batch jobs.",
   "<b>Serial</b>: one thread. For tiny heaps and small containers."]},
  {ex:"A good answer to 'how would you tune GC?': first set the heap size sensibly (<code>-Xms</code>, <code>-Xmx</code>, or <code>-XX:MaxRAMPercentage</code> in a container), turn on GC logging, and look at pause times and how often full collections happen. Change collector or flags only when the logs show a problem."}], w:["g1","zgc"]},
 {h:"How Java still leaks memory", b:[
  "A <b>memory leak</b> in Java means objects that are no longer needed but are still reachable, so the collector must keep them. The usual causes:",
  {ul:[
   "a static <code>Map</code> or cache that only ever grows,",
   "listeners or callbacks registered and never removed,",
   "<code>ThreadLocal</code> values left set on pooled threads,",
   "keys whose hash code changed after they were put in a map,",
   "connections or streams never closed."]},
  {ex:"The signature in monitoring: after each full collection, the amount of memory still in use is a bit higher than last time. A sawtooth that climbs. Eventually: long GC pauses, then <code>OutOfMemoryError</code>. The fix for caches is a size limit and eviction (Caffeine does both)."}], w:["memory-leak"]},
 {h:"Investigating a sick JVM", b:[
  "Match the symptom to the tool.",
  {ul:[
   "<b>Out of memory, or memory climbing:</b> take a <b>heap dump</b> (set <code>-XX:+HeapDumpOnOutOfMemoryError</code> in advance, or <code>jcmd &lt;pid&gt; GC.heap_dump</code>). Open it in Eclipse MAT and look at what holds the most memory and what keeps it reachable.",
   "<b>Hung, or requests stuck:</b> take two or three thread dumps a few seconds apart. Threads stuck in the same place each time show the blockage: a lock, a slow downstream call, an exhausted pool.",
   "<b>High CPU:</b> find the hot thread (<code>top -H</code>), match its id in a thread dump; or capture a recording with Java Flight Recorder. Constant GC is a common cause.",
   "<b>Slow in bursts:</b> read the GC log for long pauses."]},
  {ex:"Answer shape: what I'd look at first, what each result would tell me, what I'd do next. If you've done this on a real incident, tell that story exactly as it happened."}], w:["heap-dump"]}
],

new: [
 {h:"How to talk about versions", b:[
  "Java ships a release every six months. Every two years one is a <b>long-term support</b> (LTS) release, which is what companies run: 8, 11, 17, 21 and 25.",
  "Interviewers ask 'what's new since Java 8?' to see whether you've kept up. Don't list twenty features. Give two or three per LTS and say what problem each solves. The next steps are that list.",
  {ex:"Many banks are on 17 or 21 today and still carry Java 8 and 11 code. Being able to say how you'd move a service from 8 to 17 (the <code>javax</code> to <code>jakarta</code> rename with Spring Boot 3, removed modules such as JAXB, stronger encapsulation of JDK internals) is worth more than naming preview features."}], w:["lts"]},
 {h:"Java 9 to 11", b:[
  {ul:[
   "<code>var</code> for local variables (10): the compiler infers the type. Still statically typed.",
   "Collection factories (9): <code>List.of(…)</code>, <code>Map.of(…)</code>. They're immutable and reject nulls.",
   "A standard <code>HttpClient</code> (11) with HTTP/2 and async calls.",
   "String helpers (11): <code>isBlank</code>, <code>strip</code>, <code>lines</code>, <code>repeat</code>.",
   "The module system (9): rarely used in applications, but it's why some reflection tricks into JDK internals stopped working.",
   "G1 became the default collector (9)."]},
  {ex:"Removed in 11: the Java EE modules (JAXB, JAX-WS) left the JDK and must be added as dependencies. That's the usual first break when moving off Java 8."}], w:["var"]},
 {h:"Java 12 to 17", b:[
  {ul:[
   "<b>Records</b> (16): one-line immutable data classes.",
   "<b>Sealed</b> classes and interfaces (17): a closed list of subtypes.",
   "<b>Pattern matching for instanceof</b> (16): <code>if (o instanceof Order ord)</code> tests and casts in one step.",
   "<b>Switch expressions</b> (14): <code>switch</code> returns a value, uses <code>-&gt;</code>, no fall-through.",
   "<b>Text blocks</b> (15): multi-line strings in triple quotes. Good for SQL and JSON.",
   "Helpful <code>NullPointerException</code> messages (14) that name the variable that was null."]},
  {ex:"Java 17 is the minimum for Spring Boot 3. If you learn one release well for interviews, this is it: records, sealed types and switch together change how you model data."}], w:["switch-expression","text-block"]},
 {h:"Java 18 to 21", b:[
  {ul:[
   "<b>Virtual threads</b> (21): cheap threads for blocking I/O. Lesson 6.",
   "<b>Pattern matching for switch</b> (21): <code>case Filled f -&gt;</code>, with the compiler checking that a sealed type is fully covered.",
   "<b>Record patterns</b> (21): take a record apart in the pattern: <code>case Filled(int qty, long price) -&gt;</code>.",
   "<b>Sequenced collections</b> (21): <code>getFirst()</code>, <code>getLast()</code>, <code>reversed()</code> on lists, deques and linked sets and maps.",
   "Generational ZGC (21); UTF-8 as the default charset (18)."]},
  {ex:"For a backend role, virtual threads are the headline of 21. Be able to say in two sentences what they are and one case where they don't help."}], w:["record-pattern","sequenced-collection"]},
 {h:"Java 22 to 25", b:[
  {ul:[
   "<b>Unnamed variables</b> (22): <code>_</code> for a variable you don't use, as in <code>catch (Exception _)</code>.",
   "<b>Stream gatherers</b> (24): write your own middle step for a stream, such as fixed-size windows.",
   "<b>Synchronized no longer pins virtual threads</b> (24).",
   "<b>Scoped values</b> (final in 25): pass a value such as the current user down a call chain, safely and cheaply. The replacement for <code>ThreadLocal</code> with virtual threads.",
   "<b>Flexible constructor bodies</b> (25): validate arguments before calling <code>super(…)</code>.",
   "<b>Compact object headers</b> (25): an option that makes every object smaller.",
   "<b>Structured concurrency</b> (still preview in 25): start several subtasks as one unit; if one fails the rest are cancelled."]},
  {ex:"Java 25 is the current LTS (September 2025). You're unlikely to be quizzed on it in detail. Knowing it exists, that scoped values are final and structured concurrency isn't yet, is enough to show you're current."}], w:["scoped-value","structured-concurrency"]}
]
};

const GLOSS = [
["bytecode","Bytecode","bytecode","The instructions in a .class file. Made by the compiler, run by the JVM, the same on every machine.","run"],
["jvm","JVM","JVM","Java Virtual Machine: the program that runs bytecode and manages memory and threads.","run",true],
["jit","JIT compiler","JIT","Just-in-time compiler: turns frequently run bytecode into machine code while the program runs.","run",true],
["stack","Stack","stacks?","Per-thread memory holding a frame of local variables for each method call in progress.","run"],
["heap","Heap","heap","The memory area, shared by all threads, where objects live.","run"],
["reference","Reference","references?","A variable's pointer to an object in the heap. The variable holds the address, not the object.","run"],
["pass-by-value","Pass-by-value","pass-by-value","Arguments are copied. For an object, the copy is of the reference, so the method sees the same object.","run"],
["autoboxing","Autoboxing","autoboxing|unboxing","Automatic conversion between a primitive (int) and its wrapper (Integer).","run"],
["string-pool","String pool","string pool","A shared table of string literals, so identical literals are one object.","run"],
["equals","equals()","equals","The method that says whether two objects mean the same thing. Defaults to == unless the class overrides it.","run",true],
["hashcode","hashCode()","hashCode|hash codes?","An int that hash-based collections use to pick a bucket for an object.","obj"],
["contract","equals and hashCode contract","contract","Equal objects must have equal hash codes. Override both together, from the same fields.","obj"],
["collision","Collision","collisions?","Two different keys that land in the same bucket.","obj"],
["immutable","Immutable","immutable|immutability","Can't change after it's built: final class, final fields, no setters, defensive copies.","obj"],
["defensive-copy","Defensive copy","defensive cop(?:y|ies)","Copying a mutable object you receive or return, so outside code can't change your internals.","obj"],
["final","final","final keyword|final class","On a variable: can't be reassigned. On a method: can't be overridden. On a class: can't be extended.","obj",true],
["record","Record","records?","A one-line immutable data class with constructor, accessors, equals, hashCode and toString generated.","obj"],
["enum","Enum","enums?","A type with a fixed list of instances, which can have fields and methods.","obj"],
["sealed","Sealed type","sealed","An interface or class that lists exactly which types may implement or extend it.","obj"],
["pattern-matching","Pattern matching","pattern matching","Testing a value's type and binding it to a variable in one step, in instanceof or switch.","obj"],
["interface","Interface","interfaces?","A type that says what something can do. A class can implement many. May have default methods, no instance state.","obj"],
["abstract-class","Abstract class","abstract class(?:es)?","A half-finished class with fields and constructors. A class can extend only one.","obj"],
["arraylist","ArrayList","ArrayList","A list backed by an array: instant reads by index, grows by copying into a bigger array.","coll",true],
["bucket","Bucket","buckets?","One slot in a HashMap's internal array. Holds the entries whose hash codes map there.","coll"],
["load-factor","Load factor","load factor","How full a HashMap may get before it grows. Default 0.75.","coll"],
["resize","Resize","resiz(?:e|es|ing)","A HashMap doubling its array and moving every entry to its new bucket.","coll"],
["treeification","Treeification","treeification","A crowded bucket turning its chain into a balanced tree (Java 8+), so lookups there are O(log n).","coll"],
["treemap","TreeMap","TreeMap","A map that keeps keys sorted in a red-black tree. O(log n) operations.","coll",true],
["comparator","Comparator","Comparators?|Comparable","Comparable is a class's own ordering (compareTo). A Comparator is an ordering passed in from outside.","coll",true],
["fail-fast","Fail-fast","fail-fast","An iterator that throws ConcurrentModificationException if the collection was changed behind its back.","coll"],
["generics","Generics","generics","Types with a parameter filled in later, such as List<Order>, checked at compile time.","coll"],
["type-erasure","Type erasure","type erasure","Generic type information is removed after compiling; at runtime a List<Order> is just a List.","coll"],
["wildcard","Wildcard","wildcards?|PECS","? extends T to read from a structure, ? super T to write into it. PECS: producer extends, consumer super.","coll"],
["priorityqueue","PriorityQueue","PriorityQueue","A heap-backed queue that always hands out the smallest (or highest-priority) item next.","coll",true],
["checked-exception","Checked exception","checked exceptions?","An exception the compiler forces callers to catch or declare, such as IOException.","fn"],
["unchecked-exception","Unchecked exception","unchecked exceptions?","A RuntimeException: no compiler check. Usually a bug or a broken rule.","fn"],
["try-with-resources","try-with-resources","try-with-resources","A try that closes its resources automatically, in reverse order, even on an exception.","fn"],
["lambda","Lambda","lambdas?","A function written as a value: o -> o.qty() > 1000.","fn"],
["functional-interface","Functional interface","functional interfaces?","An interface with exactly one abstract method, so a lambda can stand in for it.","fn"],
["stream","Stream","streams?","A pipeline over data: a source, lazy middle steps, one final step.","fn"],
["lazy","Lazy","lazy","Not run until needed. Stream steps do nothing until the final step asks for results.","fn"],
["collector","Collector","collectors?","The final step that gathers a stream into a list, map or grouped result.","fn"],
["optional","Optional","Optional","A box that holds a value or is empty. Used as a return type to make 'no result' explicit.","fn",true],
["thread","Thread","threads?","One path of execution, with its own stack. All threads share the heap.","thr"],
["race-condition","Race condition","race conditions?","A bug whose outcome depends on how threads happen to interleave.","thr"],
["lost-update","Lost update","lost updates?","Two threads read the same value, both change it, and one change overwrites the other.","thr"],
["synchronized","synchronized","synchronized","A keyword that lets only one thread at a time run the code, using an object's built-in lock.","thr",true],
["lock","Lock","locks?","A token only one thread can hold at a time; others wait.","thr"],
["volatile","volatile","volatile","A field modifier guaranteeing every read sees the latest write. Fixes visibility, not races.","thr",true],
["visibility","Visibility","visibility","Whether one thread's write to a field is seen by other threads.","thr"],
["compare-and-swap","Compare-and-swap","compare-and-swap|CAS","Set a value only if it still equals what you read, as one processor step; retry if it changed.","thr"],
["atomic","Atomic","atomic","Happening as one indivisible step from every other thread's point of view.","thr"],
["reentrantlock","ReentrantLock","ReentrantLock","An explicit lock with timeouts and fairness. Must be unlocked in finally.","thr",true],
["readwritelock","ReadWriteLock","ReadWriteLock","A lock that admits many readers together or one writer.","thr",true],
["deadlock","Deadlock","deadlocks?","Two threads each holding a lock the other needs, waiting forever.","thr"],
["thread-dump","Thread dump","thread dumps?","A snapshot of every thread, what it's doing and which locks it holds or waits for.","thr"],
["producer-consumer","Producer-consumer","producer-consumer","Some threads create work and others process it, with a queue between them.","thr"],
["blockingqueue","BlockingQueue","BlockingQueue","A thread-safe queue where put waits when full and take waits when empty.","thr",true],
["backpressure","Backpressure","backpressure","Slowing producers down when consumers can't keep up, instead of letting work pile up.","thr"],
["thread-pool","Thread pool","thread pools?","A fixed set of reusable threads fed from a queue of tasks.","exec"],
["executorservice","ExecutorService","ExecutorService","Java's interface for submitting tasks to a thread pool.","exec",true],
["future","Future","Future","A handle to a result that isn't ready yet. get() waits for it.","exec",true],
["rejection-policy","Rejection policy","rejection policy","What a pool does when its threads and queue are full: throw, drop, or run in the caller's thread.","exec"],
["pool-exhaustion","Pool exhaustion","pool exhaustion","Every thread in a pool stuck waiting, so no new work can start.","exec"],
["bulkhead","Bulkhead","bulkheads?","A separate pool or limit per dependency, so one slow dependency can't use up everything.","exec"],
["completablefuture","CompletableFuture","CompletableFuture","A future you can chain and combine without blocking, with error handling.","exec",true],
["concurrenthashmap","ConcurrentHashMap","ConcurrentHashMap","A thread-safe map: lock-free reads, per-bucket locking on writes, atomic combined methods.","exec",true],
["copyonwrite","CopyOnWriteArrayList","CopyOnWriteArrayList","A list that copies its array on every write. For lists read often and changed rarely.","exec",true],
["platform-thread","Platform thread","platform threads?","An ordinary Java thread, tied to one operating-system thread.","exec"],
["virtual-thread","Virtual thread","virtual threads?","A lightweight thread managed by the JVM (Java 21). Parked while blocked, so millions can exist.","exec"],
["pinning","Pinning","pinning|pinned","A virtual thread that can't be parked while blocked, so it holds its platform thread.","exec"],
["semaphore","Semaphore","Semaphore","A counter of permits that limits how many threads use a resource at once.","exec",true],
["garbage-collector","Garbage collector","garbage collect(?:or|ion)|GC","The part of the JVM that finds unreachable objects and reuses their memory.","jvm"],
["gc-roots","GC roots","GC roots","Where reachability starts: local variables of running threads, static fields.","jvm"],
["generations","Generations","generations?","Splitting the heap into young (collected often) and old (collected rarely).","jvm"],
["metaspace","Metaspace","metaspace","Memory outside the heap that holds class definitions.","jvm"],
["stop-the-world","Stop-the-world","stop-the-world","A pause in which all application threads are halted so the collector can work.","jvm"],
["g1","G1","G1","The default collector: region-based, aims for a pause-time target.","jvm",true],
["zgc","ZGC","ZGC|Shenandoah","Collectors that work alongside the application, keeping pauses under a millisecond.","jvm",true],
["memory-leak","Memory leak","memory leaks?","Objects no longer needed but still reachable, so they can't be collected.","jvm"],
["heap-dump","Heap dump","heap dumps?","A snapshot file of every object in the heap, for finding what's using memory.","jvm"],
["lts","LTS","LTS|long-term support","Long-term support release: 8, 11, 17, 21, 25. What companies run in production.","new"],
["var","var","var","Local variable type inference (Java 10). The compiler works out the type; it's still static.","new",true],
["switch-expression","Switch expression","switch expressions?","A switch that returns a value, with -> and no fall-through (Java 14).","new"],
["text-block","Text block","text blocks?","A multi-line string in triple quotes (Java 15).","new"],
["record-pattern","Record pattern","record patterns?","Taking a record apart inside a pattern: case Filled(int qty, long price).","new"],
["sequenced-collection","Sequenced collection","sequenced collections?","Java 21 interfaces adding getFirst, getLast and reversed to ordered collections.","new"],
["scoped-value","Scoped value","scoped values?","A value shared down a call chain for a bounded time (final in Java 25). Replaces ThreadLocal for virtual threads.","new"],
["structured-concurrency","Structured concurrency","structured concurrency","Starting several subtasks as one unit that succeeds or is cancelled together. Preview in Java 25.","new"]
];

const CARDS = [
{id:"a01",m:"run",q:"What does the JIT compiler do, and what's its visible effect?",a:["It compiles frequently run bytecode to machine code while the program runs. A service is slower just after start and speeds up as it warms."]},
{id:"a02",m:"run",q:"Stack vs heap?",a:["Stack: per thread, holds each call's local variables, freed on return. Heap: shared, holds objects, cleaned by the garbage collector."]},
{id:"a03",m:"run",q:"Is Java pass-by-reference?",a:["No. Always pass-by-value. For objects the value copied is the reference, so a method can change the object but can't re-point the caller's variable."]},
{id:"a04",m:"run",q:"Integer a = 128, b = 128; a == b?",a:["false. Only -128 to 127 are cached. Compare wrappers with equals."]},
{id:"a05",m:"run",q:"Why is String immutable?",a:["Safe to share between threads, safe as a map key (its hash code never changes), lets the string pool reuse literals, and is safer for security-sensitive values such as file paths."]},
{id:"a06",m:"run",q:"new String(\"A\") == \"A\"?",a:["false: a new object versus the pooled literal. equals is true."]},
{id:"a07",m:"run",q:"Why keep a password in char[] instead of String?",a:["A String can't be wiped and stays in memory until collected. A char[] can be overwritten right after use."]},
{id:"a08",m:"run",q:"== vs equals for objects?",a:["== compares references (same object?). equals compares meaning, as the class defines it; the default is ==."]},
{id:"b01",m:"obj",q:"State the equals and hashCode contract.",a:["Equal objects must have equal hash codes. Unequal objects may share one. Override both from the same fields."]},
{id:"b02",m:"obj",q:"You override equals but not hashCode. What breaks?",a:["Hash collections: two equal objects land in different buckets, so a HashSet keeps both and map.get with an equal key returns null."]},
{id:"b03",m:"obj",q:"A key's field changes after it's put in a HashMap. What happens?",a:["Its hash code changes, lookups go to the wrong bucket and miss. The entry stays, unreachable: a leak. Use immutable keys."]},
{id:"b04",m:"obj",q:"How do you make a class immutable?",a:["final class, private final fields, no setters, defensive copies of mutable inputs and outputs."]},
{id:"b05",m:"obj",q:"What does a record give you, and one limit?",a:["Constructor, accessors, equals, hashCode, toString from its fields; fields are final. It can't extend a class, and it's only shallowly immutable."]},
{id:"b06",m:"obj",q:"What's a sealed interface for?",a:["A closed list of implementations. With records and switch pattern matching, the compiler checks every case is handled."]},
{id:"b07",m:"obj",q:"Interface vs abstract class?",a:["Interface: capability, many per class, no instance state, default methods allowed. Abstract class: shared state and code, one per class."]},
{id:"b08",m:"obj",q:"Does final on a List variable make the list unchangeable?",a:["No. It stops reassigning the variable. The list's contents can still change. Use List.copyOf or List.of for that."]},
{id:"c01",m:"coll",q:"Walk through HashMap.put(key, value).",a:["Hash the key, pick a bucket. Empty: store. Otherwise compare with equals along the bucket: replace on a match, else add. If the entry count passes capacity x load factor, resize."]},
{id:"c02",m:"coll",q:"What changed in HashMap in Java 8?",a:["A bucket with more than 8 entries (table size at least 64) becomes a balanced tree, so worst-case lookup is O(log n) instead of O(n)."]},
{id:"c03",m:"coll",q:"Default capacity and load factor of HashMap, and what happens at the threshold?",a:["16 and 0.75. Past 12 entries the array doubles and every entry is re-placed."]},
{id:"c04",m:"coll",q:"ArrayList vs LinkedList?",a:["ArrayList: instant index reads, cheap appends, compact in memory; the default. LinkedList: cheap at the ends, slow to index. For queues use ArrayDeque."]},
{id:"c05",m:"coll",q:"HashMap vs LinkedHashMap vs TreeMap?",a:["HashMap: no order, O(1). LinkedHashMap: insertion or access order. TreeMap: sorted keys, O(log n), range queries."]},
{id:"c06",m:"coll",q:"Removing from a list inside a for-each loop throws. Why, and the fix?",a:["The iterator is fail-fast: it detects the change and throws ConcurrentModificationException. Use removeIf, or the iterator's own remove."]},
{id:"c07",m:"coll",q:"What is type erasure?",a:["Generic types are checked at compile time and then removed. At runtime List<Order> is List, so no new T() and no instanceof List<Order>."]},
{id:"c08",m:"coll",q:"Explain PECS.",a:["Producer extends, consumer super. Read from List<? extends T>; write into List<? super T>."]},
{id:"c09",m:"coll",q:"How does HashSet work inside?",a:["It wraps a HashMap, storing elements as keys with a dummy value. So it relies on hashCode and equals in the same way."]},
{id:"c10",m:"coll",q:"You need the most urgent item next, repeatedly. Which collection?",a:["PriorityQueue: a heap, O(log n) to add and to remove the head."]},
{id:"d01",m:"fn",q:"Checked vs unchecked exceptions?",a:["Checked: the compiler forces catch or throws (IOException). Unchecked: RuntimeException and subclasses, no check; usually bugs or broken rules."]},
{id:"d02",m:"fn",q:"What does try-with-resources guarantee?",a:["Each resource is closed automatically, in reverse order, whether or not an exception was thrown."]},
{id:"d03",m:"fn",q:"What happens with a return inside finally?",a:["It overrides the try block's return and swallows any exception it threw. Never do it."]},
{id:"d04",m:"fn",q:"What is a functional interface? Name three.",a:["An interface with one abstract method. Predicate, Function, Consumer, Supplier, Runnable, Comparator."]},
{id:"d05",m:"fn",q:"Count orders per status with streams.",a:[{code:"orders.stream().collect(\n  Collectors.groupingBy(Order::status, Collectors.counting()));"}]},
{id:"d06",m:"fn",q:"map vs flatMap?",a:["map: one item in, one out. flatMap: one item in, a stream of items out, flattened into the main stream."]},
{id:"d07",m:"fn",q:"When does a stream pipeline actually run?",a:["When the final (terminal) step is called. The middle steps are lazy."]},
{id:"d08",m:"fn",q:"When is parallelStream a bad idea?",a:["Small data, blocking I/O, order-dependent work, or shared mutable state. It uses the shared common pool."]},
{id:"d09",m:"fn",q:"orElse vs orElseGet?",a:["orElse(x) always evaluates x. orElseGet(supplier) only runs it when the Optional is empty."]},
{id:"e01",m:"thr",q:"Why isn't count++ thread-safe?",a:["It's read, add, write. Two threads can read the same value and one update is lost."]},
{id:"e02",m:"thr",q:"What does synchronized do?",a:["Takes an object's built-in lock so only one thread runs the code at a time; also makes changes visible. All access to the data must use the same lock."]},
{id:"e03",m:"thr",q:"synchronized vs volatile?",a:["volatile: visibility only, for a single read or write (a flag). synchronized: visibility plus one-at-a-time for compound actions."]},
{id:"e04",m:"thr",q:"volatile int count; count++ from many threads. Correct?",a:["No. Still a lost-update race. Use AtomicInteger or a lock."]},
{id:"e05",m:"thr",q:"How do the Atomic classes work?",a:["Compare-and-swap: set the value only if it's unchanged since read, retry otherwise. No lock, no waiting."]},
{id:"e06",m:"thr",q:"When ReentrantLock over synchronized?",a:["When you need tryLock with a timeout, fairness, interruptible waiting, or read and write locks. Always unlock in finally."]},
{id:"e07",m:"thr",q:"What is a deadlock? How do you prevent and detect one?",a:["Threads each hold a lock the other needs. Prevent with a fixed lock order or timeouts. Detect with a thread dump, which names the deadlocked threads."]},
{id:"e08",m:"thr",q:"How do you pass work safely between threads?",a:["A BlockingQueue: put waits when full, take waits when empty. Bounded, it also gives backpressure."]},
{id:"e09",m:"thr",q:"Why wait in a while loop, not an if?",a:["A thread can wake when the condition is no longer true (another thread got there first, or a spurious wake-up). It must re-check."]},
{id:"e10",m:"thr",q:"How do you check whether a class is thread-safe?",a:["Find the shared state that changes, check every access is protected by the same mechanism, and look for check-then-act or read-modify-write sequences."]},
{id:"f01",m:"exec",q:"Why use a thread pool?",a:["Threads are costly to create and each holds memory. A pool reuses a fixed set and bounds how much runs at once."]},
{id:"f02",m:"exec",q:"In ThreadPoolExecutor, when are threads beyond the core size created?",a:["Only when the queue is full. With an unbounded queue, never."]},
{id:"f03",m:"exec",q:"What's the danger of Executors.newFixedThreadPool?",a:["Its queue is unbounded: under overload tasks pile up until memory runs out. Use a bounded queue and a rejection policy."]},
{id:"f04",m:"exec",q:"How do you size a pool?",a:["CPU-bound: about the number of cores. I/O-bound: many more, since threads mostly wait; then measure."]},
{id:"f05",m:"exec",q:"A downstream call slows and your whole service stops answering. What happened?",a:["Pool exhaustion: all threads are blocked on that call. Fix with timeouts, a separate pool per dependency (bulkhead) and a circuit breaker."]},
{id:"f06",m:"exec",q:"Future vs CompletableFuture?",a:["Future.get blocks. CompletableFuture chains and combines results with callbacks, handles errors and timeouts, without blocking."]},
{id:"f07",m:"exec",q:"thenApply vs thenCompose?",a:["thenApply transforms the result with a plain function. thenCompose chains another async call and flattens the nested future."]},
{id:"f08",m:"exec",q:"How does ConcurrentHashMap stay fast?",a:["Reads don't lock. Writes lock only the affected bucket. Combined methods such as computeIfAbsent and merge are atomic."]},
{id:"f09",m:"exec",q:"What is a virtual thread?",a:["A JVM-managed lightweight thread (Java 21). While blocked on I/O it's parked and its platform thread runs another, so millions can exist."]},
{id:"f10",m:"exec",q:"When do virtual threads not help?",a:["CPU-bound work, which is limited by cores. They also don't remove limits on scarce resources such as database connections."]},
{id:"f11",m:"exec",q:"What is pinning?",a:["A virtual thread that can't be parked while blocked, so it holds its platform thread. In Java 21 this happened inside synchronized; Java 24 fixed that case."]},
{id:"f12",m:"exec",q:"Should you pool virtual threads?",a:["No. Create one per task. Limit scarce resources with a Semaphore or the connection pool instead."]},
{id:"g01",m:"jvm",q:"How does the collector decide an object is garbage?",a:["It's unreachable from the GC roots (running threads' local variables, static fields). Not by counting references."]},
{id:"g02",m:"jvm",q:"Why split the heap into generations?",a:["Most objects die young, so collecting the young area often is cheap. Survivors move to the old area, collected rarely."]},
{id:"g03",m:"jvm",q:"G1 vs ZGC?",a:["G1: default, region-based, aims at a pause target; good for most services. ZGC: works concurrently, sub-millisecond pauses on large heaps; for latency-sensitive systems."]},
{id:"g04",m:"jvm",q:"Give three causes of a memory leak in Java.",a:["A static map or cache that only grows; listeners never removed; ThreadLocal values left on pooled threads; unclosed resources; mutated map keys."]},
{id:"g05",m:"jvm",q:"A service throws OutOfMemoryError. What do you do?",a:["Get a heap dump (ideally automatic on the error), open it in a tool such as Eclipse MAT, find what holds the most memory and what keeps it reachable. Check GC logs for the growth pattern."]},
{id:"g06",m:"jvm",q:"Requests hang but CPU is low. What do you take?",a:["Two or three thread dumps a few seconds apart. Threads stuck in the same place show the blockage: a lock, a slow call, an exhausted pool."]},
{id:"g07",m:"jvm",q:"What's a stop-the-world pause?",a:["A period when all application threads are halted so the collector can work safely. It's what shows up as latency spikes."]},
{id:"g08",m:"jvm",q:"Where do class definitions live?",a:["In metaspace, outside the heap."]},
{id:"h01",m:"new",q:"Which Java versions are LTS?",a:["8, 11, 17, 21 and 25."]},
{id:"h02",m:"new",q:"Three things Java 17 gives you over Java 11.",a:["Records, sealed types, pattern matching for instanceof, switch expressions, text blocks."]},
{id:"h03",m:"new",q:"Headline features of Java 21?",a:["Virtual threads, pattern matching for switch, record patterns, sequenced collections, generational ZGC."]},
{id:"h04",m:"new",q:"Is var dynamic typing?",a:["No. The compiler infers a fixed static type. Only for local variables with an initialiser."]},
{id:"h05",m:"new",q:"What typically breaks moving from Java 8 to 17?",a:["Java EE modules (JAXB, JAX-WS) are gone from the JDK; reflection into JDK internals is blocked; with Spring Boot 3, javax packages become jakarta."]},
{id:"h06",m:"new",q:"What are scoped values?",a:["A way to share a value down a call chain for a bounded time, final in Java 25. The replacement for ThreadLocal with virtual threads."]},
{id:"h07",m:"new",q:"What is structured concurrency, and its status in Java 25?",a:["Running several subtasks as one unit: if one fails, the others are cancelled. Still a preview feature in 25."]},
{id:"h08",m:"new",q:"You've used Java 8 and 11 in production. How do you answer 'do you know Java 21?'",a:["State what you've run in production, then what you've studied and can explain. Don't claim production use you don't have."]}
];
