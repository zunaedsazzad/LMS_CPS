/**
 * The systems and web track, plus the two courses that exist to exercise the
 * states a catalogue has to render honestly:
 *
 *   · a **private** course, which must not appear on any public surface;
 *   · an **archived** one, which shows an Archived badge in the dashboard and
 *     is likewise invisible to the catalogue.
 *
 * Both are seeded on purpose. A demo where every course is public and current
 * proves nothing about the code paths that hide the ones that are not.
 */
import type { SeedCourse } from './types';

export const SYSTEMS_COURSES: SeedCourse[] = [
  {
    key: 'databases',
    type: 'course',
    name: 'Database Systems & SQL',
    slug: 'database-systems-and-sql',
    description: `How relational databases actually work, and how to write SQL that survives contact with real data volumes.

Most SQL teaching stops at the syntax of a join. This course starts there and keeps going: how the planner decides between a sequential scan and an index, what a transaction isolation level really promises, why your query got slow after the table grew, and what normalisation buys you and what it costs.

We use PostgreSQL throughout, but the ideas — relational algebra, indexing, transactions, the cost model — are the ones every relational system shares.

You will finish able to read \`EXPLAIN ANALYZE\` output and act on it, which is the single most useful database skill there is.`,
    subject: ['Databases', 'Systems'],
    level: 'Intermediate',
    topics: [
      'The relational model',
      'SELECT, joins and set operations',
      'Aggregation, grouping and window functions',
      'Normalisation to 3NF, and when to stop',
      'Indexes and the query planner',
      'Transactions and isolation levels',
      'Reading EXPLAIN ANALYZE',
      'Schema design for change',
    ],
    learningOutcomes: [
      'Write correct multi-table queries with joins, aggregation and window functions',
      'Normalise a schema to 3NF and argue for any denormalisation you keep',
      'Choose an index from a query’s predicates, and state what that index costs',
      'Read a query plan and identify the step responsible for the runtime',
      'Pick an isolation level from the anomaly you actually need to prevent',
    ],
    prerequisites: [
      'Basic programming in any language',
      'No prior SQL required',
    ],
    maximumStudents: 60,
    startsInDays: -100,
    endsInDays: 35,
    enrollmentOpensInDays: -130,
    enrollmentClosesInDays: 20,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.42,
    staff: [
      { email: 'teacher_3@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'The Relational Model',
        items: [
          {
            itemType: 'text',
            title: 'Tables, keys and why the model is worth the constraint',
            freePreview: true,
            textBody: `# The relational model

A table is a set of rows over a fixed set of typed columns. That is deliberately restrictive, and the restriction is what buys you a query planner: because the structure is uniform, the system can reason about access paths you did not specify.

## Keys

- **Primary key** — identifies a row uniquely. One per table.
- **Foreign key** — a column whose values must exist as a key in another table. This is the database enforcing a fact your application would otherwise have to remember to check.
- **Unique constraint** — like a primary key, but you may have several.

A foreign key is not overhead. It is the difference between "orphaned rows are impossible" and "orphaned rows have not happened yet".

## A first query

\`\`\`sql
select s.name, c.title, e.enrolled_at
from   enrollments e
join   students s on s.id = e.student_id
join   courses  c on c.id = e.course_id
where  e.status = 'active'
order  by e.enrolled_at desc
limit  20;
\`\`\`

## NULL is not a value

\`NULL\` means unknown, and comparisons against it are neither true nor false:

\`\`\`sql
where score = null      -- never matches anything
where score is null     -- what you meant
\`\`\`

This catches everyone once. It catches aggregate functions too: \`count(col)\` skips NULLs while \`count(*)\` does not.`,
          },
          {
            itemType: 'file',
            title: 'Full course recording',
            libraryKey: 'lib-sql-full-course',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'Sample schema and seed rows',
            libraryKey: 'lib-sample-schema',
          },
        ],
      },
      {
        name: 'Joins, Grouping and Windows',
        items: [
          {
            itemType: 'text',
            title: 'Where clauses, group by, and the order things happen in',
            textBody: `# Logical order of evaluation

Not the order you write them in, which is why \`WHERE\` cannot see a column alias from \`SELECT\`:

\`\`\`
FROM -> WHERE -> GROUP BY -> HAVING -> SELECT -> ORDER BY -> LIMIT
\`\`\`

Two consequences worth internalising:

- \`WHERE\` filters rows **before** grouping; \`HAVING\` filters groups after. Filter in \`WHERE\` whenever you can — it shrinks the work the grouping has to do.
- \`ORDER BY\` runs after \`SELECT\`, so it *can* use an alias.

## Join types

- \`INNER JOIN\` — rows matching on both sides.
- \`LEFT JOIN\` — every left row, NULLs where the right has no match.
- \`FULL OUTER JOIN\` — every row from both.
- \`CROSS JOIN\` — every combination. Usually an accident.

> A \`LEFT JOIN\` with a condition on the right table in the \`WHERE\` clause silently becomes an inner join, because NULL fails the test. Put that condition in the \`ON\` clause instead.

## Window functions

Aggregate without collapsing rows:

\`\`\`sql
select
  student_id,
  score,
  rank()      over (partition by course_id order by score desc) as rank_in_course,
  avg(score)  over (partition by course_id)                     as course_average
from results;
\`\`\`

This is the tool that replaces a correlated subquery and a self-join, and it is usually much faster than either.`,
          },
          {
            itemType: 'assessment',
            title: 'Quiz — SQL fundamentals',
            assessmentKey: 'as-sql-fundamentals',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 30,
              requiredToAttempt: true,
              allowLate: false,
              shuffleQuestions: false,
            },
          },
        ],
      },
      {
        name: 'Design and Normalisation',
        items: [
          {
            itemType: 'text',
            title: 'Normal forms, and the point at which to stop',
            textBody: `# Normalisation

Each normal form removes a class of update anomaly.

- **1NF** — every column holds a single value. No comma-separated lists.
- **2NF** — no non-key column depends on only part of a composite key.
- **3NF** — no non-key column depends on another non-key column.

3NF is the working target. Beyond it (BCNF, 4NF) the returns fall off sharply for most applications.

## Why it matters

Store a student's department name in the enrolment row and you have three problems: the same department is spelled two ways within a month; renaming it means an UPDATE across a large table; and a department with no enrolments cannot exist at all. All three are the same fact stored in the wrong place.

## When to denormalise deliberately

Sometimes a derived value is worth storing — a count, a total, a cached last-activity timestamp. The rule is that it must have **one writer and a way to recompute it**. A denormalised figure that can only be incremented will drift, and there is no constraint to catch it.

> This platform's own \`enrolledStudentsCount\` is exactly that case: it is recomputed with a COUNT after every roster change rather than incremented, because a missed decrement would be permanent.`,
          },
          {
            itemType: 'file',
            title: 'Normalisation to 3NF — slides',
            libraryKey: 'lib-normalisation-slides',
          },
        ],
      },
      {
        name: 'Making It Fast',
        items: [
          {
            itemType: 'text',
            title: 'Indexes, plans, and reading EXPLAIN ANALYZE',
            textBody: `# Indexes

A B-tree index is a sorted structure over one or more columns. It turns a full scan into a lookup — and costs you space, write throughput, and maintenance.

## When an index is not used

- The predicate is not **sargable**: \`where lower(email) = $1\` cannot use an index on \`email\`. Index the expression instead.
- The planner estimates it will match most of the table, in which case a sequential scan really is cheaper.
- Statistics are stale. \`ANALYZE\` the table and try again.

## Composite index column order matters

An index on \`(a, b)\` serves \`where a = ?\`, and \`where a = ? and b = ?\`, but **not** \`where b = ?\`. Think of a phone book ordered by surname then first name.

## Reading a plan

\`\`\`sql
explain analyze
select ... ;
\`\`\`

Read from the innermost node outwards, and compare **estimated** rows with **actual** rows. A large discrepancy is the single most useful signal there is: the planner chose its strategy on a number that turned out to be wrong, and everything above that node is built on the mistake.

Then look for: a sequential scan on a large table, a nested loop with a high row count on the inner side, and any sort that spilled to disk.

> Add an index because a plan told you to, not because a column appears in a WHERE clause. Unused indexes are pure cost.`,
          },
          {
            itemType: 'file',
            title: 'PostgreSQL — indexes and the query planner',
            libraryKey: 'lib-postgres-indexes',
          },
        ],
      },
    ],
  },

  {
    key: 'operating-systems',
    type: 'course',
    name: 'Operating Systems Essentials',
    slug: 'operating-systems-essentials',
    description: `What the operating system is doing while your program runs.

Processes and threads, scheduling, virtual memory, file systems and concurrency — taught from the position that these are not exam topics but the explanation for behaviour you have already seen: why a program is slow when it should not be, why a race condition appears only under load, why memory usage does not match what you allocated.

Based on the structure of *Operating Systems: Three Easy Pieces*, with concurrency taught through code you write and then break on purpose.`,
    subject: ['Systems', 'Computer Science Core'],
    level: 'Intermediate',
    topics: [
      'Processes, threads and context switching',
      'CPU scheduling policies',
      'Virtual memory and paging',
      'Page replacement',
      'Concurrency: locks and condition variables',
      'Deadlock and its four conditions',
      'File systems and journaling',
      'System calls and the kernel boundary',
    ],
    learningOutcomes: [
      'Explain what a context switch saves and what it costs',
      'Compare scheduling policies by the workload they are good for',
      'Trace an address from virtual to physical through a page table',
      'Write correct concurrent code with locks and condition variables',
      'Identify which of Coffman’s conditions a given design breaks',
    ],
    prerequisites: [
      'C Programming Fundamentals, or equivalent C experience',
      'Comfort at a Unix command line',
    ],
    maximumStudents: 70,
    startsInDays: -80,
    endsInDays: 25,
    enrollmentOpensInDays: -110,
    enrollmentClosesInDays: 10,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.29,
    staff: [
      { email: 'teacher_3@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'Processes and Scheduling',
        items: [
          {
            itemType: 'text',
            title: 'What a process is, and what a switch between two costs',
            freePreview: true,
            textBody: `# Processes

A process is a program plus its state: address space, open file descriptors, registers, and a place in the scheduler's queues. A thread shares the address space and file descriptors with its siblings but has its own stack and registers.

That difference is the whole of the trade-off. Threads communicate through shared memory, which is fast and is why data races exist. Processes are isolated, which is safe and is why IPC costs more.

## Context switching

Saving one process's registers and program counter, loading another's, and — across processes — swapping the memory mappings, which invalidates TLB entries. The direct cost is small; the cache and TLB effects after it are not, and they are what makes an over-threaded program slower than a single-threaded one.

## Scheduling policies

- **FIFO** — simple; one long job at the front delays everything (convoy effect).
- **Shortest Job First** — optimal average turnaround, requires knowing job lengths, starves long jobs.
- **Round robin** — a time quantum each. Fair and responsive; a very small quantum wastes time switching.
- **Multi-level feedback queue** — what real systems use. Start high priority, demote jobs that use their whole quantum, periodically reset. This approximates SJF **without knowing job lengths**, which is the trick.

> "Which policy is best" has no answer without a workload. Interactive systems optimise response time; batch systems optimise throughput; those want different things.`,
          },
          {
            itemType: 'file',
            title: 'Operating Systems: Three Easy Pieces',
            libraryKey: 'lib-ostep-book',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'CPU scheduling — slides',
            libraryKey: 'lib-scheduling-slides',
          },
        ],
      },
      {
        name: 'Virtual Memory',
        items: [
          {
            itemType: 'text',
            title: 'Address translation, page faults and replacement',
            textBody: `# Virtual memory

Every process sees a private address space starting at zero. The hardware translates each virtual address to a physical one through a page table maintained by the kernel.

This buys three things at once: isolation (a process cannot name another's memory), the illusion of more memory than exists, and the ability to place a process anywhere in physical memory.

## Translation

A virtual address splits into a page number and an offset. The page number indexes the page table; the entry gives a physical frame number; the offset is unchanged. Real systems use multi-level page tables so that a sparse address space does not need a table entry for every page.

The **TLB** caches recent translations. A TLB miss is expensive, which is why access patterns that stay within a few pages beat ones that jump around — the same reason arrays outperform linked lists.

## Page faults

A reference to a page not currently resident traps to the kernel, which fetches the page from disk and restarts the instruction. This is transparent and enormously slow: roughly a hundred thousand times the cost of a cache hit.

## Replacement policies

- **FIFO** — evict the oldest. Suffers Bélády's anomaly: more frames can mean *more* faults.
- **LRU** — evict the least recently used. Good, but exact LRU needs per-access bookkeeping.
- **Clock** — approximate LRU with one reference bit per page. What real systems ship, because it is nearly as good and vastly cheaper.

> "My program uses 4 GB of memory" usually means 4 GB of virtual address space reserved. Resident set size is the number that matters.`,
          },
          {
            itemType: 'assessment',
            title: 'Quiz — operating system concepts',
            assessmentKey: 'as-os-concepts',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 25,
              requiredToAttempt: false,
              allowLate: true,
              shuffleQuestions: true,
            },
          },
        ],
      },
      {
        name: 'Concurrency',
        items: [
          {
            itemType: 'text',
            title: 'Locks, condition variables and the four conditions for deadlock',
            textBody: `# Concurrency

\`\`\`c
counter++;
\`\`\`

is three operations — load, add, store — and two threads interleaving them lose an increment. That is a data race, and it is invisible in the source.

## Locks

\`\`\`c
pthread_mutex_lock(&m);
counter++;
pthread_mutex_unlock(&m);
\`\`\`

Correct, and now the critical section is serialised. Hold locks for as short a time as possible and never across a blocking call you do not control.

## Condition variables

For waiting on a state, not on a lock:

\`\`\`c
pthread_mutex_lock(&m);
while (!ready)                       /* while, NOT if */
    pthread_cond_wait(&cv, &m);
/* ready is true and we hold the lock */
pthread_mutex_unlock(&m);
\`\`\`

The \`while\` is not defensive style. Spurious wakeups are permitted by the specification, and another thread may have consumed the condition between the signal and your reacquiring the lock. An \`if\` here is a bug that appears under load and nowhere else.

## Deadlock

Four conditions, all necessary:

1. **Mutual exclusion** — a resource is held exclusively.
2. **Hold and wait** — a thread holds one and waits for another.
3. **No preemption** — a resource cannot be taken away.
4. **Circular wait** — a cycle in the waiting graph.

Break any one and deadlock is impossible. The cheapest in practice is (4): impose a global lock ordering and always acquire in that order. It costs nothing at run time and is a rule people can actually follow.`,
          },
          {
            itemType: 'file',
            title: 'Locks, condition variables and deadlock',
            libraryKey: 'lib-concurrency-notes',
          },
        ],
      },
    ],
  },

  {
    key: 'fullstack-web',
    type: 'batch',
    name: 'Full-Stack Web Development',
    label: '2026 Spring Batch',
    slug: 'full-stack-web-development-2026-spring',
    description: `A project batch: you finish it with something deployed that other people can use.

We build one application end to end over ten weeks — a real database schema, a typed API, an accessible front end, authentication that is not a security incident, and a deployment that survives being shown to somebody. The stack is TypeScript, React, Node and PostgreSQL, but the decisions we discuss are stack-independent.

Being a batch rather than a self-paced course is the point. Everyone works on the same thing at the same time, code review is mutual, and the deadlines are real.`,
    subject: ['Web Development', 'JavaScript', 'Databases'],
    level: 'Intermediate',
    topics: [
      'HTTP and the request lifecycle',
      'TypeScript for application code',
      'React and component state',
      'API design and validation',
      'Authentication and sessions',
      'Talking to a database safely',
      'Accessibility as a requirement',
      'Deployment and environment configuration',
    ],
    learningOutcomes: [
      'Design and build a typed HTTP API with real validation at the boundary',
      'Build an accessible React front end that handles loading and error states honestly',
      'Implement session authentication without inventing your own cryptography',
      'Write database access that is injection-safe by construction',
      'Deploy an application and configure it per environment without leaking secrets',
    ],
    prerequisites: [
      'One programming language at a working level',
      'Basic HTML and CSS',
      'Database Systems & SQL is recommended alongside',
    ],
    maximumStudents: 40,
    startsInDays: -35,
    endsInDays: 35,
    enrollmentOpensInDays: -65,
    enrollmentClosesInDays: -14,
    accessAfterEnd: true,
    progressStyle: 'sequential',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.55,
    staff: [
      { email: 'teacher_3@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'enrollments.manage', 'communication.manage', 'course.settings'] },
      { email: 'teacher_2@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'The Request Lifecycle',
        items: [
          {
            itemType: 'text',
            title: 'What happens between the click and the pixels',
            freePreview: true,
            textBody: `# From click to render

1. **DNS** resolves the hostname to an address.
2. **TCP** connects; **TLS** negotiates a session.
3. The browser sends an **HTTP request** — a method, a path, headers, sometimes a body.
4. The server responds with a **status**, headers and a body.
5. The browser parses HTML, discovers subresources, fetches them, builds the DOM and CSSOM, and paints.
6. JavaScript runs and can change all of the above.

Almost every performance question and every security question lives somewhere on that list, and being able to say *where* is most of the skill.

## Status codes that mean something

- \`200\` OK · \`201\` Created · \`204\` No Content
- \`301\` Moved Permanently · \`302\` Found · \`304\` Not Modified
- \`400\` Bad Request · \`401\` Unauthenticated · \`403\` Forbidden · \`404\` Not Found · \`409\` Conflict · \`422\` Unprocessable
- \`500\` Internal Server Error · \`502\` Bad Gateway · \`504\` Gateway Timeout

\`401\` versus \`403\` is the one people get wrong: 401 means *we do not know who you are*, 403 means *we do, and you may not*.

## Idempotence

\`GET\`, \`PUT\` and \`DELETE\` are expected to be idempotent — making the request twice has the same effect as making it once. \`POST\` is not, which is why a retried \`POST\` can create two records and why anything retryable should be a \`PUT\` with a client-chosen key.`,
          },
          {
            itemType: 'file',
            title: 'HTTP, status codes and caching — primer',
            libraryKey: 'lib-http-primer',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'MDN — JavaScript guide',
            libraryKey: 'lib-mdn-javascript',
          },
        ],
      },
      {
        name: 'Front End',
        items: [
          {
            itemType: 'text',
            title: 'Components, state, and the three states every screen has',
            textBody: `# State is the hard part

A component renders from its props and its state. Everything difficult about front-end work is deciding where a piece of state lives.

Two rules that resolve most of it:

- **Lift state to the lowest common ancestor** of the components that need it, and no higher. State parked at the root re-renders the world.
- **Do not duplicate derived state.** If \`fullName\` can be computed from \`first\` and \`last\`, compute it. A stored copy is a second source of truth that will disagree.

## The three states of every screen

Every screen that fetches anything has three, and shipping only the third is the most common front-end bug there is:

1. **Loading** — say so. A blank area reads as broken.
2. **Error** — say what failed and what the person can do. "Something went wrong" is not that.
3. **Empty** — a list with no rows is not an error, and it should not look like one.

## Accessibility is not a later pass

- Every input needs a label. A placeholder is not a label; it disappears on focus.
- Interactive things must be reachable by keyboard, in a sensible order.
- Colour alone must never carry meaning.
- Contrast at least 4.5:1 for body text.

Doing this from the start costs nothing. Retrofitting it costs a rewrite of the markup.`,
          },
          {
            itemType: 'file',
            title: 'React — learn the fundamentals',
            libraryKey: 'lib-react-docs',
          },
        ],
      },
      {
        name: 'Back End and Data',
        items: [
          {
            itemType: 'text',
            title: 'Validate at the boundary, parameterise everything',
            textBody: `# The boundary

Every value that arrives from a client is untrusted. Not "probably fine" — untrusted, including from your own front end, because an attacker will not use your front end.

## Validate once, at the edge

Parse the request body into a typed value at the boundary and work with that type afterwards. Validation scattered through the handlers is validation that will be missing from one of them.

## SQL injection is solved, so solve it

\`\`\`js
// never
db.query(\`select * from users where email = '\${email}'\`);

// always
db.query('select * from users where email = $1', [email]);
\`\`\`

A parameterised query does not interpolate — the value never becomes part of the statement. This is not a mitigation, it is a construction that makes the bug impossible.

## Passwords

Do not invent anything. Use a library, use a slow hash designed for the job — bcrypt, scrypt, argon2 — never a plain SHA. And do not hash on the client: it just makes the hash the password.

## Authorisation is not authentication

Knowing *who* someone is says nothing about what they may do. Every endpoint that touches a resource must check that this caller may touch *this* resource — not merely that they are signed in. The second check is the one that gets forgotten, and it is the one that leaks other people's data.

> Do the authorisation check on the server, always. A hidden button is a UI convenience, not a control.`,
          },
          {
            itemType: 'assessment',
            title: 'Quiz — web fundamentals',
            assessmentKey: 'as-web-fundamentals',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 25,
              requiredToAttempt: false,
              allowLate: true,
              shuffleQuestions: false,
            },
          },
        ],
      },
      {
        name: 'Ship It',
        items: [
          {
            itemType: 'text',
            title: 'Environments, secrets and the deployment checklist',
            textBody: `# Shipping

## Configuration

Everything that differs between your machine and production is configuration: database URLs, API keys, feature flags. It belongs in the environment, never in the repository.

Two rules:

- **Fail fast on a missing variable.** A server that starts with no database URL and discovers it on the first request has turned a startup error into an outage.
- **Never put a secret in a client bundle.** Anything prefixed to be public *is* public. There is no such thing as a secret the browser can read.

## Before you call it deployed

- HTTPS everywhere, with HTTP redirected.
- Error pages that do not print a stack trace.
- Logs that do not contain passwords, tokens or personal data.
- A migration path — how does the schema change once there is real data in it?
- A backup you have actually restored from once.

That last one is the difference between having backups and having a recovery plan.

## The final project

Deploy your application, then write a short design note: what you built, what you would change, and the decision you are least sure about. The note is graded alongside the code, and the honest uncertainty is worth more marks than a confident claim.`,
          },
          {
            itemType: 'file',
            title: 'Git — everyday commands handbook',
            libraryKey: 'lib-git-handbook',
          },
          {
            itemType: 'file',
            title: 'The command line for programmers',
            libraryKey: 'lib-linux-cli-basics',
          },
          {
            itemType: 'assessment',
            title: 'Final project submission',
            description: 'Code, README and design note. Due at the end of week ten.',
            assessmentKey: 'as-final-project',
            assessmentMode: 'assignment',
            submissionEndsInDays: 21,
            placementConfig: {
              timeLimitMinutes: null,
              requiredToAttempt: false,
              allowLate: true,
              shuffleQuestions: false,
            },
          },
        ],
      },
    ],
  },

  // ─────────────────────────────────── private: staff-facing, never public
  {
    key: 'problem-setting-workshop',
    type: 'course',
    name: 'Problem-Setting Workshop',
    label: 'Faculty only',
    slug: 'problem-setting-workshop',
    description: `An internal workshop for the coaching staff on writing, testing and judging contest problems.

Statement writing, test data design, anti-hash and anti-quicksort cases, and the checker and validator harness we use for the mock regionals. Private by design — the material includes unpublished problems intended for next season.`,
    subject: ['Competitive Programming', 'Algorithms'],
    level: 'Advanced',
    topics: [
      'Writing an unambiguous statement',
      'Designing test data that discriminates',
      'Anti-hash and anti-quicksort cases',
      'Validators and checkers',
      'Difficulty calibration',
      'Running a mock regional',
    ],
    learningOutcomes: [
      'Write a problem statement with no ambiguity a competitor can exploit',
      'Design a test set that separates the intended solution from the plausible wrong ones',
      'Build a validator and a special-judge checker',
      'Calibrate difficulty against a target solve count',
    ],
    prerequisites: ['Instructor or coaching staff', 'Substantial contest experience'],
    maximumStudents: 12,
    startsInDays: -30,
    endsInDays: 90,
    enrollmentOpensInDays: -40,
    enrollmentClosesInDays: 60,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'private',
    reviewsEnabled: false,
    fillRatio: 0,
    staff: [
      { email: 'teacher_4@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage', 'course.settings'] },
    ],
    lessons: [
      {
        name: 'Statements and Test Data',
        items: [
          {
            itemType: 'text',
            title: 'A statement is a specification',
            textBody: `# Writing the statement

A competitor will read your statement adversarially, under time pressure, in a second language. Write accordingly.

## Non-negotiables

- **State every bound.** n, the values, the sum over all test cases. An unstated bound is a bound somebody will violate.
- **Say whether input is sorted, distinct, connected.** If you do not say it, it is not true, and a solution relying on it is correct by luck.
- **Define ties and edge cases.** Empty input, n = 1, all values equal. Every one of those will be in the test data, so it must be in the statement.
- **Give a worked sample with an explanation.** The explanation is where ambiguity gets found, usually by the setter.

## The test

Hand the statement to someone who has not seen the problem and ask them to restate the task in one sentence. If they cannot, or they get it wrong, the statement is the problem — not the reader.

> Ambiguity discovered during a contest costs every team the same twenty minutes, and clarification replies never reach everyone equally.`,
          },
          {
            itemType: 'text',
            title: 'Test data that discriminates',
            textBody: `# Designing tests

A test set exists to separate the intended solution from the plausible wrong ones. Random data rarely does that.

## The layers

1. **Samples** — small, readable, in the statement.
2. **Hand-written edge cases** — n = 1, all equal, maximum values, empty structures.
3. **Random small** — for stress testing against a brute force.
4. **Random maximal** — at the stated bounds, for time limits.
5. **Adversarial** — built against a specific wrong approach.

Layer 5 is the one that takes the work and the one that makes the problem.

## Adversarial cases worth having

- **Anti-quicksort**: input constructed so a naive pivot degrades to O(n²).
- **Anti-hash**: keys colliding under an unrandomised \`unordered_map\`. Standard against C++ solutions.
- **Deep recursion**: a path graph that overflows the stack in a DFS solution.
- **Precision**: values where a double-based solution is off by an epsilon.

## Calibration

Decide the target solve count before you set the limits. Then have two people who have not seen the solution attempt it, and time them. A problem you believe is medium is a problem you have already solved.`,
          },
        ],
      },
      {
        name: 'Judging',
        items: [
          {
            itemType: 'text',
            title: 'Validators, checkers and time limits',
            textBody: `# The harness

## Validators

A validator reads a test file and asserts it satisfies every constraint in the statement. Run it over **every** test, including the samples. It catches the case where a generator drifted out of bounds and the intended solution happens to cope but a correct one does not.

## Checkers

Needed whenever the answer is not unique — any valid construction, any shortest path, any optimal assignment. A checker reads the input, the contestant's output and the jury's, and decides. Two rules: never compare against the jury's output textually, and always verify the contestant's output is well-formed before scoring it.

## Time limits

Set the limit at roughly **three times** the slowest intended solution, measured on the judging hardware. Tight limits do not filter bad algorithms; they filter slow languages, which is a different and unfair thing.

Test the intended solution in every language you accept. If Python cannot pass a problem at all, say so in advance or reconsider the bounds.`,
          },
          {
            itemType: 'file',
            title: 'ICPC Asia regional — past problem archive',
            libraryKey: 'lib-icpc-past-problems',
          },
        ],
      },
    ],
  },

  // ──────────────────────────────── archived: retired, kept for its alumni
  {
    key: 'java-legacy',
    type: 'course',
    name: 'Introduction to Java',
    label: 'Retired 2025',
    slug: 'introduction-to-java',
    description: `Retired. This course ran from 2023 to 2025 and has been replaced by Python for Programmers as the platform's first-language track.

The material remains available to everyone who took it. New enrolments are closed.`,
    subject: ['Programming Fundamentals'],
    level: 'Beginner',
    topics: [
      'The JVM and compilation',
      'Classes and objects',
      'Inheritance and interfaces',
      'Collections',
      'Exceptions',
    ],
    learningOutcomes: [
      'Write, compile and run a Java program',
      'Model a small domain with classes and interfaces',
      'Use the collections framework appropriately',
    ],
    prerequisites: ['None'],
    maximumStudents: 100,
    startsInDays: -700,
    endsInDays: -400,
    enrollmentOpensInDays: -730,
    enrollmentClosesInDays: -420,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: false,
    archivedDaysAgo: 220,
    fillRatio: 0.14,
    staff: [
      { email: 'teacher_2@gmail.com', permissions: ['curriculum.manage'] },
    ],
    lessons: [
      {
        name: 'Getting Started with Java',
        items: [
          {
            itemType: 'text',
            title: 'Course archive notice',
            textBody: `# This course has been retired

*Introduction to Java* ran for four cohorts between 2023 and 2025. It is no longer offered.

If you are looking for a first programming course, take **Python for Programmers** or **C Programming Fundamentals** instead. If you specifically need Java — because a syllabus or an employer requires it — the material here remains readable and the concepts have not moved.

Everyone who completed a cohort keeps access to their progress and results.`,
          },
          {
            itemType: 'text',
            title: 'Classes, objects and the JVM',
            textBody: `# Java, briefly

Java compiles to bytecode, which the JVM executes. That indirection is what makes the same \`.class\` file run anywhere there is a JVM, and it is also why startup is slower than a native binary and why the JIT makes long-running programs faster than short ones.

\`\`\`java
public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, world");
    }
}
\`\`\`

Everything lives in a class. There are no free functions, which is either discipline or ceremony depending on the day.

## Objects and references

A Java variable of a class type holds a *reference*, not the object. Assigning copies the reference, exactly as in Python — and \`==\` compares references while \`.equals()\` compares contents, which is the source of the most common Java bug there is:

\`\`\`java
String a = new String("hi");
String b = new String("hi");
a == b        // false
a.equals(b)   // true
\`\`\``,
          },
        ],
      },
    ],
  },
];
