/* React and TypeScript from zero, for a Java developer. One running example: an orders page (a table of orders,
   a filter box, a Cancel button). General knowledge only: nothing here is a claim about anyone's work. */
const DECK = {
  key: "react",
  title: "React and TypeScript",
  eyebrow: "Front end from zero · for a Java developer",
  h1: "React and TypeScript",
  search: "closure, props, union, effect…",
  intro: [
    "<b>Read the six lessons in order.</b> They start from zero and use one example throughout: an orders page with a table, a filter box and a Cancel button. About 10 minutes each.",
    "<b>After each lesson, practise its cards</b> on the Cards tab. Say the answer aloud before you flip.",
    "<b>Then build it.</b> Lesson 6 ends with a small page to write yourself. Reading alone won't hold in an interview."
  ],
  more: [
    {h: "How front-end questions show up in interviews", items: [
      "<b>Full-stack and bank loops:</b> 10 to 20 minutes of concept questions inside a technical round. Closures, promises, hooks, keys, why a component re-renders.",
      "<b>Small build task:</b> a filterable list, a form with validation, or fetch-and-show with loading and error states. 30 to 45 minutes.",
      "<b>Senior follow-ups:</b> where state should live, how you'd stop needless re-renders, how you'd model loading and error in TypeScript, where a token is stored.",
      "React 19 topics (Server Components, Actions, the Compiler) are asked as 'what is it and when would you use it', rarely as code."
    ]},
    {h: "How to answer a concept question", items: [
      "Say what it is in one sentence, then the problem it solves, then one trap.",
      "Tie it to Java where it helps ('a closure is like a lambda capturing a variable'), then say where the comparison stops.",
      "If you haven't used it at work, say 'I've studied it and built a small example', never 'we used it'."
    ]}
  ],
  desk: {h: "At a desk", p: "After lesson 6, ask Claude: <b>'quiz me on React and TypeScript'</b> for fresh questions, or <b>'give me the React build task'</b> for a timed 40-minute exercise.", href: "", label: ""}
};

const MODS = [
  {id:"js", name:"JavaScript for a Java developer", short:"JavaScript", min:10, sum:"The few ideas that differ from Java: functions as values, closures, one thread, promises."},
  {id:"ts", name:"TypeScript: types on top", short:"TypeScript", min:10, sum:"What the types buy you, unions and narrowing, and modelling a screen's states."},
  {id:"react", name:"React: a page built from functions", short:"React basics", min:11, sum:"Components, props, state, events and lists, using the orders page."},
  {id:"hooks", name:"Effects and hooks", short:"Hooks", min:11, sum:"Talking to the outside world, the dependency list, stale values and custom hooks."},
  {id:"render", name:"Rendering and performance", short:"Rendering", min:10, sum:"Why a component re-renders, where state should live, and how to make a slow page fast."},
  {id:"modern", name:"React 18 and 19, and the browser", short:"Modern React", min:11, sum:"Transitions, Suspense, Server Components, Actions, plus CORS, tokens and testing."}
];

const LESSONS = {
js: [
 {h:"Same curly braces, different language", b:[
  "JavaScript looks like Java and isn't. It runs in the browser (and on servers through Node.js). There's no compile step that checks types: a variable can hold a number now and a string later, and mistakes show up when the code runs.",
  "Declare variables with <code>const</code> (can't be reassigned) or <code>let</code> (can). Use <code>const</code> by default. The old <code>var</code> has confusing scope rules; you'll only meet it in old code.",
  {code:"const limit = 100;      // like final\nlet count = 0;          // can change\ncount = count + 1;"},
  {ex:"Java habit to drop: a type in front of every name. In JavaScript the value has a type, the variable doesn't. TypeScript (lesson 2) puts the checking back."}], w:["const-let"]},
 {h:"Functions are values", b:[
  "In JavaScript a function is a value like any other. You can store it in a variable, pass it to another function, and return it. Java lambdas gave you a taste; here it's the normal way to work.",
  {code:"function isOpen(order) { return order.status === \"OPEN\"; }\nconst isBig = (order) => order.qty > 1000;   // arrow function\n\nconst open = orders.filter(isOpen);          // pass a function\nconst big = orders.filter(isBig);"},
  "The short form with <code>=&gt;</code> is an <b>arrow function</b>. A function passed to another function to be called later is a <b>callback</b>. React is built on this: you pass functions down for buttons to call."], w:["arrow-function","callback"]},
 {h:"Objects and arrays, and copying them", b:[
  "An object is a bag of named values, written inline. An array is a list. No class is needed.",
  {code:"const order = { id: 7, qty: 500, status: \"OPEN\" };\nconst { id, qty } = order;                  // destructuring: pull fields out\nconst changed = { ...order, qty: 600 };     // spread: copy, then override\nconst more = [...orders, order];            // copy the array and add one"},
  "Pulling fields out is <b>destructuring</b>. The three dots are the <b>spread</b> operator: they copy the contents into a new object or array.",
  {ex:"This matters in React. You never change an object in place; you make a changed copy. That idea is called <b>immutability</b>, and React uses it to notice that something changed."}], w:["destructuring","spread","immutability"]},
 {h:"Closures: a function remembers where it was made", b:[
  "A function can use variables from the place it was created, even after that place has finished running. The function plus the variables it remembers is a <b>closure</b>.",
  {code:"function makeCounter() {\n  let count = 0;\n  return () => { count = count + 1; return count; };\n}\nconst next = makeCounter();\nnext(); // 1\nnext(); // 2   count is still alive, and private"},
  "It's like a Java lambda capturing a variable, except the variable doesn't have to be final and stays alive as long as the function does.",
  {ex:"Interviewers ask this a lot, and it's behind the most common React bug: a function that remembers an <i>old</i> value. Lesson 4 comes back to it."}], w:["closure"]},
 {h:"Equality and the values that mean 'nothing'", b:[
  "Always compare with three equals signs. <code>===</code> checks value and type. Two equals (<code>==</code>) converts types first and gives surprises such as <code>0 == \"\"</code> being true.",
  "For objects and arrays, <code>===</code> asks 'is it the same object?', like <code>==</code> on Java references. Two separate objects with the same fields are not equal. React leans on this to detect change cheaply.",
  "There are two empty values: <code>undefined</code> (never set) and <code>null</code> (set to nothing on purpose). Values that count as false in an <code>if</code> are called <b>falsy</b>: <code>false</code>, <code>0</code>, <code>\"\"</code>, <code>null</code>, <code>undefined</code>, <code>NaN</code>.",
  {code:"const name = user?.profile?.name ?? \"Unknown\";\n// ?. stops safely if something is null or undefined\n// ?? gives a default only for null or undefined"}], w:["strict-equality","falsy"]},
 {h:"One thread and a queue", b:[
  "Your JavaScript in a browser tab runs on <b>one thread</b>. There are no locks and no <code>synchronized</code>, because two pieces of your code never run at the same moment.",
  "So how does it wait for a network call without freezing? It doesn't wait. It hands the slow job to the browser and carries on. When the answer arrives, the browser puts your callback in a queue. A loop takes the next item from the queue whenever the current code has finished. That loop is the <b>event loop</b>.",
  {ex:"The rule that follows: never run a long calculation on this thread. While it runs, clicks and typing queue up and the page feels frozen."}], w:["event-loop"]},
 {h:"Promises and async/await", b:[
  "A <b>promise</b> is an object that stands for a result that isn't here yet. It's pending, then either fulfilled with a value or rejected with an error. Java's <code>CompletableFuture</code> is the closest thing.",
  {code:"async function loadOrders() {\n  try {\n    const res = await fetch(\"/api/orders\");\n    if (!res.ok) throw new Error(\"HTTP \" + res.status);\n    return await res.json();\n  } catch (err) {\n    console.error(err);\n    return [];\n  }\n}"},
  "<b>async/await</b> lets you write that waiting as straight-line code. <code>await</code> pauses this function only, never the thread; other work carries on meanwhile.",
  {ex:"Two traps. <code>fetch</code> doesn't fail on a 404 or 500, so check <code>res.ok</code>. And to run calls side by side, start them all and <code>await Promise.all([...])</code>; awaiting one after another runs them in a row."}], w:["promise","async-await"]},
 {h:"What runs first?", b:[
  "A favourite interview puzzle: in what order does this print?",
  {code:"console.log(\"A\");\nsetTimeout(() => console.log(\"B\"), 0);\nPromise.resolve().then(() => console.log(\"C\"));\nconsole.log(\"D\");\n// A, D, C, B"},
  "The plain lines run first (A, D). Then promise callbacks, which wait in a fast lane called the <b>microtask</b> queue (C). Then timers and events from the ordinary queue (B), even with a delay of zero.",
  "Last piece: files share code with <code>export</code> and <code>import</code>. Each file is a <b>module</b> with its own scope, much like a Java class file with public members."], w:["microtask","module"]}
],

ts: [
 {h:"What TypeScript is", b:[
  "<b>TypeScript</b> is JavaScript with type annotations. A compiler checks the types, then strips them out and emits plain JavaScript. The browser never sees a type.",
  {code:"function total(qty: number, price: number): number {\n  return qty * price;\n}\ntotal(5, \"10\");   // error at compile time, before anyone runs it"},
  {ex:"The main consequence: types are gone at runtime. TypeScript can't check data that arrives from a server. If the API sends a string where you declared a number, nothing stops it. Data crossing the boundary needs a real check in code."},
  "You don't annotate everything. The compiler works out most types from the values. That's <b>type inference</b>: <code>const n = 5</code> is already a number."], w:["typescript","type-inference"]},
 {h:"Describing the shape of an object", b:[
  "You describe an object's fields with an <b>interface</b> or a <b>type alias</b>. For plain object shapes they do the same job.",
  {code:"interface Order {\n  id: number;\n  qty: number;\n  status: \"OPEN\" | \"FILLED\" | \"CANCELLED\";\n  note?: string;          // optional\n}\ntype OrderId = number;    // an alias can also name any other type"},
  "Big difference from Java: TypeScript compares <b>shapes</b>, not names. Any object with the right fields counts as an <code>Order</code>, whether or not it says so. This is <b>structural typing</b>. Java's is nominal: a class must declare <code>implements</code>."], w:["interface","type-alias","structural-typing"]},
 {h:"Union types: this or that", b:[
  "A <b>union type</b> says a value is one of several types. <code>string | number</code> is either. <code>\"OPEN\" | \"FILLED\"</code> allows only those exact strings, which often replaces a Java enum.",
  "Before you use a union value, TypeScript makes you check which one it is. Inside the check, it knows the exact type. That's <b>narrowing</b>.",
  {code:"function show(id: string | number) {\n  if (typeof id === \"string\") {\n    return id.toUpperCase();   // here id is a string\n  }\n  return id.toFixed(0);        // here it must be a number\n}"},
  {ex:"With <code>strict</code> mode on, <code>null</code> and <code>undefined</code> are part of this. A <code>string | null</code> can't be used until you've checked for null. That's how TypeScript removes most null errors."}], w:["union-type","narrowing"]},
 {h:"Modelling a screen's states", b:[
  "The orders page is loading, or failed, or has data. A beginner writes three loose fields: <code>loading</code>, <code>error</code>, <code>data</code>. That allows nonsense, such as loading and error both true.",
  "Better: one union where each case carries only what it needs, with a shared tag field. This is a <b>discriminated union</b>.",
  {code:"type OrdersState =\n  | { kind: \"loading\" }\n  | { kind: \"error\"; message: string }\n  | { kind: \"ready\"; orders: Order[] };\n\nfunction view(s: OrdersState) {\n  switch (s.kind) {\n    case \"loading\": return \"Loading…\";\n    case \"error\":   return s.message;      // message exists only here\n    case \"ready\":   return s.orders.length + \" orders\";\n  }\n}"},
  {ex:"Say this in an interview: 'I model states so that impossible combinations can't be written.' It's what senior TypeScript questions look for. Java 17's sealed interfaces with records do the same job."}], w:["discriminated-union"]},
 {h:"Generics", b:[
  "<b>Generics</b> work as in Java: a type with a blank to fill in later. <code>Array&lt;Order&gt;</code> (also written <code>Order[]</code>), <code>Promise&lt;Order[]&gt;</code>.",
  {code:"async function getJson<T>(url: string): Promise<T> {\n  const res = await fetch(url);\n  return res.json() as Promise<T>;\n}\nconst orders = await getJson<Order[]>(\"/api/orders\");"},
  "You can limit the blank with <code>extends</code>, like Java's bounded types: <code>&lt;T extends { id: number }&gt;</code>.",
  {ex:"Careful: that <code>as</code> is a <b>type assertion</b>. It tells the compiler 'trust me' and checks nothing. Here it claims the server's JSON matches <code>T</code> with no proof."}], w:["generics","type-assertion"]},
 {h:"any, unknown and never", b:[
  "<code>any</code> switches type checking off for a value. Anything goes, and the errors come back at runtime. One <code>any</code> spreads to everything it touches.",
  "<code>unknown</code> is the safe version: it can hold anything, but you can't use it until you've narrowed it. Use it for data from outside, such as parsed JSON or a caught error.",
  {code:"function parse(text: string): unknown { return JSON.parse(text); }\nconst v = parse(input);\nif (typeof v === \"object\" && v !== null && \"id\" in v) {\n  // only now may you read v.id\n}"},
  "<code>never</code> means 'this can't happen'. It's used to make the compiler prove a <code>switch</code> covers every case: add a new state, forget to handle it, and the build fails.",
  {ex:"In real projects the checking of outside data is done by a schema library such as Zod, which validates at runtime and gives you the type as well."}], w:["any-unknown","runtime-validation"]},
 {h:"Ready-made type helpers", b:[
  "TypeScript ships <b>utility types</b> that build a new type from an old one. Four cover most uses.",
  {ul:[
   "<code>Partial&lt;Order&gt;</code>: every field optional. Good for an update request.",
   "<code>Pick&lt;Order, \"id\" | \"qty\"&gt;</code>: only those fields.",
   "<code>Omit&lt;Order, \"id\"&gt;</code>: everything except those. Good for a create request.",
   "<code>Record&lt;string, Order&gt;</code>: an object used as a map from names to values."]},
  "Also worth knowing by name: <code>keyof Order</code> is the union of its field names, and <code>readonly</code> stops a field being reassigned.",
  {ex:"Interview framing: one source type, with the others derived from it, so a new field can't be forgotten in three places."}], w:["utility-types"]},
 {h:"TypeScript against Java, in five lines", b:[
  {ul:[
   "<b>Checked only at compile time.</b> Java keeps some type information when running; TypeScript keeps none.",
   "<b>Shapes, not names.</b> No <code>implements</code> needed for an object to fit an interface.",
   "<b>Null is in the type.</b> <code>string | null</code> must be checked; Java only got this through <code>Optional</code> and annotations.",
   "<b>Unions instead of class trees.</b> A closed set of cases is a union with a tag, not an abstract class with subclasses.",
   "<b>Escape hatches exist.</b> <code>any</code> and <code>as</code> turn checking off, so a code review looks for them."]},
  {ex:"A common question: 'interface or type?' A fair answer: either works for object shapes; pick one per codebase. An interface can be extended and re-opened; a type alias is needed for unions."}], w:["strict-mode"]}
],

react: [
 {h:"What React is for", b:[
  "A web page is a tree of elements that the browser keeps in memory, called the <b>DOM</b>. The old way to build a live page was to find elements by hand and change them when data changed. With many moving parts that turns into bugs: the screen and the data drift apart.",
  "<b>React</b> turns it round. You write a function that says 'given this data, the screen looks like this'. When the data changes, React runs your function again and updates only the parts of the page that differ.",
  {ex:"You describe <i>what</i> the screen should be for the current data, not the steps to get there. That style is called declarative, and it's the core idea to say first in an interview."}], w:["dom","react"]},
 {h:"A component is a function", b:[
  "A <b>component</b> is a function that returns a piece of screen. Its name starts with a capital letter. The HTML-looking part is <b>JSX</b>: a syntax that the build step turns into ordinary function calls.",
  {code:"function OrderRow({ order }: { order: Order }) {\n  return (\n    <tr>\n      <td>{order.id}</td>\n      <td>{order.qty}</td>\n      <td className=\"status\">{order.status}</td>\n    </tr>\n  );\n}"},
  "Inside JSX, curly braces switch back to JavaScript: <code>{order.qty}</code> prints a value. Attributes use JavaScript names, so it's <code>className</code>, not <code>class</code>.",
  "Components nest like HTML tags: an <code>OrdersPage</code> contains an <code>OrderTable</code>, which contains many <code>OrderRow</code>s."], w:["component","jsx"]},
 {h:"Props: data passed down", b:[
  "The inputs to a component are its <b>props</b>. The parent passes them as attributes, and the component receives them as one object. In the last step, <code>order</code> was a prop.",
  {code:"<OrderRow order={o} onCancel={() => cancel(o.id)} />"},
  "Props are read-only. A component never changes its own props; it's like a method that mustn't modify its arguments. Data flows one way: from parent down to child.",
  "So how does a child tell the parent something happened? The parent passes down a function as a prop (<code>onCancel</code> above) and the child calls it. Data goes down, events come up. This is <b>one-way data flow</b>."], w:["props","one-way-data-flow"]},
 {h:"State: what a component remembers", b:[
  "Props come from outside. <b>State</b> is data a component keeps itself and can change: the text in the filter box, whether a row is expanded.",
  {code:"function Filter() {\n  const [text, setText] = useState(\"\");\n  return <input value={text} onChange={e => setText(e.target.value)} />;\n}"},
  "<code>useState</code> returns the current value and a function to change it. You never assign to <code>text</code> directly. You call <code>setText</code>, and React runs the component function again with the new value. That run is a <b>render</b>.",
  {ex:"The mental model that answers most questions: <b>a render is React calling your function</b>. Each render sees its own fixed values of props and state, like a snapshot."}], w:["state","usestate","render"]},
 {h:"Setting state: three rules", b:[
  {ul:[
   "<b>It isn't immediate.</b> After <code>setText(\"abc\")</code>, the variable <code>text</code> still holds the old value on the next line. The new value appears in the next render.",
   "<b>Never change state in place.</b> <code>orders.push(o)</code> keeps the same array object, so React sees no change. Make a new one: <code>setOrders([...orders, o])</code>.",
   "<b>If the new value depends on the old one, pass a function.</b> React queues updates and applies them in order."]},
  {code:"setCount(count + 1);\nsetCount(count + 1);          // still +1 in total: both read the same old count\n\nsetCount(c => c + 1);\nsetCount(c => c + 1);          // +2: each gets the latest value"},
  "React groups several state changes from one event into a single render. That's <b>batching</b>."], w:["updater-function","batching"]},
 {h:"Lists and keys", b:[
  "To show a list, turn the array into an array of elements with <code>map</code>.",
  {code:"<tbody>\n  {orders.map(o => <OrderRow key={o.id} order={o} />)}\n</tbody>"},
  "Each item needs a <b>key</b>: a stable, unique id among its siblings. React uses keys to match the rows from the last render to the rows in this one, so it can tell 'row 7 moved' from 'row 7 was deleted and a new one added'.",
  {ex:"The classic trap: using the array index as the key. If rows are inserted, removed or sorted, the indexes shift, and React matches the wrong rows. Text typed into row 2 ends up shown on a different order. Use the record's own id."}], w:["key"]},
 {h:"Showing things conditionally", b:[
  "There's no special template syntax. You use plain JavaScript inside the braces.",
  {code:"{state.kind === \"loading\" && <Spinner />}\n{state.kind === \"error\" ? <ErrorBox text={state.message} /> : null}\n{orders.length === 0 ? <p>No orders</p> : <OrderTable orders={orders} />}"},
  {ex:"Trap: <code>{orders.length &amp;&amp; &lt;OrderTable /&gt;}</code> prints a <b>0</b> on the page when the list is empty, because 0 is falsy but still a value React can show. Compare explicitly: <code>orders.length &gt; 0 &amp;&amp; …</code>."},
  "A component returns one root element. To return several without an extra wrapper tag, use a <b>fragment</b>: <code>&lt;&gt; … &lt;/&gt;</code>."], w:["fragment"]},
 {h:"Forms: who owns the value?", b:[
  "In the Filter above, React state holds the text and the input just displays it. Every keystroke goes through <code>setText</code>. That's a <b>controlled component</b>: React is the single owner of the value.",
  "The other way is to let the browser's input keep its own value and read it when needed (on submit). That's an uncontrolled input. It's less code, and form libraries such as React Hook Form use it for speed.",
  {ex:"Rule of thumb for interviews: controlled when you need to react to each keystroke (live filter, validation as you type); uncontrolled or a form library for large forms."}], w:["controlled-component"]},
 {h:"Where should state live?", b:[
  "The filter box and the table are separate components, but the table needs the filter text. Two siblings can't talk directly. So you move the state up to the closest parent of both, and pass it down as props. This is <b>lifting state up</b>.",
  {code:"function OrdersPage() {\n  const [text, setText] = useState(\"\");\n  const shown = orders.filter(o => o.status.includes(text));\n  return (<>\n    <Filter text={text} onChange={setText} />\n    <OrderTable orders={shown} />\n  </>);\n}"},
  "Notice <code>shown</code> is not state. It's worked out from <code>orders</code> and <code>text</code> on each render. That's <b>derived state</b>, and keeping it out of <code>useState</code> avoids a whole class of bugs where two copies disagree.",
  {ex:"Two rules to quote: keep state as low in the tree as it can go, and store the minimum; calculate the rest."}], w:["lifting-state","derived-state"]}
],

hooks: [
 {h:"What a hook is", b:[
  "A <b>hook</b> is a function whose name starts with <code>use</code> and that plugs a component into something React manages: state, a timer, a subscription. <code>useState</code> was the first one.",
  "There are two rules, and interviewers ask for both:",
  {ul:[
   "Call hooks only at the top level of a component (or of another hook). Not inside an <code>if</code>, a loop, or a nested function.",
   "Call them only from React components or custom hooks, not from ordinary functions."]},
  {ex:"Why: React doesn't know your variable names. It tells one <code>useState</code> from the next by the <i>order</i> they're called in. If a hook is skipped on some renders, every later hook gets the wrong slot."}], w:["hook","rules-of-hooks"]},
 {h:"Effects: stepping outside React", b:[
  "Rendering should only work out what the screen looks like. Anything that touches the outside world is a <b>side effect</b>: a network call, a timer, a WebSocket, changing the page title.",
  "Side effects go in <code>useEffect</code>. React runs the function you give it <i>after</i> the screen has been updated.",
  {code:"useEffect(() => {\n  document.title = orders.length + \" orders\";\n}, [orders.length]);"},
  "The array at the end is the <b>dependency array</b>. It tells React when to run the effect again: only when one of those values has changed since the last render."], w:["side-effect","useeffect","dependency-array"]},
 {h:"The dependency array, three ways", b:[
  {ul:[
   "<code>[a, b]</code>: run after the first render, and again whenever <code>a</code> or <code>b</code> changes.",
   "<code>[]</code>: run once, after the first render.",
   "No array at all: run after <i>every</i> render. Almost never what you want."]},
  "The rule: list every prop and state value the effect reads. The lint rule <code>exhaustive-deps</code> checks this for you.",
  {ex:"Classic bug: an effect that sets state, with that same state (or no array) as a dependency. Set state, render, effect runs, set state, render… an endless loop. Another: an object or function created during render is new on every render, so as a dependency it re-runs the effect every time."}], w:["exhaustive-deps"]},
 {h:"Cleaning up", b:[
  "An effect can return a function. React calls it before running the effect again, and when the component leaves the screen. This is the <b>cleanup function</b>, and it's where you undo what the effect started.",
  {code:"useEffect(() => {\n  const id = setInterval(refresh, 5000);\n  return () => clearInterval(id);        // stop the timer\n}, [refresh]);"},
  "Without it you leak: timers keep firing, subscriptions keep delivering, for a screen that's gone.",
  {ex:"In development, <b>Strict Mode</b> runs each effect twice (run, clean up, run) on purpose, to show you effects that don't clean up properly. It doesn't happen in production. 'Why does my effect run twice?' is a common question, and this is the answer."}], w:["cleanup-function","strict-mode-react"]},
 {h:"Stale closures", b:[
  "Remember closures from lesson 1, and that each render has its own snapshot of state. Put them together and you get the most common hook bug.",
  {code:"useEffect(() => {\n  const id = setInterval(() => {\n    setCount(count + 1);     // 'count' is the value from the first render: 0\n  }, 1000);\n  return () => clearInterval(id);\n}, []);                       // never re-created, so it always sees 0"},
  "The timer's function was created in the first render and remembers that render's <code>count</code> forever. The counter goes to 1 and stops. That's a <b>stale closure</b>.",
  {ex:"Two fixes: use the updater form, <code>setCount(c =&gt; c + 1)</code>, which doesn't read the old variable at all; or add <code>count</code> to the dependency array so the effect is rebuilt with the new value."}], w:["stale-closure"]},
 {h:"Fetching data, and the race", b:[
  "Loading the orders for a selected account looks simple, and hides a bug.",
  {code:"useEffect(() => {\n  let ignore = false;\n  fetch(\"/api/orders?account=\" + accountId)\n    .then(r => r.json())\n    .then(data => { if (!ignore) setOrders(data); });\n  return () => { ignore = true; };     // a newer request has started\n}, [accountId]);"},
  "The user picks account A, then quickly B. Two requests are in flight. If A's answer arrives last, the page shows A's orders under B's name. That's a <b>race condition</b>. The cleanup marks the old request as ignored (or cancels it with an <code>AbortController</code>).",
  {ex:"In real projects you rarely write this by hand. A data library (TanStack Query, SWR) handles races, caching, retries and loading states. Lesson 5 covers why. Knowing the bug is what interviewers check."}], w:["race-condition-ui","abortcontroller"]},
 {h:"useRef: a box that doesn't trigger a render", b:[
  "<code>useRef</code> gives you an object with a <code>current</code> field that lives as long as the component. Changing it does <i>not</i> cause a render. Two uses:",
  {ul:[
   "<b>Reach a real page element</b>: focus an input, measure a size, scroll to a row.",
   "<b>Keep a value between renders that the screen doesn't show</b>: a timer id, the previous value of a prop."]},
  {code:"const inputRef = useRef<HTMLInputElement>(null);\nuseEffect(() => { inputRef.current?.focus(); }, []);\nreturn <input ref={inputRef} />;"},
  {ex:"State or ref? If the screen should change when the value changes, it's state. If not, it's a <b>ref</b>."}], w:["ref"]},
 {h:"Custom hooks", b:[
  "When two components need the same stateful logic, move it into your own function whose name starts with <code>use</code>. That's a <b>custom hook</b>. It shares the <i>logic</i>; each component that calls it gets its own separate state.",
  {code:"function useDebounced<T>(value: T, ms: number): T {\n  const [v, setV] = useState(value);\n  useEffect(() => {\n    const id = setTimeout(() => setV(value), ms);\n    return () => clearTimeout(id);\n  }, [value, ms]);\n  return v;\n}\n// in the page: const slowText = useDebounced(text, 300);"},
  "This one waits until the user stops typing for 300 ms before passing the text on. Holding back rapid events like this is called <b>debouncing</b>; it's how you avoid a network call per keystroke."], w:["custom-hook","debounce"]},
 {h:"You might not need an effect", b:[
  "The biggest misuse of <code>useEffect</code> is using it for things that aren't side effects. Three checks before you write one:",
  {ul:[
   "<b>Can it be calculated from props and state?</b> Then calculate it during render (derived state). No effect, no extra state.",
   "<b>Does it happen because the user did something?</b> Then put it in the event handler (the click function), not in an effect that watches for a state change.",
   "<b>Is it fetching data?</b> Prefer a data library or the framework's loader."]},
  {ex:"Effects are for keeping React in step with something outside it: a timer, a subscription, a browser API. Saying this unprompted is a strong senior signal."}], w:["event-handler"]}
],

render: [
 {h:"What happens when state changes", b:[
  "Three steps. <b>Render</b>: React calls your component functions and gets a description of the screen, a light tree of plain objects often called the <b>virtual DOM</b>. <b>Compare</b>: it checks that tree against the one from last time to find what differs. That comparing is <b>reconciliation</b>. <b>Commit</b>: it applies only those differences to the real DOM.",
  {ex:"Why bother? Touching the real page is slow; comparing plain objects is fast. And 'render' doesn't mean 'the page was redrawn'. A component can render and change nothing on screen."}], w:["virtual-dom","reconciliation","commit"]},
 {h:"Why did this component render?", b:[
  "A component renders when:",
  {ul:[
   "its own state changed,",
   "<b>its parent rendered</b> (even if the props it receives are identical),",
   "a context it reads changed."]},
  "The second one surprises people. By default, when a parent renders, all its children render too, all the way down. Usually that's fine and fast.",
  {ex:"So 'the props didn't change' is not a reason for a component to skip rendering, unless you've asked for that with <code>memo</code> (next step). A <b>re-render</b> only becomes a problem when it's slow or frequent enough to notice."}], w:["re-render"]},
 {h:"Skipping work: memo, useMemo, useCallback", b:[
  {ul:[
   "<code>memo(Component)</code>: skip rendering this component if its props are the same as last time.",
   "<code>useMemo(() =&gt; calc(a), [a])</code>: keep the result of a costly calculation until <code>a</code> changes.",
   "<code>useCallback(fn, [deps])</code>: keep the <i>same function object</i> between renders."]},
  "They go together. 'Same props' means <code>===</code>. A function or object written inline is a new one on every render, so it breaks <code>memo</code> on the child. <code>useCallback</code> and <code>useMemo</code> keep the reference stable. This technique is <b>memoization</b>.",
  {ex:"Don't sprinkle them everywhere. Each one costs memory and a comparison. Measure first; use them when a child is slow to render or a value is a dependency of an effect."}], w:["memoization","react-memo"]},
 {h:"The React Compiler", b:[
  "Writing <code>useMemo</code> and <code>useCallback</code> by hand is fiddly and easy to get wrong. The <b>React Compiler</b> is a build-time tool that adds this memoization for you automatically. It reached version 1.0 in late 2025.",
  "It works when your components follow the rules: no changing props or state in place, hooks at the top level, rendering free of side effects.",
  {ex:"Interview answer for 'do we still need useMemo?': with the compiler on, mostly not for performance. You still need to understand why re-renders happen, because the compiler can't fix a slow design, and plenty of codebases don't have it switched on yet."}], w:["react-compiler"]},
 {h:"Context: passing data without the chain", b:[
  "Passing a prop through five layers that don't use it, just to reach a deep child, is called <b>prop drilling</b>. <b>Context</b> avoids it: a parent provides a value, and any component below can read it directly with <code>useContext</code>.",
  "Good for things that rarely change and many components need: the signed-in user, the colour theme, the language.",
  {ex:"The catch: when the context value changes, <i>every</i> component that reads it renders again. Put a fast-changing value in one big context and the whole page re-renders on each change. Split contexts by how often they change, or use a store library for busy shared state."}], w:["prop-drilling","context"]},
 {h:"Two kinds of state", b:[
  "This is the state-management answer senior interviews want. Separate two things:",
  {ul:[
   "<b>Client state</b>: belongs to the screen. Filter text, which tab is open, a form draft. Keep it in <code>useState</code>, lifted as needed; a small store (Zustand, Redux Toolkit) if many distant parts share it.",
   "<b>Server state</b>: a copy of data that lives on the server. The orders list. It can go out of date, needs loading and error handling, caching and refetching."]},
  "Server state is best handled by a data library such as <b>TanStack Query</b>. It caches each result under a name, shares one request between components, refetches when data is old, retries, and gives you loading and error flags.",
  {ex:"Most of what older apps kept in Redux was really server state. Today the common setup is a data library for server state, and plain React state for the rest."}], w:["client-state","server-state","tanstack-query"]},
 {h:"Making a slow page fast", b:[
  "Measure before changing anything. The React DevTools <b>Profiler</b> records which components rendered, how long each took, and why. Then pick the fix that matches the cause:",
  {ul:[
   "<b>Too much renders on each keystroke</b>: move the state down so fewer components are affected; debounce.",
   "<b>A long list</b> (thousands of rows): draw only the rows on screen. That's <b>virtualization</b> (libraries: TanStack Virtual, react-window).",
   "<b>A big download</b>: load pages on demand with <code>lazy</code> and dynamic <code>import()</code>. That's <b>code splitting</b>.",
   "<b>A costly calculation</b>: <code>useMemo</code>, or move it off the main thread to a Web Worker."]},
  {ex:"Answer structure for 'the page is slow': how I'd measure, what I'd expect to find, the fix for each cause. Same shape as a backend performance answer."}], w:["profiler","virtualization","code-splitting"]},
 {h:"Stopping one error from blanking the page", b:[
  "If a component throws while rendering, React removes the whole tree and the user sees a white page. An <b>error boundary</b> is a component that catches errors from the components below it and shows a fallback instead, such as 'This panel couldn't load'.",
  "Put one around each independent area (the orders table, the chart) so one failure doesn't take the rest down. It's a bulkhead for the screen.",
  {ex:"Limits to know: it catches errors during rendering, not inside event handlers or async code (use try/catch there). And it still has to be written as a class component, or taken from a small library such as react-error-boundary."}], w:["error-boundary"]}
],

modern: [
 {h:"Urgent and non-urgent updates", b:[
  "Since React 18, rendering can be paused and resumed. This is <b>concurrent rendering</b>. It lets React keep the page responsive while a big update is being prepared.",
  "You use it by marking an update as non-urgent with a <b>transition</b>.",
  {code:"const [isPending, startTransition] = useTransition();\nfunction onType(e) {\n  setText(e.target.value);                              // urgent: the box must show the letter\n  startTransition(() => setFilter(e.target.value));     // can wait: re-filtering 5,000 rows\n}"},
  "If the user types again before the list finishes, React drops the half-done work and starts over with the newer text. Typing stays smooth. <code>useDeferredValue</code> does the same for a value you receive.",
  {ex:"It doesn't make the work faster. It makes it interruptible, so urgent input isn't stuck behind it."}], w:["concurrent-rendering","transition"]},
 {h:"Suspense", b:[
  "<b>Suspense</b> lets a component say 'I'm not ready yet', and shows a fallback you choose until it is.",
  {code:"<Suspense fallback={<Spinner />}>\n  <OrderTable />\n</Suspense>"},
  "It's used for code loaded on demand (<code>lazy</code>) and for data, through frameworks and data libraries that support it. You place the loading state in the tree once, around an area, so the components inside don't each carry their own 'if loading' branch.",
  {ex:"Pair it with an error boundary: Suspense handles 'not ready', the boundary handles 'failed'."}], w:["suspense"]},
 {h:"Where rendering happens", b:[
  "Three options, and interviewers like the comparison.",
  {ul:[
   "<b>Client-side rendering (CSR)</b>: the server sends a nearly empty page plus JavaScript, and the browser builds the screen. Simple; the first view is slower and search engines see less.",
   "<b>Server-side rendering (SSR)</b>: the server runs the components and sends ready HTML, so content shows sooner. Then the browser attaches the event handlers to that HTML. That step is <b>hydration</b>.",
   "<b>Static generation</b>: the HTML is built once at build time. Fastest, for pages that rarely change."]},
  {ex:"A hydration mismatch is when the server's HTML differs from what the browser renders (a date, a random number). React warns and may redo the work. Internal tools behind a login, such as a trading screen, are usually plain CSR."}], w:["csr","ssr","hydration"]},
 {h:"Server Components", b:[
  "<b>React Server Components</b> are components that run <i>only</i> on the server. They can read a database or call an internal service directly, and their code is never sent to the browser, so the download is smaller.",
  "The price: no state, no effects, no click handlers, because they don't exist in the browser. A component that needs those is a <b>Client Component</b>, marked with <code>\"use client\"</code> at the top of its file.",
  {ul:[
   "Server Component: fetch the orders, render the table's HTML.",
   "Client Component: the filter box and Cancel button, which need state and events."]},
  {ex:"They became stable in React 19, and you use them through a framework such as Next.js. The stock question is 'can a Server Component use useState?' No. Hooks for state and effects only work in Client Components."}], w:["server-component","client-component"]},
 {h:"React 19: Actions and forms", b:[
  "Submitting a form means the same chores every time: a pending flag, error handling, disabling the button. React 19 builds this in. An async function that handles a submit is an <b>Action</b>.",
  {ul:[
   "<code>useActionState</code>: gives you the action's latest result (such as an error message) and whether it's pending.",
   "<code>useFormStatus</code>: lets a button inside the form know it's submitting.",
   "<code>useOptimistic</code>: show the expected result at once, such as the order marked 'Cancelling…', and roll back if the server says no. That's an <b>optimistic update</b>.",
   "<code>use</code>: read a promise or a context during render; works with Suspense."]},
  {ex:"Also from React 19: <code>ref</code> can be passed as a normal prop, so <code>forwardRef</code> is no longer needed in new code."}], w:["action","optimistic-update"]},
 {h:"The browser's rules: same origin and CORS", b:[
  "A page loaded from <code>app.bank.com</code> calling an API on <code>api.bank.com</code> is crossing origins. An <b>origin</b> is scheme, host and port together. By default the browser blocks a page from reading responses from another origin: the <b>same-origin policy</b>.",
  "<b>CORS</b> is how the API opts in. Its response carries a header naming the origins allowed to read it. For anything beyond a simple request, the browser first sends an <code>OPTIONS</code> request, the <b>preflight</b>, to ask permission.",
  {ex:"Two things candidates get wrong. CORS is enforced by the browser, not the server: curl or another server isn't affected. And the fix is on the API (in Spring, <code>@CrossOrigin</code> or a CORS configuration), not in the React code."}], w:["same-origin-policy","cors","preflight"]},
 {h:"Where the login token lives", b:[
  "After login, the browser must send proof of identity with each request. Two places to keep it, each with its own attack.",
  {ul:[
   "<b>localStorage</b>: any script on the page can read it. If an attacker gets a script onto your page (<b>XSS</b>), the token is stolen.",
   "<b>A cookie marked HttpOnly</b>: scripts can't read it, so XSS can't steal it. But the browser attaches cookies automatically, so another site can trigger a request that carries it (<b>CSRF</b>). Defend with <code>SameSite</code> cookies and a CSRF token."]},
  "The usual recommendation: an HttpOnly, Secure, SameSite cookie for the session or refresh token, and a short-lived access token kept in memory.",
  {ex:"React helps against XSS: it escapes everything you print with <code>{}</code>. The hole is <code>dangerouslySetInnerHTML</code>, which inserts raw HTML."}], w:["xss","csrf","httponly-cookie"]},
 {h:"Testing and accessibility", b:[
  "Component tests use <b>React Testing Library</b>, usually run by Vitest or Jest. Its idea: test what the user sees and does, not the component's internals.",
  {code:"render(<OrdersPage />);\nawait userEvent.type(screen.getByRole(\"textbox\", { name: \"Filter\" }), \"OPEN\");\nexpect(await screen.findByText(\"3 orders\")).toBeInTheDocument();"},
  "Find elements the way a user would: by role and label. Fake the network at the boundary (Mock Service Worker), like WireMock on the Java side.",
  "<b>Accessibility</b> (often written a11y) means people using a keyboard or a screen reader can use the page: real <code>&lt;button&gt;</code> elements instead of clickable <code>div</code>s, a label on every input, visible focus, enough contrast.",
  {ex:"The two fit together: if a test can't find your button by its role and name, a screen reader can't either."}], w:["react-testing-library","accessibility"]},
 {h:"Now build it", b:[
  "Reading won't hold under interview pressure; one small build will. At a desk, create a project (<code>npm create vite@latest</code>, React + TypeScript) and build the orders page:",
  {ul:[
   "An <code>Order</code> type and a discriminated union for loading, error and ready.",
   "Fetch a list from a JSON file or a fake API, with the race handled.",
   "A filter box (controlled, debounced) and a table with proper keys.",
   "A Cancel button that updates the list without changing state in place.",
   "One custom hook, and two tests with React Testing Library."]},
  {ex:"About three hours. Afterwards ask Claude to review it like an interviewer. Until it's built and recorded, React and TypeScript beyond your recorded work stay 'studied', not something to claim."}], w:["vite"]}
]
};

const GLOSS = [
/* js */
["const-let","const and let","const and let","The two ways to declare a variable. const can't be reassigned; let can.","js"],
["arrow-function","Arrow function","arrow functions?","The short way to write a function: (x) => x * 2.","js"],
["callback","Callback","callbacks?","A function you pass to other code so it can call it later.","js"],
["destructuring","Destructuring","destructuring","Pulling fields out of an object or array into variables in one line.","js"],
["spread","Spread","spread(?: operator)?","Three dots that copy the contents of an object or array into a new one.","js"],
["immutability","Immutability","immutab(?:ility|le)","Never changing a value in place; making a changed copy instead.","js"],
["closure","Closure","closures?","A function together with the outside variables it remembers from where it was created.","js"],
["strict-equality","Strict equality (===)","strict equality","Comparing with ===, which checks value and type. For objects it asks 'is it the same object?'.","js"],
["falsy","Falsy","falsy","Values that count as false in an if: false, 0, empty string, null, undefined, NaN.","js"],
["event-loop","Event loop","event loop","The loop that takes the next waiting callback from a queue once the current code has finished. It's how one thread handles many things.","js"],
["promise","Promise","promises?","An object that stands for a result that isn't ready yet: pending, then fulfilled or rejected.","js"],
["async-await","async/await","async/await","Syntax for writing promise code as straight-line code. await pauses the function, not the thread.","js"],
["microtask","Microtask","microtasks?","A promise callback. Microtasks run before timers and events, as soon as the current code ends.","js"],
["module","Module","modules?","A file with its own scope that shares code through export and import.","js"],
/* ts */
["typescript","TypeScript","TypeScript","JavaScript plus type annotations. A compiler checks them, then removes them.","ts",true],
["type-inference","Type inference","type inference","The compiler working out a type from the value, so you don't have to write it.","ts"],
["interface","Interface","interfaces?","A named description of an object's fields. Anything with those fields fits it.","ts"],
["type-alias","Type alias","type alias(?:es)?","A name for any type, written with the type keyword. Needed for unions.","ts"],
["structural-typing","Structural typing","structural typing","Types match by shape (the fields), not by declared name.","ts"],
["union-type","Union type","union types?","A type that allows one of several alternatives, written A | B.","ts"],
["narrowing","Narrowing","narrow(?:ing|ed)","Checking a union value so that, inside the check, TypeScript knows its exact type.","ts"],
["discriminated-union","Discriminated union","discriminated unions?","A union of object types that share a tag field (such as kind), so a switch on the tag picks the case safely.","ts"],
["generics","Generics","generics?","Types with a blank filled in later, such as Array<Order>. Same idea as Java generics.","ts"],
["type-assertion","Type assertion","type assertions?","Writing 'as X' to tell the compiler to treat a value as X. Nothing is checked.","ts"],
["any-unknown","any and unknown","any and unknown","any turns checking off for a value. unknown holds anything but must be narrowed before use.","ts"],
["runtime-validation","Runtime validation","runtime validation|schema library","Checking outside data when the program runs, because TypeScript's types are gone by then. Zod is a common library.","ts"],
["utility-types","Utility types","utility types?","Built-in helpers that make a new type from an old one: Partial, Pick, Omit, Record.","ts"],
["strict-mode","Strict mode (TypeScript)","strict mode","The compiler setting that turns on the strongest checks, including null checks.","ts"],
/* react */
["dom","DOM","DOM","The tree of page elements the browser keeps in memory. Changing it changes what's on screen.","react",true],
["react","React","React","A library for building screens from components: you describe the screen for the current data and React updates the page.","react",true],
["component","Component","components?","A function that returns a piece of screen. Components nest like HTML tags.","react"],
["jsx","JSX","JSX","HTML-like syntax inside JavaScript that the build step turns into function calls.","react",true],
["props","Props","props?","The inputs a parent passes to a component. Read-only.","react"],
["one-way-data-flow","One-way data flow","one-way data flow","Data goes down from parent to child as props; children report back by calling functions passed down.","react"],
["state","State","state","Data a component keeps and can change. Changing it makes React render the component again.","react"],
["usestate","useState","useState","The hook that gives a component one piece of state and a function to change it.","react",true],
["render","Render","renders?|rendering|rendered","React calling your component function to find out what the screen should look like.","react"],
["updater-function","Updater function","updater (?:function|form)","Passing a function to a state setter, setCount(c => c + 1), so it works from the latest value.","react"],
["batching","Batching","batching","React grouping several state changes into one render.","react"],
["key","Key","keys?","A stable, unique id on each item of a list, so React can match items between renders.","react"],
["fragment","Fragment","fragments?","An empty wrapper, <>…</>, for returning several elements without adding a tag to the page.","react"],
["controlled-component","Controlled component","controlled components?","An input whose value is held in React state and updated on every change.","react"],
["lifting-state","Lifting state up","lifting state(?: up)?","Moving state to the closest shared parent so several children can use it.","react"],
["derived-state","Derived state","derived state","A value worked out from props or state during render, not stored separately.","react"],
/* hooks */
["hook","Hook","hooks?","A function starting with 'use' that connects a component to something React manages, such as state or an effect.","hooks"],
["rules-of-hooks","Rules of hooks","rules of hooks","Call hooks only at the top level, and only from components or custom hooks. React identifies them by call order.","hooks"],
["side-effect","Side effect","side effects?","Anything that touches the world outside rendering: a network call, a timer, a subscription.","hooks"],
["useeffect","useEffect","useEffect","The hook that runs a side effect after the screen has updated.","hooks",true],
["dependency-array","Dependency array","dependency array","The list after an effect that says which values, when changed, make it run again.","hooks"],
["exhaustive-deps","exhaustive-deps","exhaustive-deps","The lint rule that checks an effect lists every value it reads.","hooks"],
["cleanup-function","Cleanup function","cleanup(?: function)?","The function an effect returns. React runs it before the next run and when the component is removed.","hooks"],
["strict-mode-react","Strict Mode (React)","Strict Mode","A development-only wrapper that runs effects twice to expose missing cleanup.","hooks",true],
["stale-closure","Stale closure","stale closures?","A function that still remembers a value from an old render.","hooks"],
["race-condition-ui","Race condition","race conditions?","Two requests in flight where the older answer arrives last and overwrites the newer one.","hooks"],
["abortcontroller","AbortController","AbortController","A browser object for cancelling a fetch that's no longer wanted.","hooks",true],
["ref","Ref","refs?|useRef","A box that keeps a value between renders without causing a render. Also how you reach a real page element.","hooks"],
["custom-hook","Custom hook","custom hooks?","Your own function starting with 'use' that packages reusable stateful logic.","hooks"],
["debounce","Debounce","debounc(?:e|ed|ing)","Waiting until rapid events stop for a moment before acting, such as searching only after typing pauses.","hooks"],
["event-handler","Event handler","event handlers?","The function that runs when the user does something, such as onClick.","hooks"],
/* render */
["virtual-dom","Virtual DOM","virtual DOM","The light tree of plain objects that describes the screen, produced by rendering.","render"],
["reconciliation","Reconciliation","reconciliation","React comparing the new tree with the previous one to find what changed.","render"],
["commit","Commit","commit(?:s|ted)?","The step where React applies the changes to the real page.","render"],
["re-render","Re-render","re-renders?|re-rendering","A component function being called again. Happens when its state, its parent or a context it reads changes.","render"],
["memoization","Memoization","memoi[sz]ation|useMemo|useCallback","Keeping a previous result or function so it isn't recreated when its inputs haven't changed.","render"],
["react-memo","memo","memo","Wrapping a component so it skips rendering when its props are the same as last time.","render",true],
["react-compiler","React Compiler","React Compiler","A build tool that adds memoization automatically, if components follow React's rules.","render",true],
["prop-drilling","Prop drilling","prop drilling","Passing a prop through layers that don't use it, to reach a deep child.","render"],
["context","Context","contexts?|useContext","A way for a parent to provide a value that any component below can read directly.","render"],
["client-state","Client state","client state","State that belongs to the screen: filter text, open tab, a form draft.","render"],
["server-state","Server state","server state","A local copy of data that lives on the server. It can go stale and needs caching and refetching.","render"],
["tanstack-query","TanStack Query","TanStack Query","A library that fetches, caches and refreshes server state and gives loading and error flags.","render",true],
["profiler","Profiler","Profiler","The React DevTools tab that records which components rendered, how long they took and why.","render",true],
["virtualization","Virtualization","virtuali[sz]ation","Drawing only the list rows currently on screen.","render"],
["code-splitting","Code splitting","code splitting","Breaking the JavaScript download into pieces loaded on demand.","render"],
["error-boundary","Error boundary","error boundar(?:y|ies)","A component that catches rendering errors below it and shows a fallback.","render"],
/* modern */
["concurrent-rendering","Concurrent rendering","concurrent rendering","React's ability to pause, resume or drop a render so urgent updates aren't blocked.","modern"],
["transition","Transition","transitions?|useTransition|startTransition","Marking a state update as non-urgent so it can be interrupted.","modern"],
["suspense","Suspense","Suspense","A wrapper that shows a fallback while the components inside aren't ready.","modern",true],
["csr","Client-side rendering","client-side rendering|CSR","The browser builds the screen from JavaScript.","modern"],
["ssr","Server-side rendering","server-side rendering|SSR","The server runs the components and sends ready HTML.","modern"],
["hydration","Hydration","hydration","The browser attaching event handlers to HTML that the server already rendered.","modern"],
["server-component","Server Component","(?:React )?Server Components?","A component that runs only on the server. Its code isn't sent to the browser, and it has no state or effects.","modern",true],
["client-component","Client Component","Client Components?","A component that runs in the browser and can use state, effects and events. Marked with \"use client\".","modern",true],
["action","Action","Actions?","In React 19, an async function that handles a form submit, with pending and error handling built in.","modern",true],
["optimistic-update","Optimistic update","optimistic updates?|useOptimistic","Showing the expected result straight away, and rolling back if the server refuses.","modern"],
["same-origin-policy","Same-origin policy","same-origin policy|origins?","The browser rule that a page can't read responses from a different scheme, host or port unless allowed.","modern"],
["cors","CORS","CORS","Response headers by which an API tells the browser which other origins may read it.","modern",true],
["preflight","Preflight","preflight","The OPTIONS request the browser sends first to ask whether a cross-origin call is allowed.","modern"],
["xss","XSS","XSS","Cross-site scripting: an attacker's script running inside your page.","modern",true],
["csrf","CSRF","CSRF","Cross-site request forgery: another site triggering a request that carries your cookies.","modern",true],
["httponly-cookie","HttpOnly cookie","HttpOnly","A cookie that page scripts can't read, so XSS can't steal it.","modern",true],
["react-testing-library","React Testing Library","React Testing Library","A test library that drives components the way a user would: by role, label and text.","modern",true],
["accessibility","Accessibility","accessibility|a11y","Making the page usable with a keyboard and a screen reader.","modern"],
["vite","Vite","Vite","A build tool and dev server commonly used to start a React project.","modern",true]
];

const CARDS = [
/* js */
{id:"j01",m:"js",q:"const vs let?",a:["const can't be reassigned; let can. Use const by default.","const doesn't freeze an object: its fields can still change."]},
{id:"j02",m:"js",q:"What is a closure? Give a use.",a:["A function plus the outside variables it remembers from where it was created.","Uses: private state (a counter), callbacks and event handlers that need data from their surroundings."]},
{id:"j03",m:"js",q:"== vs ===?",a:["=== compares value and type. == converts types first, which gives surprises (0 == \"\" is true). Always use ===."]},
{id:"j04",m:"js",q:"Are {a:1} and {a:1} equal with ===?",a:["No. For objects === asks whether they're the same object, not whether the fields match."]},
{id:"j05",m:"js",q:"JavaScript has one thread. How does it handle a network call without freezing?",a:["It hands the call to the browser and carries on. When the answer arrives, a callback is queued, and the event loop runs it once the current code has finished."]},
{id:"j06",m:"js",q:"Order of output: log A; setTimeout(log B, 0); Promise.resolve().then(log C); log D.",a:["A, D, C, B.","Plain code first, then promise callbacks (microtasks), then timers."]},
{id:"j07",m:"js",q:"Does fetch reject on a 500 response?",a:["No. It only rejects on a network failure. Check res.ok or res.status yourself."]},
{id:"j08",m:"js",q:"Three independent API calls, awaited one after another. What's wrong and what's the fix?",a:["They run in a row, so the times add up.","Start all three, then await Promise.all([...]). Use Promise.allSettled if one failing shouldn't fail the lot."]},
{id:"j09",m:"js",q:"How do you add an item to an array without changing the original?",a:[{code:"const more = [...orders, newOrder];"},"The spread makes a new array. push() changes the old one in place."]},
{id:"j10",m:"js",q:"null vs undefined?",a:["undefined: never given a value. null: set to 'nothing' on purpose.","?? gives a default for either; ?. stops safely on either."]},
{id:"j11",m:"js",q:"What does 'this' problem do arrow functions avoid?",a:["An arrow function has no 'this' of its own; it uses the one from where it was written. Ordinary functions get 'this' from how they're called, which breaks when a method is passed as a callback."]},
/* ts */
{id:"t01",m:"ts",q:"Does TypeScript check types at runtime?",a:["No. Types are removed at compile time. Data from an API or JSON.parse isn't checked unless you validate it in code (for example with Zod)."]},
{id:"t02",m:"ts",q:"interface or type?",a:["Both describe object shapes. A type alias is needed for unions; an interface can be extended and re-opened. Pick one convention per codebase."]},
{id:"t03",m:"ts",q:"What is structural typing?",a:["Types match by shape. Any object with the right fields fits, with no 'implements'. Java matches by declared name."]},
{id:"t04",m:"ts",q:"Model a screen that's loading, failed, or showing orders.",a:[{code:"type State =\n  | { kind: \"loading\" }\n  | { kind: \"error\"; message: string }\n  | { kind: \"ready\"; orders: Order[] };"},"A discriminated union: impossible mixes (loading and error together) can't be written."]},
{id:"t05",m:"ts",q:"any vs unknown?",a:["any switches checking off and spreads. unknown accepts anything but must be narrowed before use. Prefer unknown for outside data."]},
{id:"t06",m:"ts",q:"What is narrowing?",a:["Checking a union value (typeof, in, a tag field, a null check) so that inside the check TypeScript knows the exact type."]},
{id:"t07",m:"ts",q:"What does 'as Order' do?",a:["It's a type assertion: the compiler takes your word. Nothing is checked or converted at runtime."]},
{id:"t08",m:"ts",q:"Create-request type: an Order without its id. How?",a:[{code:"type NewOrder = Omit<Order, \"id\">;"},"Derived from Order, so a field added later is picked up automatically."]},
{id:"t09",m:"ts",q:"How do you make the compiler fail when a new case is added to a union but not handled?",a:["In the switch's default branch, assign the value to a variable of type never. If a case is unhandled, that line stops compiling."]},
{id:"t10",m:"ts",q:"What does strict mode add that matters most?",a:["strictNullChecks: null and undefined must be in the type and checked before use. Also no implicit any."]},
{id:"t11",m:"ts",q:"Type a function that fetches JSON of any shape the caller names.",a:[{code:"async function getJson<T>(url: string): Promise<T> { … }"},"A generic. Note the JSON still isn't verified to match T."]},
/* react */
{id:"r01",m:"react",q:"What problem does React solve?",a:["Keeping the screen in step with the data. You describe the screen for the current data; React works out and applies the page changes."]},
{id:"r02",m:"react",q:"Props vs state?",a:["Props come from the parent and are read-only. State is kept by the component and changed through its setter, which triggers a render."]},
{id:"r03",m:"react",q:"What is a render?",a:["React calling your component function to get what the screen should look like. It doesn't mean the page changed."]},
{id:"r04",m:"react",q:"After setCount(count + 1), what is count on the next line?",a:["Still the old value. State changes apply in the next render; each render sees a fixed snapshot."]},
{id:"r05",m:"react",q:"setCount(count + 1) twice in one click adds 1. Why, and the fix?",a:["Both lines read the same old count.","Use the updater form: setCount(c => c + 1)."]},
{id:"r06",m:"react",q:"orders.push(o); setOrders(orders); and the screen doesn't update. Why?",a:["Same array object, so React sees no change.","Create a new array: setOrders([...orders, o])."]},
{id:"r07",m:"react",q:"Why does a list need keys, and why not the index?",a:["Keys let React match items between renders.","Indexes shift when items are inserted, removed or sorted, so state and inputs attach to the wrong rows. Use the record's id."]},
{id:"r08",m:"react",q:"{orders.length && <Table />} shows a 0 when empty. Why?",a:["0 is falsy, so && returns 0, and React prints numbers. Write orders.length > 0 && …"]},
{id:"r09",m:"react",q:"Two sibling components need the same value. Where does the state go?",a:["In their closest shared parent, passed down as props (lifting state up)."]},
{id:"r10",m:"react",q:"Should a filtered list be kept in useState?",a:["No. It's derived: calculate it from the list and the filter text during render. A second copy can fall out of step."]},
{id:"r11",m:"react",q:"Controlled vs uncontrolled input?",a:["Controlled: React state holds the value, updated on each change. Uncontrolled: the input holds it and you read it when needed.","Controlled for live validation or filtering; uncontrolled or a form library for big forms."]},
{id:"r12",m:"react",q:"How does a child tell its parent something happened?",a:["The parent passes a function as a prop and the child calls it. Data down, events up."]},
/* hooks */
{id:"h01",m:"hooks",q:"The two rules of hooks, and why?",a:["Only at the top level; only in components or custom hooks.","React tells hooks apart by call order, so the order must be the same on every render."]},
{id:"h02",m:"hooks",q:"When does useEffect run?",a:["After the render is on screen. Again when a value in its dependency array changes. Its cleanup runs before each re-run and on removal."]},
{id:"h03",m:"hooks",q:"[] vs no dependency array?",a:["[]: once after the first render. No array: after every render."]},
{id:"h04",m:"hooks",q:"An effect sets state and the page loops forever. Likely cause?",a:["The effect depends on the state it sets, or has no dependency array, or depends on an object or function recreated on every render."]},
{id:"h05",m:"hooks",q:"Why does my effect run twice in development?",a:["Strict Mode runs it, cleans it up and runs it again to expose missing cleanup. It doesn't happen in production."]},
{id:"h06",m:"hooks",q:"setInterval inside useEffect with []; the counter stops at 1. Why?",a:["Stale closure: the timer's function remembers count from the first render.","Fix: setCount(c => c + 1), or add count to the dependencies."]},
{id:"h07",m:"hooks",q:"User switches account A to B quickly; A's orders show under B. What happened and the fix?",a:["A race: A's response arrived after B's.","In the effect's cleanup, ignore or abort the old request (AbortController), or use a data library."]},
{id:"h08",m:"hooks",q:"useRef vs useState?",a:["Changing a ref doesn't render. Use a ref for page elements and for values the screen doesn't show (a timer id). If the screen must update, use state."]},
{id:"h09",m:"hooks",q:"Do two components using the same custom hook share state?",a:["No. They share the logic; each call gets its own state."]},
{id:"h10",m:"hooks",q:"Name two things that shouldn't be in an effect.",a:["Values you can calculate from props and state (do it in render).","Work caused by a user action (do it in the event handler)."]},
{id:"h11",m:"hooks",q:"A search box calls the API on every keystroke. Fix?",a:["Debounce: wait until typing pauses (about 300 ms) before calling. Also cancel or ignore older requests."]},
/* render */
{id:"p01",m:"render",q:"Name three things that make a component render.",a:["Its state changed, its parent rendered, or a context it reads changed."]},
{id:"p02",m:"render",q:"Parent renders; child's props are identical. Does the child render?",a:["Yes, by default. Only memo skips it."]},
{id:"p03",m:"render",q:"What is reconciliation?",a:["Comparing the new tree of elements with the previous one to find the smallest set of page changes, which are then committed."]},
{id:"p04",m:"render",q:"A child wrapped in memo still renders every time. Why?",a:["A prop is a new object or function on each parent render (written inline), so === fails.","Stabilise it with useMemo or useCallback, or pass simple values."]},
{id:"p05",m:"render",q:"useMemo vs useCallback?",a:["useMemo keeps a calculated value. useCallback keeps a function object. Both until their dependencies change."]},
{id:"p06",m:"render",q:"With the React Compiler, do you still write useMemo?",a:["Mostly not for performance: it memoizes automatically if components follow the rules. You still need to know why renders happen, and many codebases don't use it yet."]},
{id:"p07",m:"render",q:"Downside of Context?",a:["Every component reading it re-renders when the value changes. Keep fast-changing data out of a wide context, or split contexts."]},
{id:"p08",m:"render",q:"Client state vs server state?",a:["Client state belongs to the screen (filter text, open tab): useState or a small store.","Server state is a copy of server data that can go stale: a data library such as TanStack Query handles caching, refetching and errors."]},
{id:"p09",m:"render",q:"A table of 10,000 rows scrolls badly. Fix?",a:["Virtualization: render only the rows on screen. Confirm with the Profiler first."]},
{id:"p10",m:"render",q:"How do you find out why a page is slow?",a:["Record with the React DevTools Profiler: which components rendered, how long, and why. Then fix the cause: move state down, memoize, virtualize or split code."]},
{id:"p11",m:"render",q:"What does an error boundary catch, and what doesn't it?",a:["Errors thrown while rendering components below it.","Not errors in event handlers or async code; use try/catch there."]},
/* modern */
{id:"n01",m:"modern",q:"What does a transition do?",a:["Marks a state update as non-urgent so React can interrupt it for urgent input such as typing. It doesn't make the work faster."]},
{id:"n02",m:"modern",q:"What is Suspense for?",a:["Showing a fallback while the components inside aren't ready (lazy code, or data through a supporting library). Pair it with an error boundary."]},
{id:"n03",m:"modern",q:"CSR vs SSR?",a:["CSR: the browser builds the page from JavaScript; simple, slower first view.","SSR: the server sends ready HTML, then the browser hydrates it; faster first view, more moving parts."]},
{id:"n04",m:"modern",q:"What is hydration?",a:["The browser attaching event handlers and state to HTML the server already rendered. A mismatch between the two causes warnings and rework."]},
{id:"n05",m:"modern",q:"Can a Server Component use useState or onClick?",a:["No. It runs only on the server. State, effects and events need a Client Component (\"use client\")."]},
{id:"n06",m:"modern",q:"Why use Server Components?",a:["They fetch data directly on the server and send no component code to the browser, so less JavaScript is downloaded."]},
{id:"n07",m:"modern",q:"Name two React 19 additions for forms.",a:["Actions with useActionState (pending and result handled for you), useFormStatus, and useOptimistic for instant feedback with rollback."]},
{id:"n08",m:"modern",q:"The browser console shows a CORS error calling your Spring API. Where is the fix?",a:["On the API: it must send the Access-Control-Allow-Origin header for the page's origin (Spring CORS configuration). CORS is enforced by the browser, not by React code."]},
{id:"n09",m:"modern",q:"When does the browser send a preflight?",a:["Before a cross-origin request that isn't 'simple': for example a JSON content type, a custom header such as Authorization, or PUT and DELETE. It's an OPTIONS request."]},
{id:"n10",m:"modern",q:"localStorage or cookie for a token?",a:["localStorage is readable by any script, so XSS steals it.","An HttpOnly, Secure, SameSite cookie can't be read by scripts; add CSRF protection because cookies are sent automatically."]},
{id:"n11",m:"modern",q:"How does React protect against XSS, and where's the hole?",a:["It escapes values printed with {}.","dangerouslySetInnerHTML inserts raw HTML: never pass it unsanitised user content."]},
{id:"n12",m:"modern",q:"How should a component test find a button?",a:["By role and accessible name, as a user or screen reader would: getByRole(\"button\", { name: \"Cancel\" }). Not by CSS class or test internals."]}
];
