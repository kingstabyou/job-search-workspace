/* Low-level design from zero, in Java. Running example: a parking lot, then an expense-sharing app.
   General knowledge only: nothing here is a claim about anyone's work. */
const DECK = {
  key: "lld",
  title: "Low-Level Design",
  eyebrow: "Class design rounds · in Java",
  h1: "Low-Level Design",
  search: "strategy, cohesion, lock…",
  intro: [
    "<b>Read the seven lessons in order.</b> They build one design step by step: a parking lot. About 10 minutes each.",
    "<b>After each lesson, practise its cards.</b> Say the answer aloud before you flip.",
    "<b>Then do a timed case at a desk.</b> Ask your AI assistant: 'run my low-level design mock'. Design skills only stick when you've typed the classes yourself."
  ],
  more: [
    {h: "What this round looks like", items: [
      "<b>Class-design discussion (45 min):</b> 'Design a parking lot.' You talk, sketch classes and interfaces, and write the key methods.",
      "<b>Machine coding (60 to 90 min):</b> the same kind of problem, but you must hand in code that runs, usually with a few tests. Then the interviewer changes a requirement.",
      "<b>Online assessment:</b> some banks open with a short class-design exercise before any interview.",
      "It is not system design. No servers, queues or databases unless asked. It's about classes inside one program."
    ]},
    {h: "What gets marked", items: [
      "Did you ask what's in and out of scope before designing?",
      "Does each class have one clear job, with sensible names?",
      "Can a new rule (a new vehicle type, a new pricing plan) be added without editing five classes?",
      "Does the core path actually work, and did you test or dry-run it?",
      "Did you spot where two threads could collide, when asked?"
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'run my low-level design mock'</b> for a 45-minute case with a rubric (parking lot variants, Splitwise, elevator, vending machine, in-memory queue). The cases are in <code>low-level-design/cases.md</code>.", href: "", label: ""}
};

const MODS = [
  {id:"round", name:"How the round works", short:"The round", min:7, sum:"What you're asked, the 45-minute routine, and the questions to ask first."},
  {id:"model", name:"From words to classes", short:"Modelling", min:10, sum:"Finding the classes in a problem statement and giving each one job."},
  {id:"solid", name:"The principles asked by name", short:"SOLID", min:10, sum:"SOLID, coupling and cohesion, each shown on the parking lot."},
  {id:"patterns", name:"Five patterns, by use", short:"Patterns", min:11, sum:"Strategy, factory, observer, state and builder: the problem each one solves."},
  {id:"park", name:"The parking lot, end to end", short:"Parking lot", min:10, sum:"From requirements to working code, then a change request."},
  {id:"safe", name:"Making it thread-safe", short:"Thread safety", min:9, sum:"Two cars, one spot: finding the race and closing it without locking everything."},
  {id:"split", name:"A second problem, and machine coding", short:"Splitwise", min:10, sum:"An expense-sharing app, the routine for a coded round, and how other problems map."}
];

const LESSONS = {
round: [
 {h:"What you're being asked", b:[
  "The interviewer says one sentence: 'Design a parking lot.' Nothing else. Your job is to turn that into a set of Java classes that work together: what the classes are, what each one knows, what each one does, and how they call each other.",
  "This is <b>low-level design</b>, often shortened to LLD or called object-oriented design. System design asks which servers and databases you need. This asks what the code inside one program looks like.",
  {ex:"The sentence is vague on purpose. A candidate who starts typing classes straight away has already lost marks. The first five minutes are questions."}], w:["lld"]},
 {h:"A routine for 45 minutes", b:[
  "Follow the same steps every time, and say them aloud so the interviewer can follow.",
  {ul:[
   "<b>Clarify (5 min).</b> What must it do? What's out of scope?",
   "<b>Name the main things (5 min).</b> The classes, and one line on each.",
   "<b>Walk the main flow (5 min).</b> 'A car arrives, we find a spot, we issue a ticket.' Which class calls which?",
   "<b>Write the core code (15 to 20 min).</b> The interfaces and the one or two methods that matter.",
   "<b>Extend (5 min).</b> Show where a new rule would plug in.",
   "<b>Check (5 min).</b> Dry-run one case; name the edge cases and where threads could collide."]},
  {ex:"You won't finish everything. That's expected. Finishing the main flow cleanly beats half-finishing ten features."}], w:[]},
 {h:"The questions to ask first", b:[
  "The things the system must do are its <b>functional requirements</b>. For the parking lot, ask:",
  {ul:[
   "What vehicle types? Cars only, or motorbikes and trucks too?",
   "One floor or several? Different spot sizes?",
   "How is the price worked out: per hour, flat, different by vehicle?",
   "Do we handle payment, or only work out the amount?",
   "One entry gate or many at once? (This decides whether threads matter.)"]},
  "Then say what you'll leave out: 'I'll skip reservations, user accounts and the payment gateway.' Stating the <b>scope</b> is a mark in itself.",
  {ex:"Write the agreed list at the top of the editor as comments. You'll check your design against it at the end."}], w:["functional-requirements","scope"]},
 {h:"Start simple, then grow", b:[
  "Don't design for every feature you can imagine. Build the smallest version that does the main job, then show how it would grow. Building things 'in case' is over-engineering, and interviewers mark it down as much as a messy design. The short name for the rule is <b>YAGNI</b>: you aren't gonna need it.",
  "The balance to strike: write the simple version, but put a seam where change is likely. Pricing rules will change, so pricing sits behind an interface. The number of wheels on a car won't, so don't model it.",
  {ex:"A useful line to say: 'I'll hard-code hourly pricing behind an interface for now, so a new plan is a new class, not an edit.'"}], w:["yagni"]},
 {h:"How to talk while you design", b:[
  {ul:[
   "<b>Say the decision and the reason.</b> 'Spot is its own class because it has state: free or taken.'",
   "<b>Name the alternative you rejected.</b> 'I could use inheritance for vehicle types, but an enum is enough until they behave differently.'",
   "<b>Check in.</b> 'Does this level of detail work, or should I go deeper on pricing?'",
   "<b>Park, don't hide.</b> 'I'm ignoring concurrency for now and will come back to it.'"]},
  {ex:"The interviewer is marking how you think. A silent correct answer scores lower than a narrated, slightly imperfect one."}], w:[]}
],

model: [
 {h:"Find the nouns", b:[
  "Read the requirements and underline the things. 'A <u>vehicle</u> enters the <u>lot</u>, gets a <u>ticket</u> and parks in a <u>spot</u> on a <u>floor</u>. On exit it pays a <u>fee</u>.'",
  "Each important noun is a candidate class. A class that stands for a real thing in the problem, with its own identity, is an <b>entity</b>: a particular spot, a particular ticket.",
  {code:"class ParkingLot { }\nclass Floor { }\nclass Spot { }\nclass Vehicle { }\nclass Ticket { }"},
  {ex:"Not every noun earns a class. 'Fee' is just a number worked out at exit; it can be a return value. Ask: does it have data and behaviour of its own? If not, leave it as a field."}], w:["entity"]},
 {h:"Find the verbs", b:[
  "Now underline the actions: <u>park</u>, <u>leave</u>, <u>find a free spot</u>, <u>work out the fee</u>. Each one becomes a method. The question is: on which class?",
  "Put a method on the class that holds the data it needs. A spot knows whether it's free, so <code>isFree()</code> and <code>assign(vehicle)</code> belong on <code>Spot</code>. The lot knows all its floors, so <code>park(vehicle)</code> belongs on <code>ParkingLot</code>.",
  {ex:"The trap is a 'manager' class that does everything while the other classes are just bags of fields with getters. Data and the behaviour on that data should sit together. That's <b>encapsulation</b>: a class guards its own data and exposes actions, not fields."}], w:["encapsulation"]},
 {h:"One class, one job", b:[
  "Give each class a single responsibility you can say in one sentence without the word 'and'.",
  {ul:[
   "<code>Spot</code>: knows its size and whether it's taken.",
   "<code>Ticket</code>: records which vehicle took which spot, and when.",
   "<code>PricingPolicy</code>: turns a parked duration into an amount.",
   "<code>ParkingLot</code>: coordinates parking and leaving."]},
  "A class with one clear job has high <b>cohesion</b>: everything in it belongs together. If <code>ParkingLot</code> also formatted receipts and sent emails, a change to email wording would mean editing the class that assigns spots.",
  {ex:"Test: 'What does this class do?' If the honest answer has two unrelated parts, split it."}], w:["cohesion"]},
 {h:"Small fixed sets and plain values", b:[
  "Some things are just a fixed list of options. Use an <b>enum</b>.",
  {code:"enum VehicleType { MOTORBIKE, CAR, TRUCK }\nenum SpotSize    { SMALL, MEDIUM, LARGE }"},
  "Some things are values with no identity: an amount of money, a time span. Two of them are equal if their contents are equal. That's a <b>value object</b>, and in modern Java a <code>record</code> is the natural way to write one. Make it immutable.",
  {code:"record Money(long cents) {\n  Money plus(Money other) { return new Money(cents + other.cents); }\n}"},
  {ex:"Never use <code>double</code> for money: 0.1 + 0.2 isn't 0.3. Use whole cents in a <code>long</code>, or <code>BigDecimal</code>. Interviewers at banks watch for this."}], w:["enum","value-object"]},
 {h:"How classes relate", b:[
  "Two relationships cover nearly everything.",
  {ul:[
   "<b>Has-a</b>: a lot has floors, a floor has spots, a ticket has a vehicle. One object holds a reference to another. This is <b>composition</b>.",
   "<b>Is-a</b>: a <code>Car</code> is a <code>Vehicle</code>. One class extends another. This is <b>inheritance</b>."]},
  "Beginners reach for inheritance first. Prefer composition. Inheritance ties the child to the parent's inner details, and a class can only extend one parent.",
  {ex:"For vehicles: if a car and a truck differ only in which spot size they need, a <code>type</code> field with an enum is enough. Create subclasses only when the types genuinely <i>behave</i> differently. The phrase to quote is 'composition over inheritance'."}], w:["composition","inheritance"]},
 {h:"Interfaces where things will change", b:[
  "An <b>interface</b> says what something can do without saying how. Put one wherever you expect more than one way of doing the job, now or later.",
  {code:"interface PricingPolicy {\n  Money priceFor(Ticket ticket, Instant exitTime);\n}\n\ninterface SpotFinder {\n  Optional<Spot> find(VehicleType type);\n}"},
  "<code>ParkingLot</code> holds a <code>PricingPolicy</code> and calls it. It doesn't know or care whether pricing is hourly or flat. Calling different implementations through one type is <b>polymorphism</b>.",
  {ex:"Don't put an interface on everything. <code>Spot</code> and <code>Ticket</code> have one sensible form; an interface there is noise."}], w:["interface","polymorphism"]},
 {h:"Rules that must always hold", b:[
  "Some facts must be true at all times: a spot holds at most one vehicle; a ticket's exit time is after its entry time; a balance in a wallet never goes below zero. Such a rule is an <b>invariant</b>.",
  "Protect each invariant inside the class that owns the data, so no caller can break it.",
  {code:"class Spot {\n  private Vehicle current;              // null means free\n  boolean assign(Vehicle v) {\n    if (current != null) return false;  // the rule lives here\n    current = v;\n    return true;\n  }\n  void release() { current = null; }\n}"},
  {ex:"If <code>current</code> were public, any code could put a second car in the spot. Private fields plus methods that check the rule are what make a design safe to change later."}], w:["invariant"]}
],

solid: [
 {h:"Five letters interviewers ask for", b:[
  "<b>SOLID</b> is five design principles, one per letter. You'll be asked to name them and, at senior level, to show one in your own design. The next steps take them one at a time on the parking lot.",
  {ul:[
   "<b>S</b>: single responsibility",
   "<b>O</b>: open for extension, closed for modification",
   "<b>L</b>: Liskov substitution",
   "<b>I</b>: interface segregation",
   "<b>D</b>: dependency inversion"]},
  {ex:"Don't recite definitions. Say the problem each one prevents, then point at a class. 'Pricing is behind an interface, so adding weekend rates doesn't touch ParkingLot. That's open-closed.'"}], w:["solid"]},
 {h:"S: one reason to change", b:[
  "The <b>single responsibility principle</b>: a class should have one reason to change. You met it as 'one class, one job'.",
  "The sharper version asks <i>who</i> would ask for a change. Finance changes pricing. Operations changes how spots are assigned. If both live in one class, two unrelated requests edit the same file and can break each other.",
  {ex:"Common misreading: 'a class should have one method'. No. <code>Spot</code> has several methods, and they all serve one job."}], w:["srp"]},
 {h:"O: add, don't edit", b:[
  "The <b>open-closed principle</b>: you should be able to add new behaviour by writing new code, not by editing code that already works.",
  {code:"// Closed design: every new plan edits this method\nMoney price(Ticket t) {\n  if (plan == HOURLY) { ... }\n  else if (plan == FLAT) { ... }\n  else if (plan == WEEKEND) { ... }   // and again next month\n}\n\n// Open design: a new plan is a new class\nclass WeekendPricing implements PricingPolicy { ... }"},
  {ex:"A long <code>if/else</code> or <code>switch</code> on a type, repeated in several places, is the smell. One <code>switch</code> in one place is fine. Don't hide every <code>if</code> behind an interface."}], w:["ocp"]},
 {h:"L: a subclass must keep the promise", b:[
  "The <b>Liskov substitution principle</b>: anywhere the code expects a parent type, you must be able to pass a child and have it still work. A subclass may do more, never less.",
  "Suppose <code>Vehicle</code> has <code>plugIn()</code> for charging, and <code>PetrolCar extends Vehicle</code> throws an exception from it. Code that loops over vehicles and plugs them in now crashes. The subclass broke the parent's promise.",
  {ex:"The textbook case is <code>Square extends Rectangle</code>: setting the width of a square silently changes its height, which surprises code written for rectangles. The fix is usually not to inherit: give only chargeable vehicles a <code>Chargeable</code> interface."}], w:["lsp"]},
 {h:"I: small interfaces", b:[
  "The <b>interface segregation principle</b>: don't force a class to implement methods it doesn't need. Prefer several small interfaces to one big one.",
  {code:"// Too wide: a motorbike spot must fake charge()\ninterface SpotOps { boolean assign(Vehicle v); void release(); void charge(); }\n\n// Split by what callers need\ninterface Assignable { boolean assign(Vehicle v); void release(); }\ninterface Charging   { void charge(); }"},
  {ex:"The sign you've broken it: methods that are empty or throw 'not supported'."}], w:["isp"]},
 {h:"D: depend on the interface", b:[
  "The <b>dependency inversion principle</b>: important code should depend on an interface, not on a specific class that does the detail work.",
  {code:"class ParkingLot {\n  private final PricingPolicy pricing;      // an interface\n  private final SpotFinder finder;\n  ParkingLot(PricingPolicy pricing, SpotFinder finder) {\n    this.pricing = pricing;\n    this.finder = finder;\n  }\n}"},
  "The lot doesn't create its own pricing with <code>new HourlyPricing()</code>. It's handed one through the constructor. Passing in what a class needs, instead of letting it build it, is <b>dependency injection</b>. Spring does this for you; here you do it by hand.",
  {ex:"The payoff you can state: in a test, you pass a fake pricing policy that always returns 5.00, and test the lot without real pricing rules."}], w:["dip","dependency-injection"]},
 {h:"Coupling: how much one class knows about another", b:[
  "<b>Coupling</b> is how much a class depends on the details of another. With tight coupling, a change in one forces a change in the other.",
  {code:"// Tight: reaches through three objects\nlot.getFloor(2).getSpots().get(14).setVehicle(car);\n\n// Loose: ask the owner to do it\nlot.park(car);"},
  "The first line knows the lot has floors, floors have a list, and spots have a setter. Change any of those and this line breaks. The second line knows only that a lot can park a car. The rule against long chains like the first is the <b>Law of Demeter</b>: talk to your direct neighbours only.",
  {ex:"The pair to quote: aim for <b>high cohesion</b> inside a class and <b>low coupling</b> between classes."}], w:["coupling","law-of-demeter"]}
],

patterns: [
 {h:"What a pattern is", b:[
  "A <b>design pattern</b> is a named, well-known answer to a problem that keeps coming up. The value of the name is speed: say 'strategy' and the interviewer knows the shape.",
  "There are 23 classic ones. In low-level design rounds, five do most of the work. For each, learn the <i>problem</i> first. Naming a pattern where there's no problem is a mark against you.",
  {ex:"Order to speak in: 'Pricing rules will vary, so I'll put them behind an interface and pick one at start-up. That's the strategy pattern.' Problem first, name last."}], w:["design-pattern"]},
 {h:"Strategy: swap the rule", b:[
  "<b>Problem:</b> one job can be done several ways, and the way may change: pricing by the hour or flat; finding the nearest spot or the first free one.",
  "<b>Answer:</b> an interface for the job, one class per way, and the main class holds whichever one it's given. This is the <b>strategy pattern</b>.",
  {code:"class HourlyPricing implements PricingPolicy {\n  public Money priceFor(Ticket t, Instant exit) {\n    long hours = Math.max(1, Duration.between(t.entry(), exit).toHours() + 1);\n    return new Money(hours * 300);\n  }\n}\nclass FlatPricing implements PricingPolicy {\n  public Money priceFor(Ticket t, Instant exit) { return new Money(1500); }\n}"},
  {ex:"It's the pattern you'll use most. It's also open-closed and dependency inversion in action, so one example covers three questions."}], w:["strategy"]},
 {h:"Factory: one place that decides what to create", b:[
  "<b>Problem:</b> the code that needs an object shouldn't have to know which exact class to build, or how.",
  "<b>Answer:</b> a method whose job is to create and return the right object. That's a <b>factory</b>.",
  {code:"class PricingFactory {\n  static PricingPolicy forPlan(String plan) {\n    return switch (plan) {\n      case \"HOURLY\" -> new HourlyPricing();\n      case \"FLAT\"   -> new FlatPricing();\n      default -> throw new IllegalArgumentException(\"Unknown plan: \" + plan);\n    };\n  }\n}"},
  "The <code>switch</code> on type still exists, but in exactly one place. Everything else just asks the factory.",
  {ex:"Use it when creation involves a choice or several steps. For a plain <code>new Ticket(...)</code>, a factory adds nothing."}], w:["factory"]},
 {h:"Observer: tell whoever is listening", b:[
  "<b>Problem:</b> when a spot frees up, the display board at the entrance should update. Tomorrow a phone app should too. The lot shouldn't have to know about each of them.",
  "<b>Answer:</b> the lot keeps a list of listeners that share one interface, and calls them all when something happens. That's the <b>observer pattern</b>.",
  {code:"interface LotListener { void spotsChanged(int freeSpots); }\n\nclass ParkingLot {\n  private final List<LotListener> listeners = new ArrayList<>();\n  void addListener(LotListener l) { listeners.add(l); }\n  private void notifyListeners() {\n    for (LotListener l : listeners) l.spotsChanged(freeCount());\n  }\n}"},
  {ex:"It's the in-program version of publish and subscribe. Adding the phone app is a new class that registers itself; the lot isn't edited."}], w:["observer"]},
 {h:"State: behaviour depends on the stage", b:[
  "<b>Problem:</b> an object moves through stages, and what it may do depends on the stage. A ticket is ACTIVE, then PAID, then CLOSED. You can't pay twice or leave unpaid. A vending machine is idle, has money, or is dispensing.",
  "<b>Simple answer:</b> an enum for the stage, and each method checks it.",
  {code:"void pay() {\n  if (status != Status.ACTIVE) throw new IllegalStateException(\"Not payable: \" + status);\n  status = Status.PAID;\n}"},
  "<b>Full answer:</b> when each stage has a lot of its own behaviour, give each stage its own class behind one interface, and let the object hand calls to its current stage. That's the <b>state pattern</b>.",
  {ex:"Start with the enum. Move to state classes only when the <code>if (status == …)</code> checks multiply. Draw the stages and allowed moves first; that drawing is a <b>state machine</b>."}], w:["state-pattern","state-machine"]},
 {h:"Builder: many optional parts", b:[
  "<b>Problem:</b> an object has many fields, several optional. A constructor with eight parameters is unreadable, and callers mix up the order.",
  "<b>Answer:</b> a helper that takes the parts one named call at a time, then creates the object. That's the <b>builder pattern</b>.",
  {code:"ParkingLot lot = ParkingLot.builder()\n    .floors(3)\n    .spotsPerFloor(50)\n    .pricing(new HourlyPricing())\n    .build();"},
  {ex:"The builder can check everything in <code>build()</code> and return an immutable object. In real code Lombok's <code>@Builder</code> writes it for you. In an interview, mention it; writing one out is rarely worth the minutes."}], w:["builder"]},
 {h:"Singleton, and when a pattern hurts", b:[
  "A <b>singleton</b> is a class with exactly one instance, reachable from anywhere. People use it for 'the' parking lot. Interviewers ask about it mostly to hear the downsides.",
  {ul:[
   "It's hidden global state: any code can reach it, so you can't see who depends on it.",
   "It's hard to test: you can't swap in a fake.",
   "It often isn't true: the company opens a second lot."]},
  "Better: create one instance at start-up and pass it to whoever needs it. If asked to write one, the safe Java form is an enum with one value.",
  {ex:"General rule to state: a pattern is worth its extra classes only when the change it prepares for is likely. Three patterns in a parking lot is plenty."}], w:["singleton"]}
],

park: [
 {h:"Agree the requirements", b:[
  "Put it together. After the questions, you and the interviewer settle on this:",
  {ul:[
   "Several floors; spots are SMALL, MEDIUM or LARGE.",
   "Motorbikes take any spot, cars MEDIUM or LARGE, trucks LARGE only.",
   "On entry: find a spot, issue a ticket. If full, refuse.",
   "On exit: work out the fee by the hour, free the spot.",
   "Out of scope: payment gateway, reservations, accounts.",
   "Several gates, so entry can happen at the same time (handled in lesson 6)."]},
  {ex:"Six lines, written as comments at the top. Everything you design next should trace back to one of them."}], w:[]},
 {h:"The classes", b:[
  {code:"enum VehicleType { MOTORBIKE, CAR, TRUCK }\nenum SpotSize { SMALL, MEDIUM, LARGE }\n\nrecord Vehicle(String plate, VehicleType type) { }\n\nclass Spot {\n  final String id; final SpotSize size;\n  private Vehicle current;\n  boolean fits(VehicleType t) { ... }\n  boolean assign(Vehicle v) { ... }\n  void release() { ... }\n}\n\nrecord Ticket(String id, Vehicle vehicle, Spot spot, Instant entry) { }\n\ninterface PricingPolicy { Money priceFor(Ticket t, Instant exit); }\ninterface SpotFinder    { Optional<Spot> find(VehicleType type); }\n\nclass ParkingLot { Ticket park(Vehicle v); Money leave(String ticketId); }"},
  "Two value records, one entity with state (<code>Spot</code>), two seams where rules vary, and one coordinator. That's the whole shape, and you can say it in thirty seconds.",
  {ex:"Notice what isn't here: no <code>Car</code> and <code>Truck</code> subclasses, no <code>ParkingLotManager</code>, no singleton."}], w:[]},
 {h:"Which vehicle fits which spot", b:[
  "The fitting rule has to live somewhere. Put it on <code>Spot</code>, which owns the size.",
  {code:"boolean fits(VehicleType t) {\n  return switch (t) {\n    case MOTORBIKE -> true;\n    case CAR       -> size != SpotSize.SMALL;\n    case TRUCK     -> size == SpotSize.LARGE;\n  };\n}"},
  "A <code>switch</code> expression over an enum with no <code>default</code> makes the compiler complain if a new vehicle type is added and not handled here. That's a free safety net.",
  {ex:"If the interviewer says the rule will keep changing, move it behind a small interface. Until then, one switch in one place is the simple, correct answer."}], w:[]},
 {h:"Parking and leaving", b:[
  {code:"class ParkingLot {\n  private final SpotFinder finder;\n  private final PricingPolicy pricing;\n  private final Map<String, Ticket> active = new HashMap<>();\n\n  Ticket park(Vehicle v) {\n    Spot spot = finder.find(v.type())\n        .orElseThrow(() -> new LotFullException(v.type()));\n    if (!spot.assign(v)) throw new IllegalStateException(\"Spot taken\");\n    Ticket t = new Ticket(UUID.randomUUID().toString(), v, spot, Instant.now());\n    active.put(t.id(), t);\n    return t;\n  }\n\n  Money leave(String ticketId) {\n    Ticket t = active.remove(ticketId);\n    if (t == null) throw new UnknownTicketException(ticketId);\n    t.spot().release();\n    return pricing.priceFor(t, Instant.now());\n  }\n}"},
  "Walk it aloud: find, claim, record, return. And the failure paths: lot full, unknown ticket, same ticket used twice (the <code>remove</code> returns null the second time).",
  {ex:"<code>Instant.now()</code> inside the method makes time hard to test. Senior touch: pass in a <code>Clock</code>, so a test can say 'three hours later'."}], w:[]},
 {h:"The change request", b:[
  "With ten minutes left the interviewer says: 'Now add electric cars. They need a spot with a charger, and charging costs extra.' This is the real test: how much of your code has to change?",
  {ul:[
   "<b>Spots:</b> add a <code>hasCharger</code> flag to <code>Spot</code>.",
   "<b>Vehicles:</b> add <code>ELECTRIC_CAR</code> to the enum. The compiler points you at <code>fits()</code>.",
   "<b>Finding:</b> the finder prefers charger spots for electric cars. One class changes.",
   "<b>Pricing:</b> a new <code>ChargingSurcharge</code> policy that wraps another policy and adds to its result. <code>ParkingLot</code> is untouched."]},
  {ex:"Wrapping one policy in another to add behaviour is the <b>decorator pattern</b>. Say what stayed the same as loudly as what changed: 'park() and leave() didn't change at all.'"}], w:["decorator"]},
 {h:"Prove it works", b:[
  "Don't end on untested code. In a discussion round, dry-run one case line by line. In a coded round, write two or three tests.",
  {code:"@Test void truckDoesNotFitMediumSpot() {\n  Spot s = new Spot(\"F1-07\", SpotSize.MEDIUM);\n  assertFalse(s.fits(VehicleType.TRUCK));\n}\n\n@Test void leavingFreesTheSpot() {\n  Ticket t = lot.park(new Vehicle(\"ABC-123\", VehicleType.CAR));\n  lot.leave(t.id());\n  assertTrue(t.spot().isFree());\n}"},
  "Then name the edge cases you'd add: full lot, unknown ticket, leaving twice, a stay of zero minutes, a stay across midnight.",
  {ex:"Because pricing and finding are interfaces, each test can pass in a simple fake. Point that out: it's the visible benefit of the design."}], w:[]}
],

safe: [
 {h:"Two cars, one spot", b:[
  "Two gates, two threads, both running <code>park()</code> at the same moment. Follow them:",
  {ul:[
   "Thread A asks the finder for a spot. It gets spot 14.",
   "Thread B asks the finder. Spot 14 still looks free. It gets spot 14 too.",
   "A assigns its car. B assigns its car over the top."]},
  "Two tickets for one spot. This is a <b>race condition</b>: the result depends on how the threads happen to interleave. The specific shape here, looking first and acting later, is called <b>check-then-act</b>. Between the check and the act, the world changed.",
  {ex:"When asked 'is this thread-safe?', don't answer yes or no first. Find the shared data that changes (the spots, the active-ticket map) and walk two threads through it like this."}], w:["race-condition","check-then-act"]},
 {h:"The blunt fix: one lock", b:[
  "Make <code>park()</code> and <code>leave()</code> <code>synchronized</code>. Only one thread at a time can be inside either method on this lot. The race is gone.",
  {code:"synchronized Ticket park(Vehicle v) { ... }\nsynchronized Money leave(String ticketId) { ... }"},
  "A <b>lock</b> is a token only one thread can hold; the others wait. <code>synchronized</code> uses the object's built-in lock. The code between taking and releasing it is the <b>critical section</b>.",
  {ex:"It's correct, and often a fine first answer. The cost: every gate waits for every other gate, even when they're after different spots. Say so before the interviewer does: 'This is safe but coarse. Next I'd narrow the lock.'"}], w:["lock","critical-section"]},
 {h:"The sharper fix: make the claim atomic", b:[
  "The real problem is small: checking a spot is free and taking it must happen as one step that can't be split. An operation like that is <b>atomic</b>.",
  {code:"class Spot {\n  private final AtomicReference<Vehicle> current = new AtomicReference<>();\n  boolean assign(Vehicle v) { return current.compareAndSet(null, v); }\n  void release() { current.set(null); }\n}"},
  "<b>Compare-and-set</b> says: 'if the value is still null, set it to v, and tell me whether that worked', as one indivisible step. If two threads try, exactly one wins.",
  {code:"Ticket park(Vehicle v) {\n  for (Spot s : finder.candidates(v.type())) {\n    if (s.assign(v)) return issueTicket(v, s);   // won the spot\n  }                                                // lost it: try the next one\n  throw new LotFullException(v.type());\n}"},
  {ex:"No lock on the whole lot. Gates only collide when they want the very same spot, and then the loser simply moves on."}], w:["atomic","compare-and-set"]},
 {h:"The other shared data", b:[
  "The map of active tickets is also touched by several threads. A plain <code>HashMap</code> can lose entries or corrupt itself under concurrent writes. Use <code>ConcurrentHashMap</code>.",
  "Its single operations are atomic, and that already protects against double exit: <code>active.remove(ticketId)</code> returns the ticket to exactly one caller. The second gets null.",
  {ex:"Trap: a thread-safe collection doesn't make a <i>sequence</i> of calls safe. <code>if (!map.containsKey(k)) map.put(k, v)</code> is check-then-act again. Use the single-step versions: <code>putIfAbsent</code>, <code>computeIfAbsent</code>, <code>remove</code>."}], w:["concurrenthashmap"]},
 {h:"Deadlock, and how to avoid it", b:[
  "Suppose a feature moves a car from one spot to another and locks both spots. Thread A locks spot 1 then wants spot 2. Thread B locks spot 2 then wants spot 1. Each waits for the other forever. That's a <b>deadlock</b>.",
  {ul:[
   "<b>Always take locks in the same order</b>, such as lowest spot id first. Then the circle can't form.",
   "<b>Hold as few locks as possible</b>, for as short a time as possible.",
   "<b>Never call unknown code while holding a lock</b>, such as a listener. It might take another lock.",
   "Or use <code>tryLock</code> with a timeout and back off."]},
  {ex:"If you notify observers from <code>park()</code>, do it after releasing your lock, and say why. That's a detail interviewers notice."}], w:["deadlock"]},
 {h:"What needs no protection", b:[
  "Not everything needs a lock. An object that can't change after it's built is safe to share between any number of threads. That's what makes <b>immutable</b> objects valuable: <code>Vehicle</code>, <code>Ticket</code> and <code>Money</code> are records with final fields, so they need nothing.",
  "So the plan is: make most things immutable, find the few places that really hold changing shared state, and protect exactly those.",
  {ex:"A good closing summary: 'Shared changing state is the spots and the ticket map. Spots claim with compare-and-set, the map is concurrent, everything else is immutable. For a multi-server deployment this moves to the database with a unique constraint or a row lock.' The last sentence shows you know where in-memory design stops."}], w:["immutable"]}
],

split: [
 {h:"A second problem: sharing expenses", b:[
  "'Design Splitwise.' Friends record shared costs, and the app says who owes whom. Run the same routine. Questions first:",
  {ul:[
   "How can a bill be split: equally, by exact amounts, by percentage?",
   "Do we need groups, or just balances between people?",
   "Should it reduce the number of payments needed to settle up?",
   "One currency? (Say yes to keep scope small.)"]},
  "Agreed scope: users, expenses with three split types, a balance between every pair of users, a 'show my balances' view. Out: groups, currencies, payments.",
  {ex:"Different story, same steps. That's the point of having a routine."}], w:[]},
 {h:"Nouns, verbs, seams", b:[
  {code:"record User(String id, String name) { }\n\nrecord Expense(String id, User paidBy, Money total, List<Share> shares) { }\nrecord Share(User user, Money amount) { }        // what one person owes for it\n\ninterface SplitStrategy {\n  List<Share> split(Money total, List<User> people, List<Long> inputs);\n}\nclass EqualSplit   implements SplitStrategy { ... }\nclass ExactSplit   implements SplitStrategy { ... }\nclass PercentSplit implements SplitStrategy { ... }\n\nclass BalanceSheet {                              // who owes whom\n  void apply(Expense e);\n  Map<User, Money> balancesFor(User u);\n}"},
  "The thing that varies is how to split, so that's the strategy. The thing with changing state is the balance sheet, so that's where the invariant and the thread-safety questions will land.",
  {ex:"The invariant to state: the shares of an expense must add up exactly to its total. Check it when the expense is created."}], w:[]},
 {h:"The detail that catches people: rounding", b:[
  "Split 100.00 three ways equally. 33.33 each adds up to 99.99. A cent has vanished, and the invariant is broken.",
  {code:"// EqualSplit, working in cents\nlong base = total.cents() / n;\nlong extra = total.cents() % n;          // cents left over\nfor (int i = 0; i < n; i++) {\n  long amount = base + (i < extra ? 1 : 0);   // first few people get one more cent\n  shares.add(new Share(people.get(i), new Money(amount)));\n}"},
  "Work in whole cents and hand out the leftover cents one by one. The shares then always add up.",
  {ex:"Raising this yourself, before being asked, is a strong signal, especially at a bank. The same care applies to percentages that don't divide evenly."}], w:[]},
 {h:"Keeping the balances", b:[
  "For each expense: everyone except the payer now owes the payer their share. Keep one number per pair of users.",
  {code:"void apply(Expense e) {\n  for (Share s : e.shares()) {\n    if (s.user().equals(e.paidBy())) continue;\n    add(s.user(), e.paidBy(), s.amount());     // s.user owes paidBy\n  }\n}"},
  "Store each pair once, in a fixed order (say, lower user id first) with a signed amount, so 'A owes B 10' and 'B owes A 4' net out to one entry of 6.",
  {ex:"The follow-up is 'minimise the number of payments'. The idea: work out each person's net position (total owed to them minus total they owe), then repeatedly match the person who owes most with the person owed most. Describe it; you rarely have to code it."}], w:[]},
 {h:"Machine coding: the same thing, but it must run", b:[
  "In a <b>machine coding</b> round you have 60 to 90 minutes and must hand in working code. Design marks only count if it runs.",
  {ul:[
   "<b>First 10 min:</b> requirements as comments, class list, the main flow.",
   "<b>By minute 30:</b> the main flow works end to end with the simplest version of everything, driven from a <code>main</code> method or one test.",
   "<b>Then:</b> add features one at a time, running after each.",
   "<b>Last 10 min:</b> two or three tests, tidy names, a short note on what you'd do next.",
   "Keep data in memory (maps and lists). No database, no frameworks, unless told."]},
  {ex:"The usual way to fail is a beautiful half-design that doesn't compile at the bell. Get something running early, and keep it running."}], w:["machine-coding"]},
 {h:"How other problems map", b:[
  "Most problems are one of a few shapes. Recognise the shape and you know where the seams go.",
  {ul:[
   "<b>Resource allocation</b> (parking lot, hotel rooms, library, meeting rooms): entities with a free or taken state; a finder strategy; the race is two takers for one resource.",
   "<b>Money between people</b> (Splitwise, digital wallet): value objects for money, an invariant that totals match, rounding.",
   "<b>A machine with stages</b> (vending machine, ATM, elevator, order lifecycle): draw the state machine first; enum or state pattern.",
   "<b>Board games</b> (snake and ladder, tic-tac-toe, chess): board, players, a turn loop, a rule check, a win check.",
   "<b>A data structure with rules</b> (LRU cache, rate limiter, in-memory queue): pick the right collections; thread safety is the main follow-up."]},
  {ex:"An LRU cache in Java is a hash map plus a doubly linked list for O(1) get and put, or <code>LinkedHashMap</code> in access order with <code>removeEldestEntry</code>. Know both, and offer the first if asked to build it by hand."}], w:[]}
]
};

const GLOSS = [
["lld","Low-level design","low-level design|LLD|object-oriented design","Designing the classes inside one program: what they are, what each knows and does, and how they call each other.","round"],
["functional-requirements","Functional requirements","functional requirements?","The things the system must do, as agreed with the interviewer before designing.","round"],
["scope","Scope","scope","What's included and what's left out. Say it aloud before you design.","round"],
["yagni","YAGNI","YAGNI","You aren't gonna need it: don't build for features nobody has asked for.","round",true],
["entity","Entity","entit(?:y|ies)","A class that stands for a real thing in the problem with its own identity, such as a particular spot or ticket.","model"],
["encapsulation","Encapsulation","encapsulation","A class keeps its data private and exposes actions, so its rules can't be bypassed.","model"],
["cohesion","Cohesion","cohesion","How well the contents of a class belong together. High cohesion means one clear job.","model"],
["enum","Enum","enums?","A type with a fixed list of named values, such as CAR and TRUCK.","model"],
["value-object","Value object","value objects?","A small immutable object defined only by its contents, such as an amount of money. A Java record fits.","model"],
["composition","Composition","composition","One object holding a reference to another and using it (has-a).","model"],
["inheritance","Inheritance","inheritance","One class extending another (is-a). Ties the child to the parent's details.","model"],
["interface","Interface","interfaces?","A type that says what something can do without saying how. Put one where implementations will vary.","model"],
["polymorphism","Polymorphism","polymorphism","Calling different implementations through one shared type.","model"],
["invariant","Invariant","invariants?","A rule that must hold at all times, such as 'a spot holds at most one vehicle'.","model"],
["solid","SOLID","SOLID","Five design principles: single responsibility, open-closed, Liskov substitution, interface segregation, dependency inversion.","solid",true],
["srp","Single responsibility principle","single responsibility(?: principle)?","A class should have one reason to change.","solid"],
["ocp","Open-closed principle","open-closed(?: principle)?","Add behaviour by writing new code, not by editing code that works.","solid"],
["lsp","Liskov substitution principle","Liskov substitution(?: principle)?","A subclass must work anywhere its parent is expected. It may do more, never less.","solid"],
["isp","Interface segregation principle","interface segregation(?: principle)?","Prefer several small interfaces, so no class implements methods it doesn't need.","solid"],
["dip","Dependency inversion principle","dependency inversion(?: principle)?","Important code depends on an interface, not on a specific detail class.","solid"],
["dependency-injection","Dependency injection","dependency injection","Handing a class what it needs (usually through its constructor) instead of letting it create it.","solid"],
["coupling","Coupling","coupling","How much one class depends on another's details. Aim for low.","solid"],
["law-of-demeter","Law of Demeter","Law of Demeter","Talk only to your direct neighbours; don't reach through a chain of objects.","solid"],
["design-pattern","Design pattern","design patterns?","A named, well-known answer to a design problem that keeps coming up.","patterns"],
["strategy","Strategy pattern","strategy(?: pattern)?","An interface for a job with one class per way of doing it, so the rule can be swapped.","patterns"],
["factory","Factory","factor(?:y|ies)","A method or class whose job is to decide which object to create and return it.","patterns"],
["observer","Observer pattern","observers?(?: pattern)?","An object keeps a list of listeners and tells them all when something happens.","patterns"],
["state-pattern","State pattern","state pattern","Each stage of an object's life gets its own class, and the object hands calls to its current stage.","patterns"],
["state-machine","State machine","state machines?","A drawing or table of the stages something can be in and the allowed moves between them.","patterns"],
["builder","Builder pattern","builder(?: pattern)?","A helper that collects an object's parts through named calls and then creates it.","patterns"],
["singleton","Singleton","singletons?","A class with exactly one instance reachable from anywhere. Hidden global state; hard to test.","patterns"],
["decorator","Decorator pattern","decorator(?: pattern)?","Wrapping an object in another with the same interface to add behaviour.","park"],
["race-condition","Race condition","race conditions?","A bug where the result depends on how two threads happen to interleave.","safe"],
["check-then-act","Check-then-act","check-then-act","Looking at a value and then acting on it as two steps, so another thread can change it in between.","safe"],
["lock","Lock","locks?","A token only one thread can hold at a time; others wait for it.","safe"],
["critical-section","Critical section","critical sections?","The code that runs while a lock is held.","safe"],
["atomic","Atomic","atomic","An operation that happens as one indivisible step from every other thread's point of view.","safe"],
["compare-and-set","Compare-and-set","compare-and-set","Set a value only if it still equals what you expected, as one atomic step. Reports whether it worked.","safe"],
["concurrenthashmap","ConcurrentHashMap","ConcurrentHashMap","A thread-safe map whose single operations (putIfAbsent, remove, computeIfAbsent) are atomic.","safe",true],
["deadlock","Deadlock","deadlocks?","Two threads each holding a lock the other needs, waiting forever.","safe"],
["immutable","Immutable","immutable","Can't change after it's built, so it's safe to share between threads.","safe"],
["machine-coding","Machine coding","machine coding","A round where you hand in working code for a small system in 60 to 90 minutes.","split"]
];

const CARDS = [
{id:"a01",m:"round",q:"'Design a parking lot.' What do you do first?",a:["Ask questions and agree the scope: vehicle types, floors and spot sizes, pricing, payment or not, one gate or many. Then say what you'll leave out."]},
{id:"a02",m:"round",q:"Give the steps of a 45-minute class-design round.",a:["Clarify, name the main classes, walk the main flow, write the core code, show where it extends, then dry-run and name edge cases."]},
{id:"a03",m:"round",q:"How is low-level design different from system design?",a:["Low-level design is the classes inside one program. System design is servers, databases, queues and how they scale."]},
{id:"a04",m:"round",q:"What does YAGNI mean in an interview?",a:["Build the simplest version that does the main job. Put a seam only where change is likely; don't model features nobody asked for."]},
{id:"a05",m:"round",q:"Why ask 'one gate or many?'",a:["It decides whether several threads can call park() at once, which decides whether thread safety is in scope."]},
{id:"b01",m:"model",q:"How do you find candidate classes in a problem statement?",a:["Underline the nouns for classes and the verbs for methods. Keep a noun as a class only if it has data and behaviour of its own."]},
{id:"b02",m:"model",q:"Where should a method live?",a:["On the class that holds the data it needs. Spot knows if it's free, so assign() is on Spot."]},
{id:"b03",m:"model",q:"What's wrong with a ParkingLotManager that does everything?",a:["The other classes become bags of getters, the rules are spread through one huge class, and every change lands there. Low cohesion, no encapsulation."]},
{id:"b04",m:"model",q:"Composition or inheritance for Car, Truck and Motorbike?",a:["An enum field (composition) while they differ only in data. Subclasses only when they behave differently. Prefer composition over inheritance."]},
{id:"b05",m:"model",q:"How do you represent money?",a:["An immutable value object holding whole cents in a long, or BigDecimal. Never double."]},
{id:"b06",m:"model",q:"What is an invariant? Give one.",a:["A rule that must always hold: a spot has at most one vehicle. Enforce it inside the class that owns the data."]},
{id:"b07",m:"model",q:"When does a class deserve an interface?",a:["When there's more than one way to do its job now, or change is likely (pricing, spot finding). Not for classes with one sensible form."]},
{id:"b08",m:"model",q:"Entity vs value object?",a:["An entity has identity: two spots with the same size are still different spots. A value object is defined by its contents: two Money(500) are equal."]},
{id:"c01",m:"solid",q:"Name the five SOLID principles.",a:["Single responsibility, open-closed, Liskov substitution, interface segregation, dependency inversion."]},
{id:"c02",m:"solid",q:"Single responsibility: what does 'one reason to change' mean?",a:["One group of people or one kind of requirement drives changes to the class. Pricing changes and spot-assignment changes shouldn't edit the same class."]},
{id:"c03",m:"solid",q:"Show open-closed on the parking lot.",a:["Pricing is an interface. A weekend rate is a new class implementing it; ParkingLot isn't edited."]},
{id:"c04",m:"solid",q:"Give an example that breaks Liskov substitution.",a:["A subclass that throws from a method the parent promises, such as PetrolCar.plugIn(), or Square extending Rectangle. Code written for the parent breaks."]},
{id:"c05",m:"solid",q:"What's the sign of an interface that's too wide?",a:["Implementations with empty methods or 'not supported' exceptions. Split it by what callers need."]},
{id:"c06",m:"solid",q:"Dependency inversion vs dependency injection?",a:["Inversion is the principle: depend on an interface. Injection is the technique: pass the implementation in, usually through the constructor."]},
{id:"c07",m:"solid",q:"What's wrong with lot.getFloor(2).getSpots().get(14).setVehicle(car)?",a:["Tight coupling: the caller knows the lot's inner structure, and it bypasses the spot's rule. Ask the owner: lot.park(car)."]},
{id:"c08",m:"solid",q:"Cohesion and coupling: which do you want high, which low?",a:["High cohesion inside a class, low coupling between classes."]},
{id:"d01",m:"patterns",q:"Pricing can be hourly, flat or weekend. Which pattern?",a:["Strategy: a PricingPolicy interface with one class per rule, handed to the lot."]},
{id:"d02",m:"patterns",q:"What does a factory buy you?",a:["The choice of which class to create lives in one place. Callers ask for 'pricing for plan X' and don't know the concrete class."]},
{id:"d03",m:"patterns",q:"A display board and a phone app must update when a spot frees up. Pattern?",a:["Observer: the lot keeps a list of listeners behind one interface and notifies them."]},
{id:"d04",m:"patterns",q:"A ticket is ACTIVE, PAID, then CLOSED. How do you model it?",a:["Start with an enum and checks in each method. Move to the state pattern (a class per stage) only when per-stage behaviour grows."]},
{id:"d05",m:"patterns",q:"When is a builder worth it?",a:["Many fields, several optional, and you want an immutable object checked in one place. Not for three required fields."]},
{id:"d06",m:"patterns",q:"Why are singletons criticised?",a:["Hidden global state, hard to replace in tests, and 'only one' often stops being true. Create one instance at start-up and pass it in."]},
{id:"d07",m:"patterns",q:"Thread-safe singleton in Java, if you must?",a:["An enum with a single value. The JVM guarantees one instance and safe initialisation."]},
{id:"d08",m:"patterns",q:"How should you introduce a pattern in an interview?",a:["Problem first, name last: 'the rule will vary, so it goes behind an interface; that's strategy.' Never a pattern without a problem."]},
{id:"e01",m:"park",q:"List the core classes of the parking lot.",a:["VehicleType and SpotSize enums; Vehicle and Ticket records; Spot (state); PricingPolicy and SpotFinder interfaces; ParkingLot as coordinator."]},
{id:"e02",m:"park",q:"Walk through park(vehicle).",a:["Find a fitting spot, claim it, create a ticket with the entry time, store it in the active map, return it. If no spot: a 'lot full' error."]},
{id:"e03",m:"park",q:"What stops the same ticket being used to leave twice?",a:["leave() removes the ticket from the active map; the second call finds nothing and fails."]},
{id:"e04",m:"park",q:"New requirement: electric cars need charger spots and pay a surcharge. What changes?",a:["A flag on Spot, a new enum value (the compiler points to fits()), the finder, and a new pricing class wrapping the old one (decorator). park() and leave() don't change."]},
{id:"e05",m:"park",q:"How do you make time testable?",a:["Pass in a Clock instead of calling Instant.now() inside the method. Tests then control the time."]},
{id:"e06",m:"park",q:"Name four edge cases for the parking lot.",a:["Lot full, unknown ticket, leaving twice, a zero-minute stay, a stay across midnight, a truck with only small spots free."]},
{id:"e07",m:"park",q:"Why is a switch expression over an enum useful in fits()?",a:["With no default branch, adding a new enum value makes the compiler flag every switch that doesn't handle it."]},
{id:"f01",m:"safe",q:"Two gates call park() at once. What can go wrong?",a:["Both find the same free spot and both assign it: check-then-act race, two tickets for one spot."]},
{id:"f02",m:"safe",q:"Simplest fix for the park() race, and its cost?",a:["Make park() and leave() synchronized. Correct, but every gate waits for every other gate."]},
{id:"f03",m:"safe",q:"A finer fix than locking the whole lot?",a:["Make the claim atomic per spot: compareAndSet(null, vehicle) on an AtomicReference. The loser tries the next spot."]},
{id:"f04",m:"safe",q:"if (!map.containsKey(k)) map.put(k, v) on a ConcurrentHashMap. Safe?",a:["No. Each call is safe but the pair is check-then-act. Use putIfAbsent or computeIfAbsent."]},
{id:"f05",m:"safe",q:"What is a deadlock and one way to prevent it?",a:["Two threads each hold a lock the other needs. Always take locks in the same order, or hold only one, or use tryLock with a timeout."]},
{id:"f06",m:"safe",q:"Why do immutable objects help with threads?",a:["They can't change, so any number of threads can share them with no locking."]},
{id:"f07",m:"safe",q:"How do you answer 'is this thread-safe?'",a:["Name the shared data that changes, walk two threads through it, show the interleaving that breaks, then protect exactly that."]},
{id:"f08",m:"safe",q:"The lot runs on three servers. Do in-memory locks still work?",a:["No. The claim moves to shared storage: a unique constraint, a conditional update or a row lock in the database."]},
{id:"g01",m:"split",q:"Split 100.00 equally among three. What's the trap?",a:["33.33 x 3 = 99.99. Work in cents and hand the leftover cents to the first few people so the shares add up to the total."]},
{id:"g02",m:"split",q:"What varies in Splitwise, and how do you model it?",a:["How a bill is split: equal, exact, percent. A SplitStrategy interface with one class each."]},
{id:"g03",m:"split",q:"What invariant does an expense have?",a:["Its shares add up exactly to its total. Check it when the expense is created."]},
{id:"g04",m:"split",q:"How do you store who owes whom?",a:["One signed amount per pair of users, stored in a fixed order, so debts in both directions net out."]},
{id:"g05",m:"split",q:"How do you minimise the number of payments to settle a group?",a:["Work out each person's net position, then repeatedly match the biggest debtor with the biggest creditor."]},
{id:"g06",m:"split",q:"In a machine coding round, what should exist by minute 30?",a:["The main flow running end to end with the simplest version of everything. Then add features one at a time, keeping it running."]},
{id:"g07",m:"split",q:"Vending machine, ATM, elevator: what do you draw first?",a:["The state machine: the stages and the allowed moves between them."]},
{id:"g08",m:"split",q:"How do you build an LRU cache with O(1) get and put?",a:["A hash map for lookup plus a doubly linked list for recency order. Or LinkedHashMap in access order with removeEldestEntry."]}
];
