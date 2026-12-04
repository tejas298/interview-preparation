# How do you divide work among developers?
@ theory | Beginner | I break the feature into independent slices, such as DB/schema, API, UI and integration, and assign by skill and growth need. | Team Lead & Leadership

I break the feature into independent slices, such as DB/schema, API, UI and integration, and assign by skill and growth need. Complex or risky parts go to experienced people, and well-defined modules go to juniors with a reviewer. I agree on interfaces and API contracts first so people can work in parallel without blocking each other. I also avoid single points of knowledge by pairing people across modules.

# How do you estimate a feature?
@ theory | Beginner | I break it into small tasks (analysis, backend, UI, testing, deployment) and estimate each one. | Team Lead & Leadership

I break it into small tasks (analysis, backend, UI, testing, deployment) and estimate each one. I add buffer for unknowns like integrations, client environment issues and review cycles. I give a range (best, likely, worst case) rather than one number, and state my assumptions. I compare against similar past work, and I re-estimate if requirements change.

# How do you handle an unrealistic deadline?
@ theory | Beginner | I don't just say no. I explain what's achievable, with the reasoning behind my estimate. | Team Lead & Leadership

I don't just say no. I explain what's achievable, with the reasoning behind my estimate. Then I offer options: reduce scope (an MVP now, the rest later), add resources if that actually helps, or move the date. I make the trade-offs of each option visible so the decision-makers choose with clear information. I never silently accept it and then miss it.

# How do you handle a developer who is struggling?
@ theory | Beginner | First I talk to them privately to understand why. | Team Lead & Leadership

First I talk to them privately to understand why. It could be a skill gap, unclear requirements, personal issues or poor fit for the task. Then I give targeted help: pairing, smaller tasks, clearer expectations and regular check-ins. I track progress over a few weeks. If it doesn't improve despite support, I involve management with documented facts, but that's the last step.

# How do you handle disagreements between developers?
@ theory | Beginner | I get both sides to explain their reasoning with facts, not opinions. | Team Lead & Leadership

I get both sides to explain their reasoning with facts, not opinions. Then I evaluate against shared criteria: maintainability, performance, delivery time and consistency with our architecture. Where possible, I settle it with a quick proof of concept or benchmark. If it's still unresolved, I make the call, explain why, and make sure the other person feels heard. Then we move on without hard feelings.

# How do you conduct code reviews?
@ theory | Beginner | I look at correctness and logic first, then security (input validation, SQL injection, auth), performance (queries, loops, N+1 problems), readability and test coverage. | Team Lead & Leadership

I look at correctness and logic first, then security (input validation, SQL injection, auth), performance (queries, loops, N+1 problems), readability and test coverage. I keep PRs small and use automation like linters and CI checks so humans focus on design. I give specific, respectful feedback, and I explain the "why" rather than just saying "change this." I also praise good work, because reviews are for learning, not policing.

# What makes good code?
@ theory | Beginner | Good code is readable, correct, simple and testable. | Team Lead & Leadership

Good code is readable, correct, simple and testable. Another developer can understand it without asking me. It has clear naming, small focused methods, proper error handling and no duplication. It's easy to change without breaking things, and it's secure by default. In short, I optimize for the next person who has to maintain it.

# How do you ensure coding standards?
@ theory | Intermediate | I document the standards in a short, practical guide and enforce them with tools: Checkstyle/SonarQube for Java, ESLint/Prettier for Angular, all running in the GitLab CI pipeline. | Team Lead & Leadership

I document the standards in a short, practical guide and enforce them with tools: Checkstyle/SonarQube for Java, ESLint/Prettier for Angular, all running in the GitLab CI pipeline. Merge requests can't be merged if quality gates fail. I reinforce this through code reviews and onboarding. Automation handles the style, so reviews can focus on design.

1.  How do you handle production incidents?
2.  How do you communicate technical risks to management?
3.  How do you handle changing requirements?
4.  How do you mentor junior developers?
5.  How do you decide whether to refactor or deliver a feature?
6.  How do you perform technical design reviews?
7.  How do you handle technical debt?
8.  Tell me about a difficult production issue you solved.
9.  Tell me about a performance improvement you made.
10. Tell me about a technical disagreement you handled.
11. Tell me about a project you led from development through production.

```java
@Injectable({ providedIn: 'root' })
```

This registers the service as a singleton for the whole app. Angular creates one instance and injects it anywhere, with no need to list
