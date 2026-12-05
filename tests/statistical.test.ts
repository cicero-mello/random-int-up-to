import { randomIntUpTo, UINT32_MAX, UINT32_RANGE } from "../dist"
import { expect, test, spyOn, mock, afterEach } from "bun:test"

// Draws `samples` random numbers from 0 to `max` and counts how many times each value appeared.
// The result is an array where index = value and content = hits.
//   Example (max = 1, 5 draws: 1, 0, 0, 1, 1) -> [2, 3]
//   (0 appeared 2 times, 1 appeared 3 times)
const countSamples = (max: number, samples: number): number[] => {
    const counts = new Array<number>(max + 1).fill(0)
    for (let i = 0; i < samples; i++) {
        counts[randomIntUpTo(max)]!++
    }
    return counts
}

// Measures how far the observed counts are from a perfectly uniform distribution.
// For each bucket: (observed - expected)² / expected, then summed across all buckets.
//   - Score near 0 = counts are very close to the expected uniform average.
//   - High score   = one or more buckets got significantly more/fewer hits than expected.
const chiSquare = (observed: number[], expectedPerBucket: number): number => (
    observed.reduce((sum, o) => sum + (o - expectedPerBucket) ** 2 / expectedPerBucket, 0)
)

afterEach(() => { mock.restore() })

test("Must reach every value in the range, including both bounds", () => {
    const counts = countSamples(5, 20_000)

    counts.forEach((count) => {
        expect(count).toBeGreaterThan(0)
    })
})

test("Must be balanced between 0 and 1 for max = 1 (coin flip)", () => {
    const counts = countSamples(1, 10_000)

    // With 10,000 draws and 2 possible outcomes (0 or 1, p = 0.5 each):
    // expectedCount = 10,000 * 0.5 = 5,000 hits per value
    //
    // How the safe tolerance (400 hits) was calculated:
    // 1. Variability of ONE coin flip:
    //      variance (squared unit) = p * (1 - p) = 0.5 * 0.5 = 0.25
    //
    // 2. Variability of the TOTAL across 10,000 flips:
    //      totalVariance (sum of 10,000 variances) = 10,000 * 0.25 = 2,500
    //      sdOfTotal (back to normal unit)         = √2,500 = 50 hits
    //
    // 3. Chosen margin (400 hits around 5,000, i.e. 4,600 to 5,400):
    //      marginInSds = 400 / 50 = 8
    //      being 8 standard deviations away from 5,000 is extremely unlikely by chance
    expect(Math.abs(counts[0]! - 5000)).toBeLessThan(400)
})

test("Must be uniform for a small range (chi-square, max = 9, df = 9)", () => {
    const samples = 100_000
    const counts = countSamples(9, samples)

    // 10 possible values (0..9), so expected = 100,000 / 10 = 10,000 hits per bucket.
    //
    // How the chi-square limit (45) was chosen:
    //   With 10 buckets, degreesOfFreedom (number of independent buckets) = 10 - 1 = 9.
    //   In a chi-square distribution with 9 degrees of freedom:
    //     - expected average score = 9
    //     - score ~39 already has only a 1-in-100,000 chance of occurring by random noise
    //     - limit 45 adds extra safety margin so a fair RNG is extremely unlikely to fail
    expect(chiSquare(counts, samples / 10)).toBeLessThan(45)
})

test("Must be uniform for a non-power-of-two range (chi-square, max = 5, df = 5)", () => {
    const samples = 60_000
    const counts = countSamples(5, samples)

    // 6 possible values (0..5), so expected = 60,000 / 6 = 10,000 hits per bucket.
    //
    // How the chi-square limit (35) was chosen:
    //   With 6 buckets, degreesOfFreedom (number of independent buckets) = 6 - 1 = 5.
    //   In a chi-square distribution with 5 degrees of freedom:
    //     - expected average score = 5
    //     - score ~31 already has only a 1-in-100,000 chance of occurring by random noise
    //     - limit 35 adds extra safety margin against false failures
    expect(chiSquare(counts, samples / 6)).toBeLessThan(35)
})

test("Must be uniform for a medium range (chi-square, max = 999, df = 999)", () => {
    const samples = 200_000
    const counts = countSamples(999, samples)

    // 1,000 possible values (0..999), so expected = 200,000 / 1,000 = 200 hits per bucket.
    // With 1,000 buckets, degreesOfFreedom (df) = 1,000 - 1 = 999.
    //
    // For large df, a chi-square distribution approximates a normal bell curve where:
    //   expectedAverage = df = 999
    //   variance        = 2 * df = 2 * 999 = 1,998
    //   sd              = √1,998 ≈ 44.7
    //
    // How the limit (1270) was calculated:
    //   average + (6 * sd) = 999 + (6 * 44.7) = 999 + 268.2 = 1,267.2 (rounded up to 1270)
    //   being 6 standard deviations above the average is extremely unlikely by chance
    expect(chiSquare(counts, samples / 1000)).toBeLessThan(1270)
})

test("Must not show modulo bias on a range designed to expose it (total = 3 * 2^30)", () => {
    // 2^32 is not divisible by 3 * 2^30 (remainder is 2^30).
    // With naive modulo (rawUint32 % total), the first third [0, 2^30) gets wrapped onto twice
    // and appears ~50% of the time, while the other two thirds get ~25% each.
    // With unbiased rejection sampling, each third gets ~33.3% (10,000 hits out of 30,000).
    const third = 2 ** 30
    const max = 3 * third - 1
    const samples = 30_000
    const buckets = [0, 0, 0]

    for (let i = 0; i < samples; i++) {
        const value = randomIntUpTo(max)
        buckets[Math.floor(value / third)]!++
    }

    // 3 buckets => degreesOfFreedom = 3 - 1 = 2.
    // In a chi-square distribution with 2 degrees of freedom:
    //   - expected average score = 2
    //   - score ~27.6 has only a 1-in-1,000,000 chance of occurring by random noise
    //   - limit 30 gives a safe threshold to catch distribution skew
    expect(chiSquare(buckets, samples / 3)).toBeLessThan(30)

    // Direct check against the naive-modulo signature (~50% in bucket 0 vs ~33.3% expected)
    expect(buckets[0]! / samples).toBeLessThan(0.4)
})

test("Must spread values across the whole 32-bit range (16 buckets, max = UINT32_MAX)", () => {
    const samples = 80_000
    const bucketSize = UINT32_RANGE / 16
    const buckets = new Array<number>(16).fill(0)

    for (let i = 0; i < samples; i++) {
        buckets[Math.floor(randomIntUpTo(UINT32_MAX) / bucketSize)]!++
    }

    // 16 buckets => expected = 80,000 / 16 = 5,000 hits per bucket, degreesOfFreedom = 16 - 1 = 15.
    // In a chi-square distribution with 15 degrees of freedom:
    //   - expected average score = 15
    //   - score ~50 has only a 1-in-100,000 chance of occurring by random noise
    //   - limit 55 adds extra safety margin against false failures
    expect(chiSquare(buckets, samples / 16)).toBeLessThan(55)
})

test("Consecutive draws must not be trivially correlated", () => {
    const samples = 50_000
    const max = 1
    let sameAsPrevious = 0
    let previous = randomIntUpTo(max)

    for (let i = 0; i < samples; i++) {
        const current = randomIntUpTo(max)
        if (current === previous) sameAsPrevious++
        previous = current
    }

    // If draws are independent, each draw has a 50% chance (p = 0.5) of matching the previous one:
    //   expectedMatches = 50,000 * 0.5 = 25,000 matches
    //
    // How the safe tolerance (1,000 matches) was calculated:
    // 1. Variability of ONE comparison (match or mismatch, p = 0.5):
    //      variance (squared unit) = p * (1 - p) = 0.5 * 0.5 = 0.25
    //
    // 2. Variability of the TOTAL across 50,000 comparisons:
    //      totalVariance (sum of 50,000 variances) = 50,000 * 0.25 = 12,500
    //      sdOfTotal (back to normal unit)         = √12,500 ≈ 111.8 matches
    //
    // 3. Chosen margin (1,000 matches around 25,000, i.e. 24,000 to 26,000):
    //      marginInSds = 1,000 / 111.8 ≈ 8.9
    //      being ~9 standard deviations away from 25,000 is extremely unlikely by chance
    expect(Math.abs(sameAsPrevious - samples / 2)).toBeLessThan(1000)
})

test("Must reject ~50% of draws in the worst rejection case (total = 2^31 + 1)", () => {
    const max = 2 ** 31
    const samples = 10_000
    const spy = spyOn(globalThis.crypto, "getRandomValues")

    for (let i = 0; i < samples; i++) {
        randomIntUpTo(max)
    }

    const averageCryptoCallsByFunctionCall = spy.mock.calls.length / samples

    // With max = 2^31, each draw has a 50% chance of being accepted (p = acceptChance = 0.5).
    // Therefore, each randomIntUpTo call needs 2 calls to crypto.getRandomValues on average.
    //
    // How the safe bounds (1.9 and 2.1) were calculated:
    // 1. Variability of a SINGLE randomIntUpTo call:
    //      variance (squared unit) = (1 - p) / p² = (1 - 0.5) / 0.5² = 2
    //      sd (standard deviation) = √2 ≈ 1.41 calls
    //
    // 2. Variability of the AVERAGE across 10,000 samples:
    //      totalVariance (sum of 10,000 variances) = 10,000 * 2 = 20,000
    //      sdOfTotal (back to normal unit)         = √20,000 ≈ 141.4 calls
    //      sdOfAverage (divided by 10,000 samples) = 141.4 / 10,000 ≈ 0.014 calls
    //
    // 3. Chosen margin (bounds 1.9 and 2.1 give a ±0.1 tolerance around 2.0):
    //      marginInSds = 0.1 / 0.014 ≈ 7
    //      on a normal distribution of sample averages, being 7 standard deviations away
    //      from the average is extremely unlikely to happen by chance
    expect(averageCryptoCallsByFunctionCall).toBeGreaterThan(1.9)
    expect(averageCryptoCallsByFunctionCall).toBeLessThan(2.1)
})

test("Must never redraw when total is a power of two", () => {
    const samples = 5_000
    const spy = spyOn(globalThis.crypto, "getRandomValues")

    for (let i = 0; i < samples; i++) {
        randomIntUpTo(255)
    }

    // 256 (0..255) divides 2^32 evenly, so 0 values are rejected:
    // strictly 1 call to crypto.getRandomValues per randomIntUpTo call (no randomness in call count)
    expect(spy).toHaveBeenCalledTimes(samples)
})
