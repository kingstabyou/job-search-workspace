/* Senior behavioural rounds from the ground up: what is measured, the shapes of the answers, and the traps.
   Running example: Lina, an invented senior engineer at an invented payments company. Her stories show the shape
   only. Written 2026-11-14 (backlog B-01, master upskill hub gap). Nothing here is a claim about anyone's work:
   your own stories come from story-matrix.md and the knowledge base, and the open ones from answer-sheet.md
   section 1. Never borrow Lina's. */
const DECK = {
  key: "behavioural",
  title: "Senior Behavioural",
  eyebrow: "Scope, ownership, conflict, failure, influence · senior interview depth",
  h1: "Senior Behavioural",
  search: "STAR-L, disagree and commit, scope…",
  intro: [
    "<b>Read the six lessons in order.</b> Lina, an invented senior engineer, shows the shape of each answer. Her stories are made up; use them for shape only.",
    "<b>After each lesson, practise its cards</b>, then say <b>your own</b> story for that question aloud, timed. Two minutes is the target.",
    "<b>Where your stories come from:</b> <code>story-matrix.md</code> (confirmed items, by competency) and the knowledge base. Conflict, failure, feedback and ambiguity have no confirmed story yet: answer <code>answer-sheet.md</code> section 1 first. A deck can teach the shape; only you can supply what happened."
  ],
  more: [
    {h: "How behavioural is asked", items: [
      "<b>Openers:</b> tell me about yourself; walk me through your current role; why this company.",
      "<b>Deep dive:</b> your most complex project; the hardest problem; a decision you'd make differently. Expect follow-ups three or four levels deep.",
      "<b>Competencies:</b> 'tell me about a time you...' disagreed, failed, got hard feedback, led without authority, handled ambiguity, mentored someone, owned an incident.",
      "In bank loops these often sit inside the technical rounds as 'production issues and stakeholder handling'. In product companies a separate values round may decide the level."
    ]},
    {h: "The honesty rule", items: [
      "Every detail must be true and match your CV. An interviewer probing a made-up story finds the seams within two follow-ups.",
      "Say 'we' for the team's work and 'I' for yours, and be exact about which was which. Senior rounds listen for this more than for anything else."
    ]}
  ],
  desk: {h: "At a desk", p: "Ask your AI assistant: <b>'run a behavioural mock'</b> (stories checked against the knowledge base), or <b>'which story fits this question?'</b> (runs <code>evidence_scan.py ask</code>)."}
};

const MODS = [
  {id:"measure", name:"What the round measures", short:"The round", min:9, sum:"Scope decides level, the signals interviewers score, STAR-L, two minutes, 'I' and 'we'."},
  {id:"intro", name:"Openers and the project deep dive", short:"Openers", min:10, sum:"Tell me about yourself, your current role, the deep dive and its follow-ups, the hindsight question."},
  {id:"own", name:"Ownership and incidents", short:"Ownership", min:9, sum:"An incident story, owning a decision, delivering under pressure, prioritising."},
  {id:"people", name:"Conflict and influence", short:"Conflict", min:10, sum:"Disagreeing well, disagree and commit, influence without authority, stakeholders."},
  {id:"grow", name:"Failure, feedback and ambiguity", short:"Failure", min:9, sum:"A real failure, feedback you acted on, unclear requirements, the learnings step."},
  {id:"fit", name:"Mentoring, values and your questions", short:"Fit", min:8, sum:"Mentoring and raising others, why this company, the questions you ask, a story bank."}
];

const LESSONS = {
measure: [
 {h:"What the interviewer writes down", b:[
  "Two candidates describe the same outage. One says: 'there was an outage, we fixed it.' Lina says: 'I noticed the retry storm in the dashboards, rolled back the change, and then proposed the timeout rules every team now uses.' Same event; the second shows how far her work reached.",
  "Senior behavioural rounds mostly decide <b>scope</b>: how big a problem you own, how many people your work affects, how far ahead you look. Task, feature, system, several teams.",
  "Interviewers score <b>signals</b>, typically: ownership, judgement in trade-offs, handling conflict, influence, learning from failure, raising others, communication. Each question targets one or two."], w:["scope","signal"]},
 {h:"The shape: STAR-L", b:[
  "Every story follows one shape:",
  {ul:["<b>Situation:</b> the context, in two sentences. Team, system, stakes.","<b>Task:</b> what you specifically had to do.","<b>Action:</b> what you did, step by step. Most of the time goes here.","<b>Result:</b> what changed, with a number if there is one.","<b>Learnings:</b> what you'd do again or differently, and what you changed afterwards."]},
  "That is <b>STAR-L</b>. The L is what separates senior answers: it shows you think about your own work.",
  {ex:"Common fault: a minute of Situation and twenty seconds of Action. Flip it."}], w:["starl"]},
 {h:"Two minutes, then stop", b:[
  "Aim for about two minutes, then stop and let them ask. A good interviewer will dig; a story that answers every follow-up in advance runs to six minutes and loses them.",
  "Lead with the headline: 'The hardest one was a duplicate-payment bug during a migration. I found the cause and changed how we deploy consumers.' Then tell it.",
  "Leave hooks: mention the trade-off you made without explaining all of it. They will ask, and you'll be ready."], w:[]},
 {h:"'I' and 'we'", b:[
  "'We designed the new ledger' says nothing about you. 'I' everywhere sounds like you did a team's work alone, which interviewers distrust.",
  "Be exact: 'The team of four built it. I designed the reconciliation part and wrote the migration plan; a colleague built the reporting.'",
  "If your part was small, say so and make it precise. A clear small part beats a vague large one, and an inflated part collapses at the first follow-up.",
  {ex:"How the round is asked: any 'tell me about a time' question. The trap is a team story with no 'I' in it. Senior framing: start with the headline, say what you owned, end with what you'd change."}], w:["iwe"]}
],
intro: [
 {h:"Tell me about yourself", b:[
  "Not your life story; a 60 to 90 second pitch that makes them want the next question. A shape that works:",
  {ul:["<b>Now:</b> your role and the kind of system, in one sentence.","<b>Highlight:</b> one or two pieces of work, each with what you owned and one result.","<b>Before:</b> earlier roles in a sentence, as a path, not a list.","<b>Next:</b> why this role, tied to what they do."]},
  "Lina: 'I'm a senior backend engineer on payments, mostly Java. Lately I've owned settlement reconciliation, which cut manual breaks by half. Before that I built telecom billing systems. I'm looking for a team where reliability is the product, which is why this role.'",
  {ex:"Write yours from the knowledge base, not memory, so every number matches the CV."}], w:["pitch"]},
 {h:"Walk me through your current role", b:[
  "This is a scope question in disguise. They want: the system and its scale, your team, what you own, who depends on you, what you decide versus what you implement.",
  "Concrete beats impressive: 'I own the order routing service: about 20 services call it. I review all changes to it, and I'm the escalation point when it misbehaves.'",
  "Name the decisions you make: design choices, what to build first, what to say no to."], w:[]},
 {h:"The project deep dive", b:[
  "'Tell me about the most complex system you worked on.' Then 20 minutes of questions. Prepare it like a design round about your own work:",
  {ul:["The problem and why it mattered.","The design, drawn simply: the main parts and how data moves.","Two or three decisions, each with the options, what you chose and why.","Scale and failure: volumes, what breaks, how you know.","Your part in it, exactly.","What you'd change now."]},
  "Follow-ups go deeper on whichever decision sounds weakest. Know the numbers and the alternatives you rejected.",
  {ex:"The design review ledger (<code>design-review-ledger.md</code>) holds hard questions about your own work for practice. Its 'Better' column is 'I would', never 'we did'."}], w:["deepdive"]},
 {h:"What would you do differently?", b:[
  "Every deep dive ends here. 'Nothing' is the worst answer: it says you don't reflect, or the system was too small to have trade-offs.",
  "A good answer names a real limit, why it was the right call then, and what you'd do now: 'We used a shared database between two services to ship in a quarter. It worked, but it coupled their releases. Today I'd give each its own schema and publish events from the start.'",
  "Keep hindsight separate from what happened: 'I would' for the better design, 'we did' for what was built.",
  {ex:"How openers are asked: the pitch, the current role, the deep dive with follow-ups, hindsight. The trap is a pitch that recites the CV. Senior framing: 'what I owned, what it changed, and what I'd do differently.'"}], w:["hindsight"]}
],
own: [
 {h:"The incident story", b:[
  "'Tell me about a production incident you handled.' What they listen for: calm order of steps, restoring service before finding the cause, communicating, and fixing the system afterwards, not just the bug.",
  "Lina: payments duplicated after a deploy. She stopped the consumer, confirmed scope (212 payments), told support what to tell customers, reversed the duplicates, then found the cause: a consumer that wasn't idempotent, exposed by a retry change. The lasting fix: idempotency keys on every consumer, and a test that replays messages.",
  "Shape: detect, contain, communicate, fix, prevent. The last step carries the most weight."], w:["incident"]},
 {h:"Owning a decision", b:[
  "'Tell me about an architectural decision you made.' Show the options, the criteria, who you consulted, the decision, and how you checked it afterwards.",
  "If it turned out wrong, say so: owning a wrong call well is a strong answer. 'I chose X for speed; six months later it cost us Y; I proposed the migration and led it.'",
  "<b>Ownership</b> also means doing what nobody assigned: the monitoring no one set up, the runbook no one wrote, the flaky test everyone ignored."], w:["ownership"]},
 {h:"Under pressure, and prioritising", b:[
  "'A time you had a tight deadline.' They want trade-offs made out loud: what you cut, what you protected, who you told and when.",
  "Lina: a regulatory date three weeks away and six weeks of work. She split it into what the regulator required and what the business wanted, agreed the first with the product owner, shipped it on time with the rest scheduled, and flagged the risk in writing in week one.",
  "Say how you chose: impact, risk, deadline, dependencies. 'I worked weekends' is not a prioritisation story.",
  {ex:"How ownership is asked: an incident, a decision, a deadline, something you did unasked. The trap is a hero story with no lasting fix. Senior framing: 'restore, then fix the system so it can't recur, and tell people early.'"}], w:["prioritise"]}
],
people: [
 {h:"Disagreeing well", b:[
  "'Tell me about a time you disagreed with a colleague or your manager.' They are testing whether you can disagree on substance, with evidence, without it becoming personal, and then move on.",
  "Shape: what the disagreement was about (a design, a priority), each side's case stated fairly, how you made yours (data, a prototype, a written comparison), how it was decided, and the outcome.",
  "Lina wanted a queue between two services; the lead wanted a direct call. She wrote a one-page comparison with the failure cases and ran a load test. They agreed on the direct call with a timeout and circuit breaker, with a queue planned if volume doubled.",
  {ex:"Choose a professional disagreement with a sensible resolution. Never a story where the other person is a fool."}], w:["conflict"]},
 {h:"Disagree and commit", b:[
  "Sometimes you lose. The senior move is to say your view clearly once, with evidence, then back the decision fully and help it succeed. That is <b>disagree and commit</b>.",
  "In the story: 'I still thought the queue was better, but the decision was made with the facts on the table, so I built the direct call well and added the metrics that would tell us if I'd been right.'",
  "What interviewers fear: someone who reopens settled decisions, or who goes quiet and lets things fail."], w:["dac"]},
 {h:"Influence without authority", b:[
  "Seniors often need other teams to change things they don't own. Authority doesn't work; you have reasons, relationships and making it easy.",
  {ul:["Understand what the other team cares about, and frame the change in their terms.","Bring evidence: the incident, the numbers, the cost of doing nothing.","Make it cheap: write the design, offer the first pull request, pair with them.","Find allies, and let them take credit."]},
  "Lina got four teams to adopt a shared timeout policy by showing each its own retry-storm graph and shipping a library that made adoption a one-line change."], w:["influence"]},
 {h:"Stakeholders", b:[
  "Non-engineers (operations, compliance, product) want different things from you: dates, risk in plain words, options with costs.",
  "A good stakeholder story shows translating: 'Operations wanted same-day settlement. I explained the two options in terms of risk and cost, they chose the safer one, and I sent a short weekly update until it shipped.'",
  "Bad news early beats bad news late. Say that in your story if it's true.",
  {ex:"How people questions are asked: disagreement, being overruled, cross-team change, a difficult stakeholder. The trap is a story where you were simply right. Senior framing: 'I made the case with evidence once, the decision was taken, and I committed to it.'"}], w:["stakeholder"]}
],
grow: [
 {h:"A real failure", b:[
  "'Tell me about a time you failed.' The worst answers: a disguised boast ('I work too hard'), or someone else's fault.",
  "Pick a real mistake of yours, with real cost but not disaster. Say it plainly, own it in one sentence, spend the time on what you did next and what you changed so it doesn't recur.",
  "Lina shipped a schema change that locked a busy table for four minutes. She hadn't tested it on production-size data. She rolled forward with a fix, then added a migration check to the pipeline that measures lock time on a copy of production. It caught two more since.",
  {ex:"The learnings step carries this whole answer. Without it, a failure story is only a failure."}], w:["failure"]},
 {h:"Feedback you received", b:[
  "'Tell me about critical feedback you received.' They want: you heard it without defending, you checked it, you changed something visible.",
  "Lina's lead told her that her design documents were too long for anyone to review. She started writing a one-page summary with the decision and the options first. Reviews went from weeks to days.",
  "Small and specific is fine. What matters is that the change is real and lasting."], w:["feedback"]},
 {h:"Ambiguity", b:[
  "'Tell me about a time requirements were unclear.' They want to see you create clarity rather than wait for it.",
  {ul:["Find who actually owns the decision and what problem they're solving.","Write down your assumptions and get them confirmed.","Build the smallest thing that tests the riskiest assumption.","Make the reversible decisions fast and the irreversible ones carefully."]},
  "Lina was asked to 'make reconciliation faster'. She found three people with three meanings, measured where time went, and showed that one manual step took 80% of it. That became the project.",
  {ex:"How growth questions are asked: a failure, feedback, ambiguity, learning something fast. The trap is a failure that is really a success. Senior framing: 'what I got wrong, what it cost, what I changed so it can't happen again.'"}], w:["ambiguity"]}
],
fit: [
 {h:"Mentoring and raising others", b:[
  "'How have you helped others grow?' Seniors are expected to make the team better without the title.",
  "Concrete examples: onboarding a new joiner with a plan; pairing on their first incident; reviews that teach rather than rewrite; a talk or written guide that others use; handing over ownership of something you built.",
  "Show the result in the other person: 'Six months later she owned the service and was on the on-call rota.'"], w:["mentor"]},
 {h:"Why this company", b:[
  "Generic praise ('great culture, big brand') signals no preparation. Connect three things: what they do (a specific product, problem or stated priority), what you've done that fits, and what you want next.",
  "Use only facts you have checked: the role's posting, the company's own site and recent news.",
  "If they state values, pick one or two and have a true story for each. Values rounds are scored like any other competency."], w:["values"]},
 {h:"Your questions for them", b:[
  "Always have three or four. Good ones show you think like someone already on the team:",
  {ul:["What does success look like in the first six months?","What is the hardest technical problem the team has right now?","How are incidents handled, and what changed after the last one?","How are design decisions made and recorded?"]},
  "Avoid anything answered on the first page of their site."], w:[]},
 {h:"Building your story bank", b:[
  "Prepare six to eight stories, each tagged with the competencies it can answer. One strong story often covers three: an incident can show ownership, pressure and learning.",
  "Yours are in <code>story-matrix.md</code>, built from the knowledge base. The thin ones (conflict, failure, feedback, ambiguity) need real memories first: answer <code>answer-sheet.md</code> section 1, then they can be confirmed and used.",
  "Rehearse aloud, timed. Record one and listen: most people find their Situation runs long and their Learnings is missing.",
  {ex:"How fit is asked: mentoring, why us, values, your questions. The trap is borrowing a story. Senior framing: 'Here's a time it happened, what I did, and what I do differently now.'"}], w:["storybank"]}
]
};

const GLOSS = [
["scope","Scope","scope","How big a problem you own and how far your work reaches. Senior rounds mostly decide this.","measure"],
["signal","Signal","signals?","A quality the interviewer scores: ownership, judgement, conflict, influence, learning, raising others, communication.","measure"],
["starl","STAR-L","STAR-L|STAR","Situation, task, action, result, learnings: the shape of a behavioural answer.","measure",true],
["iwe","'I' and 'we'","'I' and 'we'","Saying exactly which parts were the team's and which were yours.","measure"],
["pitch","Pitch","pitch","A 60 to 90 second answer to 'tell me about yourself': now, highlight, before, next.","intro"],
["deepdive","Project deep dive","deep dives?","Twenty minutes of follow-ups on one of your systems: decisions, scale, failure, your part.","intro"],
["hindsight","Hindsight","hindsight","What you'd do differently now, kept separate from what was done.","intro"],
["incident","Incident story","incidents?","A story of a production problem: detect, contain, communicate, fix, prevent.","own"],
["ownership","Ownership","ownership","Taking responsibility for outcomes, including work nobody assigned.","own"],
["prioritise","Prioritisation","prioriti[sz](e|ing|ation)","Choosing what to do first by impact, risk, deadline and dependencies, and saying so.","own"],
["conflict","Disagreement","disagree(ment|d)?s?|conflicts?","A difference of view on substance, handled with evidence and resolved professionally.","people"],
["dac","Disagree and commit","disagree and commit","Stating your view once with evidence, then backing the decision fully.","people"],
["influence","Influence without authority","influence without authority|influence","Getting people you don't manage to change things, through reasons, relationships and making it easy.","people"],
["stakeholder","Stakeholder","stakeholders?","Someone outside the team affected by your work: operations, compliance, product, customers.","people"],
["failure","Failure story","failures?|failed","A real mistake of yours, what it cost, and what you changed so it doesn't recur.","grow"],
["feedback","Feedback","feedback","Criticism you heard, checked and acted on, with a visible change.","grow"],
["ambiguity","Ambiguity","ambiguity|ambiguous","Unclear requirements or goals, which a senior engineer turns into clear decisions.","grow"],
["mentor","Mentoring","mentor(ing|ed|s)?","Helping others grow: onboarding, pairing, teaching reviews, handing over ownership.","fit"],
["values","Values round","values","An interview scoring stories against the company's stated values.","fit"],
["storybank","Story bank","story bank","Six to eight true stories, each tagged with the competencies it can answer.","fit"]
];

const CARDS = [
{id:"me01",m:"measure",q:"What does a senior behavioural round mostly decide?",a:["Scope: how big a problem you own and how far your work reaches. That sets the level."]},
{id:"me02",m:"measure",q:"What are the five parts of STAR-L, and where should most of the time go?",a:["Situation, task, action, result, learnings. Most of the time on action; learnings is what makes it senior."]},
{id:"me03",m:"measure",q:"How long should a story run before you stop?",a:["About two minutes, headline first, with hooks for follow-ups."]},
{id:"me04",m:"measure",q:"What's wrong with 'we designed the new ledger'?",a:["It hides your part. Say what the team did and exactly what you owned."]},
{id:"me05",m:"measure",q:"Your part in a project was small. How do you tell it?",a:["Say so, and make it precise. A clear small part beats a vague large one, and survives follow-ups."]},
{id:"me06",m:"measure",q:"Name five signals interviewers score.",a:["Ownership, judgement in trade-offs, conflict handling, influence, learning from failure, raising others, communication (any five)."]},
{id:"in01",m:"intro",q:"Four parts of a 'tell me about yourself' pitch.",a:["Now (role and system), highlight (one or two owned results), before (path in a sentence), next (why this role)."]},
{id:"in02",m:"intro",q:"'Walk me through your current role' is really asking what?",a:["Scope: the system and scale, your team, what you own, who depends on you, what you decide."]},
{id:"in03",m:"intro",q:"Six things to prepare for a project deep dive.",a:["The problem; a simple design; two or three decisions with options; scale and failure; your exact part; what you'd change."]},
{id:"in04",m:"intro",q:"Why is 'nothing' the worst answer to 'what would you do differently'?",a:["It suggests no reflection or no real trade-offs. Name a real limit, why it was right then, and what you'd do now."]},
{id:"in05",m:"intro",q:"How do you keep hindsight honest?",a:["'We did' for what was built; 'I would' for the better design. Never blend them."]},
{id:"ow01",m:"own",q:"Five steps of an incident story, and which weighs most?",a:["Detect, contain, communicate, fix, prevent. Prevent: the lasting change to the system."]},
{id:"ow02",m:"own",q:"Your architectural decision turned out wrong. Good or bad story?",a:["Good, told well: the options and reasons, how you noticed, how you owned and led the correction."]},
{id:"ow03",m:"own",q:"What makes a tight-deadline story about prioritisation rather than effort?",a:["Trade-offs said out loud: what you cut, what you protected, who you told early, and how you chose."]},
{id:"ow04",m:"own",q:"Give two examples of ownership nobody assigned.",a:["Setting up missing monitoring, writing the runbook, fixing the flaky test everyone ignores, documenting a tribal process."]},
{id:"pe01",m:"people",q:"What is a disagreement question testing?",a:["Disagreeing on substance with evidence, without it getting personal, and moving on once decided."]},
{id:"pe02",m:"people",q:"What does 'disagree and commit' look like in a story?",a:["You made your case once with evidence; the decision went the other way; you backed it fully and added measures to check it."]},
{id:"pe03",m:"people",q:"Four ways to influence a team you don't manage.",a:["Frame it in their goals; bring evidence; make it cheap (write it, offer the PR); find allies and share credit."]},
{id:"pe04",m:"people",q:"What do non-engineering stakeholders want from you?",a:["Dates, risk in plain words, options with costs, and bad news early."]},
{id:"pe05",m:"people",q:"Which disagreement stories should you avoid?",a:["Ones where the other person is a fool, ones that were personal, or ones where you were simply right and nothing was learned."]},
{id:"gr01",m:"grow",q:"Two failure answers that fail.",a:["A disguised boast ('I work too hard') and blaming someone else."]},
{id:"gr02",m:"grow",q:"Where should a failure story spend its time?",a:["One sentence owning the mistake; most of it on what you did next and what you changed so it can't recur."]},
{id:"gr03",m:"grow",q:"What do they want to hear in a feedback story?",a:["You listened without defending, checked it, and made a visible, lasting change."]},
{id:"gr04",m:"grow",q:"Four moves when requirements are unclear.",a:["Find the real owner and problem; write and confirm assumptions; build the smallest test of the riskiest one; decide reversible things fast."]},
{id:"fi01",m:"fit",q:"Five ways seniors raise others.",a:["Onboarding plans, pairing on incidents, teaching code reviews, guides or talks, handing over ownership."]},
{id:"fi02",m:"fit",q:"Three parts of a strong 'why this company'.",a:["Something specific they do (checked), what you've done that fits, what you want next."]},
{id:"fi03",m:"fit",q:"Give two strong questions to ask the interviewer.",a:["What success looks like in six months; the team's hardest technical problem; how incidents are handled; how design decisions are made."]},
{id:"fi04",m:"fit",q:"Why can't you use Lina's stories?",a:["They are invented. Every detail you tell must be true, match your CV and survive follow-ups."]},
{id:"fi05",m:"fit",q:"How many stories in a bank, and how are they organised?",a:["Six to eight, each tagged with the competencies it can answer; one story often covers several."]}
];
