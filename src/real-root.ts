/** A real point where the equation has a finite residual. */
type Sample = { x: number; value: number };

/** Evaluate the difference between both sides at a real argument. */
type Residual = (x: number) => number | undefined;

const derivativeStep = Math.cbrt(Number.EPSILON);
const positionTolerance = 8 * Number.EPSILON;
const iterationLimit = 96;
const bracketLimit = 48;
const bisectionLimit = 80;

/**
 * Find one real root starting near the supplied guess.
 * @param residual Finite signed difference, or undefined outside the real domain.
 * @param guess Starting point of the search.
 * @return A checked root, or undefined when the search cannot establish one.
 */
export function findRealRoot(residual: Residual, guess: number): number | undefined {
  const initial = sample(guess);
  const nearby = initial && refine(initial);
  if (nearby !== undefined) return nearby;

  let left = initial;
  let right = initial;
  let triedRefining = initial !== undefined;
  let radius = Math.max(1, Math.abs(guess)) * Math.sqrt(Number.EPSILON);
  for (let attempt = 0; attempt < bracketLimit; attempt++, radius *= 2) {
    const outerLeft = sample(guess - radius);
    const outerRight = sample(guess + radius);
    const bracketed = between(outerLeft, left) ?? between(right, outerRight);
    if (bracketed !== undefined) return bracketed;

    const firstInDomain = outerLeft ?? outerRight;
    if (!triedRefining && firstInDomain) {
      triedRefining = true;
      const candidate = refine(firstInDomain);
      if (candidate !== undefined) return candidate;
    }
    left = outerLeft;
    right = outerRight;
  }
  return undefined;

  /**
   * Evaluate a trial point while excluding nonfinite inputs and residuals.
   * @param x Position to evaluate.
   * @return Finite sample if available.
   */
  function sample(x: number): Sample | undefined {
    if (!Number.isFinite(x)) return undefined;
    const value = residual(x);
    return value !== undefined && Number.isFinite(value) ? { x, value } : undefined;
  }

  /**
   * Estimate the Newton correction, using one-sided differences at domain boundaries.
   * @param point Current finite sample.
   * @param recentStep Last successful change in position, when refining.
   * @return Local correction to subtract, if the slope is usable.
   */
  function correction(point: Sample, recentStep = Infinity): number | undefined {
    const scale = Math.max(1, Math.abs(point.x));
    const step = Math.max(positionTolerance * scale, Math.min(derivativeStep * scale, recentStep / 4));
    const lower = sample(point.x - step) ?? point;
    const upper = sample(point.x + step) ?? point;
    const slope = (upper.value - lower.value) / (upper.x - lower.x);
    if (!Number.isFinite(slope) || slope === 0) return undefined;
    const move = point.value / slope;
    return Number.isFinite(move) ? move : undefined;
  }

  /**
   * Improve the guess with bounded Newton steps that reduce the residual.
   * @param start Starting sample in the real domain.
   * @return A root if refinement converges.
   */
  function refine(start: Sample): number | undefined {
    let point = start;
    let recentStep = Infinity;
    for (let iteration = 0; iteration < iterationLimit; iteration++) {
      if (point.value === 0) return point.x;
      const move = correction(point, recentStep);
      if (move === undefined) return undefined;
      if (Math.abs(move) <= toleranceAt(point.x) && hasSmallResidual(point)) return point.x;

      const limit = 2 * Math.max(1, Math.abs(point.x));
      let step = Math.sign(move) * Math.min(Math.abs(move), limit);
      let improved = false;
      for (let attempt = 0; attempt < 8; attempt++, step /= 2) {
        const next = sample(point.x - step);
        if (!next) continue;
        const bracketed = next.x < point.x ? between(next, point) : between(point, next);
        if (bracketed !== undefined) return bracketed;
        if (Math.abs(next.value) < Math.abs(point.value)) {
          recentStep = Math.abs(next.x - point.x);
          point = next;
          improved = true;
          break;
        }
      }
      if (!improved) return undefined;
    }
    return undefined;
  }

  /**
   * Bisect a sign change and check that it converges to a root at finite residual.
   * @param lower Sample at the lower end of the interval, if defined.
   * @param upper Sample at the upper end of the interval, if defined.
   * @return A root when the bracket converges and passes the local check.
   */
  function between(lower: Sample | undefined, upper: Sample | undefined): number | undefined {
    if (lower?.value === 0) return lower.x;
    if (upper?.value === 0) return upper.x;
    if (!lower || !upper || Math.sign(lower.value) === Math.sign(upper.value)) return undefined;

    for (let iteration = 0; iteration < bisectionLimit; iteration++) {
      const mid = sample(lower.x / 2 + upper.x / 2);
      if (!mid) return undefined;
      if (mid.value === 0) return mid.x;
      if (upper.x - lower.x <= 2 * toleranceAt(mid.x) || mid.x === lower.x || mid.x === upper.x) {
        const best = Math.abs(lower.value) < Math.abs(upper.value) ? lower : upper;
        const move = correction(best);
        return move !== undefined && Math.abs(move) <= 4 * toleranceAt(best.x) && hasSmallResidual(best)
          ? best.x : undefined;
      }
      if (Math.sign(mid.value) === Math.sign(lower.value)) lower = mid;
      else upper = mid;
    }
    return undefined;
  }

  /**
   * Check that the residual has dropped well below its nearby values on both sides.
   * @param point Candidate from the refinement or a narrow bracket.
   * @return Whether the candidate looks like a zero rather than a jump or a pole.
   */
  function hasSmallResidual(point: Sample): boolean {
    const step = derivativeStep * Math.max(1, Math.abs(point.x));
    const lower = sample(point.x - step);
    const upper = sample(point.x + step);
    const nearby = Math.min(Math.abs(lower?.value ?? Infinity), Math.abs(upper?.value ?? Infinity));
    return Number.isFinite(nearby) && Math.abs(point.value) < Math.sqrt(Number.EPSILON) * nearby;
  }
}

/**
 * Scale position accuracy to the local floating-point resolution.
 * @param x Candidate root.
 * @return Tolerance for the position and estimated correction.
 */
function toleranceAt(x: number): number {
  return Math.max(8 * Number.MIN_VALUE, positionTolerance * Math.abs(x));
}
