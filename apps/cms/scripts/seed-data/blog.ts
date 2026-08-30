/**
 * The blog.
 *
 * Every category carries at least two published posts, because the article page
 * renders a "More in {category}" strip and a category of one shows an empty
 * band. Tags are drawn from a small reused pool for the same reason: a tag
 * facet where every tag matches exactly one post is a list, not a filter.
 *
 * The status mix is deliberate. `published` with a past `liveAt` is the only
 * combination the public list shows — a `scheduled` post with a future date, a
 * `draft`, and an archived post are all seeded so the dashboard's blog panel
 * has every badge to render and the visibility rule is visibly doing something.
 *
 * ⚠️ `liveAt`, never `publishedAt`. Strapi reserves that name even with
 * draft-and-publish off and would overwrite it with the row's creation time,
 * which would put every scheduled post live immediately.
 */
import type { SeedBlogCategory, SeedBlogPost } from './types';

export const BLOG_CATEGORIES: SeedBlogCategory[] = [
  {
    key: 'competitive',
    name: 'Competitive Programming',
    slug: 'competitive-programming',
    description: 'Contest preparation, ICPC, and the habits that separate a good solver from a fast one.',
  },
  {
    key: 'algorithms',
    name: 'Algorithms & Data Structures',
    slug: 'algorithms-and-data-structures',
    description: 'The techniques themselves, explained without the hand-waving.',
  },
  {
    key: 'career',
    name: 'Career & Interviews',
    slug: 'career-and-interviews',
    description: 'Getting the first job, and what interviews are actually testing.',
  },
  {
    key: 'tutorials',
    name: 'Tutorials',
    slug: 'tutorials',
    description: 'Step-by-step walkthroughs you can follow at a keyboard.',
  },
  {
    key: 'platform',
    name: 'Platform News',
    slug: 'platform-news',
    description: 'New courses, new batches, and changes to how the academy works.',
  },
];

export const BLOG_POSTS: SeedBlogPost[] = [
  // ────────────────────────────────────────────── Competitive Programming
  {
    title: 'A practical guide to your first ICPC regional',
    slug: 'first-icpc-regional-guide',
    excerpt:
      'What actually happens on the day, what to bring, and the three team habits that matter more than any algorithm you could revise the night before.',
    categoryKey: 'competitive',
    authorEmail: 'teacher_1@gmail.com',
    tags: ['ICPC', 'contest', 'teamwork', 'beginner'],
    status: 'published',
    liveInDays: -240,
    seoTitle: 'Your first ICPC regional: a practical guide',
    seoDescription:
      'A coach’s guide to competing at your first ICPC Asia regional — preparation, the day itself, and the team habits that decide the result.',
    body: `Every year I coach teams through their first regional, and every year the same things go wrong. Almost none of them are about algorithms.

## The week before

Do not learn anything new. Seriously. A technique you met on Tuesday is not a technique you can deploy on Saturday under pressure, and the hours are better spent on the two things that are actually undertrained: your reference sheet and your team's opening.

Print the reference. Test it by having someone name an algorithm while you time how long it takes to find the page. If that is over twenty seconds, your contents page is not good enough.

## The morning

Arrive early enough to be bored. The practice session exists so that you find out about the keyboard layout, the compiler version and the printing workflow *before* they cost you twenty minutes. Use it for that and not for solving the practice problems.

## The first forty minutes

This is the part that decides your result.

- Split the problem set three ways immediately. One from the front, one from the back, one from the middle.
- Nobody codes for the first ten minutes. Nobody.
- After ten minutes you should have a rough difficulty ordering that all three of you agree on.

The most common failure mode in a first regional is all three people reading problem A, because it is first, and discovering at minute forty that problem J was the easy one and six teams have already solved it.

## Handing over the machine

You have one computer. The person typing is the bottleneck, and the other two are not spectators — they are reading ahead, or working a sample by hand on paper, or writing out a solution so it can be typed in one pass.

Hand over when you are **stuck**, not when you are finished. Fifteen minutes without progress is a handover. Say the words out loud: "I've been on this fifteen minutes, take it."

## Hour four

Stop opening new problems. Convert what you have. The nearly-working solution, the one that fails on the third sample, the one that needs faster input — those are worth more than anything you can start now.

> A submitted problem is worth infinitely more than a nearly-solved one. This is obvious and teams ignore it every single year.

## Afterwards

Upsolve within the week, while you still remember what you were thinking. Not by reading the editorial front to back — read the first paragraph, find the idea you were missing, and then go and solve it yourself.

Write down the *tell*: what feature of the problem should have suggested that technique? A year from now that one line will be worth more to you than the code.`,
  },
  {
    title: 'Why your dynamic programming solution is timing out',
    slug: 'why-your-dp-is-timing-out',
    excerpt:
      'Six reasons a correct DP does not fit in the limit, in the order you should check them — starting with the one that is almost always the answer.',
    categoryKey: 'competitive',
    authorEmail: 'teacher_4@gmail.com',
    tags: ['dynamic programming', 'optimisation', 'contest', 'algorithms'],
    status: 'published',
    liveInDays: -180,
    seoTitle: 'Why your DP is timing out',
    seoDescription:
      'A checklist for a dynamic programming solution that is correct but too slow: state size, transition cost, memory layout and the fixes for each.',
    body: `Your recurrence is right. The samples pass. The judge says time limit exceeded. Here is the order to check things in.

## 1. Count your states, then multiply

The most common answer, by a distance. Write down the state space size and multiply by the cost of one transition:

\`\`\`
states  = n * k        = 10^5 * 10^3 = 10^8
per     = O(k)         = 10^3
total   = 10^11        -> not happening
\`\`\`

If that product is over about 10⁸, no amount of micro-optimisation will save it. You need a smaller state or a cheaper transition, and it is worth being sure which before you start typing.

## 2. Is a dimension doing nothing?

Go back to the sentence that defines \`dp[...]\`. For every index, ask what changes if you remove it. Very often one dimension is a function of another and was never independent — \`dp[i][j]\` used only ever with \`j = i + 1\` is a one-dimensional DP wearing a costume.

## 3. Is the transition a loop that could be a data structure?

This is where the real wins are.

- A max over a **sliding window** → monotonic deque, O(1) amortised instead of O(k).
- A max over a **prefix** → running maximum, or a segment tree if it is not monotone.
- \`dp[i] = min(dp[j] + b[j] * a[i])\` → **convex hull trick**.
- A cost satisfying the quadrangle inequality → **Knuth optimisation**, O(n²) instead of O(n³).

## 4. Memory, and the cache

An O(n²) table of \`long long\` at n = 10⁴ is 800 MB. Even when it fits, a table that does not fit in cache is slow in a way the complexity does not show.

Roll the array: if \`dp[i]\` depends only on \`dp[i-1]\`, keep two rows. For 0/1 knapsack, keep one and iterate capacity downward.

## 5. Recursion overhead

Memoised recursion is easier to get right, and on a hot path the call overhead and the stack traffic are real. Convert to tabulation once it is correct — usually a two to three times constant-factor win, occasionally more.

## 6. It is not the DP

Check the input reading. At n = 10⁶, unbuffered \`cin\` without \`sync_with_stdio(false)\` can be most of your runtime, and no change to the recurrence will fix that.

---

Work down the list in order. Steps 1 and 2 are free and answer it most of the time.`,
  },
  {
    title: 'Reading a Codeforces editorial properly',
    slug: 'reading-an-editorial-properly',
    excerpt:
      'Reading the whole editorial is the fastest way to feel like you understood a problem and learn nothing from it. A better procedure.',
    categoryKey: 'competitive',
    authorEmail: 'teacher_1@gmail.com',
    tags: ['contest', 'learning', 'upsolving'],
    status: 'published',
    liveInDays: -95,
    seoDescription:
      'How to use a contest editorial so you actually learn the technique instead of recognising it later and still being stuck.',
    body: `There is a feeling you get from reading an editorial: *ah, of course*. That feeling is not learning. It is recognition, and it evaporates in about a week.

## What goes wrong

Reading a solution end to end gives you the answer without ever putting you in the position of having to find it. The next time you meet the technique you will recognise it — and still not be able to derive it, because you never did.

## A better procedure

**Set a timer first.** Thirty minutes more on the problem, having slept on it. Most of the value is in this half hour: you are now attacking it with fresh attention and the knowledge that a solution exists, which is itself information.

**Read one paragraph.** Editorials almost always state the key observation early. Read to the end of it and stop. Very often that single sentence is the thing you were missing, and you can now finish the problem yourself — which is where the learning actually happens.

**Implement it.** A solution you understand and have not typed is a solution you cannot type in a contest. This is not optional.

**Write down the tell.** One line, in your own words: *what about this problem should have suggested this technique?*

> "n ≤ 20 and it wants every ordering" → bitmask DP.
> "minimum maximum something" → binary search the answer.
> "the answer only ever depends on the previous row" → roll the array.

That file of tells is the most valuable thing your practice produces. Reread it before a contest. The techniques you can look up; the recognition you cannot.

## When to look at the code

Only after you have implemented your own. Then read the editorial's for the parts you found awkward — the boundary handling, the way they avoided a special case. That is the craft, and it is the one part worth copying.`,
  },

  // ────────────────────────────────────────── Algorithms & Data Structures
  {
    title: 'Segment trees without the hand-waving',
    slug: 'segment-trees-without-hand-waving',
    excerpt:
      'Most segment tree tutorials show you the code and assert that it works. This one builds the invariant first, so the code is obvious afterwards.',
    categoryKey: 'algorithms',
    authorEmail: 'teacher_4@gmail.com',
    tags: ['data structures', 'segment tree', 'algorithms', 'tutorial'],
    status: 'published',
    liveInDays: -210,
    seoTitle: 'Segment trees, built from the invariant up',
    seoDescription:
      'A derivation of the segment tree from the problem it solves — range queries with point updates — rather than a code dump to memorise.',
    body: `A segment tree answers range queries with updates in O(log n). Every tutorial says so. Here is *why*, built up rather than asserted.

## The problem

Given an array, answer many queries of "what is the sum of \`a[l..r]\`" while values change.

- Recompute per query → O(n) per query. Too slow.
- Prefix sums → O(1) per query, but O(n) to rebuild after any update. Too slow the other way.

The tension is that prefix sums store **one** aggregate covering everything, so any change invalidates all of it. The fix is to store many small aggregates instead, arranged so that any range is a handful of them.

## The idea

Store the sum of every *dyadic* interval: the whole array, its two halves, their four quarters, and so on. That is 2n − 1 intervals, arranged as a tree.

The claim that makes it work: **any range [l, r] is the disjoint union of at most 2·log n of these intervals.** Walk down from the root; at each level a range can straddle at most two nodes' boundaries, so at most two nodes per level are partial and everything else is either fully in or fully out.

That is the whole algorithm. Both the query and the update are consequences.

## The code

\`\`\`cpp
int n;
vector<long long> t;   // size 2n, leaves at t[n..2n-1]

void build() {
    for (int i = n - 1; i > 0; i--) t[i] = t[i<<1] + t[i<<1|1];
}

void update(int p, long long v) {
    for (t[p += n] = v; p > 1; p >>= 1)
        t[p>>1] = t[p] + t[p^1];
}

long long query(int l, int r) {      // [l, r)
    long long res = 0;
    for (l += n, r += n; l < r; l >>= 1, r >>= 1) {
        if (l & 1) res += t[l++];
        if (r & 1) res += t[--r];
    }
    return res;
}
\`\`\`

The iterative bottom-up form is shorter than the recursive one and has no recursion overhead. \`l & 1\` asks "is this node a right child" — if so it is the start of a maximal aligned block and must be taken now.

## What it generalises to

Anything **associative**: sum, min, max, gcd, matrix product, "the best subarray sum in this range". It does *not* generalise to operations that need to see the whole range at once, such as the median.

## Lazy propagation, in one paragraph

For *range* updates, store a pending operation at each node and push it down only when you descend through it. The invariant becomes: a node's stored value is correct, and its children's are correct once the pending operation is applied. Getting that sentence right is most of the work; the code follows from it.`,
  },
  {
    title: 'Union-Find is the most useful twelve lines you will learn',
    slug: 'union-find-twelve-lines',
    excerpt:
      'Disjoint set union: what it is, why path compression makes it effectively constant time, and six problems that turn out to be it in disguise.',
    categoryKey: 'algorithms',
    authorEmail: 'teacher_1@gmail.com',
    tags: ['data structures', 'graphs', 'algorithms', 'tutorial'],
    status: 'published',
    liveInDays: -150,
    seoDescription:
      'Union-Find explained: the implementation, why the inverse Ackermann bound holds, and how to recognise problems that reduce to connectivity.',
    body: `Twelve lines, two operations, and a startling number of problems.

\`\`\`cpp
vector<int> p, sz;

void init(int n) {
    p.resize(n); sz.assign(n, 1);
    iota(p.begin(), p.end(), 0);
}

int find(int x) { return p[x] == x ? x : p[x] = find(p[x]); }

void unite(int a, int b) {
    a = find(a); b = find(b);
    if (a == b) return;
    if (sz[a] < sz[b]) swap(a, b);
    p[b] = a; sz[a] += sz[b];
}
\`\`\`

## The two optimisations

**Path compression** is the assignment inside \`find\`: every node on the path is re-pointed straight at the root, so the next query is O(1). **Union by size** attaches the smaller tree under the larger, so no tree ever gets deep in the first place.

Either alone gives O(log n). Both together give O(α(n)) amortised, where α is the inverse Ackermann function — below five for any n that fits in this universe. Treat it as constant and stop worrying.

## What it cannot do

**It cannot undo a union.** There is no deletion. If your problem removes edges, the standard move is to process it *backwards in time* so removals become additions — a technique worth knowing precisely because Union-Find has this limitation.

## Problems that are secretly this

- **Kruskal's MST** — add each edge if its endpoints are not already connected.
- **Cycle detection in an undirected graph** — an edge whose endpoints already share a root closes a cycle.
- **Connected components** — count distinct roots.
- **Offline connectivity queries** — sort by threshold, add edges as you go.
- **Grid flood fill on the fly** — treat each cell as a node.
- **Equations of the form \`a == b\` and \`a != b\`** — unite the equalities, then check no inequality has both sides in one set.

That last one shows the pattern: whenever a problem is really asking *are these two things in the same group yet*, this is the answer.`,
  },
  {
    title: 'Binary search is not about sorted arrays',
    slug: 'binary-search-is-not-about-arrays',
    excerpt:
      'The array is incidental. What binary search needs is a monotone predicate — and once you see it that way, a large family of problems collapses.',
    categoryKey: 'algorithms',
    authorEmail: 'teacher_4@gmail.com',
    tags: ['algorithms', 'binary search', 'contest', 'tutorial'],
    status: 'published',
    liveInDays: -60,
    seoDescription:
      'Binary search over the answer: recognising monotone predicates, the loop form that avoids off-by-ones, and worked examples.',
    body: `Everybody learns binary search on a sorted array. That is the special case, and teaching it first hides the general idea.

## The general idea

Binary search needs one thing: a predicate \`check(x)\` that is false for every x below some threshold and true for every x above it. Find the threshold in O(log range · cost of check).

A sorted array is one instance — \`check(i)\` = "is \`a[i] >= target\`" — but it is not the interesting one.

## The form to memorise

\`\`\`cpp
long long lo = 0, hi = LIMIT;
while (lo < hi) {
    long long mid = lo + (hi - lo) / 2;
    if (check(mid)) hi = mid;
    else            lo = mid + 1;
}
// lo == hi == smallest value for which check() holds
\`\`\`

Two details that are not stylistic:

- \`lo + (hi - lo) / 2\` rather than \`(lo + hi) / 2\` — the second overflows once the bounds are large, which is exactly the regime this technique is used in.
- Half-open bounds and \`while (lo < hi)\` remove essentially every off-by-one. Write it this way once and stop rewriting it.

## Recognising it

The tell is a superlative with a constraint: "the **minimum** capacity such that…", "the **maximum** length for which…", "the **smallest** time by which…". If making the answer larger can only ever make the condition easier to satisfy, the predicate is monotone.

## Worked example

*Split an array into k contiguous parts, minimising the largest part sum.*

\`check(x)\` = "can we split it so every part sums to at most x?" Answer greedily in O(n): walk the array, start a new part whenever adding the next element would exceed x, and compare the part count with k.

Larger x can only make that easier, so the predicate is monotone. Binary search x over [max element, total sum] — the lower bound because no part can be smaller than the largest single element, the upper because one part containing everything always works.

Total: O(n log(sum)).

## The part people skip

Proving monotonicity. If you cannot argue that \`check\` never goes true-then-false, it probably does, and the binary search will confidently return a wrong answer on a test you cannot see.`,
  },

  // ─────────────────────────────────────────────────── Career & Interviews
  {
    title: 'From CSE graduate to backend engineer: what actually mattered',
    slug: 'cse-graduate-to-backend-engineer',
    excerpt:
      'Ten years of hiring, and the honest list of what separated the candidates who got offers from the ones who did not. It is shorter than you expect.',
    categoryKey: 'career',
    authorEmail: 'teacher_3@gmail.com',
    tags: ['career', 'interviews', 'backend', 'advice'],
    status: 'published',
    liveInDays: -200,
    seoTitle: 'From CSE graduate to backend engineer',
    seoDescription:
      'What actually separates junior candidates who get offers: shipping something real, explaining trade-offs, and the fundamentals that never stop mattering.',
    body: `I have interviewed a few hundred junior candidates. The list of things that consistently predicted an offer is short, and it is not the list people revise for.

## 1. You have shipped something someone else used

Not a tutorial project. Something with users — even five of them — that you had to keep running. A tutorial project shows you can follow instructions. A thing with users shows you have met the parts that instructions leave out: a database migration on live data, an error you only saw in production, a decision you had to reverse.

This is the single strongest signal, and most candidates do not have it.

## 2. You can explain a trade-off

The interview question is rarely "do you know what an index is". It is "when would you not add one". Candidates who can only recite advantages have learned a fact; candidates who can state the cost have understood it.

Practise saying, out loud: *"I chose X. The cost was Y. I would choose differently if Z."*

## 3. The fundamentals really do not go away

Not as trivia — as the vocabulary the job is conducted in. When a query gets slow, the useful thought is "this is now O(n²) in the number of rows", and you cannot have that thought without the language for it.

Data structures, complexity, how a database decides on a plan, what happens between a request and a response. These come up in real work weekly.

## 4. You write things down

Design notes, commit messages that say why, a README someone can follow. Half of a senior engineer's job is making a decision legible to other people. Showing you already do that as a junior is unusual and immediately noticeable.

## What mattered less than people think

- **Your CGPA**, past a threshold nobody states out loud and everybody has.
- **The number of languages on your CV.** One, deeply, beats six, shallowly. Interviewers ask second questions.
- **Certificates.** I have never once made a decision on one.
- **Competitive programming rating** — with a caveat. It is a strong signal for algorithmic reasoning and no signal at all for whether you can build a system. Have both if you can.

## The uncomfortable one

Most rejections at this level are not about skill; they are about *evidence*. You may well be able to do the job. The interview only sees what you can show, and a portfolio of one real thing with a clear write-up beats a list of topics you have covered.`,
  },
  {
    title: 'What a technical interview is actually testing',
    slug: 'what-a-technical-interview-tests',
    excerpt:
      'Interviewers are not checking whether you know the answer. They are watching what you do in the two minutes before you have one.',
    categoryKey: 'career',
    authorEmail: 'content_manager_1@gmail.com',
    tags: ['career', 'interviews', 'advice'],
    status: 'published',
    liveInDays: -110,
    seoDescription:
      'How technical interviews are actually scored, and how to make your reasoning visible when you do not immediately know the answer.',
    body: `The most useful thing to understand about a technical interview: the interviewer usually already knows whether the problem is hard for you within about three minutes. Everything after that is about *how you work*.

## What is being scored

- **Do you clarify before you start?** Constraints, edge cases, what the input can look like. A candidate who asks "can the array be empty" has already shown something.
- **Do you say what you are thinking?** Silence is unscoreable. An interviewer cannot give credit for reasoning they cannot see.
- **Do you start with something that works?** A brute force stated in one sentence, then improved, beats twenty minutes of silence followed by an optimal solution that does not compile.
- **Do you test it?** Walk a small input through by hand. Candidates who find their own bug score higher than candidates whose code happened to be right.
- **What do you do when stuck?** This is the real question. Panicking, going quiet, or guessing all read badly. Saying "I'm going to try a smaller case" reads well and often works.

## A structure that works

1. Restate the problem in your own words.
2. Ask about constraints and edge cases.
3. State a brute force and its complexity. Out loud.
4. Say what is wasteful about it — this is where the better solution comes from.
5. Improve it, then write it.
6. Trace a small example.
7. Say what you would change with more time.

Step 4 is the one people skip, and it is where the actual insight lives. The optimal solution is almost always the brute force with one redundancy removed.

## On not knowing

You are allowed to not know. "I have not used that before — can I reason about it from first principles?" is a good answer given by good candidates. Pretending is not, and it is transparent.

> The candidates who do best are not the ones who find it easy. They are the ones who are *comfortable being visibly stuck*, because they have been there often enough to know it passes.`,
  },

  // ───────────────────────────────────────────────────────────── Tutorials
  {
    title: 'Setting up a competitive programming environment that does not fight you',
    slug: 'competitive-programming-environment-setup',
    excerpt:
      'Compiler flags that catch bugs before the judge does, a test runner, a stress-test script, and the two aliases worth having.',
    categoryKey: 'tutorials',
    authorEmail: 'teacher_1@gmail.com',
    tags: ['tutorial', 'contest', 'tooling', 'C++'],
    status: 'published',
    liveInDays: -130,
    seoDescription:
      'A practical local setup for competitive programming: sanitiser-enabled compile flags, a test runner and a stress tester.',
    body: `Fifteen minutes of setup that will save you hours.

## Compile with everything on

\`\`\`bash
g++ -std=c++17 -O2 -Wall -Wextra -Wshadow \\
    -fsanitize=address,undefined \\
    -D_GLIBCXX_DEBUG \\
    -o sol sol.cpp
\`\`\`

What each one buys you:

- \`-Wshadow\` catches the variable that quietly shadows an outer one — a genuinely common contest bug.
- \`-fsanitize=address\` turns an out-of-bounds write from *silently wrong* into a message with a line number.
- \`-fsanitize=undefined\` catches signed overflow, which is otherwise invisible.
- \`-D_GLIBCXX_DEBUG\` bounds-checks STL containers, including \`v[i]\` past the end.

These make the binary slower, which does not matter locally. **Do not submit with them.**

## A test runner

\`\`\`bash
#!/bin/bash
# ./run sol   — runs sol against every tests/*.in
for f in tests/*.in; do
  expected="\${f%.in}.out"
  actual=$(./"$1" < "$f")
  if [ -f "$expected" ] && [ "$actual" != "$(cat "$expected")" ]; then
    echo "FAIL $f"
    diff <(echo "$actual") "$expected"
  else
    echo "ok   $f"
  fi
done
\`\`\`

## A stress tester

The single most valuable script you will write. When the judge says wrong answer and you have no idea why:

\`\`\`bash
#!/bin/bash
for i in $(seq 1 10000); do
  ./gen "$i" > in.txt
  ./sol   < in.txt > a.txt
  ./brute < in.txt > b.txt
  if ! diff -q a.txt b.txt > /dev/null; then
    echo "differs on:"; cat in.txt; exit 1
  fi
done
echo "no differences in 10000 tests"
\`\`\`

You need a brute force that is obviously correct and a generator that makes **small** inputs — n ≤ 8. A failing case you can read by eye is worth a hundred you cannot.

## Two aliases

\`\`\`bash
alias cpc='g++ -std=c++17 -O2 -Wall -Wextra -fsanitize=address,undefined -o sol'
alias cpr='./sol < in.txt'
\`\`\`

That is it. No IDE, no plugins, nothing that can break the morning of a contest.`,
  },
  {
    title: 'Reading EXPLAIN ANALYZE without guessing',
    slug: 'reading-explain-analyze',
    excerpt:
      'A query got slow. Here is how to find out why from the plan itself, instead of adding indexes until something changes.',
    categoryKey: 'tutorials',
    authorEmail: 'teacher_3@gmail.com',
    tags: ['tutorial', 'databases', 'SQL', 'performance'],
    status: 'published',
    liveInDays: -70,
    seoTitle: 'Reading EXPLAIN ANALYZE',
    seoDescription:
      'How to read a PostgreSQL query plan: estimated versus actual rows, which node owns the runtime, and what to change.',
    body: `Adding indexes until the query gets faster is not debugging. Here is the actual procedure.

## Get a real plan

\`\`\`sql
explain (analyze, buffers)
select ...;
\`\`\`

\`ANALYZE\` runs the query and reports what happened, not what was predicted. \`BUFFERS\` adds how much was read from cache versus disk.

> \`EXPLAIN ANALYZE\` **executes** the statement. On an \`UPDATE\` or \`DELETE\`, wrap it in a transaction and roll back.

## Read it inside out

The plan is a tree; execution starts at the deepest node. Each line reports:

\`\`\`
Seq Scan on enrollments  (cost=0.00..18334.00 rows=1000 width=32)
                         (actual time=0.011..85.302 rows=412839 loops=1)
\`\`\`

Two numbers matter more than the rest.

**Estimated rows versus actual rows.** Here: 1 000 predicted, 412 839 actual. That is the bug. The planner chose everything above this node on the assumption of a thousand rows — probably a nested loop that is now running four hundred thousand times. Fix the estimate (run \`ANALYZE\` on the table, or add extended statistics for correlated columns) before touching anything else.

**Actual time, and loops.** The time is *per loop*. A node showing 2 ms with \`loops=50000\` accounts for a hundred seconds. This is the most misread number in a query plan.

## What to look for

- **Seq Scan on a large table** with a selective predicate → an index is missing, or the predicate is not sargable.
- **Nested Loop** with a large row count on the inner side → usually a consequence of the bad estimate above, not a cause.
- **Sort Method: external merge Disk: 84 MB** → the sort spilled. Raise \`work_mem\` for this query, or avoid the sort.
- **Rows Removed by Filter** in the thousands → you are reading rows only to throw them away. Index the filter.

## Sargability

\`\`\`sql
where lower(email) = $1              -- cannot use an index on email
where email ilike $1 || '%'          -- can, with the right index
where created_at::date = current_date -- cannot
where created_at >= current_date      -- can
      and created_at < current_date + 1
\`\`\`

Wrapping a column in a function hides it from the index. Either rewrite the predicate or index the expression: \`create index on users (lower(email));\`

## The order to work in

1. Find the node with the largest actual total time (time × loops).
2. Check its estimate against reality.
3. If the estimate is wrong, fix statistics first — the plan may well fix itself.
4. Only then consider a new index, and re-plan to confirm it was used.`,
  },

  // ───────────────────────────────────────────────────────── Platform News
  {
    title: 'The 2026 Winter ICPC batch is now open',
    slug: 'icpc-batch-2026-winter-open',
    excerpt:
      'Twelve weeks, a five-hour mirror contest every Saturday, and a structured upsolve. Twenty-four places, three-person teams.',
    categoryKey: 'platform',
    authorEmail: 'content_manager_1@gmail.com',
    tags: ['announcement', 'ICPC', 'contest'],
    status: 'published',
    liveInDays: -50,
    seoDescription:
      'Enrolment details for the 2026 Winter ICPC Preparation Bootcamp: format, prerequisites and what a week looks like.',
    body: `Enrolment is open for the **2026 Winter** batch of the ICPC Preparation Bootcamp.

## What it is

Twelve weeks of contest practice for teams intending to compete at the Asia regionals. Not a topics course — the topics are assumed. What this trains is everything around them: team roles, problem triage, upsolving discipline, and the reference sheet you will carry in.

## The week

- **Saturday** — a five-hour mirror contest, as a team of three, on one machine.
- **Sunday to Wednesday** — independent upsolving, with the procedure we teach in week one.
- **Thursday** — a group debrief. Not "here is the intended solution", but what your team did with its first forty minutes.

## Prerequisites

- Data Structures & Algorithms, or equivalent experience.
- One of Dynamic Programming Masterclass or Advanced Graph Algorithms.
- A team of three. If you do not have one, say so — we will place you.

## Places

Twenty-four, and that is a hard limit. A batch works because the same people show up every week; it stops working when it is a hall.

Coached by **Tanvir Ahmed Khan** (ICPC World Finalist, Phuket 2016) and **Mahdi Islam** (judge, Bangladesh Olympiad in Informatics).`,
  },
  {
    title: 'New: Advanced Graph Algorithms',
    slug: 'new-course-advanced-graph-algorithms',
    excerpt:
      'Shortest paths, connectivity, flows and matchings — with the preconditions each algorithm quietly requires stated out loud.',
    categoryKey: 'platform',
    authorEmail: 'content_manager_2@gmail.com',
    tags: ['announcement', 'graphs', 'algorithms'],
    status: 'published',
    liveInDays: -44,
    seoDescription:
      'Advanced Graph Algorithms is now available: shortest paths, spanning trees, SCCs, flows and bipartite matching.',
    body: `**Advanced Graph Algorithms** is now available.

It picks up where the graphs chapter of Data Structures & Algorithms stops. If you can write BFS and DFS and want to know what is built on top of them, this is the course.

## Covered

- Shortest paths under four different sets of assumptions, and why the assumptions are the interesting part
- Minimum spanning trees, and Union-Find
- Topological order and DAG dynamic programming
- Strongly connected components and the condensation graph
- Bridges and articulation points in a single DFS
- Maximum flow, minimum cut, and Dinic's algorithm
- Bipartite matching, and how to spot it in a problem that does not mention graphs

## The emphasis

Every algorithm comes with a problem that motivates it and a proof sketch you could reconstruct at a whiteboard. Knowing Dijkstra's complexity is worth much less than knowing why a negative edge breaks it — the first is a fact, the second is what lets you choose correctly under pressure.

Taught by **Tanvir Ahmed Khan**. Open now; the cohort runs alongside the winter bootcamp.`,
  },
  {
    title: 'Instructor profiles are now public',
    slug: 'public-instructor-profiles',
    excerpt:
      'Every instructor now has a public page with their qualifications, skills and links — and deliberately without their email address.',
    categoryKey: 'platform',
    authorEmail: 'content_manager_2@gmail.com',
    tags: ['announcement', 'platform'],
    status: 'published',
    liveInDays: -20,
    seoDescription:
      'Instructor directory and public profiles are live, showing courses taught and student numbers over public courses only.',
    body: `Every instructor teaching at least one public course now has a page at \`/instructors\`.

## What is on it

Name, avatar, biography, qualifications, skills, and links to GitHub, LinkedIn or wherever they publish. Below that, the courses they teach, and two figures: how many public courses they run and how many distinct learners are enrolled on them.

## What is deliberately not on it

**Email addresses.** An instructor's teaching record is a public fact; their inbox is not. Contact goes through the platform.

Both figures also count over **public, non-archived courses only**. That is not a rounding decision — a number printed beside a filtered list must not let you infer the existence of a private course or its enrolment volume by subtraction.

## Editing yours

Dashboard → Profile. Qualifications, skills and links are all editable, and skills carry a proficiency level that renders as a bar. Links must be \`http\` or \`https\`; anything else is dropped rather than stored.`,
  },

  // ──────────────────────── not publicly visible: drafts, scheduled, archived
  {
    title: 'String algorithms: Z-function, KMP and suffix automata',
    slug: 'string-algorithms-z-kmp-suffix-automata',
    excerpt:
      'A working draft of the string chapter for the contest track. Not finished — the suffix automaton section still needs worked examples.',
    categoryKey: 'algorithms',
    authorEmail: 'teacher_4@gmail.com',
    tags: ['algorithms', 'strings', 'contest'],
    status: 'draft',
    liveInDays: 0,
    body: `*Draft. The prefix-function section is roughly right; everything after it is notes.*

## Z-function

\`z[i]\` is the length of the longest substring starting at \`i\` that is also a prefix of the whole string. Computed in O(n) by maintaining the rightmost segment matching a prefix seen so far.

## Prefix function (KMP)

\`pi[i]\` is the length of the longest proper prefix of \`s[0..i]\` that is also a suffix of it. Pattern matching falls out: search for \`pattern + '#' + text\` and look for positions where \`pi\` equals the pattern length.

## Suffix automaton

TODO — needs the construction walked through on a small string, and the distinct-substring count as the motivating application.

TODO: Aho-Corasick, and whether it belongs in this post or its own.`,
  },
  {
    title: 'Spring 2026 course schedule',
    slug: 'spring-2026-course-schedule',
    excerpt:
      'Dates, batches and prerequisites for everything running from March. Published alongside enrolment opening.',
    categoryKey: 'platform',
    authorEmail: 'content_manager_1@gmail.com',
    tags: ['announcement', 'platform', 'schedule'],
    status: 'scheduled',
    liveInDays: 21,
    seoDescription: 'The full Spring 2026 schedule: course dates, batch runs and prerequisites.',
    body: `The Spring 2026 schedule is below. Enrolment opens with this post.

## Batches

- **Full-Stack Web Development, 2026 Spring** — ten weeks from March. Forty places.
- **ICPC Preparation Bootcamp, 2026 Spring** — twelve weeks from April, following the winter batch. Twenty-four places.

## Courses running

Every self-paced course remains open throughout: C Programming Fundamentals, Python for Programmers, Data Structures & Algorithms, Mastering C++ for Competitive Programming, Dynamic Programming Masterclass, Advanced Graph Algorithms, Database Systems & SQL, and Operating Systems Essentials.

## Prerequisites

Unchanged from last term, with one exception: the DP masterclass now expects Data Structures & Algorithms rather than merely "comfort with recursion". Too many people arrived without the complexity analysis and spent the first fortnight catching up.`,
  },
  {
    title: 'Notes on the 2024 orientation',
    slug: 'notes-on-the-2024-orientation',
    excerpt: 'Superseded. Kept for the record only.',
    categoryKey: 'platform',
    authorEmail: 'content_manager_2@gmail.com',
    tags: ['platform', 'archive'],
    status: 'published',
    liveInDays: -520,
    archived: true,
    body: `Superseded by the current handbook. Retained for the record.

The 2024 orientation covered the platform as it stood before the batch format, per-course staff capabilities and the content library existed. Almost none of it still describes how the academy works.`,
  },
];
