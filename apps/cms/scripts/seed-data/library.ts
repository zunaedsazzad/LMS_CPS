/**
 * The shared content library.
 *
 * Every entry is a **link**, never an upload: the seed ships no bytes, and a
 * library row is one or the other (`assertExactlyOneSource` in the library-file
 * controller). Uploaded material is what the platform owner adds afterwards
 * through the dashboard — this is the scaffolding around it.
 *
 * ⚠️ The URLs are real, public, third-party references chosen so a freshly
 * seeded platform is not full of dead links. They are **illustrative**: replace
 * them with your own recordings and handouts. Nothing here is ever fetched by
 * the server — an external URL is embedded or linked client-side only.
 *
 * Placement counts are deliberately uneven. The library overview draws a usage
 * histogram bucketed 0 / 1 / 2 / 3–5 / 6+, and a library where everything is
 * placed exactly once renders it as a single bar.
 */
import type { SeedLibraryFile } from './types';

const MINUTES = 60;

export const LIBRARY_FILES: SeedLibraryFile[] = [
  // ─────────────────────────────────────────────── shared across many courses
  {
    key: 'lib-complexity-cheatsheet',
    title: 'Big-O Complexity Cheat Sheet',
    sourceUrl: 'https://www.bigocheatsheet.com/',
    fileType: 'document',
    fileSizeBytes: 184_320,
  },
  {
    key: 'lib-cpp-reference',
    title: 'cppreference — Standard Library Reference',
    sourceUrl: 'https://en.cppreference.com/w/cpp',
    fileType: 'document',
    fileSizeBytes: 96_000,
  },
  {
    key: 'lib-contest-checklist',
    title: 'Contest Day Checklist (handout)',
    sourceUrl: 'https://cp-algorithms.com/',
    fileType: 'document',
    fileSizeBytes: 42_000,
  },
  {
    key: 'lib-cp-algorithms',
    title: 'CP-Algorithms — Reference Implementations',
    sourceUrl: 'https://cp-algorithms.com/',
    fileType: 'document',
    fileSizeBytes: 128_000,
  },
  {
    key: 'lib-usaco-guide',
    title: 'USACO Guide — Topic Ladder',
    sourceUrl: 'https://usaco.guide/',
    fileType: 'document',
    fileSizeBytes: 76_000,
  },

  // ────────────────────────────────────────────────────────── C fundamentals
  {
    key: 'lib-c-full-course',
    title: 'C Programming — Full Course for Beginners',
    sourceUrl: 'https://www.youtube.com/watch?v=KJgsSFOSQv0',
    fileType: 'video',
    durationSeconds: 224 * MINUTES,
  },
  {
    key: 'lib-c-memory-model',
    title: 'Stack, Heap and the C Memory Model',
    sourceUrl: 'https://en.cppreference.com/w/c/language/memory_model',
    fileType: 'document',
    fileSizeBytes: 54_000,
  },
  {
    key: 'lib-c-pointer-slides',
    title: 'Pointers and Arrays — Lecture Slides',
    sourceUrl: 'https://en.cppreference.com/w/c/language/pointer',
    fileType: 'presentation',
    fileSizeBytes: 1_240_000,
  },
  {
    key: 'lib-c-gdb-guide',
    title: 'Debugging C with gdb — Quick Guide',
    sourceUrl: 'https://sourceware.org/gdb/current/onlinedocs/gdb.html/',
    fileType: 'document',
    fileSizeBytes: 88_000,
  },
  {
    key: 'lib-c-starter-pack',
    title: 'Week 1 Starter Files (zip)',
    sourceUrl: 'https://gcc.gnu.org/onlinedocs/gcc/',
    fileType: 'compressed',
    fileSizeBytes: 312_000,
  },

  // ───────────────────────────────────────────────────────────────── Python
  {
    key: 'lib-python-full-course',
    title: 'Python — Full Course for Beginners',
    sourceUrl: 'https://www.youtube.com/watch?v=rfscVS0vtbw',
    fileType: 'video',
    durationSeconds: 271 * MINUTES,
  },
  {
    key: 'lib-python-docs-tutorial',
    title: 'The Official Python Tutorial',
    sourceUrl: 'https://docs.python.org/3/tutorial/index.html',
    fileType: 'document',
    fileSizeBytes: 210_000,
  },
  {
    key: 'lib-python-pep8',
    title: 'PEP 8 — Style Guide for Python Code',
    sourceUrl: 'https://peps.python.org/pep-0008/',
    fileType: 'document',
    fileSizeBytes: 62_000,
  },
  {
    key: 'lib-python-timeit',
    title: 'Measuring Python — timeit and cProfile',
    sourceUrl: 'https://docs.python.org/3/library/profile.html',
    fileType: 'document',
    fileSizeBytes: 48_000,
  },
  {
    key: 'lib-python-exercises',
    title: 'Practice Set 1 — Lists, Dicts, Comprehensions',
    sourceUrl: 'https://docs.python.org/3/library/stdtypes.html',
    fileType: 'spreadsheet',
    fileSizeBytes: 26_000,
  },

  // ──────────────────────────────────────────── data structures & algorithms
  {
    key: 'lib-dsa-full-course',
    title: 'Algorithms and Data Structures — Full Course',
    sourceUrl: 'https://www.youtube.com/watch?v=8hly31xKli0',
    fileType: 'video',
    durationSeconds: 320 * MINUTES,
  },
  {
    key: 'lib-mit-6006-lecture1',
    title: 'MIT 6.006 — Algorithmic Thinking and Peak Finding',
    sourceUrl: 'https://www.youtube.com/watch?v=HtSuA80QTyo',
    fileType: 'video',
    durationSeconds: 53 * MINUTES,
  },
  {
    key: 'lib-mit-6006-notes',
    title: 'MIT 6.006 — Lecture Notes',
    sourceUrl: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/',
    fileType: 'document',
    fileSizeBytes: 3_400_000,
  },
  {
    key: 'lib-sorting-visualiser',
    title: 'Sorting Algorithms, Visualised',
    sourceUrl: 'https://visualgo.net/en/sorting',
    fileType: 'others',
    fileSizeBytes: 18_000,
  },
  {
    key: 'lib-hashing-slides',
    title: 'Hash Tables and Collision Resolution — Slides',
    sourceUrl: 'https://visualgo.net/en/hashtable',
    fileType: 'presentation',
    fileSizeBytes: 980_000,
  },
  {
    key: 'lib-heap-slides',
    title: 'Binary Heaps and Priority Queues — Slides',
    sourceUrl: 'https://visualgo.net/en/heap',
    fileType: 'presentation',
    fileSizeBytes: 760_000,
  },
  {
    key: 'lib-bst-notes',
    title: 'Balanced Search Trees — Working Notes',
    sourceUrl: 'https://visualgo.net/en/bst',
    fileType: 'document',
    fileSizeBytes: 132_000,
  },

  // ──────────────────────────────────────────── competitive programming / C++
  {
    key: 'lib-cf-edu-course',
    title: 'Codeforces EDU — ITMO Academy',
    sourceUrl: 'https://codeforces.com/edu/courses',
    fileType: 'others',
    fileSizeBytes: 22_000,
  },
  {
    key: 'lib-stl-walkthrough',
    title: 'The STL Containers You Actually Use',
    sourceUrl: 'https://en.cppreference.com/w/cpp/container',
    fileType: 'document',
    fileSizeBytes: 74_000,
  },
  {
    key: 'lib-fast-io-notes',
    title: 'Fast I/O in C++ — What Helps and What Does Not',
    sourceUrl: 'https://en.cppreference.com/w/cpp/io/sync_with_stdio',
    fileType: 'document',
    fileSizeBytes: 31_000,
  },
  {
    key: 'lib-cses-problemset',
    title: 'CSES Problem Set',
    sourceUrl: 'https://cses.fi/problemset/',
    fileType: 'others',
    fileSizeBytes: 15_000,
  },
  {
    key: 'lib-icpc-past-problems',
    title: 'ICPC Asia Regional — Past Problem Archive',
    sourceUrl: 'https://icpc.global/worldfinals/problems',
    fileType: 'document',
    fileSizeBytes: 5_600_000,
  },
  {
    key: 'lib-team-strategy-talk',
    title: 'Team Strategy for a Five-Hour Contest',
    sourceUrl: 'https://icpc.global/regionals/rules',
    fileType: 'audio',
    durationSeconds: 41 * MINUTES,
  },

  // ────────────────────────────────────────────────────── dynamic programming
  {
    key: 'lib-dp-full-course',
    title: 'Dynamic Programming — Full Course',
    sourceUrl: 'https://www.youtube.com/watch?v=oBt53YbR9Kk',
    fileType: 'video',
    durationSeconds: 300 * MINUTES,
  },
  {
    key: 'lib-dp-patterns',
    title: 'DP State Design — Pattern Catalogue',
    sourceUrl: 'https://cp-algorithms.com/dynamic_programming/intro-to-dp.html',
    fileType: 'document',
    fileSizeBytes: 116_000,
  },
  {
    key: 'lib-knapsack-worksheet',
    title: 'Knapsack Variants — Worksheet',
    sourceUrl: 'https://cses.fi/problemset/list/',
    fileType: 'spreadsheet',
    fileSizeBytes: 34_000,
  },
  {
    key: 'lib-bitmask-dp-notes',
    title: 'Bitmask DP — Notes and Templates',
    sourceUrl: 'https://usaco.guide/adv/dp-bitmasks',
    fileType: 'document',
    fileSizeBytes: 58_000,
  },

  // ────────────────────────────────────────────────────────────────── graphs
  {
    key: 'lib-graph-theory-course',
    title: 'Graph Theory for Contests — Reference Course',
    sourceUrl: 'https://cp-algorithms.com/graph/breadth-first-search.html',
    fileType: 'document',
    fileSizeBytes: 92_000,
  },
  {
    key: 'lib-shortest-paths-notes',
    title: 'Shortest Paths — Dijkstra, Bellman-Ford, Floyd-Warshall',
    sourceUrl: 'https://cp-algorithms.com/graph/dijkstra.html',
    fileType: 'document',
    fileSizeBytes: 87_000,
  },
  {
    key: 'lib-flow-slides',
    title: 'Maximum Flow and Minimum Cut — Slides',
    sourceUrl: 'https://cp-algorithms.com/graph/edmonds_karp.html',
    fileType: 'presentation',
    fileSizeBytes: 1_480_000,
  },
  {
    key: 'lib-graph-visualiser',
    title: 'Graph Traversal, Visualised',
    sourceUrl: 'https://visualgo.net/en/dfsbfs',
    fileType: 'others',
    fileSizeBytes: 19_000,
  },

  // ─────────────────────────────────────────────────────────────── databases
  {
    key: 'lib-sql-full-course',
    title: 'SQL — Full Database Course for Beginners',
    sourceUrl: 'https://www.youtube.com/watch?v=HXV3zeQKqGY',
    fileType: 'video',
    durationSeconds: 258 * MINUTES,
  },
  {
    key: 'lib-postgres-indexes',
    title: 'PostgreSQL — Indexes and the Query Planner',
    sourceUrl: 'https://www.postgresql.org/docs/current/indexes.html',
    fileType: 'document',
    fileSizeBytes: 143_000,
  },
  {
    key: 'lib-normalisation-slides',
    title: 'Normalisation to 3NF — Slides',
    sourceUrl: 'https://www.postgresql.org/docs/current/ddl.html',
    fileType: 'presentation',
    fileSizeBytes: 890_000,
  },
  {
    key: 'lib-sample-schema',
    title: 'Sample Schema and Seed Rows',
    sourceUrl: 'https://www.postgresql.org/docs/current/tutorial-sql.html',
    fileType: 'spreadsheet',
    fileSizeBytes: 68_000,
  },

  // ────────────────────────────────────────────────────── operating systems
  {
    key: 'lib-ostep-book',
    title: 'Operating Systems: Three Easy Pieces',
    sourceUrl: 'https://pages.cs.wisc.edu/~remzi/OSTEP/',
    fileType: 'document',
    fileSizeBytes: 9_200_000,
  },
  {
    key: 'lib-scheduling-slides',
    title: 'CPU Scheduling — Slides',
    sourceUrl: 'https://pages.cs.wisc.edu/~remzi/OSTEP/cpu-sched.pdf',
    fileType: 'presentation',
    fileSizeBytes: 1_120_000,
  },
  {
    key: 'lib-concurrency-notes',
    title: 'Locks, Condition Variables and Deadlock',
    sourceUrl: 'https://pages.cs.wisc.edu/~remzi/OSTEP/threads-locks.pdf',
    fileType: 'document',
    fileSizeBytes: 640_000,
  },

  // ───────────────────────────────────────────────────────────── web / tools
  {
    key: 'lib-mdn-javascript',
    title: 'MDN — JavaScript Guide',
    sourceUrl: 'https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide',
    fileType: 'document',
    fileSizeBytes: 205_000,
  },
  {
    key: 'lib-react-docs',
    title: 'React — Learn the Fundamentals',
    sourceUrl: 'https://react.dev/learn',
    fileType: 'document',
    fileSizeBytes: 168_000,
  },
  {
    key: 'lib-http-primer',
    title: 'HTTP, Status Codes and Caching — Primer',
    sourceUrl: 'https://developer.mozilla.org/en-US/docs/Web/HTTP',
    fileType: 'document',
    fileSizeBytes: 121_000,
  },
  {
    key: 'lib-git-handbook',
    title: 'Git — Everyday Commands Handbook',
    sourceUrl: 'https://git-scm.com/book/en/v2',
    fileType: 'document',
    fileSizeBytes: 4_100_000,
  },
  {
    key: 'lib-linux-cli-basics',
    title: 'The Command Line for Programmers',
    sourceUrl: 'https://www.gnu.org/software/bash/manual/bash.html',
    fileType: 'document',
    fileSizeBytes: 720_000,
  },

  // ── Deliberately placed nowhere, so the library's "unused" figure is not zero
  {
    key: 'lib-unused-recording-1',
    title: 'Guest Session — Life After the World Finals (unpublished)',
    sourceUrl: 'https://icpc.global/',
    fileType: 'video',
    durationSeconds: 62 * MINUTES,
  },
  {
    key: 'lib-unused-recording-2',
    title: 'Archive — 2024 Orientation Recording',
    sourceUrl: 'https://icpc.global/regionals/abouticpc',
    fileType: 'video',
    durationSeconds: 38 * MINUTES,
  },
  {
    key: 'lib-unused-handout',
    title: 'Draft — Interview Preparation Handout',
    sourceUrl: 'https://usaco.guide/general/resources-cp',
    fileType: 'document',
    fileSizeBytes: 44_000,
  },
];
