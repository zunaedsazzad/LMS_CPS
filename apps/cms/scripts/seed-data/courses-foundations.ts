/**
 * The foundations track: C, Python and the core data-structures course every
 * other track assumes.
 *
 * Reading bodies are Markdown in the small subset the web app compiles —
 * headings, emphasis, inline and fenced code, links, lists, quotes, rules.
 * Anything outside it renders as literal text, so nothing here uses tables or
 * raw HTML.
 */
import type { SeedCourse } from './types';

export const FOUNDATION_COURSES: SeedCourse[] = [
  {
    key: 'c-fundamentals',
    type: 'course',
    name: 'C Programming Fundamentals',
    slug: 'c-programming-fundamentals',
    description: `A first course in C for people who want to understand what a computer is actually doing.

C is small enough to hold in your head and unforgiving enough to teach you what the machine is really like. Every abstraction you will meet later — a Python list, a JavaScript object, a C++ vector — is built out of the ideas in this course: bytes, addresses, and who owns which of them.

We start from a blank file and a compiler, and end with programs that allocate and free their own memory, read structured input, and can be debugged when they go wrong. The emphasis throughout is on reading errors rather than avoiding them: a segmentation fault is information, and by the end of this course you will be able to read it.

There is no prior programming experience assumed. There is an assumption that you will type the code out yourself.`,
    subject: ['Programming Fundamentals', 'C/C++'],
    level: 'Beginner',
    topics: [
      'Compilation and the toolchain',
      'Types, operators and precedence',
      'Control flow',
      'Functions and scope',
      'Pointers and addresses',
      'Arrays, strings and structs',
      'Dynamic memory',
      'Debugging with gdb',
    ],
    learningOutcomes: [
      'Write, compile and debug a multi-file C program from the command line',
      'Explain what a pointer is in terms of addresses, and use pointer arithmetic correctly',
      'Manage heap memory without leaking it, and recognise a use-after-free when you cause one',
      'Read a compiler error and a segmentation fault and know what to do next',
      'Choose between an array, a struct and a dynamically allocated buffer for a given problem',
    ],
    prerequisites: [
      'Comfort using a terminal — changing directory, running a command',
      'No prior programming experience required',
    ],
    maximumStudents: 60,
    startsInDays: -120,
    endsInDays: 30,
    enrollmentOpensInDays: -150,
    enrollmentClosesInDays: 20,
    accessAfterEnd: true,
    progressStyle: 'sequential',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.43,
    staff: [
      { email: 'teacher_1@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'Getting Started',
        items: [
          {
            itemType: 'text',
            title: 'What this course expects of you',
            description: 'Read this before anything else.',
            freePreview: true,
            textBody: `# What this course expects of you

Two things, and only two.

**Type the code out.** Not copy it — type it. You will make typos, the compiler will complain, and reading those complaints is a skill this course is largely about. Reading code you did not type teaches you almost nothing.

**Finish the exercises before the next lesson.** Every lesson assumes the last one is in your fingers, not just in your notes.

## What you need installed

A C compiler and a terminal. On Linux or macOS you almost certainly already have one:

\`\`\`
gcc --version
\`\`\`

If that prints a version, you are ready. On Windows, install WSL and run the same command inside it — everything in this course assumes a Unix-like shell.

## How the lessons are laid out

Each lesson has a short reading, a recording, and something to do. The quizzes are not a filter; they exist so you find out you have misunderstood something while it is still cheap to fix.

> If you get stuck for more than twenty minutes on the same error, post it. Being stuck is normal. Staying stuck quietly is the only real mistake.`,
          },
          {
            itemType: 'file',
            title: 'Course recording — full walkthrough',
            description: 'The complete video course, if you prefer to watch first and read after.',
            libraryKey: 'lib-c-full-course',
            freePreview: true,
          },
          {
            itemType: 'text',
            title: 'Your first program, and what the compiler did to it',
            textBody: `# Your first program

\`\`\`c
#include <stdio.h>

int main(void) {
    printf("Hello, world\\n");
    return 0;
}
\`\`\`

Save it as \`hello.c\` and build it:

\`\`\`
gcc -Wall -Wextra -o hello hello.c
./hello
\`\`\`

## What actually happened

Four steps, and it is worth knowing their names because errors come from different ones.

1. **Preprocessing** — \`#include <stdio.h>\` is textually replaced by the contents of that header. Nothing is compiled yet; this is string substitution.
2. **Compilation** — your C is turned into assembly for your machine. Type errors and syntax errors surface here.
3. **Assembly** — that becomes an object file of machine code, with unresolved references to things like \`printf\`.
4. **Linking** — those references are resolved against the C standard library. "undefined reference to ..." is a *linker* error, not a compiler error, and it means something was declared but never defined.

## Always compile with warnings on

\`-Wall -Wextra\` is not optional in this course. C will happily compile code that is obviously wrong; the warnings are the language telling you it has noticed.

> \`return 0;\` from \`main\` means success. Any other value means failure, which is why shell scripts can test it.`,
          },
        ],
      },
      {
        name: 'Types, Operators and Control Flow',
        items: [
          {
            itemType: 'text',
            title: 'Integer types and the limits that bite',
            textBody: `# Integer types

C's integer types are defined by *minimum* ranges, not exact widths. On nearly every machine you will use today:

- \`char\` — 1 byte
- \`short\` — 2 bytes
- \`int\` — 4 bytes
- \`long\` — 8 bytes on Linux, 4 on Windows
- \`long long\` — 8 bytes

When you need certainty, include \`<stdint.h>\` and say what you mean: \`int32_t\`, \`uint64_t\`.

## Overflow

Signed overflow is **undefined behaviour**. Not "wraps around" — undefined, which means the compiler is entitled to assume it never happens and optimise accordingly.

\`\`\`c
int a = 2147483647;
a = a + 1;          /* undefined behaviour, not -2147483648 */
\`\`\`

Unsigned overflow *is* defined and wraps. That is why \`size_t\` underflowing past zero produces an enormous number rather than a negative one, and why this loop never terminates:

\`\`\`c
for (size_t i = n - 1; i >= 0; i--) { }   /* i >= 0 is always true */
\`\`\`

## Precedence you should look up rather than memorise

Two worth knowing by heart because they are wrong so often:

- \`*\` binds tighter than \`+\`
- \`==\` binds tighter than \`&&\`, but **\`&\` binds looser than \`==\`**, so \`x & 1 == 0\` parses as \`x & (1 == 0)\`

Parenthesise. Nobody has ever complained about too many brackets in a bitwise expression.`,
          },
          {
            itemType: 'file',
            title: 'Week 1 starter files',
            description: 'Skeletons and a Makefile for the exercises.',
            libraryKey: 'lib-c-starter-pack',
          },
          {
            itemType: 'assessment',
            title: 'Quiz 1 — C fundamentals',
            description: 'Twenty minutes, one attempt. Covers everything up to the end of this lesson.',
            assessmentKey: 'as-c-basics',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 20,
              requiredToAttempt: true,
              allowLate: false,
              shuffleQuestions: false,
            },
          },
        ],
      },
      {
        name: 'Functions, Scope and Debugging',
        items: [
          {
            itemType: 'text',
            title: 'Everything is pass-by-value',
            textBody: `# Pass-by-value, always

C has exactly one argument-passing rule: the value is copied. There is no pass-by-reference.

\`\`\`c
void broken(int x) { x = 42; }

int main(void) {
    int a = 1;
    broken(a);
    /* a is still 1 */
}
\`\`\`

To change the caller's variable, pass its *address* and copy that instead:

\`\`\`c
void works(int *x) { *x = 42; }

int main(void) {
    int a = 1;
    works(&a);
    /* a is 42 */
}
\`\`\`

The pointer is still copied. What has changed is that the copy names the same object.

## The array exception that is not one

\`\`\`c
void f(int arr[10]);   /* means: void f(int *arr); */
\`\`\`

An array argument decays to a pointer to its first element. This is why \`sizeof(arr)\` inside \`f\` gives you the size of a pointer, not of ten ints — a bug so common it has its own compiler warning.

## Scope and lifetime are different questions

*Scope* is where a name is visible. *Lifetime* is how long the object exists. A \`static\` local has the scope of a local and the lifetime of a global, which is occasionally exactly what you want and usually a smell.`,
          },
          {
            itemType: 'file',
            title: 'Debugging with gdb',
            description: 'The eight commands that cover ninety percent of debugging.',
            libraryKey: 'lib-c-gdb-guide',
          },
        ],
      },
      {
        name: 'Pointers and Memory',
        items: [
          {
            itemType: 'text',
            title: 'Addresses, and what owning one means',
            textBody: `# Pointers

A pointer is a variable whose value is an address. That is the entire idea; everything else is consequence.

\`\`\`c
int x = 10;
int *p = &x;     /* p holds the address of x */
printf("%d\\n", *p);   /* 10 — read through the address */
*p = 20;              /* x is now 20 */
\`\`\`

## Arithmetic is in units of the type

\`p + 1\` moves forward by \`sizeof(*p)\` bytes, not by one byte. That is what makes \`arr[i]\` and \`*(arr + i)\` the same expression — because they literally are, which is also why \`3[arr]\` compiles.

## The heap

\`malloc\` gives you memory that outlives the function that asked for it:

\`\`\`c
int *buf = malloc(n * sizeof *buf);
if (!buf) { /* allocation failed — handle it */ }
/* ... */
free(buf);
buf = NULL;
\`\`\`

Three habits worth adopting now:

- \`sizeof *buf\` rather than \`sizeof(int)\` — it stays correct when the type changes.
- **Always** check \`malloc\` for NULL. It fails rarely, and rarely is not never.
- Set the pointer to NULL after freeing. It converts a use-after-free from silent corruption into an immediate, obvious crash.

## Ownership is a convention, not a type

Nothing in C records who is responsible for freeing a buffer. When a function returns allocated memory, it is transferring an obligation, and the only place that can be written down is a comment. Say it every time.

> Rust and C++ exist largely because this paragraph is true.`,
          },
          {
            itemType: 'file',
            title: 'Pointers and arrays — lecture slides',
            libraryKey: 'lib-c-pointer-slides',
          },
          {
            itemType: 'file',
            title: 'Reference — the C memory model',
            libraryKey: 'lib-c-memory-model',
          },
          {
            itemType: 'assessment',
            title: 'Quiz 2 — pointers and memory',
            description: 'Twenty-five minutes. This is the material the rest of the course rests on.',
            assessmentKey: 'as-c-pointers',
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
        name: 'Putting It Together',
        items: [
          {
            itemType: 'text',
            title: 'Structs, strings and a small program',
            textBody: `# Structs and strings

A struct groups related values under one name:

\`\`\`c
typedef struct {
    char name[64];
    int  score;
} Student;
\`\`\`

Strings in C are arrays of \`char\` terminated by \`'\\0'\`. That terminator is not decoration — every standard string function depends on it, and forgetting it is how a \`printf\` ends up printing your stack.

\`\`\`c
char buf[8];
strncpy(buf, "abcdefghij", sizeof buf);   /* NOT null-terminated! */
buf[sizeof buf - 1] = '\\0';               /* fix it yourself */
\`\`\`

## The exercise

Write a program that reads lines of \`name score\` from standard input into a dynamically grown array of \`Student\`, sorts them by score descending, and prints the top three. It must:

- grow the array by doubling, not by one element at a time;
- free everything it allocated;
- run clean under \`valgrind ./a.out < input.txt\`.

That last requirement is the point of the exercise. A program that produces the right answer and leaks is not finished.`,
          },
          {
            itemType: 'file',
            title: 'Big-O cheat sheet',
            description: 'You will want this from here on.',
            libraryKey: 'lib-complexity-cheatsheet',
          },
        ],
      },
    ],
  },

  {
    key: 'python-for-programmers',
    type: 'course',
    name: 'Python for Programmers',
    slug: 'python-for-programmers',
    description: `Python, taught properly, for people who intend to write real programs in it.

This is not a tour of syntax. It is a course about Python's actual semantics — what a name is, when an object is copied and when it is shared, what makes a comprehension fast and a loop slow, and why the standard library is usually a better answer than the code you were about to write.

We cover the language itself, the data structures that come with it, and enough of the tooling — virtual environments, testing, profiling — that you can hand your code to somebody else without apologising.

Suitable both as a first language and as a second one. If you have written C, the sections on mutability and naming will be the ones that pay for the course.`,
    subject: ['Programming Fundamentals', 'Python'],
    level: 'Beginner',
    topics: [
      'Names, objects and mutability',
      'Sequences, sets and dictionaries',
      'Comprehensions and generators',
      'Functions, defaults and closures',
      'Modules, packages and virtual environments',
      'Errors and exceptions',
      'Testing with pytest',
      'Measuring before optimising',
    ],
    learningOutcomes: [
      'Predict when two Python names refer to the same object, and when they do not',
      'Pick the right built-in container for a task on complexity grounds rather than habit',
      'Write comprehensions and generators, and know when a plain loop is clearer',
      'Structure a project with modules, a virtual environment and tests',
      'Profile a slow script and act on what the profile actually says',
    ],
    prerequisites: [
      'Comfort using a terminal',
      'No prior Python experience required',
    ],
    maximumStudents: 55,
    startsInDays: -90,
    endsInDays: 45,
    enrollmentOpensInDays: -120,
    enrollmentClosesInDays: 30,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.44,
    staff: [
      { email: 'teacher_2@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
    ],
    lessons: [
      {
        name: 'The Language Itself',
        items: [
          {
            itemType: 'text',
            title: 'Names are not boxes',
            freePreview: true,
            textBody: `# Names are not boxes

The single most useful thing to understand about Python: a name does not contain a value, it *refers* to an object.

\`\`\`python
a = [1, 2, 3]
b = a
b.append(4)
print(a)      # [1, 2, 3, 4]
\`\`\`

\`b = a\` did not copy the list. It bound a second name to the same object. If that surprises you, it is because most introductions describe variables as boxes, and Python's are not.

## Mutable and immutable

- **Immutable**: \`int\`, \`float\`, \`str\`, \`tuple\`, \`frozenset\`, \`bytes\`
- **Mutable**: \`list\`, \`dict\`, \`set\`, and most objects you define

Rebinding is not mutation:

\`\`\`python
a = [1, 2, 3]
b = a
b = b + [4]    # new list; a is untouched
b += [5]       # in-place for lists; a WOULD be affected here
\`\`\`

\`+=\` on a list calls \`__iadd__\` and mutates. On a tuple it cannot, so it rebinds. Same operator, different meaning, decided by the type.

## The default-argument trap

\`\`\`python
def add(item, items=[]):     # evaluated ONCE, at definition
    items.append(item)
    return items
\`\`\`

Every call without a second argument shares one list. Write it this way instead:

\`\`\`python
def add(item, items=None):
    if items is None:
        items = []
    items.append(item)
    return items
\`\`\``,
          },
          {
            itemType: 'file',
            title: 'Course recording — full walkthrough',
            libraryKey: 'lib-python-full-course',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'The official Python tutorial',
            libraryKey: 'lib-python-docs-tutorial',
          },
        ],
      },
      {
        name: 'Containers and Comprehensions',
        items: [
          {
            itemType: 'text',
            title: 'Picking a container on complexity, not on habit',
            textBody: `# Picking a container

Four built-ins cover almost everything. What separates them is cost.

- \`list\` — ordered, indexable. \`append\` O(1) amortised, \`x in lst\` **O(n)**, \`insert(0, x)\` O(n).
- \`dict\` — key to value. Insert, lookup, delete all O(1) average. Insertion-ordered since 3.7.
- \`set\` — membership. \`x in s\` O(1) average. Union, intersection and difference as operators.
- \`tuple\` — immutable, hashable, so it can be a dict key or a set element.

## The accidental quadratic

\`\`\`python
seen = []
for x in items:
    if x not in seen:       # O(n) every iteration -> O(n^2) overall
        seen.append(x)
\`\`\`

Change one line:

\`\`\`python
seen = set()
for x in items:
    if x not in seen:       # O(1)
        seen.add(x)
\`\`\`

On a hundred thousand items that is the difference between a moment and a minute. It is by some distance the most common performance bug in Python written by people who know C.

## Comprehensions

\`\`\`python
squares  = [x * x for x in nums if x % 2 == 0]
lookup   = {word: len(word) for word in words}
uniques  = {word.lower() for word in words}
lazy     = (x * x for x in nums)     # a generator: nothing computed yet
\`\`\`

Use one when it reads as a single sentence. When you find yourself adding a second \`for\` and a conditional expression, write the loop — clever is not the goal.`,
          },
          {
            itemType: 'file',
            title: 'Practice set 1 — lists, dicts, comprehensions',
            libraryKey: 'lib-python-exercises',
          },
          {
            itemType: 'assessment',
            title: 'Quiz — Python foundations',
            assessmentKey: 'as-python-basics',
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
        name: 'Structure, Style and Errors',
        items: [
          {
            itemType: 'text',
            title: 'Exceptions are control flow',
            textBody: `# Exceptions

Python's convention is to try the thing and handle the failure, rather than to check first:

\`\`\`python
try:
    value = config["timeout"]
except KeyError:
    value = DEFAULT_TIMEOUT
\`\`\`

## Catch narrowly

\`\`\`python
except Exception:      # too broad; hides bugs
except KeyError:       # says what you expected to go wrong
\`\`\`

A bare \`except:\` also catches \`KeyboardInterrupt\` and \`SystemExit\`, which means your program can no longer be stopped. Never write one.

## Raise with context

\`\`\`python
raise ValueError(f"expected a positive count, got {count!r}")
\`\`\`

The \`!r\` matters: it shows you the difference between \`0\` and \`"0"\`, which is very often the entire bug.

## finally, and the with statement

\`with\` is how a resource is released whichever way the block exits:

\`\`\`python
with open(path) as f:
    data = f.read()
# closed, even if read() raised
\`\`\``,
          },
          {
            itemType: 'file',
            title: 'PEP 8 — the style guide',
            libraryKey: 'lib-python-pep8',
          },
        ],
      },
      {
        name: 'Making It Fast Enough',
        items: [
          {
            itemType: 'text',
            title: 'Measure, then change one thing',
            textBody: `# Measure first

The rule is not "avoid slow code". It is "find out which code is slow".

\`\`\`python
python -m cProfile -s cumtime script.py | head -30
\`\`\`

Read the \`cumtime\` column. The function at the top is where your program spends its life; anything else you optimise is a hobby.

For a single expression:

\`\`\`python
import timeit
timeit.timeit("'-'.join(str(n) for n in range(100))", number=10000)
\`\`\`

## What usually turns out to be true

1. The slow part is not where you thought.
2. It is a container with the wrong complexity, not a language-level inefficiency.
3. Doing less work beats doing the same work faster.

> Optimising a function that accounts for two percent of the runtime cannot make the program more than two percent faster. That is Amdahl's law, and it is the reason to profile before you start.`,
          },
          {
            itemType: 'file',
            title: 'Measuring Python — timeit and cProfile',
            libraryKey: 'lib-python-timeit',
          },
        ],
      },
    ],
  },

  {
    key: 'dsa',
    type: 'course',
    name: 'Data Structures & Algorithms',
    slug: 'data-structures-and-algorithms',
    label: 'Core Track',
    description: `The course everything else on this platform assumes.

Data structures and algorithms are not interview trivia. They are the vocabulary in which every non-trivial programming decision is expressed: whether a problem is tractable at all, what a system will do when the input gets ten times bigger, and why the obvious solution is sometimes the wrong one.

We build up from arrays and complexity analysis through the standard structures — lists, stacks, queues, heaps, hash tables, trees — and then through the algorithms that use them: sorting, searching, traversal, and a first look at dynamic programming and graphs.

Every topic is taught twice: once as an idea you could explain at a whiteboard, and once as code you have written and tested. Both matter, and neither on its own is understanding.

Language is your choice — examples are given in C++ and Python.`,
    subject: ['Algorithms', 'Data Structures'],
    level: 'Intermediate',
    topics: [
      'Asymptotic analysis',
      'Arrays, linked lists and amortised cost',
      'Stacks, queues and deques',
      'Heaps and priority queues',
      'Hash tables and collision handling',
      'Binary search trees and balance',
      'Sorting algorithms and their trade-offs',
      'Recursion and divide-and-conquer',
      'Introduction to graphs',
    ],
    learningOutcomes: [
      'Derive the time and space complexity of an algorithm you have just read',
      'Choose a data structure from the operations a problem needs, not from familiarity',
      'Implement heaps, hash tables and balanced search trees from scratch',
      'Recognise when a problem is really a graph problem in disguise',
      'Reason about amortised cost and explain why a doubling array is O(1) per push',
      'Argue for a solution under a stated constraint rather than in the abstract',
    ],
    prerequisites: [
      'One programming language at a working level — C, C++ or Python',
      'Comfort with functions, arrays and recursion',
    ],
    maximumStudents: 48,
    startsInDays: -150,
    endsInDays: 60,
    enrollmentOpensInDays: -180,
    enrollmentClosesInDays: 45,
    accessAfterEnd: true,
    progressStyle: 'flexible',
    privacy: 'public',
    reviewsEnabled: true,
    fillRatio: 0.85,
    staff: [
      { email: 'teacher_1@gmail.com', permissions: ['curriculum.manage', 'grading.manage', 'communication.manage'] },
      { email: 'teacher_2@gmail.com', permissions: ['grading.manage'] },
    ],
    lessons: [
      {
        name: 'How to Think About Cost',
        items: [
          {
            itemType: 'text',
            title: 'Asymptotic analysis, and the constraint that tells you the answer',
            freePreview: true,
            textBody: `# How to think about cost

Big-O describes how the work grows as the input grows. It deliberately throws away constants and lower-order terms, because those are properties of your machine and the growth rate is a property of your algorithm.

\`\`\`
O(1) < O(log n) < O(n) < O(n log n) < O(n^2) < O(2^n) < O(n!)
\`\`\`

## The trick nobody teaches you first

In a contest — and in production — you are usually told the input size. That number *selects the algorithm* before you have thought about the problem at all. Rough guide, assuming about 10⁸ simple operations per second:

- n ≤ 10 → O(n!) is fine
- n ≤ 20 → O(2ⁿ) is fine
- n ≤ 500 → O(n³)
- n ≤ 5 000 → O(n²)
- n ≤ 10⁶ → O(n log n)
- n ≤ 10⁸ → O(n), and be careful about I/O

Read the constraints first. Every time. It converts "how do I solve this" into "which of the three algorithms that fit do I need", which is a very much easier question.

## Space counts too

An O(n) algorithm that allocates an O(n²) table has not solved your problem. Memory limits are real and are usually the constraint people forget.

> Worst case is the default because it is the only bound you can promise. Average case needs a distribution, and the input is rarely drawn from the one you assumed.`,
          },
          {
            itemType: 'file',
            title: 'MIT 6.006 — algorithmic thinking and peak finding',
            libraryKey: 'lib-mit-6006-lecture1',
            freePreview: true,
          },
          {
            itemType: 'file',
            title: 'Big-O cheat sheet',
            libraryKey: 'lib-complexity-cheatsheet',
          },
          {
            itemType: 'assessment',
            title: 'Quiz — complexity analysis',
            description: 'Thirty minutes. Bring paper; two of these want a recurrence solved.',
            assessmentKey: 'as-complexity',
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
        name: 'Linear Structures',
        items: [
          {
            itemType: 'text',
            title: 'Arrays, linked lists and amortised cost',
            textBody: `# Linear structures

## Arrays

Contiguous memory, so \`a[i]\` is one multiplication and one load — O(1), and cache-friendly in a way nothing else on this page is. Insertion in the middle is O(n) because everything after it has to move.

## Dynamic arrays

A \`vector\` or a Python \`list\` is an array plus a capacity. When it fills, it allocates a larger block — typically double — and copies.

A single \`push_back\` can therefore be O(n). But over m pushes the copying totals at most 2m element moves, so the *amortised* cost is O(1). This is the standard example of amortised analysis, and it is worth being able to reproduce the argument rather than remembering the conclusion.

> Growing by a fixed amount instead of doubling makes it O(n) amortised. The multiplication is the whole trick.

## Linked lists

O(1) insert and delete **given a pointer to the node**, and O(n) to find that node. In practice arrays win far more often than the textbook comparison suggests, because pointer chasing defeats the cache.

Reach for a linked list when you already hold the node — an LRU cache, an intrusive list inside an allocator — and not otherwise.

## Stacks and queues

Both are disciplines, not structures: last-in-first-out and first-in-first-out. A dynamic array gives you a stack. A queue wants a deque or a ring buffer, because popping the front of an array is O(n).`,
          },
          {
            itemType: 'file',
            title: 'Full course recording',
            libraryKey: 'lib-dsa-full-course',
          },
          {
            itemType: 'file',
            title: 'Sorting algorithms, visualised',
            libraryKey: 'lib-sorting-visualiser',
          },
        ],
      },
      {
        name: 'Heaps, Hashes and Trees',
        items: [
          {
            itemType: 'text',
            title: 'The three structures worth implementing yourself',
            textBody: `# Heaps, hash tables and search trees

## Binary heaps

A complete binary tree stored in an array: children of \`i\` are \`2i+1\` and \`2i+2\`. The invariant is only that a parent beats its children — the array is **not** sorted, which is exactly why building one is O(n) rather than O(n log n).

- \`top()\` — O(1)
- \`push\`, \`pop\` — O(log n)

Use it whenever the question is "what is the smallest thing still outstanding": Dijkstra, scheduling, k-largest.

## Hash tables

A hash function maps a key to a bucket. Collisions are handled by chaining or open addressing. Average O(1); worst case O(n) when every key lands in one bucket.

That worst case is not hypothetical. Feeding adversarial keys to a predictable hash function was a real denial-of-service class against web frameworks, which is why modern languages randomise the seed per process.

## Balanced search trees

A BST keeps keys ordered, so it supports predecessor, successor and range queries that a hash table cannot. Unbalanced, it degenerates to a linked list on sorted input — which is the common case, not a corner case.

AVL and red-black trees restore balance with rotations after each write. You will rarely implement one in anger; you should implement one once so that \`std::map\`'s cost model stops being a mystery.`,
          },
          {
            itemType: 'file',
            title: 'Binary heaps and priority queues — slides',
            libraryKey: 'lib-heap-slides',
          },
          {
            itemType: 'file',
            title: 'Hash tables and collision resolution — slides',
            libraryKey: 'lib-hashing-slides',
          },
          {
            itemType: 'file',
            title: 'Balanced search trees — working notes',
            libraryKey: 'lib-bst-notes',
          },
          {
            itemType: 'assessment',
            title: 'Quiz — core data structures',
            assessmentKey: 'as-data-structures',
            assessmentMode: 'exam',
            placementConfig: {
              timeLimitMinutes: 20,
              requiredToAttempt: false,
              allowLate: true,
              shuffleQuestions: true,
            },
          },
        ],
      },
      {
        name: 'Sorting and Searching',
        items: [
          {
            itemType: 'text',
            title: 'Why there are so many sorting algorithms',
            textBody: `# Sorting

Because they are not interchangeable.

- **Mergesort** — O(n log n) always, stable, needs O(n) extra space. The safe default when worst case matters.
- **Quicksort** — O(n log n) average, O(n²) worst, in-place, excellent constants. What library sorts actually use, with a fallback.
- **Heapsort** — O(n log n) always, in-place, not stable, poor cache behaviour.
- **Counting / radix** — O(n + k) when keys are small integers. Not comparison-based, so the Ω(n log n) bound does not apply.
- **Insertion sort** — O(n²), but the fastest thing there is for n below about twenty, which is why real implementations switch to it at the bottom of the recursion.

## Stability

A stable sort preserves the relative order of equal keys. It is what lets you sort by one field and then another and get a meaningful compound ordering. Ignore it until it silently ruins a report, once.

## Binary search, and the invariant

\`\`\`python
lo, hi = 0, len(a)          # half-open: answer is in [lo, hi)
while lo < hi:
    mid = (lo + hi) // 2
    if a[mid] < target:
        lo = mid + 1
    else:
        hi = mid
return lo                   # first index with a[i] >= target
\`\`\`

Half-open intervals and \`lo < hi\` remove almost every off-by-one this algorithm is famous for. Write it this way once and stop rewriting it.

> Binary search applies to any monotone predicate, not only to sorted arrays. "What is the smallest capacity that works?" is a binary search over the answer.`,
          },
          {
            itemType: 'assessment',
            title: 'Assignment — sorting and searching',
            description: 'Submit code and a short write-up. Late submissions accepted with a note.',
            assessmentKey: 'as-sorting-searching',
            assessmentMode: 'assignment',
            submissionEndsInDays: 12,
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
        name: 'A First Look at Graphs',
        items: [
          {
            itemType: 'text',
            title: 'Everything is a graph if you look at it long enough',
            textBody: `# Graphs

A graph is a set of vertices and a set of edges. That definition is so general that the skill is not learning the algorithms — it is *noticing* that a problem is a graph problem.

Some things that are graphs and do not look like it:

- States of a puzzle, with moves as edges — shortest solution is a BFS.
- Tasks with dependencies — a valid order is a topological sort.
- Currency exchange rates — an arbitrage opportunity is a negative cycle.
- Words differing by one letter — a word ladder is again a BFS.

## Representation

- **Adjacency list** — a list of neighbours per vertex. O(V + E) space. Almost always what you want.
- **Adjacency matrix** — a V × V table. O(V²) space, O(1) edge lookup. Only for dense graphs or small V.

## The two traversals

\`\`\`
BFS  — queue  — visits by distance    — shortest path in edges
DFS  — stack  — goes deep first       — cycles, components, topological order
\`\`\`

Both are O(V + E), and both are ten lines. The next course in this track builds everything else on top of them.`,
          },
          {
            itemType: 'file',
            title: 'Graph traversal, visualised',
            libraryKey: 'lib-graph-visualiser',
          },
          {
            itemType: 'file',
            title: 'MIT 6.006 — lecture notes',
            libraryKey: 'lib-mit-6006-notes',
          },
        ],
      },
    ],
  },
];
