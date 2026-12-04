# How do you divide work among developers?
@ theory | Intermediate | A practical framework: slice vertically, match tasks to skills and growth, define interfaces, balance load and track progress.

## Principles

1. **Understand the goal first.** Break the feature into outcomes and acceptance criteria with the product owner before assigning anything.
2. **Slice vertically, not horizontally.** Prefer end-to-end slices (a user can do X) over "one person does the database, one does the UI", which creates handoffs and late integration.
3. **Define contracts early.** Agree on API contracts (OpenAPI), event schemas and shared interfaces so people can work in parallel and mock each other.
4. **Match work to people.** Consider skills, familiarity with the module, interest and growth goals. Give stretch tasks with support, and pair juniors with seniors.
5. **Balance load and reduce risk.** Spread critical-path and risky tasks, avoid single points of knowledge, and keep tasks small (1-3 days) so progress is visible.
6. **Make ownership clear.** One owner per task; reviewers named up front.
7. **Check in often.** Daily stand-ups, a visible board, and early integration (merge small pieces frequently).

## Example (STAR)

- **Situation:** a payments-statement feature with a new API, a DB change, a Kafka event and a UI, due in three weeks, with four developers.
- **Task:** deliver it without integration surprises.
- **Action:** I split it into thin vertical slices (view statement, filter, download), agreed the OpenAPI contract and event schema on day one, assigned the DB/API slice to a developer who knew the domain, gave the UI slice to the front-end developer with a mock server, and paired a junior with a senior on the Kafka consumer. We integrated every two days.
- **Result:** no big-bang integration, the first slice was demoable in week one, and we shipped on time.

## Interview tip

Mention that you also take on a share of the work yourself, protect time for reviews, and rotate tasks to avoid knowledge silos.

# How do you estimate a feature?
@ theory | Intermediate | Breaking down work, using relative sizing and historical velocity, accounting for risk and unknowns, and communicating ranges.

## Approach

1. **Clarify scope.** Write down what is in and out, acceptance criteria, non-functional needs (performance, security) and dependencies.
2. **Break it down** into small tasks (WBS): API, data model, business logic, UI, tests, migration, deployment, documentation.
3. **Estimate each part** using one of:
   - **Relative sizing** (story points) against a known reference story.
   - **Three-point estimate**: optimistic (O), most likely (M), pessimistic (P); expected = (O + 4M + P) / 6.
   - **Analogy / history**: how long did a similar feature take?
4. **Include the hidden work:** code review, testing, bug fixing, environments, CI/CD, meetings, production support.
5. **Add buffer for risk**, proportional to unknowns, and call out assumptions.
6. **Spike unknowns.** Time-box a short investigation for anything unfamiliar (new library, integration).
7. **Give a range and a confidence level**, not a single date, and re-estimate as you learn.
8. **Involve the team** (planning poker) to surface different views; the people doing the work estimate it.

## Example

"Payment-retry feature: API 2d, retry scheduler 3d, Kafka event 2d, tests 2d, review/fixes 1d, deployment 1d = 11 days. External gateway sandbox is unknown, so I'd add a 1-day spike and a 20% buffer: **12-14 working days, 80% confidence**."

## Pitfalls to mention

Estimating without understanding the requirement, ignoring testing and review, treating an estimate as a commitment, and pressure-driven optimism. Track actuals versus estimates to improve over time.

# How do you handle an unrealistic deadline?
@ theory | Advanced | Responding with data and options instead of a flat no: clarify, quantify, negotiate scope, escalate early and protect quality.

## Approach

1. **Understand why the date matters.** Is it a hard external commitment (regulation, launch) or an arbitrary target? The reason shapes the options.
2. **Validate with evidence.** Break the work down and show the estimate, assumptions and dependencies; compare with the available capacity.
3. **Raise it early** and be specific: "At the current scope we can deliver by 30 June; the 15 June date needs 40% more capacity."
4. **Offer options, not just problems.**
   - **Reduce scope:** ship an MVP first, defer nice-to-haves.
   - **Phase delivery:** release the critical path now, the rest later.
   - **Add resources** carefully (more people rarely speed up a late project quickly).
   - **Move the date** with a clear new commitment.
   - **Remove obstacles:** unblock dependencies, decisions or environments.
5. **Never silently cut quality.** Skipping tests and reviews creates production incidents and technical debt. If shortcuts are chosen, make the risk explicit and record the debt to be repaid.
6. **Agree and communicate.** Document the decision, then track progress and report risks weekly.

## Example answer (STAR)

"Business asked for a reporting module in two weeks, but my breakdown showed five. I showed the estimate and proposed delivering the top three reports in two weeks with the remaining two in the next sprint. Stakeholders agreed after seeing the trade-offs, the first release met the regulatory need, and we avoided overtime and defects."

## Key message

Be transparent, data-driven and solution-oriented: *"Here is what we can deliver by the date, and here is what it would take to deliver everything."*

# How do you handle a developer who is struggling?
@ theory | Advanced | Diagnose the cause with empathy, give clear expectations and support, track progress, and know when to escalate.

## Approach

1. **Notice early and talk privately.** Don't wait for a review cycle. Start with curiosity: "I noticed X is taking longer than expected. How are things going?"
2. **Diagnose the root cause.** Common causes:
   - *Skill or knowledge gap* (new tech, unfamiliar domain)
   - *Unclear requirements or priorities*
   - *Personal circumstances* or burnout
   - *Motivation / engagement or role fit*
   - *Process issues* (blocked by others, too many interruptions)
3. **Agree on clear expectations and goals** that are specific and measurable ("deliver this module with tests by Friday").
4. **Provide targeted support:** pair programming, code walk-throughs, a mentor, learning time, smaller tasks that build confidence, and clearer task descriptions.
5. **Give regular, specific feedback.** Short weekly one-to-ones, acknowledging improvement and addressing gaps directly and kindly.
6. **Track progress** against the agreed goals and adjust the plan.
7. **Protect the team and delivery.** Re-balance workload if needed so deadlines are not at risk, without publicly singling the person out.
8. **Escalate if needed.** If there is no improvement after reasonable support, involve HR/management and follow a formal improvement plan, with fairness and documentation.

## Example (STAR)

"A developer's tickets kept slipping. In a one-to-one I learned they were unsure about our Kafka setup and afraid to ask. I paired them with a senior for two sessions, split their task into smaller pieces and set a weekly check-in. Within a month their delivery was on track and they became the go-to person for the consumer module."

## Key message

Lead with empathy and clarity, support first, and treat it as a team problem, not just an individual one.

# How do you handle disagreements between developers?
@ theory | Advanced | Listening to both sides, focusing on goals and evidence, deciding with data, and documenting the outcome while preserving relationships.

## Approach

1. **Stay calm and bring it into the open** early; don't let it fester or play out in code review comments.
2. **Listen to each person separately and together.** Make sure everyone feels heard and restate their positions fairly.
3. **Separate people from the problem.** Focus on the shared goal (reliability, delivery speed, maintainability), not who is right.
4. **Use evidence.** Compare options with criteria: performance numbers, a quick prototype or spike, team standards, long-term maintenance cost, and security.
5. **Reach consensus where possible.** Combine ideas, or agree to try one option and revisit by a set date.
6. **Decide when needed.** If there is no agreement, the lead or architect makes the call, explains the reasoning, and everyone commits ("disagree and commit").
7. **Document the decision** (ADR: Architecture Decision Record) so the debate isn't repeated.
8. **Follow up** to make sure relationships are healthy, and address any behaviour issues privately.

## Example (STAR)

"Two developers disagreed on using a scheduled job versus Kafka events for sending notifications. I had each present their case, we listed the criteria (latency, failure handling, complexity), and agreed to prototype both for a day. Kafka won on retry handling; the other developer designed the idempotency part. We recorded the decision in an ADR."

## Key message

Disagreement is healthy when it is respectful and decided on facts. Aim for a decision the whole team can support.

# How do you conduct code reviews?
@ theory | Intermediate | A review checklist (correctness, design, tests, security, performance, readability), review etiquette and process tips.

## Goals

Catch defects early, share knowledge, keep the codebase consistent and maintainable, and help people grow. It is **not** about nitpicking or gatekeeping.

## Process

1. **Keep pull requests small** (ideally under ~400 lines) with a clear description: what, why, how tested.
2. **Automate the basics** (formatting, lint, static analysis, tests in CI) so humans focus on what matters.
3. **Review promptly**, within a working day, to avoid blocking.
4. **Read the description and tests first,** then the code.

## Checklist

| Area | Questions |
|---|---|
| **Correctness** | Does it meet the requirement? Edge cases, null handling, error handling? |
| **Design** | Right abstraction and layering? Duplication? SOLID? |
| **Tests** | Meaningful unit/integration tests? Do they cover failure paths? |
| **Security** | Input validation, authz checks, secrets, SQL injection, sensitive logging? |
| **Performance** | N+1 queries, missing indexes, unbounded loops or memory use? |
| **Concurrency / transactions** | Thread safety, transaction boundaries, idempotency? |
| **Readability** | Clear names, small methods, helpful comments, consistency with standards? |
| **Operations** | Logging, metrics, config, backward compatibility, migrations? |

## Etiquette

- Be **kind and specific**: comment on the code, not the person.
- Ask questions ("what happens if this is null?") rather than issuing commands.
- Prefix severity: **blocker**, **suggestion**, **nit**; praise good work too.
- Explain the *why* and suggest alternatives.
- Resolve disagreements in a call rather than long comment threads.
- Authors respond constructively; reviewers don't demand personal style preferences beyond team standards.

## Leading by example

As a lead I also have my own code reviewed, rotate reviewers to spread knowledge, and track review turnaround time.

# What makes good code?
@ theory | Intermediate | Readable, correct, simple, tested, maintainable and secure code: concrete principles with a before-and-after example.

## Qualities

| Quality | Meaning |
|---|---|
| **Correct** | Does what it should, including edge cases and failures |
| **Readable** | Another developer understands it quickly: clear names, small functions, consistent style |
| **Simple** | No unnecessary complexity (KISS, YAGNI); the simplest design that works |
| **Maintainable** | Easy to change: low coupling, high cohesion, SOLID, no duplication (DRY) |
| **Tested** | Automated tests give confidence to refactor |
| **Robust** | Handles errors and invalid input, fails safely, logs useful context |
| **Secure** | Validates input, protects data, no hard-coded secrets |
| **Efficient enough** | Appropriate data structures; optimise based on measurements, not guesses |
| **Observable** | Meaningful logs, metrics and traces |

## Example

```java
// Hard to read and change
public double calc(double a, int t) {
    if (t == 1) return a * 0.9;
    else if (t == 2) return a * 0.8;
    else return a;
}

// Clearer: intention-revealing names, no magic numbers, easy to extend
public BigDecimal priceAfterDiscount(BigDecimal price, CustomerTier tier) {
    return price.multiply(BigDecimal.ONE.subtract(tier.discountRate()));
}
```

## Practical habits

- Name things for intent; keep functions short and doing one thing.
- Prefer composition and immutability; avoid global mutable state.
- Handle errors explicitly; don't swallow exceptions.
- Comment the *why*, not the *what*.
- Review and refactor continuously; leave code better than you found it ("boy scout rule").

## Interview answer

*Good code is code your teammates can read, trust and change safely: simple, tested and consistent with agreed standards.*
