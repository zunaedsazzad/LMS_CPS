/**
 * Responses have no public routes at all.
 *
 * A response is reachable only through its attempt (the taker's own view) or
 * through the grading endpoints (the grader's view). Exposing the collection
 * would let anyone holding a response id read someone else's answer, and no
 * filter on a generic route can express "only if you wrote it, or you grade it".
 */
export default { routes: [] };
