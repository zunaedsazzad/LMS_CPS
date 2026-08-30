/**
 * The demo roster: who exists on a seeded platform, and what their profile says.
 *
 * Data only — `scripts/seed-users.ts` decides how it reaches the database. Kept
 * apart from the writer so the cast can be edited without reading a line of
 * Postgres, and so `apps/cms/scripts/seed-content.ts` can import the same email
 * constants rather than re-typing them and drifting.
 *
 * ⚠️ `qualifications`, `skills` and `socialLinks` are written through
 * `serializeInstructorProfile()`, which sanitises and caps everything here — a
 * social URL that is not http(s) is silently dropped rather than stored, so
 * every link below is https on purpose.
 */
import type { Skill, SocialLink } from "../../src/lib/instructor-profile";
import type { UserRole } from "../../src/lib/permissions";

/** One password for the whole demo cast. Better Auth requires eight characters. */
export const SEED_PASSWORD = "11221122";

/**
 * The domain filler learners live on.
 *
 * `.example` is reserved by RFC 2606 and can never be a real inbox, so a seeded
 * platform cannot accidentally mail forty strangers — and the content seed uses
 * this suffix to find them without needing a list.
 */
export const FILLER_DOMAIN = "cps.example";

export interface SeedPerson {
  email: string;
  name: string;
  role: UserRole;
  bio?: string;
  qualifications?: string[];
  skills?: Skill[];
  socialLinks?: SocialLink[];
}

/** The accounts the platform owner signs in as. Emails are fixed by the brief. */
export const NAMED_PEOPLE: SeedPerson[] = [
  {
    email: "admin@cps.com",
    name: "Nazmul Hasan Chowdhury",
    role: "admin",
    bio: "Runs the platform: accounts, roles, course staffing and everything that keeps the academy's day working.",
  },

  // ---------------------------------------------------------------- instructors
  {
    email: "teacher_1@gmail.com",
    name: "Tanvir Ahmed Khan",
    role: "instructor",
    bio: "Competitive programming coach and algorithms instructor. Took a university team to the ICPC World Finals in 2016 and has been training contest squads ever since. Believes most people are not bad at algorithms — they are bad at reading the constraints.",
    qualifications: [
      "BSc in Computer Science & Engineering, BUET",
      "ACM ICPC World Finalist, Phuket 2016",
      "ICPC Asia Dhaka Regional Champion, 2015",
      "Codeforces International Master",
      "Problem setter, National Collegiate Programming Contest",
      "Six years coaching university ICPC teams",
    ],
    skills: [
      { name: "C++", proficiency: "expert" },
      { name: "Algorithm Design", proficiency: "expert" },
      { name: "Graph Theory", proficiency: "expert" },
      { name: "Competitive Programming", proficiency: "expert" },
      { name: "Data Structures", proficiency: "strong" },
      { name: "Problem Setting", proficiency: "strong" },
      { name: "Python", proficiency: "moderate" },
    ],
    socialLinks: [
      { platform: "GitHub", url: "https://github.com/" },
      { platform: "LinkedIn", url: "https://www.linkedin.com/" },
      { platform: "Codeforces", url: "https://codeforces.com/" },
      { platform: "YouTube", url: "https://www.youtube.com/" },
    ],
  },
  {
    email: "teacher_2@gmail.com",
    name: "Sadia Rahman",
    role: "instructor",
    bio: "Teaches Python and data structures to people who have never written a line of code, and applied machine learning to people who have written far too many. Spent four years as a data engineer before moving into teaching full time.",
    qualifications: [
      "MSc in Computer Science, University of Dhaka",
      "BSc in Computer Science & Engineering, University of Dhaka",
      "Former Senior Data Engineer, Pathao",
      "Google Cloud Professional Data Engineer",
      "Author of an introductory Python curriculum used by three universities",
    ],
    skills: [
      { name: "Python", proficiency: "expert" },
      { name: "Data Structures", proficiency: "strong" },
      { name: "Machine Learning", proficiency: "strong" },
      { name: "NumPy & pandas", proficiency: "expert" },
      { name: "SQL", proficiency: "strong" },
      { name: "Teaching Beginners", proficiency: "expert" },
      { name: "C++", proficiency: "moderate" },
    ],
    socialLinks: [
      { platform: "GitHub", url: "https://github.com/" },
      { platform: "LinkedIn", url: "https://www.linkedin.com/" },
      { platform: "X", url: "https://x.com/" },
    ],
  },
  {
    email: "teacher_3@gmail.com",
    name: "Arif Hossain",
    role: "instructor",
    bio: "Backend engineer turned instructor. Teaches databases, operating systems and the full-stack track, and insists that every student can explain what their query planner is actually doing before they are allowed to add an index.",
    qualifications: [
      "MSc in Software Engineering, Jahangirnagar University",
      "Ten years building payment and logistics backends",
      "Former Principal Engineer, ShopUp",
      "PostgreSQL certified professional",
      "Speaker, Bangladesh Developer Conference 2023 & 2024",
    ],
    skills: [
      { name: "PostgreSQL", proficiency: "expert" },
      { name: "System Design", proficiency: "expert" },
      { name: "Operating Systems", proficiency: "strong" },
      { name: "TypeScript", proficiency: "strong" },
      { name: "Node.js", proficiency: "strong" },
      { name: "Docker & Linux", proficiency: "strong" },
      { name: "React", proficiency: "moderate" },
    ],
    socialLinks: [
      { platform: "GitHub", url: "https://github.com/" },
      { platform: "LinkedIn", url: "https://www.linkedin.com/" },
    ],
  },
  {
    email: "teacher_4@gmail.com",
    name: "Mahdi Islam",
    role: "instructor",
    bio: "Problem setter and dynamic-programming specialist. Writes contest problems for national olympiads and teaches the parts of number theory that actually turn up in a five-hour contest.",
    qualifications: [
      "BSc in Mathematics, University of Dhaka",
      "Judge, Bangladesh Olympiad in Informatics",
      "Codeforces Candidate Master",
      "Setter of 60+ published contest problems",
      "Coach, national IOI training camp",
    ],
    skills: [
      { name: "Dynamic Programming", proficiency: "expert" },
      { name: "Number Theory", proficiency: "expert" },
      { name: "Combinatorics", proficiency: "strong" },
      { name: "C++", proficiency: "strong" },
      { name: "Problem Setting", proficiency: "expert" },
      { name: "Algorithm Analysis", proficiency: "strong" },
    ],
    socialLinks: [
      { platform: "Codeforces", url: "https://codeforces.com/" },
      { platform: "GitHub", url: "https://github.com/" },
      { platform: "LinkedIn", url: "https://www.linkedin.com/" },
    ],
  },

  // ----------------------------------------------------------- content managers
  {
    email: "content_manager_1@gmail.com",
    name: "Nusrat Jahan",
    role: "content_manager",
    bio: "Curriculum lead. Owns the shape of every track on the platform and the content library behind it.",
  },
  {
    email: "content_manager_2@gmail.com",
    name: "Rakibul Hasan",
    role: "content_manager",
    bio: "Content operations — lesson production, the blog, and keeping the assessment library honest.",
  },

  // ------------------------------------------------------------------- students
  { email: "student_1@gmail.com", name: "Ayesha Siddiqua", role: "student" },
  { email: "student_2@gmail.com", name: "Farhan Kabir", role: "student" },
  { email: "student_3@gmail.com", name: "Mehedi Hasan", role: "student" },
];

/**
 * Forty learners so the numbers on a card mean something.
 *
 * The landing page's "active students" figure, every roster, the students panel
 * and the instructor directory's per-person count all read from real enrolment
 * rows — with three learners the whole site reads as a fixture. These are the
 * volume; the three named students above stay the demo logins.
 */
const FILLER_NAMES = [
  "Rifat Chowdhury",
  "Tasnim Akter",
  "Sabbir Ahmed",
  "Nafisa Tabassum",
  "Imran Kabir",
  "Sumaiya Islam",
  "Shakib Al Hasan",
  "Priya Das",
  "Rohan Mehta",
  "Anika Rahman",
  "Zubair Alam",
  "Maria Gomes",
  "Tanjim Hossain",
  "Ishrat Jahan",
  "Naimul Karim",
  "Fatima Noor",
  "Adnan Sarker",
  "Lamia Haque",
  "Shreya Roy",
  "Mizanur Rahman",
  "Karim Abdullah",
  "Tanisha Barua",
  "Fahim Shahriar",
  "Rumana Parvin",
  "Sadman Sakib",
  "Jarin Tasnim",
  "Omar Faruk",
  "Nabila Anjum",
  "Raihan Uddin",
  "Sanjida Khatun",
  "Aritra Sen",
  "Mubashshira Kabir",
  "Tahmid Rahman",
  "Elina Costa",
  "Shafiul Bashar",
  "Meherun Nesa",
  "Asif Iqbal",
  "Trisha Saha",
  "Wasif Ahmed",
  "Nusaiba Karim",
];

export const FILLER_PEOPLE: SeedPerson[] = FILLER_NAMES.map((name, index) => ({
  // Zero-padded so `learner02` sorts before `learner10` everywhere it is listed.
  email: `learner${String(index + 1).padStart(2, "0")}@${FILLER_DOMAIN}`,
  name,
  role: "student" as const,
}));

export const ALL_PEOPLE: SeedPerson[] = [...NAMED_PEOPLE, ...FILLER_PEOPLE];
