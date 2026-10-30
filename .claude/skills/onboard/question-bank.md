# Onboarding question bank

Questions for each `/onboard` phase. Ask 3-5 at a time, in this order, skipping anything already answered by documents (then ask them to confirm instead). Rephrase freely; the point is what each question must find out.

Follow-ups marked **→** are asked only when the answer opens them.

---

## Identity

1. What name should appear on applications? Which email, phone and links (LinkedIn, GitHub, portfolio) do you want on a resume?
2. Where do you live now, and since when?
3. For each country you might work in: are you a citizen, a permanent resident, or on a permit? → What kind of permit, valid until when, tied to an employer? Would a new employer have to sponsor you? Any limits on hours or start date?
4. Which languages do you work in, and at what level, in your own words? → Any test scores (IELTS, CEFR, TEF, ...)? Any language you're learning, and when you expect a working level?
5. Your education: degree, school, dates, and two or three topics, projects or a thesis you could talk about.
6. List every job, most recent first: employer, official title, dates (month and year), city, full-time / part-time / contract. → Do you use a different title on resumes? Why?
7. Certifications, publications, talks, awards, open-source work, volunteering?

## Role deep dive

Run once per role. Write to `knowledge-base/<role-slug>.md` and the ledger as you go.

### Context
1. In two sentences: what does the company do, and what did your product or system do for whom?
2. How big was your team, who was on it (roles), and who did you report to?
3. What were you hired to do, and how did that change over time? → Any promotion or change of title?
4. Is any of this confidential (client names, internal system names, figures)? What's a public-safe way to describe it?

### Systems and stack
1. What were the main systems you worked on? How do they connect (a monolith, services, queues, databases, external partners)?
2. Languages, frameworks, databases, messaging, cloud or on-prem, CI/CD, monitoring. → Which did you use daily, and which only touched occasionally?
3. Walk me through what happens end to end when a user does the main thing your system does.
4. What was hard about this system: performance, correctness, regulation, legacy, scale?

### Scale (ask the basis of every number: measured, estimated, recalled)
1. How many users, customers or client organisations?
2. Volume: requests, transactions, messages, records, money moved, per day or year?
3. Size: number of services, repos, lines of code, data volume?
4. Performance or reliability targets: latency, uptime, SLAs? → Did you ever measure an improvement you made?

### Projects and deliverables
First: "List the pieces of work you're proudest of or that took most of your time." Then for each, most valuable first:

1. **Trigger:** why did this work exist? What was wrong or missing?
2. **Scope:** was it yours alone, did you own it with help, drive it across people, lead people on it, or contribute to a team build? → If a team build, what exactly was your part?
3. **What you did,** step by step. What did you design or decide yourself?
4. **Trade-offs:** what options did you consider, and why this one?
5. **Obstacles:** what went wrong or was harder than expected?
6. **Result:** what changed? → How do you know: was it measured, validated on real cases, or your estimate?
7. **Adoption:** who used it afterwards? Is it still in use?
8. **Hindsight:** what would you do differently?

### Operations
1. Tell me about a production incident you handled. What broke, how did you find it, what did you fix, what changed afterwards?
2. Were you on call? How did you monitor things?
3. A bug or problem that took a long time to crack: what was it and how did you get there?

### Ways of working
1. Process: scrum, kanban, something else? Sprint length? Who wrote the tickets?
2. Code review: how did it work, and what did you look for when reviewing?
3. Testing: unit, integration, end to end? Which tools? Did you write tests for your own work?
4. Deployments: how did code get to production, and how often?
5. Estimation and planning: how did you estimate, and how accurate were you?

### People
1. Did you mentor, onboard or train anyone? → How many, and what did you do?
2. Did you lead anything with people reporting to you? → How many?
3. Who outside your team did you work with (product, QA, ops, clients, other teams)?
4. A disagreement with a colleague or manager: what was it about and how did it end?
5. What feedback did you get in reviews, good and critical?

### Recognition
1. Promotions, awards, bonuses tied to a piece of work, quotes from reviews or from colleagues?

### Closing the role
1. Is there anything you did here that we haven't covered?
2. Which of these would you most want an interviewer to ask about?

## Skills

1. Here's the list I've built from what you told me. What's missing?
2. For each: production, personal project, coursework, or only familiar?
3. The defend test: if an interviewer spent two minutes probing this one, would you hold up? (Yes / mostly / no.)
4. When did you last use it?
5. → For a project-level skill: where's the project (link), and what did you build with it?

## Targets

1. Which countries and cities, in order? Remote, hybrid or on-site? Willing to relocate?
2. Which job titles would you search for? What level (junior, intermediate, senior, lead)?
3. Which sectors or kinds of company? Any named companies you'd love to work for, or never want to?
4. Must-haves (permanent only, sponsorship, a stack, a salary floor, a team size) and deal-breakers?
5. When can you start? Any notice period?
6. Which of your experience do you most want to lead with, and which would you rather move away from?
7. Think of the best weeks you've had at work: what were you doing? And the worst weeks? (energizing and draining tasks, in their words)
8. What kind of team, manager and pace do you do your best work in? What has made you want to leave a job before?
9. Where do you want to be in two to three years, and what would a next role need to give you to get there?

## Behavioural themes

For Phase 6. For each theme, ask: "Think of a time when ..." and dig for the specific moment, their own actions, what was said, and the result.

| Theme | Prompt |
| --- | --- |
| Proudest achievement | ... you built or delivered something you're proud of |
| Hard technical problem | ... a technical problem took you a long time to crack |
| Failure / mistake | ... you got something wrong. What happened next? |
| Conflict | ... you disagreed with a colleague, manager or stakeholder |
| Deadline | ... you had too little time for what was asked |
| Ambiguity | ... requirements were unclear or kept changing |
| Influence | ... you got people to adopt something without authority over them |
| Leadership / mentoring | ... you helped someone else grow or led a piece of work |
| Production incident | ... something broke in production on your watch |
| Learning fast | ... you had to learn a new technology or domain quickly |
| Stakeholder / customer | ... you dealt with a difficult user, client or stakeholder |
| Prioritisation | ... you had to choose what not to do |
| Feedback | ... you received critical feedback. What did you change? |
| Initiative | ... you started something nobody asked you to |
