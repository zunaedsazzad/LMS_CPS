/**
 * The contest track: C++ for competitive programming, dynamic programming,
 * graph algorithms, and the ICPC bootcamp that pulls them together.
 *
 * The bootcamp is deliberately a `batch` rather than a `course` and is filled
 * to within a few seats of its cap — the catalogue prints a "seats left" badge
 * only when between one and five remain, and a seeded platform where that
 * branch never runs is a seeded platform where nobody knows it exists.
 */
import type { SeedCourse } from './types';

export const CONTEST_COURSES: SeedCourse[] = [
  {
    key: 'cpp-competitive',
    type: 'course',
    name: 'Mastering C++ for Competitive Programming',
    slug: 'mastering-cpp-for-competitive-programming',
    description: `C++ is the contest language, and this course is about the parts of it that a contest actually uses.

Not the whole language — nobody needs templates-as-metaprogramming under time pressure. What you need is fluency: the STL containers and their costs, iterators and the algorithms that consume them, fast input and output, and a personal template you can type from memory at the start of a round.

We also spend real time on the things that lose points rather than the things that win them: integer overflow, reading the constraints, off-by-one errors in binary search, and the discipline of testing a solution against a brute force before submitting it.

By the end you should be able to open a problem, decide within a few minutes what shape of solution the constraints permit, and write it without fighting the language.`,
    subject: ['C/C++', 'Competitive Programming'],
    level: 'Intermediate',
    topics: [
      'A contest template worth typing',
      'STL containers and their real costs',
      'Iterators and <algorithm>',
      'Fast input and output',
      'Overflow, precision and undefined behaviour',
      'Binary search over the answer',
      'Stress testing against a brute force',
      'Reading constraints to choose an algorithm',
    ],
    learningOutcomes: [
      'Choose an STL container from a problem’s operations and justify it on complexity',
      'Write correct binary searches, including binary search over a monotone predicate',
      'Avoid the overflow and precision mistakes that cause most wrong answers',
      'Build a stress tester that finds your bug before the judge does',
      'Read a problem’s constraints and name the complexity class you need',
    ],
    prerequisites: [
      'Data Structures & Algorithms, or equivalent experience',
      'Working knowledge of C or C++ syntax',
    ],
    maximumStudents: 60,
    startsInDays: -75,
    endsInDays: 40,
    enrollmentOpensInDays: -100,
    enrollmentClosesInDays: 25,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.45,
    staff: [
      { email: 'teacher_1@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
      { email: 'teacher_4@gmail.com', permissions: ['curriculum.manage', 'grading.manage'] },
    ],
    lessons: [
      {
        name: 'Setting Up to Compete',
        items: [
          {
            itemType: 'text',
            title: 'A template you can type from memory',
            freePreview: true,
            textBody: `# A contest template

Short enough to type in under a minute, and containing nothing you do not understand.

\`\`\`cpp
#include <bits/stdc++.h>
using namespace std;

using ll = long long;

int main() {
    ios_base::sync_with_stdio(false);
    cin.tie(nullptr);

    int t = 1;
    // cin >> t;
    while (t--) {
        // solve
    }
    return 0;
}
\`\`\`

## Line by line

\`sync_with_stdio(false)\` unties C++ streams from C's \`stdio\`. Without it every \`cin >>\` pays for compatibility you are not using. **Once you do this, never mix \`scanf\` and \`cin\` in the same program.**

\`cin.tie(nullptr)\` stops \`cout\` being flushed before every read. Interactive problems are the one exception — there you need the flush, so drop this line.

\`using ll = long long\` because the single most common wrong answer in a contest is a product of two ints that did not fit in an int.

> \`endl\` flushes. In a loop printing 10⁵ lines that is 10⁵ flushes. Use \`'\\n'\`.

## What is deliberately not here

Macros for loops. Typedefs for six container types. A hundred lines of prewritten templates. They save seconds and cost you the ability to read your own code at hour four, when you are tired and the bug is in the part you stopped looking at.`,
          },
          {
            itemType: 'file',
            title: 'cppreference — standard library',
            libraryKey: 'lib-cpp-reference',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'Fast I/O — what helps and what does not',
            libraryKey: 'lib-fast-io-notes',
          },
        ],
      },
      {
        name: 'The STL, Properly',
        items: [
          {
            itemType: 'text',
            title: 'Containers, and what each one costs',
            textBody: `# The containers you actually use

- \`vector<T>\` — the default. Contiguous, cache-friendly, O(1) amortised push_back.
- \`array<T, N>\` — fixed size, on the stack, no allocation.
- \`deque<T>\` — O(1) at both ends. Slower than vector in the middle; use it for a queue.
- \`set<T>\` / \`map<K,V>\` — balanced tree, ordered, O(log n). Gives you \`lower_bound\`.
- \`unordered_set\` / \`unordered_map\` — hash table, O(1) average. **Vulnerable to anti-hash tests on Codeforces** — add a random seed if the problem looks adversarial.
- \`priority_queue<T>\` — a max-heap. For a min-heap: \`priority_queue<T, vector<T>, greater<T>>\`.

## Iterator invalidation, the bug that ruins an hour

\`\`\`cpp
vector<int> v = {1, 2, 3};
int *p = &v[0];
v.push_back(4);       // may reallocate
*p;                   // dangling — undefined behaviour
\`\`\`

\`vector\`: any growth invalidates everything. \`deque\`: insertion at either end invalidates iterators but not references. \`set\` and \`map\`: erasing invalidates only the erased element's iterator.

## The algorithms worth knowing cold

\`\`\`cpp
sort(v.begin(), v.end());
sort(v.begin(), v.end(), greater<int>());
v.erase(unique(v.begin(), v.end()), v.end());   // dedupe a SORTED vector
lower_bound(v.begin(), v.end(), x);             // first >= x
upper_bound(v.begin(), v.end(), x);             // first  > x
accumulate(v.begin(), v.end(), 0LL);            // note the 0LL
max_element(v.begin(), v.end());
next_permutation(v.begin(), v.end());
\`\`\`

That \`0LL\` is not a typo. \`accumulate\` deduces its result type from the initial value, so \`0\` gives you an \`int\` accumulator and an overflow on large sums.`,
          },
          {
            itemType: 'file',
            title: 'The STL containers you actually use',
            libraryKey: 'lib-stl-walkthrough',
          },
          {
            itemType: 'assessment',
            title: 'Quiz — C++ and the STL',
            assessmentKey: 'as-cpp-stl',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 25,
              requiredToAttempt: true,
              allowLate: false,
              shuffleQuestions: true,
            },
          },
        ],
      },
      {
        name: 'Losing Fewer Points',
        items: [
          {
            itemType: 'text',
            title: 'Overflow, precision, and the four bugs that cost most people their rating',
            textBody: `# The four bugs

## 1. Integer overflow

\`\`\`cpp
int a = 100000, b = 100000;
long long c = a * b;        // WRONG: the multiply is int, then widened
long long d = 1LL * a * b;  // right
\`\`\`

The widening happens *after* the overflow. Cast one operand first.

## 2. Floating point comparison

Never \`if (x == y)\` on doubles. Compare against an epsilon, and prefer to avoid floating point entirely — most geometry problems can be done in integers by multiplying through.

## 3. Off-by-one in binary search

Use half-open intervals and the \`while (lo < hi)\` form. If you are writing \`lo <= hi\` with a \`mid - 1\` and a \`mid + 1\`, you are about to spend twenty minutes on it.

## 4. Not reading the constraints

n ≤ 10⁵ and an O(n²) solution is not a subtle mistake; it is the most common one there is. Read the limits before you read the statement twice.

---

## Stress testing

The fastest way to find a wrong answer on a test you cannot see: write an obviously-correct brute force, a random generator, and a loop that compares them.

\`\`\`bash
for i in $(seq 1 1000); do
  ./gen $i > in.txt
  ./fast < in.txt > out1.txt
  ./brute < in.txt > out2.txt
  if ! diff -q out1.txt out2.txt > /dev/null; then
    echo "differs on:"; cat in.txt; break
  fi
done
\`\`\`

Generate **small** inputs — n ≤ 8. A failing case you can read by eye is worth a hundred you cannot.`,
          },
          {
            itemType: 'file',
            title: 'CSES problem set',
            description: 'Work the sorting and searching section alongside this lesson.',
            libraryKey: 'lib-cses-problemset',
          },
          {
            itemType: 'file',
            title: 'Codeforces EDU — ITMO Academy',
            libraryKey: 'lib-cf-edu-course',
          },
        ],
      },
      {
        name: 'Binary Search Over the Answer',
        items: [
          {
            itemType: 'text',
            title: 'When the array you search does not exist',
            textBody: `# Binary search over the answer

The array is a red herring. Binary search works on any **monotone predicate**: if \`check(x)\` is false for every x below some threshold and true for every x above it, you can find that threshold in O(log range · cost of check).

## The shape

\`\`\`cpp
ll lo = 0, hi = 1e18;
while (lo < hi) {
    ll mid = lo + (hi - lo) / 2;
    if (check(mid)) hi = mid;
    else            lo = mid + 1;
}
// lo is the smallest value for which check() is true
\`\`\`

\`lo + (hi - lo) / 2\` rather than \`(lo + hi) / 2\` — the latter overflows once the bounds get large, which is exactly when you are using this technique.

## Recognising it

The tell is a question of the form "what is the **minimum** capacity / **maximum** length / **smallest** time such that …". If making the answer larger can only ever help, the predicate is monotone and this applies.

Worked example: split an array into k contiguous parts minimising the largest part sum. \`check(x)\` = "can we do it with every part ≤ x", answered greedily in O(n). Binary search x over [max element, total sum].

> The hard part is never the binary search. It is proving the predicate is monotone — and if you cannot, it probably is not.`,
          },
          {
            itemType: 'file',
            title: 'CP-Algorithms reference',
            libraryKey: 'lib-cp-algorithms',
          },
        ],
      },
    ],
  },

  {
    key: 'dp-masterclass',
    type: 'course',
    name: 'Dynamic Programming Masterclass',
    slug: 'dynamic-programming-masterclass',
    description: `Dynamic programming is not a bag of tricks. It is one idea, applied carefully: define a state that captures everything the rest of the decision depends on, and nothing else.

Most people who say they are bad at DP are actually bad at defining a state — they jump to a recurrence and then patch it when it fails. This course inverts that. Every problem here is worked as: what is the state, what does it mean in a sentence, what are the transitions, what is the base case, and only then, what does the code look like.

We cover the classical families — knapsack, subsequences, intervals, trees, digits, bitmask — and finish with the optimisations that turn an O(n²) DP into something that fits in the limit.

This is the hardest course on the platform. It is also the one that changes how people see problems.`,
    subject: ['Algorithms', 'Competitive Programming'],
    level: 'Advanced',
    topics: [
      'State design as the whole problem',
      'Memoisation versus tabulation',
      'Knapsack and its variants',
      'Longest increasing subsequence',
      'Interval and range DP',
      'DP on trees',
      'Bitmask DP',
      'Space and transition optimisation',
    ],
    learningOutcomes: [
      'State a DP formulation as a sentence before writing a line of code',
      'Convert freely between memoised recursion and bottom-up tabulation',
      'Recognise which classical family an unfamiliar problem belongs to',
      'Reduce a DP’s memory from O(n²) to O(n) when the transitions permit it',
      'Reconstruct the optimal solution, not only its value',
    ],
    prerequisites: [
      'Data Structures & Algorithms',
      'Comfort with recursion and complexity analysis',
      'Some contest experience is helpful but not required',
    ],
    maximumStudents: 45,
    startsInDays: -60,
    endsInDays: 55,
    enrollmentOpensInDays: -85,
    enrollmentClosesInDays: 15,
    accessAfterEnd: true,
    progressStyle: 'sequential',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.4,
    staff: [
      { email: 'teacher_4@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'State Design',
        items: [
          {
            itemType: 'text',
            title: 'The state is the problem',
            freePreview: true,
            textBody: `# The state is the problem

Every DP is three answers:

1. **What is \`dp[...]\`?** In English, as a complete sentence.
2. **How is it built from smaller entries?** The transition.
3. **What is true with no input at all?** The base case.

If you cannot do (1) in a sentence, you are not ready for (2). Almost every "my DP is wrong" is a state that does not actually capture everything the future depends on.

## A worked example

*Given prices, you may hold at most one share and make at most k transactions. Maximise profit.*

A first attempt at a state — \`dp[i]\` = best profit up to day i — fails immediately: knowing the profit does not tell you whether you are currently holding a share, and the answer depends on that. The state is **incomplete**.

\`\`\`
dp[i][j][h] = the best profit considering the first i days,
              having used j transactions,
              where h = 1 if we are currently holding a share.
\`\`\`

Now the transitions write themselves, because every fact the future needs is in the index.

## Memoisation or tabulation?

The same recurrence, two directions.

- **Memoised recursion** follows the problem's own shape and only computes states you reach. Easier to get right first.
- **Tabulation** has no call overhead and no stack-depth limit, and is what you need for rolling-array space optimisation.

Write it memoised. Convert once it is correct.

> If you find yourself adding a flag to the state to patch a wrong answer — stop. That flag was always part of the state; you just had not noticed. Restate it in a sentence.`,
          },
          {
            itemType: 'file',
            title: 'Full course recording',
            libraryKey: 'lib-dp-full-course',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'DP state design — pattern catalogue',
            libraryKey: 'lib-dp-patterns',
          },
        ],
      },
      {
        name: 'The Classical Families',
        items: [
          {
            itemType: 'text',
            title: 'Knapsack, subsequences and intervals',
            textBody: `# Three families that cover most problems

## 0/1 knapsack

\`\`\`
dp[i][w] = best value using the first i items with capacity w
dp[i][w] = max(dp[i-1][w], dp[i-1][w - wt[i]] + val[i])
\`\`\`

O(nW) time, O(nW) space — and O(W) space if you iterate capacity **downward** in a single array. Downward matters: iterating upward lets one item be used twice, which is the *unbounded* knapsack, a different problem you can now also solve.

> "Pseudo-polynomial" means polynomial in the value of W, not in the bits of W. This is why knapsack is NP-hard despite that innocuous loop.

## Longest increasing subsequence

The O(n²) version is obvious. The O(n log n) version is not:

\`\`\`
tails[k] = the smallest possible tail of an increasing
           subsequence of length k+1
\`\`\`

For each element, binary-search its position in \`tails\` and overwrite. The length of \`tails\` is the answer. \`tails\` is **not** an LIS — it is a set of best-so-far tails, which is why reconstructing the actual subsequence needs a separate parent array.

## Interval DP

\`\`\`
dp[i][j] = best answer for the subarray [i, j]
dp[i][j] = best over k in [i, j) of dp[i][k] + dp[k+1][j] + cost(i, j)
\`\`\`

Matrix chain multiplication, optimal BST, burst balloons. O(n³), and the iteration order must be by **increasing length**, not by i — a subtlety that produces silently wrong answers rather than errors.`,
          },
          {
            itemType: 'file',
            title: 'Knapsack variants — worksheet',
            libraryKey: 'lib-knapsack-worksheet',
          },
          {
            itemType: 'assessment',
            title: 'Quiz — DP foundations',
            assessmentKey: 'as-dp-foundations',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 35,
              requiredToAttempt: true,
              allowLate: false,
              shuffleQuestions: false,
            },
          },
        ],
      },
      {
        name: 'Trees and Bitmasks',
        items: [
          {
            itemType: 'text',
            title: 'DP where the structure is not an array',
            textBody: `# DP on trees

The recurrence runs over children instead of over an index:

\`\`\`
dp[v][0] = v is not chosen
dp[v][1] = v is chosen

dp[v][0] = sum over children c of max(dp[c][0], dp[c][1])
dp[v][1] = value[v] + sum over children c of dp[c][0]
\`\`\`

That is maximum weight independent set on a tree, in six lines. One DFS, O(n).

Note what makes it work: a tree has no cycles, so a child's answer never depends on its parent's. Try the same on a general graph and the recurrence is circular — which is the whole reason this is easy on trees and NP-hard in general.

## Bitmask DP

When n ≤ 20, a subset fits in an integer and can be an index.

\`\`\`
dp[mask][i] = shortest path visiting exactly the cities in mask,
              currently standing at i
\`\`\`

Travelling salesman in O(2ⁿ · n²). Useful bit operations:

\`\`\`cpp
mask & (1 << i)          // is i in the set?
mask | (1 << i)          // add i
mask & ~(1 << i)         // remove i
__builtin_popcount(mask) // how many
for (int s = mask; s; s = (s - 1) & mask)   // iterate submasks
\`\`\`

That last line iterates every submask of \`mask\`, and over all masks it totals 3ⁿ rather than 4ⁿ. It is worth knowing by heart.

> The tell for bitmask DP is a constraint of n ≤ 20 or so, sitting next to a problem that otherwise looks like it needs every ordering.`,
          },
          {
            itemType: 'file',
            title: 'Bitmask DP — notes and templates',
            libraryKey: 'lib-bitmask-dp-notes',
          },
        ],
      },
      {
        name: 'Making It Fit',
        items: [
          {
            itemType: 'text',
            title: 'When the recurrence is right and the limit is not',
            textBody: `# Optimisation

You have a correct DP that is too slow or too large. Three moves, in the order to try them.

## 1. Roll the array

If \`dp[i][*]\` depends only on \`dp[i-1][*]\`, keep two rows — or one, iterating in the direction that does not clobber what you still need. O(nW) space becomes O(W). This is nearly free and should be automatic.

## 2. Shrink the state

Often one dimension is redundant. If \`dp[i][j]\` is only ever used with \`j = f(i)\`, it was never two-dimensional. Re-read your sentence from lesson one: is every index doing work?

## 3. Speed up the transition

This is where the real technique lives.

- A transition that takes a max over a sliding window → **monotonic deque**, O(1) amortised.
- A transition that takes a max over a prefix → **prefix maxima** or a segment tree.
- A transition of the form \`dp[i] = min(dp[j] + b[j] * a[i])\` → **convex hull trick**, O(n) or O(n log n).
- A cost satisfying the quadrangle inequality → **Knuth optimisation**, O(n²) instead of O(n³).

## Reconstructing the answer

Store a parent pointer alongside each entry, or recompute by walking the recurrence backwards from the optimum. The second costs nothing in memory and is usually less code — but only works when the transition is cheap to re-evaluate.`,
          },
          {
            itemType: 'file',
            title: 'USACO Guide — topic ladder',
            libraryKey: 'lib-usaco-guide',
          },
        ],
      },
    ],
  },

  {
    key: 'graph-algorithms',
    type: 'course',
    name: 'Advanced Graph Algorithms',
    slug: 'advanced-graph-algorithms',
    description: `Beyond traversal: the graph algorithms that show up in contests, in compilers, in networks and in scheduling.

We assume you can already write BFS and DFS. This course is about what comes after — shortest paths under different assumptions, spanning trees, connectivity, flows and matchings — and, throughout, about the preconditions each algorithm quietly requires. Knowing that Dijkstra is O((V+E) log V) is worth much less than knowing why it breaks on a negative edge.

Every algorithm is presented with a problem that motivates it, a proof sketch you could reconstruct, and an implementation you can reuse.`,
    subject: ['Algorithms', 'Graph Theory'],
    level: 'Advanced',
    topics: [
      'Shortest paths: BFS, Dijkstra, Bellman-Ford, Floyd-Warshall',
      'Minimum spanning trees',
      'Union-Find with path compression',
      'Topological order and DAG dynamic programming',
      'Strongly connected components',
      'Bridges and articulation points',
      'Maximum flow and minimum cut',
      'Bipartite matching',
    ],
    learningOutcomes: [
      'Select a shortest-path algorithm from the graph’s properties rather than by habit',
      'Implement Union-Find and use it for connectivity and Kruskal’s algorithm',
      'Decompose a graph into strongly connected components and reason about the condensation',
      'Model a problem as a flow network and read the minimum cut off the residual graph',
      'Recognise bipartite matching hidden inside an assignment problem',
    ],
    prerequisites: [
      'Data Structures & Algorithms',
      'Confident with BFS, DFS and adjacency lists',
    ],
    maximumStudents: 50,
    startsInDays: -45,
    endsInDays: 70,
    enrollmentOpensInDays: -70,
    enrollmentClosesInDays: 25,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.32,
    staff: [
      { email: 'teacher_1@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage', 'course.settings'] },
    ],
    lessons: [
      {
        name: 'Shortest Paths',
        items: [
          {
            itemType: 'text',
            title: 'Four algorithms, four sets of assumptions',
            freePreview: true,
            textBody: `# Shortest paths

The algorithm is chosen by the graph, not by preference.

- **Unweighted** → BFS, O(V + E).
- **Weights 0 or 1** → 0-1 BFS with a deque, O(V + E).
- **Non-negative weights** → Dijkstra with a heap, O((V + E) log V).
- **Negative weights, no negative cycle** → Bellman-Ford, O(V · E). Also *detects* a negative cycle.
- **All pairs, small V** → Floyd-Warshall, O(V³).

## Why Dijkstra needs non-negative weights

Dijkstra settles a vertex — commits to its distance — as soon as it is the closest unsettled one. That is only sound if no path discovered later can be shorter, which is exactly the assumption a negative edge breaks. It is not that Dijkstra is slow on negative edges; it silently returns a wrong answer.

## Bellman-Ford in five lines

\`\`\`cpp
vector<ll> d(n, INF); d[s] = 0;
for (int i = 0; i < n - 1; i++)
    for (auto [u, v, w] : edges)
        if (d[u] < INF && d[u] + w < d[v]) d[v] = d[u] + w;
// a further relaxation that still improves => negative cycle
\`\`\`

n − 1 rounds because a shortest path has at most n − 1 edges. A relaxation possible on round n therefore proves a cycle of negative weight.

> Floyd-Warshall's three nested loops must have **k outermost**. Swapping the order is a bug that passes small tests.`,
          },
          {
            itemType: 'file',
            title: 'Shortest paths — reference implementations',
            libraryKey: 'lib-shortest-paths-notes',
            freePreview: true,
          },
          {
            itemType: 'assessment',
            title: 'Quiz — graph algorithms',
            assessmentKey: 'as-graph-algorithms',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 30,
              requiredToAttempt: true,
              allowLate: false,
              shuffleQuestions: true,
            },
          },
        ],
      },
      {
        name: 'Connectivity and Spanning Trees',
        items: [
          {
            itemType: 'text',
            title: 'Union-Find, Kruskal and why path compression is enough',
            textBody: `# Union-Find

Two operations on a partition: find the set containing x, and merge two sets.

\`\`\`cpp
int find(int x) { return p[x] == x ? x : p[x] = find(p[x]); }

void unite(int a, int b) {
    a = find(a); b = find(b);
    if (a == b) return;
    if (sz[a] < sz[b]) swap(a, b);
    p[b] = a; sz[a] += sz[b];
}
\`\`\`

Path compression (\`p[x] = find(p[x])\`) plus union by size gives O(α(n)) amortised, where α is the inverse Ackermann function — under five for any input that fits in the universe. Treat it as constant.

## Kruskal

Sort the edges by weight; add each one whose endpoints are not already connected. O(E log E), and the correctness argument is the cut property: the lightest edge crossing any cut is in some MST.

## Prim

Grow a tree from one vertex, always taking the lightest edge leaving it. O((V + E) log V) with a heap. Prefer Prim on dense graphs, Kruskal on sparse ones — but the honest answer is that Kruskal is shorter to write and that usually decides it.

## Bridges and articulation points

A DFS tracking discovery time and the lowest reachable ancestor finds both in one pass. An edge (u, v) is a bridge when \`low[v] > disc[u]\` — no back edge from v's subtree reaches above u, so removing it disconnects the graph.`,
          },
          {
            itemType: 'file',
            title: 'CP-Algorithms — graph section',
            libraryKey: 'lib-graph-theory-course',
          },
        ],
      },
      {
        name: 'Flows and Matchings',
        items: [
          {
            itemType: 'text',
            title: 'Max-flow min-cut, and what it is really for',
            textBody: `# Maximum flow

A network with capacities, a source and a sink. Push as much as possible from s to t.

**Ford-Fulkerson**: repeatedly find an augmenting path in the residual graph and saturate it. **Edmonds-Karp** picks that path with BFS, giving O(V · E²). **Dinic's** algorithm layers the graph and is O(V² · E) in general, O(E √V) on unit-capacity graphs — which is the case you meet most.

## The residual graph, and why it needs back edges

Each forward edge gets a reverse edge with capacity zero. Pushing f units forward adds f to the reverse capacity. That back edge is what lets a later augmentation *undo* an earlier bad choice — without it, the greedy gets stuck in a local optimum and Ford-Fulkerson is simply wrong.

## Max-flow min-cut

The maximum flow equals the minimum cut. Once the flow is maximal, the vertices reachable from s in the residual graph are one side of that cut, and the saturated edges crossing it are the cut itself. This is what turns flow from an algorithm into a modelling tool.

## Bipartite matching

Add a source joined to every left vertex, a sink joined from every right vertex, all capacities 1. Maximum flow is maximum matching. With Hopcroft-Karp it is O(E √V).

Problems that are this in disguise: assigning tasks to workers, scheduling rooms, choosing representatives, and — reliably — one problem per regional contest.`,
          },
          {
            itemType: 'file',
            title: 'Maximum flow and minimum cut — slides',
            libraryKey: 'lib-flow-slides',
          },
          {
            // Dated into the future on purpose: an item with a `scheduledDate`
            // that has not arrived is visible in the curriculum and locked, and
            // the lesson list says *why* rather than greying the row out. That
            // path needs something to exercise it.
            itemType: 'file',
            title: 'Live session — flows in practice',
            description: 'Recording and worked problems. Opens on the day of the session.',
            libraryKey: 'lib-cf-edu-course',
            scheduledInDays: 9,
          },
        ],
      },
    ],
  },

  {
    key: 'icpc-bootcamp',
    type: 'batch',
    name: 'ICPC Preparation Bootcamp',
    label: '2026 Winter Batch',
    slug: 'icpc-preparation-bootcamp-2026-winter',
    description: `A twelve-week batch for teams intending to compete at the ICPC Asia regionals.

This is not a topics course. The topics are assumed — you should already be comfortable with the material in Data Structures & Algorithms and at least one of the DP or graphs courses. What this batch trains is everything *around* the algorithms, which is what actually separates teams at a regional.

You will compete in a five-hour mirror contest every week, as a team of three, on one machine. Afterwards we go through the upsolving together: not just what the intended solution was, but what your team did with its first forty minutes, who read which problem, and where the printouts should have been.

Places are limited by design. A batch works because the same people show up every week.`,
    subject: ['Competitive Programming', 'Algorithms'],
    level: 'Advanced',
    topics: [
      'Team roles and the first forty minutes',
      'Reading a problem set for difficulty order',
      'One machine, three people',
      'Upsolving discipline',
      'Practice contests under regional rules',
      'Printing and the reference sheet',
      'Debugging under time pressure',
      'Regional-specific formats and judging',
    ],
    learningOutcomes: [
      'Operate as a three-person team on a single machine for five hours',
      'Triage a problem set and pick the right problem to open second',
      'Upsolve systematically instead of reading editorials passively',
      'Build and maintain a team reference sheet worth carrying in',
      'Debug a wrong answer against a stress test rather than by rereading',
    ],
    prerequisites: [
      'Data Structures & Algorithms, or equivalent',
      'One of Dynamic Programming Masterclass or Advanced Graph Algorithms',
      'A team of three, or willingness to be assigned one',
    ],
    // Sized so a handful of seats remain — the catalogue's "seats left" badge
    // only appears when between one and five are free.
    maximumStudents: 24,
    startsInDays: -21,
    endsInDays: 63,
    enrollmentOpensInDays: -50,
    enrollmentClosesInDays: -7,
    accessAfterEnd: false,
    progressStyle: 'sequential',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.875,
    staff: [
      {
        email: 'teacher_1@gmail.com',
        permissions: [
          'curriculum.manage',
          'grading.manage',
          'enrollments.manage',
          'payments.manage',
          'communication.manage',
          'reviews.moderate',
          'referral.manage',
          'course.settings',
        ],
      },
      { email: 'teacher_4@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'Week 0 — How a Contest Is Won',
        items: [
          {
            itemType: 'text',
            title: 'The first forty minutes',
            freePreview: true,
            textBody: `# The first forty minutes

Most teams lose a regional before they write a line of code.

## The opening

Three people, one machine, twelve problems. At the start, split the set: one person reads from the front, one from the back, one from the middle. Nobody codes yet. After ten minutes you should have a shared, rough difficulty ordering and at least one problem somebody is confident about.

The single most common failure is all three people reading problem A because it is first.

## Roles are fluid, the machine is not

Only one person types. The other two are reading ahead, or writing a solution on paper, or working through a sample by hand. A team where the other two are watching the screen is a team of one.

Hand over the keyboard when you are stuck, not when you are finished. "I have been on this fifteen minutes" is a handover, not an admission.

## Printing

Print your code when you are stuck and about to hand over the machine. Debugging on paper is slower per line and vastly faster per bug, because you cannot fiddle. It also frees the machine, which is the scarce resource.

## What to do at hour four

Stop opening new problems. Convert what you have: the almost-working solution, the one that fails on the third sample, the one that needs a faster read. A submitted problem is worth infinitely more than a nearly-solved one.

> Penalty time is a tiebreaker, not a score. Two teams on five problems are separated by it; a team on six beats them both regardless.`,
          },
          {
            itemType: 'file',
            title: 'Contest day checklist',
            libraryKey: 'lib-contest-checklist',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'Team strategy for a five-hour contest',
            libraryKey: 'lib-team-strategy-talk',
          },
        ],
      },
      {
        name: 'Week 1 — Practice Contest and Upsolve',
        items: [
          {
            itemType: 'text',
            title: 'How to upsolve without wasting the week',
            textBody: `# Upsolving

Reading an editorial is not upsolving. Upsolving is solving the problem.

## The procedure

1. **Before the editorial**, spend a fixed amount of further time — thirty minutes, say — on each problem you did not solve. Set a timer. Being stuck for four hours teaches nothing you did not learn in the first thirty minutes.
2. **Read only the first paragraph** of the editorial. Very often that is the one idea you were missing, and you can now finish it yourself. Finishing it yourself is where the learning is.
3. **Implement it.** A solution you understand but have not typed is a solution you cannot type under pressure.
4. **Write down the tell.** One line: what feature of the problem should have suggested this technique? That line is worth more a month later than the code is.

## What to record

Keep a file. For each problem: the link, the technique, and the tell. Reread it before a contest. After a few months it becomes the most valuable document your team owns.

> If your team solved a problem but took ninety minutes, upsolve it anyway. Speed is a skill and it is trained the same way.`,
          },
          {
            itemType: 'file',
            title: 'ICPC Asia regional — past problem archive',
            libraryKey: 'lib-icpc-past-problems',
          },
          {
            itemType: 'assessment',
            title: 'Practice contest — problem set A',
            description: 'Five hours, as a team. Submit your solutions and your team’s reasoning.',
            assessmentKey: 'as-contest-simulation',
            assessmentMode: 'assignment',
            submissionEndsInDays: -2,
            placementConfig: {
              timeLimitMinutes: null,
              requiredToAttempt: false,
              allowLate: true,
              shuffleQuestions: false,
            },
          },
        ],
      },
      {
        name: 'Week 2 — The Reference Sheet',
        items: [
          {
            itemType: 'text',
            title: 'What belongs on twenty-five pages',
            textBody: `# The team reference

Most regionals allow a printed reference of a fixed length. What goes in it is a real decision.

## In

Code you would get **right but slowly**, or right only on a good day:

- Segment tree with lazy propagation
- Dinic's algorithm
- Suffix automaton, or suffix array with LCP
- Convex hull, and the convex hull trick
- Miller-Rabin and Pollard's rho
- Geometry primitives with the epsilon handling already decided
- FFT / NTT

## Out

Code you can write from memory in three minutes. Union-Find does not belong in a reference; if it does, that is what to practise this week, not what to print.

Also out: anything nobody on the team has read. A reference nobody has used under time pressure is twenty-five pages of paper.

## Formatting

Small font, two columns, no line wrapping, and a **contents page with page numbers**. You will be looking for something specific with four hours gone and a teammate waiting. Test it: have someone name an algorithm and time how long it takes to find.

> Every routine in the reference must have been typed in from the reference at least once. That is the test of whether it is complete.`,
          },
          {
            itemType: 'file',
            title: 'CP-Algorithms — reference implementations',
            libraryKey: 'lib-cp-algorithms',
          },
        ],
      },
      {
        name: 'Week 3 — Mock Regional',
        items: [
          {
            itemType: 'text',
            title: 'Rules for the mock',
            isHidden: true,
            textBody: `# Mock regional — staff notes

Released to teams on the morning of the contest. Held back until then so nobody can pre-read the format.

## Setup

- Five hours, twelve problems, one machine per team of three.
- Printed reference only. No internet, no local archive.
- Judge feedback is accepted / wrong answer / time limit only — no test data.
- Twenty-minute penalty per rejected submission on a problem eventually solved.

## What staff should watch for

- Whether the team splits the set at the start, or all three read A.
- The handover discipline: how long someone stays on a problem while stuck.
- Whether anyone prints anything at all in five hours.
- The hour-four decision: do they open a thirteenth problem or convert what they have.

Write these down per team during the contest. The debrief is the point of the exercise, and it is not reconstructable afterwards from the scoreboard.`,
          },
          {
            itemType: 'file',
            title: 'CSES problem set',
            libraryKey: 'lib-cses-problemset',
          },
        ],
      },
    ],
  },
];
