/**
 * The assessment library.
 *
 * Real questions, not lorem ipsum — a demo platform whose quiz asks "Question
 * 1?" tells a visitor nothing about what the product does, and the grading
 * screens are only legible when the answers being graded mean something.
 *
 * Rules the writer relies on (all enforced by `collectQuestionIssues`, which
 * silently drops a failing question from every snapshot built afterwards):
 *   · an MCQ needs at least two options with non-blank text;
 *   · a `single` MCQ may mark at most one of them correct;
 *   · `written` and `file_upload` are never auto-graded — they are what puts an
 *     attempt in a human's queue.
 *
 * Option ids are local to their question and are kept verbatim by
 * `normalizeQuestion`, so `correct` can name them directly.
 */
import type { SeedAssessment } from './types';

const MB = 1024 * 1024;

export const ASSESSMENTS: SeedAssessment[] = [
  // ────────────────────────────────────────────────────────── C fundamentals
  {
    key: 'as-c-basics',
    title: 'C Fundamentals — Types, Control Flow and Functions',
    description:
      'Twenty minutes on the parts of C that everything else is built from: integer types and their limits, operator precedence, control flow and how arguments are passed.',
    authorEmail: 'teacher_1@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'What does `sizeof(char)` evaluate to in a conforming C implementation?',
        options: [
          { id: 'a', text: 'Always 1' },
          { id: 'b', text: 'Always 8' },
          { id: 'c', text: 'Implementation-defined, commonly 1' },
          { id: 'd', text: 'Undefined behaviour' },
        ],
        correct: ['a'],
        feedback:
          '`sizeof(char)` is 1 by definition — the standard defines a byte as the size of a char, whatever its bit width.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Given `int a = 5, b = 2;`, what is the value of `a / b`?',
        options: [
          { id: 'a', text: '2.5' },
          { id: 'b', text: '2' },
          { id: 'c', text: '3' },
          { id: 'd', text: 'A compile error' },
        ],
        correct: ['b'],
        feedback: 'Both operands are `int`, so this is integer division and the fraction is discarded.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Which of these are true of a C function parameter? (Select all that apply.)',
        options: [
          { id: 'a', text: 'It receives a copy of the argument' },
          { id: 'b', text: 'Assigning to it changes the caller’s variable' },
          { id: 'c', text: 'An array argument decays to a pointer to its first element' },
          { id: 'd', text: 'It may share a name with a global variable, shadowing it' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'c', 'd'],
        feedback:
          'C is pass-by-value throughout. The array case looks like an exception but is not — what is copied is the pointer.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'How many times does `for (int i = 0; i < 5; i++)` execute its body?',
        options: [
          { id: 'a', text: '4' },
          { id: 'b', text: '5' },
          { id: 'c', text: '6' },
          { id: 'd', text: 'Depends on the compiler' },
        ],
        correct: ['b'],
        points: 1,
      },
      {
        questionType: 'written',
        prompt:
          'Explain the difference between `++i` and `i++` when the result is used in a larger expression. Give one example where the choice changes the outcome.',
        modelAnswer:
          '`++i` increments then yields the new value; `i++` yields the old value then increments. In `a[i++] = i;` the two differ from `a[++i] = i;` — and mixing the two in one expression is undefined behaviour, which is the real lesson.',
        maxWords: 200,
        points: 5,
      },
    ],
  },
  {
    key: 'as-c-pointers',
    title: 'Pointers, Arrays and Memory',
    description:
      'The half of C that people actually get stuck on. Pointer arithmetic, ownership, and where the bytes live.',
    authorEmail: 'teacher_1@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'If `int *p` points at `arr[0]` of an `int arr[10]`, what does `p + 3` point at?',
        options: [
          { id: 'a', text: '`arr[3]`' },
          { id: 'b', text: 'Three bytes past `arr[0]`' },
          { id: 'c', text: '`arr[0]` with the value increased by 3' },
          { id: 'd', text: 'Undefined behaviour' },
        ],
        correct: ['a'],
        feedback: 'Pointer arithmetic is in units of the pointed-to type, not bytes.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Which of these storage locations survive after the function that created them returns?',
        options: [
          { id: 'a', text: 'A local `int` declared inside the function' },
          { id: 'b', text: 'Memory returned by `malloc`' },
          { id: 'c', text: 'A `static` local variable' },
          { id: 'd', text: 'A string literal' },
        ],
        answerMode: 'multiple',
        correct: ['b', 'c', 'd'],
        feedback:
          'Returning the address of an ordinary local is the classic dangling-pointer bug; the other three outlive the call.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'What is wrong with `char *s = "hello"; s[0] = \'H\';`?',
        options: [
          { id: 'a', text: 'Nothing — it is valid C' },
          { id: 'b', text: 'It writes to a string literal, which is undefined behaviour' },
          { id: 'c', text: 'It leaks memory' },
          { id: 'd', text: 'It fails to compile' },
        ],
        correct: ['b'],
        feedback:
          'It usually compiles and then segfaults at run time, because literals typically live in read-only memory. Use `char s[] = "hello";` to get a writable copy.',
        points: 2,
      },
      {
        questionType: 'written',
        prompt:
          'A function allocates a buffer with `malloc` and returns it. Whose job is it to `free` that buffer, and how should the function communicate that? Answer in terms of ownership.',
        modelAnswer:
          'Ownership transfers to the caller: the function hands over both the pointer and the obligation to free it. The only way to communicate that in C is documentation and naming convention — the type system carries none of it, which is precisely why the rule has to be stated at every boundary.',
        maxWords: 250,
        points: 5,
      },
    ],
  },

  // ─────────────────────────────────────────────────────────────── Python
  {
    key: 'as-python-basics',
    title: 'Python Foundations',
    description: 'Types, sequences, comprehensions and the parts of Python semantics that surprise people arriving from C.',
    authorEmail: 'teacher_2@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'What does `[1, 2, 3] * 2` evaluate to?',
        options: [
          { id: 'a', text: '`[2, 4, 6]`' },
          { id: 'b', text: '`[1, 2, 3, 1, 2, 3]`' },
          { id: 'c', text: '`[[1, 2, 3], [1, 2, 3]]`' },
          { id: 'd', text: 'A `TypeError`' },
        ],
        correct: ['b'],
        feedback: '`*` on a sequence repeats it. Element-wise arithmetic is what NumPy adds.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Which of these are mutable? (Select all that apply.)',
        options: [
          { id: 'a', text: '`list`' },
          { id: 'b', text: '`tuple`' },
          { id: 'c', text: '`dict`' },
          { id: 'd', text: '`str`' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'c'],
        feedback:
          'Immutability is why a `str` or a `tuple` can be a dict key and a `list` cannot.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'What is the average-case time complexity of `x in s` when `s` is a `set`?',
        options: [
          { id: 'a', text: 'O(1)' },
          { id: 'b', text: 'O(log n)' },
          { id: 'c', text: 'O(n)' },
          { id: 'd', text: 'O(n log n)' },
        ],
        correct: ['a'],
        feedback:
          'A set is a hash table. The same test on a `list` is O(n) — the single most common accidental quadratic in Python.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Why is `def f(items=[]):` a common bug?',
        options: [
          { id: 'a', text: 'Default arguments are evaluated once, so the list is shared across calls' },
          { id: 'b', text: 'Lists cannot be default arguments' },
          { id: 'c', text: 'It shadows the built-in `list`' },
          { id: 'd', text: 'It is a syntax error' },
        ],
        correct: ['a'],
        feedback: 'Use `None` as the default and build the list inside the body.',
        points: 3,
      },
      {
        questionType: 'written',
        prompt:
          'Rewrite `result = []` / `for x in nums: if x % 2 == 0: result.append(x * x)` as a single comprehension, and say when you would *not* use one.',
        modelAnswer:
          '`result = [x * x for x in nums if x % 2 == 0]`. Avoid a comprehension when the body has side effects, when it needs more than one condition plus a transform to stay readable, or when the result is thrown away — a `for` loop states intent better there.',
        maxWords: 200,
        points: 5,
      },
    ],
  },

  // ─────────────────────────────────────────────── data structures & algorithms
  {
    key: 'as-complexity',
    title: 'Complexity Analysis',
    description:
      'Asymptotic notation applied to the algorithms you already know, plus the constraint-reading skill a contest actually tests.',
    authorEmail: 'teacher_1@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'What is the worst-case time complexity of quicksort?',
        options: [
          { id: 'a', text: 'O(n log n)' },
          { id: 'b', text: 'O(n²)' },
          { id: 'c', text: 'O(n)' },
          { id: 'd', text: 'O(log n)' },
        ],
        correct: ['b'],
        feedback:
          'Already-sorted input with a naive pivot choice. Mergesort and heapsort are O(n log n) in the worst case; quicksort trades that for a better constant on average.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt:
          'A problem has n ≤ 200 000 and a two-second limit. Which complexities are realistically fast enough? (Select all that apply.)',
        options: [
          { id: 'a', text: 'O(n log n)' },
          { id: 'b', text: 'O(n √n)' },
          { id: 'c', text: 'O(n²)' },
          { id: 'd', text: 'O(2ⁿ)' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b'],
        feedback:
          'n² is 4 × 10¹⁰ operations here — three orders of magnitude too slow. Reading the constraint first is how you pick the algorithm.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'Solve T(n) = 2T(n/2) + O(n).',
        options: [
          { id: 'a', text: 'O(n)' },
          { id: 'b', text: 'O(n log n)' },
          { id: 'c', text: 'O(n²)' },
          { id: 'd', text: 'O(log n)' },
        ],
        correct: ['b'],
        feedback: 'Case 2 of the master theorem — mergesort’s recurrence.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'Amortised over a sequence of pushes, what is the cost of one `push_back` on a doubling dynamic array?',
        options: [
          { id: 'a', text: 'O(1)' },
          { id: 'b', text: 'O(log n)' },
          { id: 'c', text: 'O(n)' },
          { id: 'd', text: 'O(n log n)' },
        ],
        correct: ['a'],
        feedback:
          'A single push can be O(n) when it reallocates, but the doubling means that happens rarely enough to average out to a constant.',
        points: 2,
      },
      {
        questionType: 'written',
        prompt:
          'Two solutions are O(n log n) and O(n √n). For n = 10⁵, which would you submit, and what would change your mind?',
        modelAnswer:
          'log₂(10⁵) ≈ 17 against √(10⁵) ≈ 316, so n log n is about eighteen times fewer operations and is the default choice. Constants and memory access patterns can overturn that: a cache-friendly √n decomposition with tiny constants can beat a pointer-chasing n log n structure in practice.',
        maxWords: 250,
        points: 5,
      },
    ],
  },
  {
    key: 'as-data-structures',
    title: 'Core Data Structures',
    description: 'Arrays, linked lists, stacks, queues, heaps, hash tables and balanced trees — what each one costs and when to reach for it.',
    authorEmail: 'teacher_2@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'Which structure gives O(1) access to the smallest element with O(log n) insertion?',
        options: [
          { id: 'a', text: 'A sorted array' },
          { id: 'b', text: 'A binary min-heap' },
          { id: 'c', text: 'A hash table' },
          { id: 'd', text: 'A singly linked list' },
        ],
        correct: ['b'],
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'What degrades a hash table from O(1) to O(n) lookups?',
        options: [
          { id: 'a', text: 'Too many buckets' },
          { id: 'b', text: 'A hash function that maps most keys to the same bucket' },
          { id: 'c', text: 'Storing large values' },
          { id: 'd', text: 'Using strings as keys' },
        ],
        correct: ['b'],
        feedback:
          'This is not only theoretical — it is a real denial-of-service vector against servers that hash untrusted input with a predictable function.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'Which operations are O(1) on a doubly linked list, given a pointer to the node? (Select all that apply.)',
        options: [
          { id: 'a', text: 'Delete the node' },
          { id: 'b', text: 'Insert after the node' },
          { id: 'c', text: 'Find the k-th node' },
          { id: 'd', text: 'Read the previous node' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b', 'd'],
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'A balanced BST keeps search at O(log n) by maintaining what?',
        options: [
          { id: 'a', text: 'A bound on the height relative to the node count' },
          { id: 'b', text: 'A sorted array of every key' },
          { id: 'c', text: 'A hash of each subtree' },
          { id: 'd', text: 'A fixed number of children per node' },
        ],
        correct: ['a'],
        points: 2,
      },
    ],
  },
  {
    key: 'as-sorting-searching',
    title: 'Sorting and Searching — Assignment',
    description:
      'Implement and analyse. Submit your source file; the write-up matters as much as the code.',
    authorEmail: 'teacher_2@gmail.com',
    questions: [
      {
        questionType: 'written',
        prompt:
          'Describe binary search on a sorted array, then state the invariant your loop maintains and explain why it terminates.',
        modelAnswer:
          'Maintain a half-open range [lo, hi) known to contain the answer if it exists. Each iteration halves the range, so it strictly shrinks and must reach a single element or empty — that is the termination argument, and the invariant is what makes the final check correct.',
        maxWords: 300,
        points: 10,
      },
      {
        questionType: 'file_upload',
        prompt:
          'Upload your implementation of merge sort with a short comment block explaining the merge step. C, C++ or Python.',
        file: {
          maxFiles: 3,
          maxTotalBytes: 5 * MB,
          allowedExtensions: ['c', 'cpp', 'py', 'txt', 'pdf'],
        },
        points: 15,
      },
      {
        questionType: 'written',
        prompt:
          'You sorted a 10⁶-element array and your solution still times out. Name three things you would check before changing algorithm.',
        modelAnswer:
          'I/O speed (unbuffered reads dominate at this size), whether the comparator allocates or copies, and whether the sort is being called inside a loop that could hoist it out. Only then reconsider the algorithm.',
        maxWords: 200,
        points: 8,
      },
    ],
  },

  // ─────────────────────────────────────────── competitive programming / C++
  {
    key: 'as-cpp-stl',
    title: 'C++ and the STL for Contests',
    description: 'Containers, iterators, and the standard-library habits that save minutes in a five-hour contest.',
    authorEmail: 'teacher_1@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'Which container gives O(log n) ordered lookup and keeps its keys sorted?',
        options: [
          { id: 'a', text: '`std::unordered_map`' },
          { id: 'b', text: '`std::map`' },
          { id: 'c', text: '`std::vector`' },
          { id: 'd', text: '`std::deque`' },
        ],
        correct: ['b'],
        feedback: '`unordered_map` is a hash table — average O(1), but no order and a worse constant on small n.',
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'What does `std::lower_bound(v.begin(), v.end(), x)` return on a sorted vector?',
        options: [
          { id: 'a', text: 'An iterator to the first element not less than `x`' },
          { id: 'b', text: 'An iterator to the last element less than `x`' },
          { id: 'c', text: 'The index of `x`, or -1' },
          { id: 'd', text: '`v.end()` if `x` is absent' },
        ],
        correct: ['a'],
        feedback:
          'It returns the insertion point, which is why it also answers "how many elements are below x" by subtracting `begin()`.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'Which of these actually speed up C++ I/O in a contest? (Select all that apply.)',
        options: [
          { id: 'a', text: '`ios_base::sync_with_stdio(false)`' },
          { id: 'b', text: '`cin.tie(nullptr)`' },
          { id: 'c', text: 'Using `endl` instead of `"\\n"`' },
          { id: 'd', text: 'Reading with `scanf` instead of unsynced `cin`' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b'],
        feedback:
          '`endl` flushes every line and makes things slower. Unsynced `cin` is competitive with `scanf`, so the fourth is not a win.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'What happens to iterators into a `std::vector` after a `push_back` that grows it?',
        options: [
          { id: 'a', text: 'They remain valid' },
          { id: 'b', text: 'They may be invalidated by reallocation' },
          { id: 'c', text: 'Only the `end()` iterator is invalidated' },
          { id: 'd', text: 'They are automatically updated' },
        ],
        correct: ['b'],
        points: 3,
      },
    ],
  },
  {
    key: 'as-contest-simulation',
    title: 'Contest Simulation — Problem Set A',
    description:
      'A timed set under contest conditions. Read every problem before you start coding; the ordering is not the difficulty ordering.',
    authorEmail: 'teacher_4@gmail.com',
    questions: [
      {
        questionType: 'written',
        prompt:
          'Problem A. Given an array of n ≤ 2·10⁵ integers and q ≤ 2·10⁵ queries each asking for the sum of a range, describe an approach within the limits and justify it against the constraints.',
        modelAnswer:
          'Prefix sums: one O(n) pass to build, O(1) per query, O(n + q) overall. A per-query loop would be O(nq) = 4 × 10¹⁰ and is immediately out on the constraints alone.',
        maxWords: 300,
        points: 10,
      },
      {
        questionType: 'written',
        prompt:
          'Problem B. You need range sums *and* point updates. What changes, and what do you reach for?',
        modelAnswer:
          'Prefix sums are O(n) to rebuild on any update, so they collapse. A Fenwick (BIT) or segment tree gives O(log n) for both operations; the Fenwick is shorter to type and enough here.',
        maxWords: 300,
        points: 12,
      },
      {
        questionType: 'file_upload',
        prompt: 'Upload your solution files for Problems A and B.',
        file: {
          maxFiles: 4,
          maxTotalBytes: 10 * MB,
          allowedExtensions: ['cpp', 'c', 'py', 'java', 'txt'],
        },
        points: 20,
      },
    ],
  },

  // ─────────────────────────────────────────────────────── dynamic programming
  {
    key: 'as-dp-foundations',
    title: 'Dynamic Programming Foundations',
    description: 'States, transitions, base cases, and how to tell a DP problem from a greedy one.',
    authorEmail: 'teacher_4@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'Which two properties must a problem have for dynamic programming to apply?',
        options: [
          { id: 'a', text: 'Optimal substructure and overlapping subproblems' },
          { id: 'b', text: 'Sorted input and a greedy choice' },
          { id: 'c', text: 'A tree structure and memoisation' },
          { id: 'd', text: 'Polynomial input size and recursion' },
        ],
        correct: ['a'],
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'For 0/1 knapsack with n items and capacity W, what is the standard DP complexity?',
        options: [
          { id: 'a', text: 'O(n + W)' },
          { id: 'b', text: 'O(n log W)' },
          { id: 'c', text: 'O(nW)' },
          { id: 'd', text: 'O(2ⁿ)' },
        ],
        correct: ['c'],
        feedback:
          'Pseudo-polynomial: it is polynomial in the *value* of W, not in the number of bits needed to write W down. That distinction is the whole reason knapsack is NP-hard.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'Which are valid ways to reduce a DP’s memory? (Select all that apply.)',
        options: [
          { id: 'a', text: 'Keep only the previous row when transitions look one row back' },
          { id: 'b', text: 'Iterate capacity downward to reuse a single 1-D array in 0/1 knapsack' },
          { id: 'c', text: 'Replace the table with recursion and no memoisation' },
          { id: 'd', text: 'Store the table as a bitset when states are boolean' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b', 'd'],
        feedback: 'Dropping memoisation does not save memory in any useful sense — it trades it for exponential time.',
        points: 4,
      },
      {
        questionType: 'written',
        prompt:
          'Define the state and transition for the longest increasing subsequence in O(n log n), and say what the auxiliary array actually holds.',
        modelAnswer:
          'Keep `tails[k]` = the smallest possible tail of an increasing subsequence of length k+1. For each element, binary-search its position in `tails` and overwrite. `tails` is not itself an LIS — it is a set of best-so-far tails, which is why reconstruction needs a separate parent array.',
        maxWords: 300,
        points: 8,
      },
    ],
  },

  // ────────────────────────────────────────────────────────────────── graphs
  {
    key: 'as-graph-algorithms',
    title: 'Graph Algorithms',
    description: 'Traversal, shortest paths, connectivity and the conditions each algorithm actually requires.',
    authorEmail: 'teacher_1@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'Which algorithm finds shortest paths on a graph with negative edge weights but no negative cycle?',
        options: [
          { id: 'a', text: 'Dijkstra' },
          { id: 'b', text: 'Bellman-Ford' },
          { id: 'c', text: 'BFS' },
          { id: 'd', text: 'Kruskal' },
        ],
        correct: ['b'],
        feedback:
          'Dijkstra’s correctness rests on never needing to revisit a settled node, which a negative edge breaks.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'On an unweighted graph, BFS from a source gives you what?',
        options: [
          { id: 'a', text: 'A minimum spanning tree' },
          { id: 'b', text: 'Shortest paths in number of edges' },
          { id: 'c', text: 'A topological order' },
          { id: 'd', text: 'Strongly connected components' },
        ],
        correct: ['b'],
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'A topological order exists for which graphs?',
        options: [
          { id: 'a', text: 'All directed graphs' },
          { id: 'b', text: 'Directed acyclic graphs only' },
          { id: 'c', text: 'All connected graphs' },
          { id: 'd', text: 'Bipartite graphs only' },
        ],
        correct: ['b'],
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Which are true of Dijkstra with a binary heap? (Select all that apply.)',
        options: [
          { id: 'a', text: 'It runs in O((V + E) log V)' },
          { id: 'b', text: 'It requires non-negative edge weights' },
          { id: 'c', text: 'It works on graphs with negative cycles' },
          { id: 'd', text: 'It settles each vertex at most once' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b', 'd'],
        points: 4,
      },
      {
        questionType: 'written',
        prompt:
          'You must detect whether an undirected graph is bipartite. Describe an algorithm and its complexity.',
        modelAnswer:
          'Two-colour it with BFS or DFS: give the source one colour and every neighbour the other. An edge joining two same-coloured vertices proves an odd cycle and therefore non-bipartiteness. O(V + E), one pass per component.',
        maxWords: 250,
        points: 6,
      },
    ],
  },

  // ───────────────────────────────────────────────────────────────── databases
  {
    key: 'as-sql-fundamentals',
    title: 'SQL Fundamentals',
    description: 'Joins, grouping, and reading a query plan instead of guessing.',
    authorEmail: 'teacher_3@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'Which join keeps every row of the left table even when there is no match on the right?',
        options: [
          { id: 'a', text: 'INNER JOIN' },
          { id: 'b', text: 'LEFT OUTER JOIN' },
          { id: 'c', text: 'CROSS JOIN' },
          { id: 'd', text: 'NATURAL JOIN' },
        ],
        correct: ['b'],
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Why does `WHERE` run before `HAVING`?',
        options: [
          { id: 'a', text: '`WHERE` filters rows before grouping; `HAVING` filters the groups' },
          { id: 'b', text: 'They are interchangeable' },
          { id: 'c', text: '`HAVING` only works with indexes' },
          { id: 'd', text: '`WHERE` cannot be used with aggregates because it is slower' },
        ],
        correct: ['a'],
        feedback:
          'Which is also the practical rule: filter in `WHERE` whenever you can, because it shrinks what has to be grouped.',
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'Adding an index on a column speeds up reads. What does it cost? (Select all that apply.)',
        options: [
          { id: 'a', text: 'Disk space' },
          { id: 'b', text: 'Slower INSERT, UPDATE and DELETE' },
          { id: 'c', text: 'Slower SELECT on that column' },
          { id: 'd', text: 'Extra work at VACUUM / maintenance time' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b', 'd'],
        points: 4,
      },
      {
        questionType: 'mcq',
        prompt: 'A table is in 3NF. What does that guarantee?',
        options: [
          { id: 'a', text: 'No non-key column depends on another non-key column' },
          { id: 'b', text: 'Every column is indexed' },
          { id: 'c', text: 'There are no NULLs' },
          { id: 'd', text: 'Joins are never needed' },
        ],
        correct: ['a'],
        points: 3,
      },
      {
        questionType: 'written',
        prompt:
          'A query over a ten-million-row table suddenly got slow. Walk through how you would diagnose it.',
        modelAnswer:
          'Start with EXPLAIN ANALYZE and compare estimated against actual rows — a large gap points at stale statistics. Check for a sequential scan where an index should be used, whether the predicate is sargable, and whether the row count itself has changed. Only then consider adding an index.',
        maxWords: 300,
        points: 8,
      },
    ],
  },

  // ────────────────────────────────────────────────────── operating systems
  {
    key: 'as-os-concepts',
    title: 'Operating System Concepts',
    description: 'Processes, threads, scheduling, memory and the conditions under which deadlock is possible.',
    authorEmail: 'teacher_3@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'What does a context switch save and restore?',
        options: [
          { id: 'a', text: 'The process’s registers, program counter and memory mappings' },
          { id: 'b', text: 'Only the program counter' },
          { id: 'c', text: 'The contents of RAM' },
          { id: 'd', text: 'The open file contents' },
        ],
        correct: ['a'],
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Which are Coffman’s necessary conditions for deadlock? (Select all that apply.)',
        options: [
          { id: 'a', text: 'Mutual exclusion' },
          { id: 'b', text: 'Hold and wait' },
          { id: 'c', text: 'Preemption of held resources' },
          { id: 'd', text: 'Circular wait' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b', 'd'],
        feedback:
          'The third is inverted — deadlock needs *no* preemption. Breaking any one of the four conditions prevents it.',
        points: 4,
      },
      {
        questionType: 'mcq',
        prompt: 'Round-robin scheduling with a very small time quantum leads to what?',
        options: [
          { id: 'a', text: 'Better throughput' },
          { id: 'b', text: 'High context-switch overhead' },
          { id: 'c', text: 'Starvation of short jobs' },
          { id: 'd', text: 'Deadlock' },
        ],
        correct: ['b'],
        points: 3,
      },
      {
        questionType: 'mcq',
        prompt: 'A page fault occurs when…',
        options: [
          { id: 'a', text: 'a page is referenced that is not currently in physical memory' },
          { id: 'b', text: 'the page table is full' },
          { id: 'c', text: 'two processes share a page' },
          { id: 'd', text: 'a process exceeds its CPU quota' },
        ],
        correct: ['a'],
        points: 2,
      },
    ],
  },

  // ──────────────────────────────────────────────────────────── web / systems
  {
    key: 'as-web-fundamentals',
    title: 'Web Fundamentals',
    description: 'HTTP, the browser runtime, and what actually happens between a click and a render.',
    authorEmail: 'teacher_3@gmail.com',
    questions: [
      {
        questionType: 'mcq',
        prompt: 'Which HTTP status code means the resource has moved permanently?',
        options: [
          { id: 'a', text: '200' },
          { id: 'b', text: '301' },
          { id: 'c', text: '404' },
          { id: 'd', text: '500' },
        ],
        correct: ['b'],
        points: 2,
      },
      {
        questionType: 'mcq',
        prompt: 'Which HTTP methods are expected to be idempotent? (Select all that apply.)',
        options: [
          { id: 'a', text: 'GET' },
          { id: 'b', text: 'PUT' },
          { id: 'c', text: 'POST' },
          { id: 'd', text: 'DELETE' },
        ],
        answerMode: 'multiple',
        correct: ['a', 'b', 'd'],
        feedback:
          'Idempotent means repeating the request has the same effect as making it once — not that it has no effect.',
        points: 4,
      },
      {
        questionType: 'mcq',
        prompt: 'What is the purpose of a CORS preflight request?',
        options: [
          { id: 'a', text: 'To ask the server whether the cross-origin request is permitted' },
          { id: 'b', text: 'To warm the server’s cache' },
          { id: 'c', text: 'To negotiate TLS' },
          { id: 'd', text: 'To compress the request body' },
        ],
        correct: ['a'],
        points: 3,
      },
      {
        questionType: 'written',
        prompt:
          'Explain why storing a session token in `localStorage` is riskier than in an `HttpOnly` cookie.',
        modelAnswer:
          '`localStorage` is readable by any JavaScript on the page, so a single XSS gives an attacker the token. An `HttpOnly` cookie is invisible to script, which narrows XSS from "steal the session" to "act within the page". It moves the problem to CSRF, which `SameSite` and a token address.',
        maxWords: 250,
        points: 6,
      },
    ],
  },
  {
    key: 'as-final-project',
    title: 'Final Project — Submission',
    description:
      'Submit your project: source, a short README explaining the design, and anything you want the reviewer to look at first.',
    authorEmail: 'content_manager_1@gmail.com',
    questions: [
      {
        questionType: 'written',
        prompt: 'In no more than 300 words, describe what you built and the one design decision you are least sure about.',
        // No model answer, deliberately: there is no right project.
        maxWords: 300,
        points: 20,
      },
      {
        questionType: 'file_upload',
        prompt: 'Upload your project archive and README.',
        file: {
          maxFiles: 5,
          maxTotalBytes: 25 * MB,
          allowedExtensions: ['zip', 'pdf', 'md', 'txt', 'py', 'cpp', 'js', 'ts'],
        },
        points: 40,
      },
    ],
  },
];
