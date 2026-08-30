/**
 * The whole catalogue, in one list.
 *
 * Split across three files by track rather than kept in one because each course
 * carries its full curriculum — readings included — and a single module would
 * be several thousand lines nobody would ever scroll through.
 *
 * Order matters only for the console summary the seed prints; the writer
 * resolves every cross-reference by key.
 */
import { CONTEST_COURSES } from './courses-contest';
import { FOUNDATION_COURSES } from './courses-foundations';
import { SYSTEMS_COURSES } from './courses-systems';
import type { SeedCourse } from './types';

export const COURSES: SeedCourse[] = [
  ...FOUNDATION_COURSES,
  ...CONTEST_COURSES,
  ...SYSTEMS_COURSES,
];
