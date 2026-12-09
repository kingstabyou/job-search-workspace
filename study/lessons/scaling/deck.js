/* Scaling and infrastructure from the ground up, for system design rounds. Running example: a bank's mobile app
   growing from ten thousand to ten million customers. Written 2026-11-14 (backlog B-09 part, master upskill hub gap:
   scaling and infrastructure). General knowledge only: nothing here is a claim about anyone's work. */
const DECK = {
  key: "scaling",
  title: "Scaling and Infrastructure",
  eyebrow: "Scaling out, load balancing, caching, Redis, CDNs, hashing, real time, search · design depth",
  h1: "Scaling and Infrastructure",
  search: "cache stampede, consistent hashing, L7…",
  intro: [
    "<b>Read the seven lessons in order.</b> One example runs through all of them: a bank's mobile app growing from ten thousand to ten million customers. About 10 minutes each.",
    "<b>After each lesson, practise its cards.</b> Say the answer aloud, with the trade-off, before you flip.",
    "<b>Short of time?</b> Lessons 1 (scaling out) and 3 (caching) appear in nearly every design round. The others are the deep dives interviewers pick from."
  ],
  more: [
    {h: "How scaling is asked", items: [
      "<b>Inside a design round:</b> 'traffic grows 100 times, what breaks first?', 'how do you make reads fast?', 'how do you send live updates?'.",
      "<b>Diagnosis:</b> 'latency jumped but CPU and memory look fine'. Name where the time goes and how you'd find out.",
      "<b>Concepts:</b> horizontal vs vertical, L4 vs L7, cache-aside, eviction, consistent hashing, WebSockets vs polling."
    ]},
    {h: "Answering honestly", items: [
      "Say the scale of the systems you worked on as your record shows it, then reason about bigger ones: 'our volume was X; at a hundred times that I'd expect the database to go first, because...'."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'run a design mock'</b> (12 cases with a 45-minute rubric) or <b>'quiz me on caching'</b>."}
};

const MODS = [
  {id:"out", name:"Scaling out, and finding the bottleneck", short:"Scaling out", min:10, sum:"Vertical vs horizontal, stateless services, auto-scaling, the shared thing that doesn't scale, where the time goes."},
  {id:"net", name:"Load balancing and the network", short:"Load balancing", min:10, sum:"Round robin and least connections, L4 vs L7, sticky sessions, reverse proxies, TCP vs UDP, DNS."},
  {id:"cache", name:"Caching", short:"Caching", min:12, sum:"Cache-aside, write-through, TTLs, invalidation, eviction, stampedes, hit rate and the database."},
  {id:"redis", name:"Redis", short:"Redis", min:9, sum:"Data structures, persistence, eviction, rate limiting and locks, and when not to use it."},
  {id:"cdn", name:"CDNs and object storage", short:"CDNs", min:8, sum:"Serving static and large content from the edge, object storage, pre-signed URLs, range requests."},
  {id:"hash", name:"Spreading data: consistent hashing", short:"Hashing", min:9, sum:"Why modulo fails, the hash ring, virtual nodes, rebalancing."},
  {id:"live", name:"Real time and search", short:"Real time", min:10, sum:"Polling, long polling, WebSockets, presence, routing messages; inverted indexes and keeping search in sync."}
];

const LESSONS = {
out: [
 {h:"Bigger machine, or more machines", b:[
  "At launch the app's backend is one server. It slows at 50,000 customers. Two ways out:",
  {ul:["<b>Vertical scaling:</b> a bigger server, more CPU and memory. No code change. It has a ceiling, gets expensive fast, and is still one machine that can fail.","<b>Horizontal scaling:</b> more servers of the same size behind a load balancer. Near-unlimited and survives one failing. The code must allow it."]},
  "Most systems do both: vertical first (cheap and quick), horizontal when the ceiling or the need for redundancy arrives."], w:["vertical","horizontal"]},
 {h:"Stateless services", b:[
  "Horizontal scaling only works if any server can handle any request. If server 3 keeps Nadia's login session in its memory, her next request must go back to server 3.",
  "So keep the application servers <b>stateless</b>: no per-user state in memory between requests. Sessions go in a shared store (Redis) or a signed token; files go to object storage; everything else to the database.",
  "Then adding a server is just starting another copy, and losing one loses nothing.",
  "<b>Auto-scaling</b> adds and removes servers by a metric (CPU, requests per second, queue length). Set a minimum for redundancy, and scale on the metric that actually tracks load."], w:["stateless","autoscale"]},
 {h:"The shared thing that doesn't scale", b:[
  "Ten times the servers, and the app is no faster. Every one of them talks to the same database, which is now the limit. Adding servers made it worse: more connections, more contention.",
  "Find the <b>shared bottleneck</b> before scaling: usually the database, sometimes a cache, a lock, a third-party API with a rate limit, or one hot row everyone updates (a global counter, one big merchant's account).",
  "Fixes depend on which: read replicas and caching for database reads; queues to smooth writes; partitioning so not everyone touches the same data; splitting a hot counter into several and summing them."], w:["bottleneck","hotspot"]},
 {h:"Where the time goes", b:[
  "'Response times doubled, but CPU and memory look fine.' A process that isn't busy and is still slow is <b>waiting</b>. On what?",
  {ul:["A pool: database connections, HTTP connections, worker threads. Check active vs maximum, and how many are waiting.","A lock: rows, a synchronized block.","A dependency: a downstream service or the database itself got slower.","The network: DNS, TLS handshakes on new connections, packet loss.","Garbage collection pauses."]},
  "Traces show which step grew; pool metrics show the queue. Little's law ties them together: requests in flight = arrival rate × time each takes. If time doubles, twice as many requests sit in your pools at once.",
  {ex:"How scaling out is asked: vertical vs horizontal, stateless design, what breaks first at 100 times, the slow-but-idle diagnosis. The trap is adding servers in front of a saturated database. Senior framing: 'first find the shared bottleneck; scaling the stateless tier is the easy part.'"}], w:["littles"]}
],
net: [
 {h:"Spreading requests", b:[
  "A <b>load balancer</b> sits in front of the servers and sends each request to one of them, skipping any that fail health checks.",
  {ul:["<b>Round robin:</b> each server in turn. Fine when requests cost about the same.","<b>Least connections:</b> to the server with the fewest active requests. Better when some requests are slow.","<b>Hashing</b> on a key (client IP, user id): the same client goes to the same server. Useful for cache locality; uneven if a few keys are huge."]},
  "Uneven traffic is common: one partner sends 40% of requests, or long-lived connections pile up on the oldest servers. Watch per-server load, not just the total."], w:["lb","roundrobin","leastconn"]},
 {h:"Layer 4 and layer 7", b:[
  "A <b>layer 4</b> balancer sees only connections: IP addresses and ports. It forwards bytes without reading them. Very fast, works for any protocol.",
  "A <b>layer 7</b> balancer reads the HTTP request: path, headers, cookies. It can route <code>/payments</code> to one service and <code>/cards</code> to another, terminate TLS, add headers, retry, and rate-limit. More work per request, far more control.",
  "<b>Sticky sessions</b> send a user back to the same server every time, by a cookie. They patch over servers that keep state, but break even spreading and lose users when that server dies. Prefer stateless servers."], w:["l4","l7","sticky"]},
 {h:"Reverse proxies", b:[
  "A <b>reverse proxy</b> (NGINX, Envoy, HAProxy) stands in front of your servers and answers clients on their behalf. A load balancer is one kind. Typical jobs: TLS termination, compression, caching static responses, rate limiting, hiding the internal layout.",
  "A forward proxy is the other way round: it stands in front of clients going out (a company's outbound web proxy).",
  "An API gateway is a reverse proxy with API features: authentication, quotas, routing by version."], w:["revproxy"]},
 {h:"TCP, UDP and DNS", b:[
  "<b>TCP</b> gives a reliable, ordered stream: lost packets are resent, order is kept. Setting up a connection costs a round trip, plus TLS's handshake on top. Almost all APIs use it. Reusing connections (keep-alive, pools) saves those round trips.",
  "<b>UDP</b> sends single packets with no guarantee of arrival or order, and no set-up. For things where late is worse than lost: voice, video, games, DNS queries. HTTP/3 builds its own reliability on UDP (QUIC) to cut set-up time.",
  "<b>DNS</b> turns <code>api.bank.example</code> into an IP address. It can route by geography (the nearest region) and fail over between regions. Answers are cached for their TTL, so a DNS change takes effect only as caches expire.",
  {ex:"How the network is asked: load-balancing algorithms, L4 vs L7, sticky sessions, reverse proxies, TCP vs UDP, DNS failover. The trap is sticky sessions as a scaling plan. Senior framing: 'L7 at the edge for routing and TLS; stateless servers so any of them can take any request.'"}], w:["tcp","udp","dns"]}
],
cache: [
 {h:"Keeping answers close", b:[
  "The home screen shows the exchange rates on every open, ten million times a day. Rates change every minute. Reading them from the database every time is wasteful.",
  "A <b>cache</b> keeps recent answers in fast memory (Redis, or the server's own memory) so most reads never reach the database. The share of reads it answers is the <b>hit rate</b>.",
  "Hit rate is what matters: at 90%, the database sees a tenth of the reads; at 99%, a hundredth. A cache that drops from 99% to 90% multiplies the database's load by ten."], w:["cache","hitrate"]},
 {h:"Cache-aside and its cousins", b:[
  "The common pattern, <b>cache-aside</b>: the application checks the cache; on a miss it reads the database and stores the result in the cache for next time.",
  {code:"rates = cache.get(\"rates\");\nif (rates == null) {\n  rates = db.loadRates();\n  cache.set(\"rates\", rates, ttl = 60s);\n}"},
  "<b>Write-through:</b> every write updates the database and the cache together; reads are always warm. <b>Write-behind:</b> writes go to the cache and reach the database later; fast, risky (a crash loses them). Never for money.",
  "Every cached item gets a <b>TTL</b> (time to live), after which it expires and is reloaded. The TTL is how stale you allow it to be."], w:["cacheaside","writethrough","ttl"]},
 {h:"Invalidation", b:[
  "A customer changes their nickname for a beneficiary; the app still shows the old one for a minute. Data changed in the database, not in the cache.",
  "Options: wait for the TTL (simple, briefly stale); delete the cache entry when you write (the next read reloads it); or publish a change event that all caches listen to.",
  "Delete rather than update the cached value on write: two concurrent writes can otherwise leave the older value in the cache. Even delete has a race (a reader loads old data just before the write and stores it after), which a short TTL limits.",
  "What never goes through a cache: anything that decides money. The balance check reads the database (lesson 6 of the SQL deck). Show a cached balance on screen if you like; never authorise against it."], w:["invalidate"]},
 {h:"Eviction", b:[
  "The cache has a fixed amount of memory. When it is full, something must go. The rule is the <b>eviction policy</b>:",
  {ul:["<b>LRU</b> (least recently used): drop what hasn't been read for longest. The usual default.","<b>LFU</b> (least frequently used): drop what is read least often. Better when a few items are always popular.","<b>TTL-based</b>: drop what is closest to expiry."]},
  "An LRU cache in code is a hash map for lookup plus a doubly linked list for order (Java's <code>LinkedHashMap</code> with access order does both), all operations O(1). It is a classic coding question."], w:["eviction","lru"]},
 {h:"Stampedes", b:[
  "The rates entry expires at 09:00:00. In that second, 5,000 requests miss together and all hit the database at once. That is a <b>cache stampede</b> (thundering herd). After a cache restart it happens for every key.",
  {ul:["<b>One loader:</b> the first miss takes a short lock and reloads; the rest wait briefly or get the old value.","<b>Refresh early:</b> reload in the background shortly before expiry.","<b>Jitter:</b> add a random few seconds to each TTL so keys don't all expire together.","<b>Warm up</b> a new cache before it takes traffic."]},
  {ex:"How caching is asked: where to cache, cache-aside vs write-through, invalidation, eviction, stampedes, what not to cache. The trap is caching the balance used for authorising payments. Senior framing: 'cache-aside with a TTL that matches how stale the screen may be, delete on write, and protect the database from stampedes.'"}], w:["stampede","jitter"]}
],
redis: [
 {h:"More than a cache", b:[
  "<b>Redis</b> is an in-memory data store: everything is in RAM, so reads and writes take well under a millisecond. Each key holds a typed structure:",
  {ul:["<b>String:</b> a value or counter (<code>INCR</code> is atomic).","<b>Hash:</b> fields of one object.","<b>List:</b> a queue or recent items.","<b>Set</b> and <b>sorted set:</b> unique members; a sorted set orders them by a score (leaderboards, time windows).","<b>Stream:</b> an append-only log with consumer groups."]},
  "Commands on one key are atomic: Redis runs commands one at a time on a single thread, so there are no partial updates."], w:["redis","sortedset"]},
 {h:"Typical jobs", b:[
  {ul:["<b>Cache</b> for the database (lesson 3).","<b>Sessions</b> for stateless servers.","<b>Rate limiting:</b> a counter per user per minute with a TTL, or a sorted set of request times for a sliding window. 'At most 5 failed PIN attempts in 10 minutes.'","<b>Distributed lock:</b> <code>SET key owner NX PX 30000</code> takes a lock if free, with an expiry. Fine to avoid duplicate work; not safe alone for correctness, because a paused holder can outlive its lock. For money, rely on the database.","<b>Idempotency keys</b> for a fast first check, with the database as the source of truth."]}], w:["ratelimit","distlock"]},
 {h:"Persistence, eviction and when not to", b:[
  "Memory is lost on restart unless Redis saves it: <b>RDB</b> snapshots every so often (fast restart, loses the last minutes) or <b>AOF</b>, a log of every write (loses about a second). Replicas and Sentinel or Cluster give failover; Cluster also splits keys across nodes.",
  "When memory is full, Redis evicts by its <code>maxmemory-policy</code> (for example <code>allkeys-lru</code>) or, by default, refuses writes. Set it deliberately.",
  "Don't use it as the only copy of anything you can't lose, for data larger than memory, or for queries across many keys. It is a fast companion to a database, not a replacement.",
  {ex:"How Redis is asked: data structures and uses, persistence, eviction, rate limiting, locks, when not to use it. The trap is a Redis lock guarding a payment. Senior framing: 'Redis for speed and coordination; the database for anything that must be correct.'"}], w:["rdbaof"]}
],
cdn: [
 {h:"Content from the edge", b:[
  "The app's images, scripts and help videos are the same for everyone. A customer in Toronto fetching them from a server in Dubai waits for every round trip across the world.",
  "A <b>CDN</b> (content delivery network: CloudFront, Cloudflare, Akamai) keeps copies on servers in hundreds of cities. The customer fetches from the nearest one. The first request in a city goes to your server (the origin); later ones are served from the edge.",
  "Control it with cache headers: <code>Cache-Control: max-age=31536000, immutable</code> for files whose name includes a version hash; short or no caching for anything personal. Never let a CDN cache one customer's data for another."], w:["cdn","origin"]},
 {h:"Large files: object storage", b:[
  "Statements as PDFs, ID document uploads, video: don't push them through your application servers, which tie up threads and memory for every byte.",
  "Store them in <b>object storage</b> (S3, Azure Blob, Google Cloud Storage): cheap, very durable, unlimited. Give the client a pre-signed URL to upload or download directly, valid for minutes (the cloud deck's AWS lesson). Put the CDN in front for downloads.",
  "For video and big downloads, clients ask for byte ranges (<code>Range: bytes=0-1048575</code>) so they can resume and seek. Object storage and CDNs support <b>range requests</b> natively.",
  {ex:"How this is asked: serving static files, uploads and downloads at scale, what a CDN caches. The trap is file bytes through the app server. Senior framing: 'object storage with pre-signed URLs, a CDN in front, and the app only handles metadata.'"}], w:["objstore","range"]}
],
hash: [
 {h:"Why modulo breaks", b:[
  "Ten million customers' cached profiles are spread over 4 cache servers: <code>server = hash(customerId) % 4</code>. It works until you add a fifth. Now <code>% 5</code> sends almost every key to a different server: nearly every cached entry is in the wrong place at once, and the database takes the full load. Removing a dead server does the same.",
  "We need a way where adding or removing one server moves only that server's share of keys."], w:["modulo"]},
 {h:"The hash ring", b:[
  "Picture the hash values as a circle. Put each server on it at the position of hash(server name). Each key goes to the first server clockwise from hash(key).",
  "Add a server: it takes over only the keys between it and the previous server. Remove one: only its keys move, to the next server. With N servers, about 1/N of the keys move, not nearly all.",
  "That is <b>consistent hashing</b>. Cassandra, DynamoDB, many caches and load balancers use it."], w:["consistenthash"]},
 {h:"Virtual nodes", b:[
  "With only a few servers on the ring, the gaps between them are uneven: one server can get 40% of the keys. And when it dies, all of its keys land on one neighbour.",
  "Place each server at many points (say 100 to 200 each) by hashing 'server1#1', 'server1#2' and so on. The load evens out, and a dead server's keys spread over all the others. These are <b>virtual nodes</b>. A bigger server can be given more of them.",
  "A different approach with the same goal, rendezvous hashing: for each key, score every server with hash(key, server) and pick the highest.",
  {ex:"How hashing is asked: why modulo fails when servers change, how the ring works, why virtual nodes. Senior framing: 'consistent hashing with virtual nodes, so adding a node moves about 1/N of keys and load stays even.'"}], w:["vnode"]}
],
live: [
 {h:"Getting updates to the phone", b:[
  "A transfer settles; the app should show it at once. HTTP is request and response: the server can't speak first. Options:",
  {ul:["<b>Polling:</b> ask every few seconds. Simple; wasteful, and up to one interval late.","<b>Long polling:</b> ask, and the server holds the request open until there is news or a timeout, then the client asks again. Near-instant, works everywhere, one held request per client.","<b>Server-sent events:</b> one long HTTP response the server keeps writing events into. One-way, simple, reconnects automatically.","<b>WebSocket:</b> a connection upgraded from HTTP that stays open, with messages both ways. For chat, trading screens, anything two-way and frequent."]},
  "For a phone in the background, the platforms' push notifications are the only reliable channel."], w:["polling","longpoll","websocket"]},
 {h:"Many open connections", b:[
  "A million connected apps means a million open connections, spread over many servers. Two new problems:",
  {ul:["<b>Routing:</b> the settlement event arrives at service A; Nadia's connection is on gateway 17. Keep a registry of which user is on which gateway (in Redis), or publish every event to all gateways and let each deliver to its own clients (a pub/sub channel per user or per gateway).","<b>Presence:</b> is the client still there? Clients send a heartbeat every so often; no heartbeat for a while means gone. A dropped mobile connection often doesn't close cleanly."]},
  "Deploys disconnect everyone on a gateway; clients must reconnect with backoff and jitter, and fetch what they missed, not rely on the stream alone."], w:["presence","heartbeat"]},
 {h:"Search", b:[
  "Staff search 'transfers to Omar Hal...' across a billion rows, with typos. A <code>LIKE '%Hal%'</code> scans everything.",
  "A search engine (<b>Elasticsearch</b>, OpenSearch) builds an <b>inverted index</b>: for each word, the list of documents containing it, like a book's index. Finding 'Omar' is one lookup. It adds relevance ranking, fuzzy matching for typos, prefix search, filters and geo search.",
  "It isn't the source of truth. Write to the database, then update the index from a change event (the outbox or change data capture), accepting that search lags by a second or two. Rebuild the index from the database when its mapping changes.",
  {ex:"How real time and search are asked: polling vs long polling vs WebSockets, routing messages to the right connection, presence, adding search to a database. The trap is keeping the index updated by dual writes in the request. Senior framing: 'WebSockets with a connection registry and resync on reconnect; search fed asynchronously from change events.'"}], w:["invindex","elastic"]}
]
};

const GLOSS = [
["vertical","Vertical scaling","vertical scal(ing|e)|scal(e|ing) up","A bigger machine. Simple, with a ceiling and a single point of failure.","out"],
["horizontal","Horizontal scaling","horizontal scal(ing|e)|scal(e|ing) out","More machines behind a load balancer. Needs stateless servers.","out"],
["stateless","Stateless service","stateless","Keeps no per-user state in memory between requests, so any server can take any request.","out"],
["autoscale","Auto-scaling","auto-scal(ing|er)","Adding and removing servers automatically by a load metric, within a minimum and maximum.","out"],
["bottleneck","Shared bottleneck","bottlenecks?","The one shared part (often the database) that limits the whole system however many servers you add.","out"],
["hotspot","Hot spot","hot (spots?|rows?|keys?)","One row or key that a large share of requests touch, so it can't be spread.","out"],
["littles","Little's law","Little's law","Requests in flight = arrival rate × time per request. Slower requests fill pools.","out"],
["lb","Load balancer","load balanc(er|ers|ing)","Sends each request to one of several healthy servers.","net"],
["roundrobin","Round robin","round robin","Each server in turn.","net"],
["leastconn","Least connections","least connections","To the server with the fewest requests in progress.","net"],
["l4","Layer 4","layer 4|L4","Balancing by connection (IP and port) without reading the request. Fast, any protocol.","net"],
["l7","Layer 7","layer 7|L7","Balancing by reading HTTP (path, headers): routing, TLS, retries, limits.","net"],
["sticky","Sticky sessions","sticky sessions?","Sending a user back to the same server each time. Patches stateful servers; spreads load badly.","net"],
["revproxy","Reverse proxy","reverse prox(y|ies)|NGINX|Envoy","A server in front of your servers answering clients for them: TLS, caching, limits, routing.","net"],
["tcp","TCP","TCP","Reliable, ordered connections. Costs a round trip to set up, more with TLS.","net",true],
["udp","UDP","UDP|QUIC","Single packets, no guarantee of delivery or order, no set-up. For voice, video, DNS; HTTP/3 builds on it.","net",true],
["dns","DNS","DNS","Turns names into IP addresses; can route by geography and fail over; answers cached for their TTL.","net",true],
["cache","Cache","caches?|caching|cached","Fast storage of recent answers so most reads skip the slower source.","cache"],
["hitrate","Hit rate","hit rates?","The share of reads the cache answers. Dropping from 99% to 90% means ten times the database reads.","cache"],
["cacheaside","Cache-aside","cache-aside","Check the cache; on a miss read the database and fill the cache.","cache"],
["writethrough","Write-through","write-through|write-behind","Write-through: write database and cache together. Write-behind: write cache now, database later (risky).","cache"],
["ttl","TTL","TTLs?|time to live","How long a cached item lives before it expires and is reloaded.","cache",true],
["invalidate","Invalidation","invalidat(e|ion|ed)","Removing or refreshing cached data after the source changes.","cache"],
["eviction","Eviction","evict(ion|ed|s)?","Removing items when the cache is full, by a policy such as LRU.","cache"],
["lru","LRU","LRU|LFU","Least recently used: drop what hasn't been read longest. LFU: drop what is read least often.","cache",true],
["stampede","Cache stampede","stampedes?|thundering herd","Many requests missing together and all hitting the database at once.","cache"],
["jitter","Jitter","jitter","A small random amount added to times (TTLs, retries) so things don't all happen together.","cache"],
["redis","Redis","Redis","An in-memory store of typed data structures, sub-millisecond, single-threaded commands.","redis",true],
["sortedset","Sorted set","sorted sets?","A Redis set ordered by a score: leaderboards, time windows.","redis"],
["ratelimit","Rate limiting","rate limit(ing|s|er)?","Capping requests per caller per time window.","redis"],
["distlock","Distributed lock","distributed locks?","A lock shared across servers, e.g. Redis SET NX with expiry. Not safe alone for correctness.","redis"],
["rdbaof","RDB and AOF","RDB|AOF","Redis persistence: periodic snapshots (RDB) or a log of every write (AOF).","redis",true],
["cdn","CDN","CDNs?","Servers in many cities keeping copies of content near users.","cdn",true],
["origin","Origin","origin( server)?","Your own server that the CDN fetches from on a miss.","cdn"],
["objstore","Object storage","object storage|S3","Cheap, durable storage of files by key, read and written over HTTP.","cdn"],
["range","Range request","range requests?","Asking for part of a file by bytes, for resuming and seeking.","cdn"],
["modulo","Modulo sharding","modulo","hash(key) % N. Changing N moves almost every key.","hash"],
["consistenthash","Consistent hashing","consistent hashing|hash ring","Servers and keys on a circle; a key goes to the next server clockwise. Changes move about 1/N of keys.","hash"],
["vnode","Virtual nodes","virtual nodes?|rendezvous hashing","Many ring positions per server, for even load and spreading a failed server's keys.","hash"],
["polling","Polling","polling","The client asking at intervals whether there is news.","live"],
["longpoll","Long polling","long polling","The server holds the request until there is news or a timeout; the client asks again.","live"],
["websocket","WebSocket","WebSockets?","A connection upgraded from HTTP that stays open with messages both ways.","live"],
["presence","Presence","presence","Knowing whether a client is connected now.","live"],
["heartbeat","Heartbeat","heartbeats?","A small message sent regularly to show a connection is alive.","live"],
["invindex","Inverted index","inverted index(es)?","For each word, the list of documents containing it. The core of a search engine.","live"],
["elastic","Elasticsearch","Elasticsearch|OpenSearch","Search engines built on inverted indexes, with ranking, fuzzy and geo search.","live",true]
];

const CARDS = [
{id:"ou01",m:"out",q:"Vertical vs horizontal scaling: one strength and one limit each.",a:["Vertical: no code change; a ceiling and a single machine. Horizontal: near-unlimited and redundant; needs stateless servers and a load balancer."]},
{id:"ou02",m:"out",q:"What must be true of a service to scale it horizontally?",a:["Stateless: no per-user state in memory between requests. Sessions, files and data live in shared stores."]},
{id:"ou03",m:"out",q:"You added ten times the servers and nothing got faster. Why, likely?",a:["A shared bottleneck, usually the database (or a pool, a lock, a rate-limited dependency, a hot row). More servers can make it worse."]},
{id:"ou04",m:"out",q:"Latency doubled; CPU and memory are normal. Where is the time?",a:["Waiting: a pool (connections, threads), a lock, a slower dependency, network set-up, or GC pauses. Traces and pool metrics show which."]},
{id:"ou05",m:"out",q:"What does Little's law say, and why does it matter for pools?",a:["In flight = rate × time each. If each request takes twice as long, twice as many occupy the pools, which then fill."]},
{id:"ou06",m:"out",q:"One merchant's account is updated by 30% of all payments. What's the problem and a fix?",a:["A hot row: every update locks the same row. Split it into several sub-balances updated in turn and summed, or queue and batch its updates."]},
{id:"ne01",m:"net",q:"Round robin vs least connections: when each?",a:["Round robin when requests cost about the same; least connections when some are slow or long-lived."]},
{id:"ne02",m:"net",q:"L4 vs L7 load balancing.",a:["L4: by IP and port, doesn't read the request; fast, any protocol. L7: reads HTTP; routes by path or header, terminates TLS, retries, limits."]},
{id:"ne03",m:"net",q:"Why avoid sticky sessions?",a:["Load spreads unevenly and users on a dead server lose their state. Make servers stateless instead."]},
{id:"ne04",m:"net",q:"TCP vs UDP, and one use of UDP.",a:["TCP: reliable, ordered, set-up cost. UDP: no guarantees or set-up. Voice, video, games, DNS; HTTP/3 over QUIC."]},
{id:"ne05",m:"net",q:"Why does a DNS failover not take effect at once?",a:["Resolvers cache answers for their TTL; clients keep the old address until it expires."]},
{id:"ne06",m:"net",q:"Name three jobs of a reverse proxy.",a:["TLS termination, load balancing, caching static responses, compression, rate limiting, hiding internal layout."]},
{id:"ca01",m:"cache",q:"Hit rate drops from 99% to 90%. What happens to database reads?",a:["They go from 1% to 10% of traffic: ten times the load."]},
{id:"ca02",m:"cache",q:"Describe cache-aside in three steps.",a:["Read the cache; on a miss read the database; store the result in the cache with a TTL."]},
{id:"ca03",m:"cache",q:"Write-through vs write-behind, and which is never for money?",a:["Write-through updates database and cache together. Write-behind writes the database later; a crash loses writes, so never for money."]},
{id:"ca04",m:"cache",q:"On a write, delete the cache entry or update it? Why?",a:["Delete: concurrent writes updating the cache can leave the older value there. A short TTL limits the remaining race."]},
{id:"ca05",m:"cache",q:"What should never be read from a cache in a bank?",a:["Anything that authorises money, like the balance for a debit. Read the database (with the conditional update)."]},
{id:"ca06",m:"cache",q:"How is an LRU cache built with O(1) operations?",a:["A hash map for lookup plus a doubly linked list for recency; in Java, LinkedHashMap with accessOrder and removeEldestEntry."]},
{id:"ca07",m:"cache",q:"Four defences against a cache stampede.",a:["One loader per key (a short lock); refresh before expiry; jitter on TTLs; warm the cache before traffic."]},
{id:"ca08",m:"cache",q:"LRU vs LFU?",a:["LRU drops the least recently read; LFU drops the least often read, better when a few items stay popular."]},
{id:"rd01",m:"redis",q:"Five Redis data structures with one use each.",a:["String (counter), hash (object fields), list (queue), sorted set (leaderboard or time window), stream (event log with consumer groups)."]},
{id:"rd02",m:"redis",q:"How would you limit failed PIN attempts to 5 per 10 minutes?",a:["INCR a key per user with a 10-minute expiry and refuse above 5; or a sorted set of attempt times for a sliding window."]},
{id:"rd03",m:"redis",q:"Why isn't a Redis lock enough to protect a payment?",a:["A paused or slow holder can outlive the lock's expiry while another takes it. Use the database's guarantees for correctness."]},
{id:"rd04",m:"redis",q:"RDB vs AOF?",a:["RDB: periodic snapshots, fast restart, loses recent minutes. AOF: logs every write, loses about a second."]},
{id:"rd05",m:"redis",q:"What happens when Redis memory fills?",a:["It evicts by maxmemory-policy (e.g. allkeys-lru) or, by default, rejects writes. Set the policy deliberately."]},
{id:"rd06",m:"redis",q:"Why are single Redis commands atomic?",a:["Commands run one at a time on a single thread, so no other command interleaves."]},
{id:"cd01",m:"cdn",q:"What does a CDN do, and what must it never cache?",a:["Serves copies of content from servers near users. Never one customer's personal data for another."]},
{id:"cd02",m:"cdn",q:"How should a 20 MB upload reach storage?",a:["Directly from the client to object storage with a short-lived pre-signed URL; the app handles only metadata."]},
{id:"cd03",m:"cdn",q:"Why can versioned static files be cached for a year?",a:["The file name changes with every new version, so an old cached copy is never wrong (immutable)."]},
{id:"cd04",m:"cdn",q:"What are range requests for?",a:["Fetching part of a file, so downloads resume and video seeks."]},
{id:"hs01",m:"hash",q:"Why does hash(key) % N break when N changes?",a:["Almost every key maps to a different server, so nearly the whole cache misses at once."]},
{id:"hs02",m:"hash",q:"How does consistent hashing place a key, and what moves when a server is added?",a:["The next server clockwise on the ring. Only keys between the new server and its predecessor, about 1/N."]},
{id:"hs03",m:"hash",q:"Why virtual nodes?",a:["Even load across servers, and a failed server's keys spread across all others instead of one neighbour. Also weight bigger servers."]},
{id:"hs04",m:"hash",q:"Name two systems that use consistent hashing.",a:["Cassandra, DynamoDB, many distributed caches and some load balancers."]},
{id:"lv01",m:"live",q:"Polling, long polling, SSE, WebSocket: one line each.",a:["Ask at intervals; server holds the request until news; one-way stream of events; two-way open connection."]},
{id:"lv02",m:"live",q:"Which for a live trading screen, and which for a 'transfer settled' banner?",a:["WebSocket for two-way frequent updates; SSE or long polling (or push notifications in the background) for occasional one-way events."]},
{id:"lv03",m:"live",q:"An event must reach a user connected to one of 40 gateways. How?",a:["A registry of user to gateway (e.g. Redis) and direct delivery, or publish to all gateways and each delivers to its own clients."]},
{id:"lv04",m:"live",q:"How do you know a mobile client is still connected?",a:["Heartbeats at intervals; mark it gone after missing several. Mobile connections often drop without closing."]},
{id:"lv05",m:"live",q:"After a deploy, a million clients reconnect at once. What do you need?",a:["Reconnect with backoff and jitter, and resync what they missed from a durable source, not the stream."]},
{id:"lv06",m:"live",q:"What is an inverted index?",a:["For each word, the list of documents containing it, so a word lookup is direct instead of a scan."]},
{id:"lv07",m:"live",q:"How do you keep a search index in step with the database?",a:["Write the database, then update the index from change events (outbox or CDC), accepting a short lag. Rebuild from the database when needed."]}
];
