/* Cloud, containers and production from the ground up, to senior interview depth. Running example: taking one
   payments service from a laptop to production and keeping it healthy. Written 2026-11-14 (backlog B-11, master
   upskill hub gap). General knowledge only: nothing here is a claim about anyone's work. Studying Docker, Kubernetes
   or AWS does not make them claimable; only the builds in upskill-priority.md recorded in the fact ledger do. */
const DECK = {
  key: "cloud",
  title: "Cloud and Production",
  eyebrow: "Docker, Kubernetes, AWS, CI/CD, releases, observability · interview depth",
  h1: "Cloud and Production",
  search: "readiness probe, canary, heap dump…",
  intro: [
    "<b>Read the seven lessons in order.</b> One example runs through all of them: a Spring Boot payments service going from a laptop to production. About 10 minutes each.",
    "<b>After each lesson, practise its cards.</b> Say the answer aloud before you flip.",
    "<b>Short of time?</b> Lesson 2 (Kubernetes) and lesson 6 (observability) come up most. Lesson 7 is the 'it's slow in production, what do you do' question every senior round asks."
  ],
  more: [
    {h: "How this is asked", items: [
      "<b>Concepts:</b> image vs container, Deployment vs StatefulSet, liveness vs readiness, IAM roles, what a pipeline does.",
      "<b>Scenario:</b> 'the service is slow since the deploy', 'pods keep restarting', 'CPU is at 100%', 'how would you roll this out safely'. Say what you'd look at first, in order.",
      "<b>Design:</b> where the service runs, how it scales, how it is released, how you'd know it's broken before customers tell you."
    ]},
    {h: "Answering honestly", items: [
      "Say what your production setup was, as your record shows it, then what you've studied. 'We deployed with our own pipeline onto servers; I've studied Kubernetes and run it locally' is a strong and honest answer.",
      "A local cluster or a free-tier AWS account is practice, not production. Say which it was."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'quiz me on Kubernetes'</b> or <b>'it's slow in production, interview me'</b> for a scenario round with follow-ups."}
};

const MODS = [
  {id:"docker", name:"Containers", short:"Containers", min:9, sum:"Why containers, images and layers, a Dockerfile for a Spring service, the JVM inside a container."},
  {id:"k8s", name:"Kubernetes", short:"Kubernetes", min:13, sum:"Pods, Deployments, Services, Ingress, config and secrets, probes, requests and limits, StatefulSets, autoscaling."},
  {id:"aws", name:"AWS in one lesson", short:"AWS", min:11, sum:"Regions and zones, IAM, EC2, S3 and pre-signed URLs, Lambda, managed databases and queues, what costs money."},
  {id:"cicd", name:"Build and pipeline", short:"Pipeline", min:9, sum:"Maven and Gradle, what a pipeline does, test and security gates, one artifact, Git branching and rebasing."},
  {id:"release", name:"Releasing safely", short:"Releases", min:10, sum:"Rolling, blue/green and canary releases, feature flags, rollback, and why the database decides what's safe."},
  {id:"observe", name:"Observability", short:"Observability", min:11, sum:"Logs, metrics, traces, correlation ids, what to measure, SLOs and alerts, on-call."},
  {id:"debug", name:"Debugging production", short:"Debugging", min:12, sum:"High CPU, memory leaks and OutOfMemoryError, thread dumps, GC pauses, the Linux commands, a crash."}
];

const LESSONS = {
docker: [
 {h:"It works on my laptop", b:[
  "The payments service runs on your laptop with Java 21, a certain set of libraries and some environment settings. The test server has Java 17 and a different time zone, and it fails. Every server is a little different.",
  "A <b>container</b> packages the application with everything it needs (the Java runtime, the libraries, the files) and runs it isolated from the rest of the machine. The same package runs the same way everywhere.",
  "Unlike a virtual machine, a container doesn't carry a whole operating system. Containers share the host's kernel, so they start in a second and dozens fit on one server.",
  {ex:"The tool most people mean is <b>Docker</b>. Kubernetes (lesson 2) runs containers across many servers."}], w:["container","docker"]},
 {h:"Images and layers", b:[
  "The package is an <b>image</b>: a read-only template. A container is a running copy of an image, like an object made from a class. One image, many containers.",
  "An image is described by a <b>Dockerfile</b>:",
  {code:"FROM eclipse-temurin:21-jre\nWORKDIR /app\nCOPY target/payments.jar app.jar\nUSER 1000\nEXPOSE 8080\nENTRYPOINT [\"java\", \"-jar\", \"app.jar\"]"},
  "Each line makes a <b>layer</b>, and layers are cached. Put what changes least first: the base image, then dependencies, then your code. Change one class and only the last layer is rebuilt and shipped.",
  "Images are stored in a <b>registry</b> (Docker Hub, Amazon ECR), tagged with a version. Production pulls a fixed tag or digest, never 'latest'."], w:["image","dockerfile","layer","registry"]},
 {h:"A good image for a Java service", b:[
  "<b>Multi-stage build:</b> one stage has Maven and the JDK to compile; the final stage copies only the jar onto a small JRE image. The build tools never reach production.",
  "<b>Not root:</b> the <code>USER</code> line. If the app is broken into, the attacker isn't root in the container.",
  "<b>No secrets in the image:</b> anyone who can pull it can read every layer. Pass them at run time (lesson 2).",
  "<b>Small base:</b> fewer packages means fewer vulnerabilities for the scanner to flag and a faster pull.",
  {ex:"Spring Boot can build a layered image itself (<code>mvn spring-boot:build-image</code>), splitting dependencies from your classes."}], w:["multistage"]},
 {h:"The JVM inside a container", b:[
  "A container is given a memory limit, say 1 GB. Older JVMs looked at the whole server's memory and sized the heap for 64 GB; the container then used more than its limit and was killed with no Java error, just exit code 137, <b>OOMKilled</b>.",
  "Modern JVMs (Java 10 onwards, and 8u191) read the container's limit. Set the heap as a share of it: <code>-XX:MaxRAMPercentage=75</code>. Leave the rest for what isn't heap: thread stacks, metaspace, direct buffers, the JIT.",
  {ex:"How containers are asked: image vs container, layers, why not root, what happens at the memory limit. The trap is setting -Xmx to the container's whole limit. Senior framing: 'heap at about 75% of the limit, and I'd watch the process's total memory, not just the heap.'"}], w:["oomkilled"]}
],
k8s: [
 {h:"Many containers, many servers", b:[
  "Production runs 6 copies of the payments service across 3 servers. A server dies at 3 a.m. Someone has to notice, start replacements elsewhere, and send traffic only to the healthy ones.",
  "<b>Kubernetes</b> does that. You declare what you want (6 copies of this image, with this much memory) and it keeps making the real state match. The servers it runs on are <b>nodes</b>; together they are a <b>cluster</b>.",
  "The smallest thing it runs is a <b>pod</b>: one container, sometimes with a small helper beside it, sharing an IP address. Pods are disposable: when one dies, a new one with a new IP replaces it."], w:["k8s","node","pod"]},
 {h:"Deployments: keep N copies running", b:[
  "You don't create pods by hand. A <b>Deployment</b> says 'keep 6 pods of image payments:1.4 running'. It replaces any that die, and when you change the image to 1.5 it replaces them a few at a time: a rolling update (lesson 5).",
  {code:"apiVersion: apps/v1\nkind: Deployment\nmetadata: { name: payments }\nspec:\n  replicas: 6\n  template:\n    spec:\n      containers:\n      - name: app\n        image: registry/payments:1.5"},
  "A <b>namespace</b> groups resources (payments-prod, payments-test) so teams and environments don't collide, and access rules (<b>RBAC</b>) can be set per namespace."], w:["deployment","namespace","rbac"]},
 {h:"Services and Ingress: finding the pods", b:[
  "Pods come and go with new IPs, so callers can't use pod addresses. A <b>Service</b> gives the set of pods one stable name and address (<code>payments.payments-prod</code>) and spreads requests across the healthy ones.",
  {ul:["<b>ClusterIP</b> (the default): reachable only inside the cluster.","<b>NodePort</b>: opens a port on every node.","<b>LoadBalancer</b>: asks the cloud for an external load balancer."]},
  "To reach several services from outside through one entry, with paths and TLS (<code>/payments</code> to one, <code>/accounts</code> to another), use an <b>Ingress</b>, run by an ingress controller such as NGINX."], w:["service","clusterip","ingress"]},
 {h:"Configuration and secrets", b:[
  "The same image runs in test and production with different settings: database URL, log level, feature flags. Keep them out of the image.",
  "A <b>ConfigMap</b> holds settings; a <b>Secret</b> holds passwords and keys. Both are given to the pod as environment variables or files. Spring Boot reads either.",
  "A Kubernetes Secret is only base64-encoded, not encrypted, unless the cluster encrypts it at rest. Many teams keep the real secrets in a vault (AWS Secrets Manager, HashiCorp Vault) and sync them in.",
  {ex:"Bridge from Spring: this is the same idea as profiles and externalised configuration, moved from properties files to the platform."}], w:["configmap","secret"]},
 {h:"Probes: alive, and ready", b:[
  "Kubernetes asks each pod two questions:",
  {ul:["<b>Liveness:</b> is the process stuck? If the check fails several times, the container is restarted.","<b>Readiness:</b> can it take traffic now? If not, the Service stops sending it requests, but nothing is restarted."]},
  "A third, the startup probe, gives a slow-starting JVM time before liveness begins.",
  "The classic mistake: putting the database in the liveness check. The database has a 30-second hiccup, every pod fails liveness, every pod restarts at once, and a short blip becomes an outage. Dependencies belong in readiness, if anywhere. Spring Boot Actuator exposes <code>/actuator/health/liveness</code> and <code>/readiness</code> separately for exactly this."], w:["liveness","readiness"]},
 {h:"Requests, limits and noisy neighbours", b:[
  "Each container declares a <b>request</b> (what it is guaranteed, used to choose a node) and a <b>limit</b> (the most it may use).",
  {ul:["Over the memory limit: the container is killed (OOMKilled, exit 137).","Over the CPU limit: it is slowed down (throttled), not killed. A JVM throttled during start-up or GC looks mysteriously slow."]},
  "No requests at all and the scheduler packs too many pods on one node; one busy pod starves the others.",
  {ex:"A pod in <b>CrashLoopBackOff</b> is starting, dying and being restarted with longer waits. Read its previous logs (<code>kubectl logs --previous</code>) and <code>kubectl describe pod</code> for the reason: OOMKilled, a failing liveness probe, or a startup error."}], w:["reqlimit","crashloop"]},
 {h:"Other workloads, and scaling", b:[
  "A Deployment's pods are interchangeable. A database or Kafka broker isn't: each copy has its own data and identity. A <b>StatefulSet</b> gives each pod a stable name (kafka-0, kafka-1) and its own disk that follows it when it is rescheduled.",
  "A <b>DaemonSet</b> runs one pod on every node: log shippers, monitoring agents.",
  "The <b>Horizontal Pod Autoscaler</b> adds or removes pods to keep a metric (CPU, or requests per second) near a target. It only helps if the bottleneck is the pods, not a database they all share.",
  {ex:"How Kubernetes is asked: pod vs Deployment, Service types, liveness vs readiness, StatefulSet vs Deployment, requests and limits, CrashLoopBackOff. The trap is the database in the liveness probe. Senior framing: 'liveness answers \"is this process stuck\", nothing more.'"}], w:["statefulset","daemonset","hpa"]}
],
aws: [
 {h:"Where things run", b:[
  "AWS rents computers and services in <b>regions</b> (me-central-1 in the UAE, ca-central-1 in Canada), each a separate geographic area. A region has several <b>Availability Zones</b>: separate data centres with their own power, close enough for fast links.",
  "Run in at least two zones so one burning data centre doesn't stop you. Choose the region for latency to customers and for data residency: banking regulators often require data to stay in the country.",
  {ex:"The same idea in Azure and Google Cloud: regions and zones. Concepts carry over; service names don't."}], w:["region","az"]},
 {h:"IAM: who may do what", b:[
  "Every call to AWS is checked by <b>IAM</b> (Identity and Access Management). A <b>policy</b> is a JSON document saying which actions on which resources are allowed: 'may read objects in bucket statements-prod'.",
  "People get users or, better, single sign-on. Software gets a <b>role</b>: a set of permissions it takes on, receiving short-lived credentials automatically. The payments pod gets a role that may read one bucket and send to one queue. No access keys in code or config.",
  "Grant the least that works: <b>least privilege</b>. A leaked key with <code>s3:*</code> on everything is a breach; one that can read one bucket is an incident."], w:["iam","role","leastpriv"]},
 {h:"Compute: EC2, containers, Lambda", b:[
  "<b>EC2</b>: virtual machines you choose, patch and pay for by the hour or second, running or not.",
  "<b>ECS</b> or <b>EKS</b>: AWS runs your containers; EKS is managed Kubernetes.",
  "<b>Lambda</b>: you upload a function; AWS runs it per event (an HTTP call, a file landing, a queue message) and bills per request and millisecond. Nothing to manage, and it costs nothing when idle.",
  "Lambda's limits: a run lasts at most 15 minutes; the first call after idle starts a new environment, slow for a JVM (a <b>cold start</b>, reduced by SnapStart or a lighter runtime); and at steady high volume it costs more than a container that is always on.",
  {ex:"Rough rule: spiky or rare work suits Lambda; steady traffic suits containers."}], w:["ec2","lambda","coldstart"]},
 {h:"Storage: S3 and pre-signed URLs", b:[
  "<b>S3</b> stores files (objects) in buckets: unlimited size, very durable, paid by the gigabyte stored and the request. Statements, uploaded documents, backups, logs.",
  "A customer uploads a 20 MB ID scan. Sending it through the service ties up its threads and memory. Instead, the service creates a <b>pre-signed URL</b>: a link that allows one action (PUT this key) for a few minutes, signed with the service's own permissions. The phone uploads straight to S3; S3 can then notify the service.",
  "Buckets are private by default; keep them private, block public access, and encrypt.",
  {ex:"For downloads the same way: a pre-signed GET, often through a CDN (CloudFront) for speed."}], w:["s3","presigned"]},
 {h:"Managed databases, queues, and the bill", b:[
  "<b>RDS</b> runs Postgres, MySQL or Oracle for you: backups, patching, a standby in another zone that takes over if the primary fails. <b>Aurora</b> is AWS's own compatible engine. <b>DynamoDB</b> is a key-value store that scales without servers.",
  "<b>SQS</b> is a queue; <b>SNS</b> sends one message to many subscribers. A common pattern: SNS fans an event out to several SQS queues, one per consumer.",
  "What costs money, and surprises people: instances left running; data leaving AWS (egress); NAT gateways; logs kept forever; many small Lambda calls at high volume.",
  {ex:"How AWS is asked: regions vs zones, IAM roles, EC2 vs Lambda, how a file upload should work, SQS vs SNS. The trap is access keys in code. Senior framing: 'a role per service, least privilege, and I'd put a budget alert on the account.'"}], w:["rds","sqs","egress"]}
],
cicd: [
 {h:"Building the service", b:[
  "Your code needs libraries (Spring, Jackson, the database driver) and steps (compile, test, package). A build tool declares both, downloads the libraries, and runs the steps the same way on every machine.",
  "<b>Maven</b>: an XML <code>pom.xml</code>, a fixed lifecycle (validate, compile, test, package, verify, install, deploy). <code>mvn verify</code> runs everything up to and including the integration tests. <b>Gradle</b>: a script in Groovy or Kotlin, more flexible and usually faster thanks to its build cache.",
  "Pin versions. A dependency that changes between two builds of the same commit makes a bug impossible to reproduce."], w:["maven","gradle"]},
 {h:"The pipeline", b:[
  "Every push runs the same checks automatically. That is <b>continuous integration</b>. Getting each good build to an environment the same way every time is <b>continuous delivery</b>; doing it to production with no human step is continuous deployment.",
  "A typical <b>pipeline</b> for the payments service:",
  {ul:["Build and unit tests.","Static analysis and a dependency vulnerability scan (Snyk, OWASP Dependency-Check).","Build the image once, tag it with the commit, push it.","Integration tests against real dependencies (Testcontainers).","Deploy that same image to test, then staging, then production, each with its checks."]},
  "Tools: Jenkins, GitHub Actions, GitLab CI. The ideas are the same."], w:["ci","cd","pipeline"]},
 {h:"Build once, promote the same thing", b:[
  "Build the image once and promote that exact image, by its digest, through every environment. Rebuilding for production means production runs something no one tested.",
  "What differs between environments is configuration only (lesson 2), never the artifact.",
  "Gates: a stage that fails stops the pipeline. Make it fast enough that people don't learn to skip it: run the quick tests first, in parallel where possible.",
  {ex:"A broken main branch blocks everyone. Fix or revert first, then investigate."}], w:["artifact"]},
 {h:"Git in a team", b:[
  "Most teams work on short-lived branches that merge into main through a pull request with review and a green pipeline. That is <b>trunk-based development</b> when branches last a day or two. Long-lived feature branches drift and merge painfully.",
  "<b>Merge</b> joins two histories with a merge commit. <b>Rebase</b> replays your commits on top of the latest main, giving a straight history; never rebase commits others have already pulled.",
  {ul:["<code>git cherry-pick &lt;sha&gt;</code>: copy one commit to another branch (a hotfix into a release branch).","<code>git revert &lt;sha&gt;</code>: a new commit that undoes one, safe on shared branches.","<code>git reflog</code>: finds commits you thought you lost after a bad reset."]},
  {ex:"How pipelines are asked: walk me through your CI/CD, Maven vs Gradle, what runs where, merge vs rebase. The trap is rebuilding per environment. Senior framing: 'one artifact, promoted, with config injected; and the pipeline is fast enough that nobody bypasses it.'"}], w:["trunk","rebase"]}
],
release: [
 {h:"Replacing a running version", b:[
  "Version 1.5 of the payments service is ready. Version 1.4 is serving traffic. How do you swap them without customers noticing?",
  "<b>Rolling update:</b> replace pods a few at a time; each new pod gets traffic once it is ready. No extra servers, and the Kubernetes default. During the roll, 1.4 and 1.5 serve at the same time, so they must work together: the same API, the same database schema.",
  "<b>Blue/green:</b> run a full copy of 1.5 (green) beside 1.4 (blue), test it, then switch all traffic at once. Rollback is switching back. It costs double the capacity for a while."], w:["rolling","bluegreen"]},
 {h:"Canary: try it on a few", b:[
  "Send 1% of traffic to 1.5. Compare its error rate and latency with 1.4's. If they match, go to 10%, 50%, 100%. If they don't, send everything back to 1.4. A small share of customers saw the problem, not all of them.",
  "That is a <b>canary release</b>, named after the bird miners carried to detect gas. It needs good metrics split by version (lesson 6), and can be automated: tools such as Argo Rollouts move the share and roll back on their own.",
  {ex:"For payments, pick the canary's traffic with care: an internal or low-value segment first."}], w:["canary"]},
 {h:"Feature flags", b:[
  "Deploying code and turning a feature on can be separate steps. Ship 1.5 with the new fraud rule inside an <code>if (flags.isOn(\"new-fraud-rule\", customer))</code>. Turn it on for staff, then 5% of customers, then everyone, without a deploy. Turn it off in seconds if it misbehaves.",
  "That is a <b>feature flag</b>. The costs: every flag is a branch in the code and a combination to test, so remove each one once it is fully on.",
  {ex:"A flag that switches off a whole feature in an emergency is a kill switch. Payments teams keep one for each risky integration."}], w:["flag"]},
 {h:"Rollback, and the database", b:[
  "Rolling back code is easy: deploy 1.4 again. Rolling back the database often isn't. If 1.5 dropped a column, 1.4 can no longer run.",
  "So schema changes must work with the old and the new code at once: the expand and contract steps from the SQL deck. Add before use; remove only after nothing uses it, in a later release. Then any release can be rolled back on its own.",
  "Before production: the change ran in staging with production-like data, the migration's time on a large table is known, and someone has said what 'roll back' means for this release.",
  {ex:"How releases are asked: rolling vs blue/green vs canary, feature flags, how you'd roll back, zero-downtime database changes. The trap is a release whose migration can't be undone. Senior framing: 'I make every release reversible on its own, and keep risky behaviour behind a flag.'"}], w:["rollback"]}
],
observe: [
 {h:"Three kinds of signal", b:[
  "A customer says a payment took a minute. Where did the minute go? Without signals from the running service, you guess.",
  {ul:["<b>Logs:</b> events with detail. 'Payment 77 rejected: insufficient funds'. Good for one request's story.","<b>Metrics:</b> numbers over time. Requests per second, error rate, latency percentiles, pool usage. Cheap to keep, good for 'is something wrong' and alerts.","<b>Traces:</b> one request's path across services, with the time spent in each step."]},
  "Being able to answer new questions about the system from these signals, without shipping new code, is <b>observability</b>. Monitoring is watching the questions you already knew to ask."], w:["observability","logs","metrics","traces"]},
 {h:"Logs you can search", b:[
  "Write logs as structured fields (JSON), not free sentences: <code>{\"event\":\"payment_rejected\",\"paymentId\":77,\"reason\":\"funds\"}</code>. Then you can search 'all rejections for reason funds in the last hour'.",
  "Give each request an id at the edge and include it in every log line in every service it passes through. That is a <b>correlation id</b> (in Java, put it in the MDC so every log line carries it). With it, one search shows one payment's whole story.",
  "Never log card numbers, passwords or full personal data. Logs are copied to many systems and kept a long time.",
  "Logs are shipped to a central store: the ELK stack (Elasticsearch, Logstash, Kibana), Splunk, or a cloud service."], w:["structured","correlation"]},
 {h:"What to measure", b:[
  "For every service, measure three things about its requests, known as <b>RED</b>: <b>R</b>ate (requests per second), <b>E</b>rrors (how many fail), <b>D</b>uration (how long they take).",
  "Report duration as percentiles, never the average. If p50 is 80 ms and p99 is 4 seconds, half the customers are fine and one in a hundred waits 4 seconds; the average hides that. A <b>percentile</b> pN is the value N% of requests are faster than.",
  "For resources (CPU, memory, connection pool, thread pool, disk), measure <b>USE</b>: utilisation, saturation (work waiting), errors.",
  "In Spring Boot, Micrometer collects these and Actuator exposes them; Prometheus scrapes them and Grafana draws them."], w:["red","percentile","use"]},
 {h:"Following a request: tracing", b:[
  "A payment passes through the gateway, payments, fraud, the ledger and the rail. The trace shows each as a bar on a timeline. Each bar is a <b>span</b>; the trace id is passed on in a header from service to service.",
  "It answers 'the minute was 58 seconds waiting for the rail' in one glance.",
  "<b>OpenTelemetry</b> is the open standard for producing traces, metrics and logs; Spring Boot 3 uses Micrometer Tracing to emit them. Backends: Jaeger, Zipkin, Grafana Tempo, Datadog.",
  {ex:"Tracing every request is expensive at high volume. Most teams sample: keep every error and a small share of the rest."}], w:["span","otel"]},
 {h:"Alerts that mean something", b:[
  "Decide what 'working' means from the customer's side: '99.9% of payments succeed and 99% finish under 2 seconds, measured over 30 days'. That target is a <b>service level objective</b>. The measurement behind it is the SLI. The 0.1% you are allowed to fail is the <b>error budget</b>.",
  "Alert on symptoms customers feel (the error rate or latency is burning the budget fast), not on every cause (CPU at 80%). An alert that wakes someone must need action now; everything else is a ticket or a dashboard.",
  "When an incident happens: restore service first (roll back, fail over, turn off the flag), then find the cause. Afterwards, a blameless review: what happened, why the system allowed it, what changes.",
  {ex:"How observability is asked: logs vs metrics vs traces, how you'd find why one request was slow, what you alert on, how you run an incident. The trap is alerting on averages or on CPU. Senior framing: 'alerts on the SLO from the customer's side; traces and logs, joined by a correlation id, to find where.'"}], w:["slo","errbudget"]}
],
debug: [
 {h:"Start from what changed", b:[
  "'The payments service is slow.' Before any tool, ask: since when? What changed then (a deploy, a config, traffic, a dependency)? Is it all requests or some? All pods or one?",
  "Then look in order: the dashboards (RED: which endpoint, which pods), the traces (where the time goes), then the process itself.",
  "If CPU and memory look fine but requests are slow, the service is usually waiting: on a pool (database connections, HTTP connections, threads), a lock, or a slow dependency. Check pool usage and the waiting count first."], w:[]},
 {h:"CPU at 100%", b:[
  "Find which threads use the CPU, then what they are doing.",
  {code:"top -H -p <pid>          # busy threads, with their ids\nprintf '%x\\n' <tid>      # thread id in hex\njstack <pid> > dump.txt   # every thread's stack; find nid=0x<hex>"},
  "Common causes: a loop over far more data than expected; a regular expression that backtracks on certain input; a HashMap used by many threads at once (in old Java it could loop forever); and the garbage collector running constantly because the heap is nearly full.",
  "That last one looks like CPU but is memory. Check the GC log or <code>jstat -gcutil &lt;pid&gt; 1000</code> before blaming your code."], w:["jstack"]},
 {h:"Memory: leaks and OutOfMemoryError", b:[
  "The heap grows after every GC, slowly, until <b>OutOfMemoryError</b>. Something keeps objects reachable that should have been dropped. That is a <b>memory leak</b> in Java: not lost memory, but forgotten references.",
  "Usual suspects: a static map used as a cache with no size limit or expiry; listeners registered and never removed; ThreadLocal values in pooled threads never cleared; a huge query result loaded into one list.",
  "Capture the evidence: start the JVM with <code>-XX:+HeapDumpOnOutOfMemoryError</code>, or take a <b>heap dump</b> now with <code>jcmd &lt;pid&gt; GC.heap_dump file.hprof</code>. Open it in Eclipse MAT or VisualVM and look at the largest retained objects and what holds them.",
  {ex:"Not every OutOfMemoryError is the heap. 'Metaspace' means too many classes; 'unable to create native thread' means too many threads. Read the message."}], w:["oom","leak","heapdump"]},
 {h:"Thread dumps: who is stuck", b:[
  "Requests hang and CPU is low. Take a <b>thread dump</b> (<code>jstack &lt;pid&gt;</code> or <code>jcmd &lt;pid&gt; Thread.print</code>) two or three times, ten seconds apart, and compare.",
  {ul:["Many threads <code>WAITING</code> in <code>HikariPool.getConnection</code>: the connection pool is exhausted.","Many <code>BLOCKED</code> on the same lock: one thread holds it and is slow.","'Found one Java-level deadlock': the JVM names the threads and locks for you.","Threads in a socket read with no timeout: a dependency stopped answering."]},
  "The same thread in the same place in every dump is your answer."], w:["threaddump"]},
 {h:"Garbage collection pauses", b:[
  "The JVM frees memory by garbage collection. Most of it runs alongside your threads, but some phases stop them. Long pauses show as latency spikes on every endpoint at once, on one pod at a time.",
  "Turn on GC logging (<code>-Xlog:gc*</code>) and read pause times. G1 is the default collector and aims for pauses under 200 ms. ZGC (and Shenandoah) keep pauses to about a millisecond even on huge heaps, for a little more CPU.",
  "Fixes, in order: allocate less (stop creating garbage in the hot path), give the heap room, then choose the collector. Tuning flags last."], w:["gc"]},
 {h:"The Linux commands", b:[
  "The ones you'll be asked to use or explain:",
  {ul:["<code>top</code>, <code>htop</code>: CPU and memory by process.","<code>ps aux | grep java</code>: find the process and its flags.","<code>df -h</code>, <code>du -sh *</code>: disk full? (A full disk stops logging, then the app.)","<code>free -m</code>: memory.","<code>ss -tanp</code> or <code>netstat</code>: open connections and their states. Thousands in TIME_WAIT or CLOSE_WAIT point at connection handling.","<code>tail -f</code>, <code>grep</code>, <code>less</code>: read logs.","<code>curl -v</code>: call a dependency yourself; see DNS, TLS and the timing."]},
  {ex:"In Kubernetes, <code>kubectl logs</code>, <code>kubectl describe pod</code>, <code>kubectl top pod</code> and <code>kubectl exec</code> into the container give you the same views."}], w:["ss"]},
 {h:"The service crashed", b:[
  "The pod restarted. First, how did it die?",
  {ul:["<b>Exit 137, OOMKilled:</b> the container hit its memory limit (lesson 1). Heap set too close to the limit, or memory outside the heap.","<b>OutOfMemoryError in the logs:</b> a Java heap problem; find the heap dump.","<b>A failing liveness probe:</b> the process was alive but slow; Kubernetes killed it. Often a pool exhaustion or a probe that checks a dependency.","<b>An hs_err_pid file:</b> the JVM itself crashed, usually native code or a JVM bug."]},
  "Then restore service, keep the evidence (logs, dumps, the time), and only then dig.",
  {ex:"How debugging is asked: 'CPU is at 100%', 'memory keeps growing', 'requests hang', 'pods restart'. The trap is restarting before capturing a dump. Senior framing: 'I'd check what changed, look at the dashboards and traces to narrow it down, then take dumps from one affected pod before replacing it.'"}], w:["exit137"]}
]
};

const GLOSS = [
["container","Container","containers?","A packaged application with everything it needs, running isolated on a shared operating system kernel.","docker"],
["docker","Docker","Docker","The common tool for building images and running containers.","docker",true],
["image","Image","images?","A read-only template a container is started from: the app plus its runtime and files.","docker"],
["dockerfile","Dockerfile","Dockerfiles?","The recipe for building an image, one instruction per line.","docker"],
["layer","Layer","layers?","Each Dockerfile step's saved result. Unchanged layers are reused, so put what changes least first.","docker"],
["registry","Registry","registr(y|ies)","Where images are stored and pulled from, by name and tag: Docker Hub, Amazon ECR.","docker"],
["multistage","Multi-stage build","multi-stage builds?","A Dockerfile that compiles in one stage and copies only the result into a small final image.","docker"],
["oomkilled","OOMKilled","OOMKilled","The container used more memory than its limit and was killed by the system (exit code 137).","docker",true],
["k8s","Kubernetes","Kubernetes","Runs containers across many servers and keeps the actual state matching what you declared.","k8s",true],
["node","Node","nodes?","One server (machine or VM) in a Kubernetes cluster.","k8s"],
["pod","Pod","pods?","The smallest thing Kubernetes runs: one container (sometimes with helpers) with its own IP. Disposable.","k8s"],
["deployment","Deployment","Deployments?","Keeps a set number of identical pods running and replaces them gradually on a new version.","k8s",true],
["namespace","Namespace","namespaces?","A named group of resources inside a cluster, for separating teams or environments.","k8s"],
["rbac","RBAC","RBAC","Role-based access control: who may do which actions on which resources.","k8s",true],
["service","Service","Services?","A stable name and address for a set of pods, spreading requests across the ready ones.","k8s",true],
["clusterip","ClusterIP, NodePort, LoadBalancer","ClusterIP|NodePort|LoadBalancer","Service types: inside the cluster only; a port on every node; an external cloud load balancer.","k8s",true],
["ingress","Ingress","Ingress","Routes outside HTTP traffic to services by host and path, with TLS, through one entry point.","k8s",true],
["configmap","ConfigMap","ConfigMaps?","Settings given to pods as environment variables or files, kept out of the image.","k8s",true],
["secret","Secret","Secrets?","Like a ConfigMap, for passwords and keys. Only base64-encoded unless the cluster encrypts it.","k8s",true],
["liveness","Liveness probe","liveness( probes?| checks?)?","Kubernetes' check that the process isn't stuck. Failing it restarts the container.","k8s"],
["readiness","Readiness probe","readiness( probes?| checks?)?","Kubernetes' check that the pod can take traffic. Failing it removes the pod from the Service, without a restart.","k8s"],
["reqlimit","Requests and limits","requests and limits|resource limits?","Request: the CPU and memory a container is guaranteed. Limit: the most it may use.","k8s"],
["crashloop","CrashLoopBackOff","CrashLoopBackOff","A pod that keeps starting and dying, restarted with growing waits.","k8s",true],
["statefulset","StatefulSet","StatefulSets?","Like a Deployment, but each pod keeps a stable name and its own disk. For databases and brokers.","k8s",true],
["daemonset","DaemonSet","DaemonSets?","Runs one pod on every node, for agents such as log shippers.","k8s",true],
["hpa","Horizontal Pod Autoscaler","Horizontal Pod Autoscaler|HPA","Adds or removes pods to keep a metric such as CPU near a target.","k8s"],
["region","Region","regions?","A separate geographic area of a cloud provider, holding several availability zones.","aws"],
["az","Availability Zone","availability zones?","A separate data centre (own power and network) within a region. Run in two or more.","aws"],
["iam","IAM","IAM","AWS Identity and Access Management: checks every call against policies saying who may do what.","aws",true],
["role","IAM role","roles?","Permissions that software takes on, receiving short-lived credentials automatically. No stored keys.","aws"],
["leastpriv","Least privilege","least privilege","Granting only the permissions that are needed, on only the resources needed.","aws"],
["ec2","EC2","EC2","AWS virtual machines, billed while they run.","aws",true],
["lambda","Lambda","Lambda","AWS runs your function per event and bills per request and millisecond. Nothing to manage; 15-minute limit.","aws",true],
["coldstart","Cold start","cold starts?","The slow first call after idle, while a new function environment starts. Worst for the JVM.","aws"],
["s3","S3","S3","AWS object storage: files in buckets, very durable, paid per gigabyte and request.","aws",true],
["presigned","Pre-signed URL","pre-signed URLs?|presigned URLs?","A time-limited link allowing one action on one S3 object, so clients upload or download directly.","aws"],
["rds","RDS","RDS|Aurora","AWS-managed relational databases with backups, patching and a standby in another zone.","aws",true],
["sqs","SQS and SNS","SQS|SNS","AWS queue (one consumer group takes each message) and topic (each message to every subscriber).","aws",true],
["egress","Egress","egress","Data sent out of the cloud, which is charged and often surprises people on the bill.","aws"],
["maven","Maven","Maven","Java build tool: pom.xml, fixed lifecycle phases such as compile, test, package, verify.","cicd",true],
["gradle","Gradle","Gradle","Java build tool with scripted builds and a build cache.","cicd",true],
["ci","Continuous integration","continuous integration","Every push is built and tested automatically, so problems show up within minutes.","cicd"],
["cd","Continuous delivery","continuous delivery|continuous deployment","Every good build can be released the same automated way; deployment means it goes to production without a human step.","cicd"],
["pipeline","Pipeline","pipelines?","The automated stages a change passes through: build, test, scan, package, deploy.","cicd"],
["artifact","Artifact","artifacts?","The built thing (a jar, an image) promoted unchanged from test to production.","cicd"],
["trunk","Trunk-based development","trunk-based development","Short-lived branches merged into main within a day or two.","cicd"],
["rebase","Rebase","rebase|rebasing","Replaying your commits on top of another branch for a straight history. Never on commits others have pulled.","cicd"],
["rolling","Rolling update","rolling updates?|rolling deploys?","Replacing instances a few at a time, so old and new versions run together for a while.","release"],
["bluegreen","Blue/green","blue/green","Running the new version fully beside the old and switching all traffic at once.","release"],
["canary","Canary release","canary( releases?)?","Sending a small share of traffic to the new version and widening it only while metrics stay good.","release"],
["flag","Feature flag","feature flags?|kill switch(es)?","A runtime switch that turns code on for some or all users without a deploy.","release"],
["rollback","Rollback","roll ?back|rollbacks?","Returning to the previous version. Needs schema changes that the old code still works with.","release"],
["observability","Observability","observability","Being able to answer new questions about a running system from its logs, metrics and traces.","observe"],
["logs","Logs","logs?","Records of events with detail, for one request's story.","observe"],
["metrics","Metrics","metrics?","Numbers over time (rate, errors, latency, usage), cheap to keep and used for alerts.","observe"],
["traces","Traces","traces?|tracing","One request's path across services, with the time spent in each step.","observe"],
["structured","Structured logging","structured logs?|structured logging","Logging named fields (JSON) instead of sentences, so logs can be searched and counted.","observe"],
["correlation","Correlation id","correlation ids?","An id given to a request at the edge and logged by every service it passes through.","observe"],
["red","RED","RED","Rate, errors, duration: the three things to measure for every service's requests.","observe",true],
["percentile","Percentile","percentiles?|p99|p50","pN: the value N% of requests are faster than. p99 shows the slow tail the average hides.","observe"],
["use","USE","USE","Utilisation, saturation, errors: what to measure for each resource (CPU, pools, disk).","observe",true],
["span","Span","spans?","One step of a trace: a service or call, with its start time and duration.","observe"],
["otel","OpenTelemetry","OpenTelemetry","The open standard and libraries for producing traces, metrics and logs.","observe",true],
["slo","Service level objective","service level objectives?|SLOs?|SLIs?","A target for reliability from the customer's side, such as 99.9% of payments succeed over 30 days.","observe"],
["errbudget","Error budget","error budgets?","The failure an SLO allows (0.1%). Spending it fast triggers alerts and slows releases.","observe"],
["jstack","jstack and jcmd","jstack|jcmd","JDK tools that print every thread's stack, take heap dumps and more, from a running JVM.","debug"],
["oom","OutOfMemoryError","OutOfMemoryError","The JVM couldn't allocate: heap full, metaspace full, or no more native threads. Read the message.","debug",true],
["leak","Memory leak","memory leaks?","In Java: objects kept reachable by forgotten references, so the GC can't free them.","debug"],
["heapdump","Heap dump","heap dumps?","A snapshot of every object in the heap, read with Eclipse MAT to find what holds the memory.","debug"],
["threaddump","Thread dump","thread dumps?","Every thread's current stack and state. Take several, seconds apart, to see who is stuck.","debug"],
["gc","Garbage collection","garbage collect(ion|or)|GC","The JVM freeing unreachable objects. Some phases pause the application; G1 is the default, ZGC pauses least.","debug"],
["ss","ss and netstat","netstat|TIME_WAIT|CLOSE_WAIT","Linux tools listing network connections and their states.","debug"],
["exit137","Exit code 137","exit( code)? 137","The process was killed by the system, in a container usually for exceeding its memory limit.","debug"]
];

const CARDS = [
{id:"do01",m:"docker",q:"Image vs container, in one sentence each.",a:["Image: the read-only template (app plus runtime). Container: a running instance of it. One image, many containers."]},
{id:"do02",m:"docker",q:"Container vs virtual machine?",a:["A VM carries a whole operating system on virtual hardware. Containers share the host's kernel, so they are smaller and start in seconds, with weaker isolation."]},
{id:"do03",m:"docker",q:"Why copy dependencies before your code in a Dockerfile?",a:["Layers are cached. Dependencies change rarely, so a code change rebuilds only the last layer."]},
{id:"do04",m:"docker",q:"Three rules for a production image of a Java service.",a:["Multi-stage build onto a small JRE base; run as a non-root user; no secrets in the image. (Also: pin the base image version.)"]},
{id:"do05",m:"docker",q:"The container dies with exit code 137 and no Java error. What happened?",a:["OOMKilled: the process exceeded the container's memory limit. Heap too close to the limit, or memory outside the heap (threads, metaspace, buffers)."]},
{id:"do06",m:"docker",q:"How should the heap be sized in a container?",a:["As a share of the container limit, e.g. -XX:MaxRAMPercentage=75, leaving room for non-heap memory."]},
{id:"ku01",m:"k8s",q:"Pod vs Deployment?",a:["A pod is one running unit (container plus IP), disposable. A Deployment keeps N identical pods running and rolls them to new versions."]},
{id:"ku02",m:"k8s",q:"Why can't callers use pod IPs, and what do they use?",a:["Pods are replaced with new IPs. A Service gives a stable name and address and balances across the ready pods."]},
{id:"ku03",m:"k8s",q:"ClusterIP, NodePort, LoadBalancer, Ingress: one line each.",a:["Internal only; a port on every node; an external cloud load balancer; HTTP routing by host and path for many services through one entry, with TLS."]},
{id:"ku04",m:"k8s",q:"Liveness vs readiness: what each does when it fails.",a:["Liveness failing restarts the container. Readiness failing takes the pod out of the Service until it passes again; no restart."]},
{id:"ku05",m:"k8s",q:"Why must the database not be in the liveness probe?",a:["A database blip fails liveness on every pod at once, so every pod restarts together: a short blip becomes an outage."]},
{id:"ku06",m:"k8s",q:"Exceeding the memory limit vs the CPU limit?",a:["Memory: the container is killed (OOMKilled). CPU: it is throttled, running slower, not killed."]},
{id:"ku07",m:"k8s",q:"A pod is in CrashLoopBackOff. Your first two commands?",a:["kubectl logs <pod> --previous (why the last run died) and kubectl describe pod <pod> (events: OOMKilled, probe failures, image errors)."]},
{id:"ku08",m:"k8s",q:"Deployment vs StatefulSet vs DaemonSet: when each?",a:["Interchangeable stateless pods; pods needing stable names and their own disks (databases, Kafka); one pod per node (log or monitoring agents)."]},
{id:"ku09",m:"k8s",q:"ConfigMap vs Secret, and the catch with Secrets?",a:["Settings vs credentials, both injected as env or files. A Secret is only base64-encoded unless encryption at rest is on; many teams sync from a vault."]},
{id:"ku10",m:"k8s",q:"The autoscaler adds pods but latency doesn't improve. Why might that be?",a:["The bottleneck isn't the pods: a shared database, a connection pool, or a downstream service. More pods can make it worse."]},
{id:"aw01",m:"aws",q:"Region vs Availability Zone, and why use two zones?",a:["A region is a geographic area; a zone is a separate data centre in it. Two zones survive the loss of one data centre."]},
{id:"aw02",m:"aws",q:"How should a service running in AWS get permission to read a bucket?",a:["An IAM role attached to it with a least-privilege policy for that bucket. Short-lived credentials arrive automatically; no access keys in code or config."]},
{id:"aw03",m:"aws",q:"EC2 vs Lambda: when each?",a:["Steady, long-running or high-volume work: containers or EC2. Spiky, rare or event-driven short work: Lambda (15 min limit, cold starts, per-call cost)."]},
{id:"aw04",m:"aws",q:"Design a 20 MB document upload from a mobile app.",a:["The service issues a short-lived pre-signed PUT URL for a private bucket; the app uploads straight to S3; an S3 event tells the service the file arrived."]},
{id:"aw05",m:"aws",q:"SQS vs SNS?",a:["SQS: a queue, each message taken by one consumer. SNS: a topic that pushes each message to every subscriber. Together: SNS fans out to several SQS queues."]},
{id:"aw06",m:"aws",q:"Name three things that make an AWS bill surprisingly high.",a:["Idle instances left running; data egress; NAT gateways; logs kept forever; very high-volume Lambda."]},
{id:"aw07",m:"aws",q:"What does RDS do for you?",a:["Runs the database: backups, patching, and a standby in another zone that takes over on failure. You still own the schema and queries."]},
{id:"aw08",m:"aws",q:"Why does region choice matter for a bank?",a:["Latency to customers and data residency: regulators may require customer data to stay in the country."]},
{id:"ci01",m:"cicd",q:"Walk me through a CI/CD pipeline for a Java service.",a:["Build and unit tests; static analysis and dependency scan; build the image once and tag it; integration tests; deploy that same image to test, staging, production with checks at each."]},
{id:"ci02",m:"cicd",q:"Why build the image once rather than per environment?",a:["Production then runs exactly what was tested. Only configuration differs between environments."]},
{id:"ci03",m:"cicd",q:"Maven vs Gradle in two lines.",a:["Maven: XML pom, fixed lifecycle, very standard. Gradle: scripted builds, more flexible, faster with its build cache."]},
{id:"ci04",m:"cicd",q:"Merge vs rebase, and when not to rebase.",a:["Merge keeps both histories with a merge commit; rebase replays your commits on top for a straight line. Never rebase commits others have pulled."]},
{id:"ci05",m:"cicd",q:"A bad commit is on the shared main branch. Undo it how?",a:["git revert <sha>: a new commit that undoes it, safe for everyone. Not reset and force-push."]},
{id:"ci06",m:"cicd",q:"What's continuous delivery vs continuous deployment?",a:["Delivery: every good build can be released by the same automated steps. Deployment: it goes to production automatically with no human approval."]},
{id:"re01",m:"release",q:"Rolling vs blue/green vs canary, one line each.",a:["Rolling: replace a few at a time. Blue/green: full new copy, switch all traffic. Canary: a small share first, widen while metrics hold."]},
{id:"re02",m:"release",q:"What must be true for a rolling update to be safe?",a:["Old and new versions work at the same time: same API contracts and a database schema both understand."]},
{id:"re03",m:"release",q:"Why can a release be impossible to roll back?",a:["Its migration removed or changed something the old version needs. Use expand and contract so each release is reversible."]},
{id:"re04",m:"release",q:"Deploying vs releasing a feature: what separates them?",a:["A feature flag: the code is deployed switched off, then turned on for some users, then all, without a deploy."]},
{id:"re05",m:"release",q:"What does a canary need to work?",a:["Metrics split by version (errors, latency) and a rule for when to widen or roll back, ideally automated."]},
{id:"re06",m:"release",q:"Cost of feature flags?",a:["Every flag is a code branch and a combination to test. Remove each one once it is fully on."]},
{id:"ob01",m:"observe",q:"Logs, metrics, traces: what is each best for?",a:["Logs: one event's detail. Metrics: cheap numbers over time, for 'is it broken' and alerts. Traces: where one request's time went across services."]},
{id:"ob02",m:"observe",q:"How do you find every log line of one payment across five services?",a:["A correlation id set at the edge, passed in headers and put in every log line (MDC in Java), with structured logs in a central store."]},
{id:"ob03",m:"observe",q:"Why report p99 rather than average latency?",a:["The average hides the slow tail. p99 shows what the slowest 1% of customers wait."]},
{id:"ob04",m:"observe",q:"What are RED and USE?",a:["RED for services: rate, errors, duration. USE for resources: utilisation, saturation, errors."]},
{id:"ob05",m:"observe",q:"What should page someone at night?",a:["A symptom customers feel that needs action now: error rate or latency burning the SLO's error budget fast. Not CPU at 80%."]},
{id:"ob06",m:"observe",q:"SLO, SLI, error budget?",a:["SLI: the measurement (share of payments succeeding). SLO: its target (99.9% over 30 days). Error budget: the failure the target allows."]},
{id:"ob07",m:"observe",q:"During an incident, what comes first?",a:["Restore service (roll back, fail over, flag off), keeping evidence. Find the cause after. Then a blameless review."]},
{id:"ob08",m:"observe",q:"Two things never to put in logs.",a:["Card numbers and passwords (also tokens and full personal data): logs are copied widely and kept long."]},
{id:"db01",m:"debug",q:"Latency is up but CPU and memory look normal. Where do you look?",a:["Something is waiting: connection or thread pool saturation, a lock, or a slow dependency. Check pool metrics, traces and a thread dump."]},
{id:"db02",m:"debug",q:"CPU at 100% on a Java process. Steps?",a:["top -H -p <pid> for the busy thread ids; convert to hex; jstack and find nid=0x...; read what it runs. Check GC first: a full heap makes the GC burn CPU."]},
{id:"db03",m:"debug",q:"Heap grows after every GC until OutOfMemoryError. Four usual causes in Java?",a:["Unbounded static cache; listeners never removed; ThreadLocals in pooled threads never cleared; a huge result loaded into memory at once."]},
{id:"db04",m:"debug",q:"How do you capture evidence for a memory problem?",a:["-XX:+HeapDumpOnOutOfMemoryError, or jcmd <pid> GC.heap_dump now; open it in Eclipse MAT and see what retains the most."]},
{id:"db05",m:"debug",q:"In a thread dump, 50 threads WAITING in HikariPool.getConnection. Meaning?",a:["The connection pool is exhausted: connections are held too long (slow queries, long transactions, a network call inside a transaction) or the pool is too small."]},
{id:"db06",m:"debug",q:"Why take two or three thread dumps, not one?",a:["A thread in the same place in every dump is stuck; one dump can't tell stuck from passing through."]},
{id:"db07",m:"debug",q:"Latency spikes on every endpoint of one pod at a time. Suspect?",a:["GC pauses. Read the GC log; reduce allocation, give the heap room, or move to a low-pause collector (ZGC)."]},
{id:"db08",m:"debug",q:"The pod restarted. Four ways it could have died, and how to tell?",a:["OOMKilled / exit 137 (describe pod); OutOfMemoryError (logs, heap dump); failed liveness probe (events); JVM crash (hs_err_pid file)."]},
{id:"db09",m:"debug",q:"The disk is full on a server. What breaks and what do you check?",a:["Logging, then often the app. df -h for the full volume, du -sh to find what is big (usually logs or dumps); fix rotation."]},
{id:"db10",m:"debug",q:"Thousands of connections in CLOSE_WAIT. What does it suggest?",a:["The other side closed but your application never closed its end: connections or streams not being closed (leak)."]}
];
