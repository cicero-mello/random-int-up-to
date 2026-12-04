import { randomIntUpTo, UINT32_MAX, UINT32_RANGE } from "../src"
import { expect, mock, spyOn, test, afterEach } from "bun:test"

/**
 * Replaces crypto.getRandomValues with a fixed sequence of 32-bit numbers.
 * Throws if the sequence runs out, which also stops accidental infinite loops
 * if a value is rejected more times than expected.
 */
const mockRandomValues = (sequence: number[]) => {
    let index = 0
    const spy = spyOn(globalThis.crypto, "getRandomValues").mockImplementation(
        ((buffer: Uint32Array) => {
            if (index >= sequence.length) {
                throw new Error("mock sequence exhausted")
            }
            buffer[0] = sequence[index++]!
            return buffer
        }) as never
    )
    return spy
}

afterEach(() => { mock.restore() })

test("Must reject values at or above the threshold and draw again (max = 2)", () => {
    const maxValueInclusive = 2
    const totalAnswerPossibilities = maxValueInclusive + 1 // 3 values: 0, 1, 2

    // A uint32 has 2^32 (4,294,967,296) possible raw values: 0 .. 2^32 - 1 (UINT32_MAX).
    // Dividing 2^32 by 3 leaves remainder 1: the last raw value (UINT32_MAX) is an "extra"
    // leftover that would skew results if not rejected.
    // So the largest multiple of 3 below 2^32 is threshold = 2^32 - 1 = UINT32_MAX.
    // Any raw value >= threshold (here, UINT32_MAX) is rejected; then 7 is drawn and accepted.
    const spy = mockRandomValues([UINT32_MAX, 7])

    expect(randomIntUpTo(maxValueInclusive)).toBe(7 % totalAnswerPossibilities)
    expect(spy).toHaveBeenCalledTimes(2)
})

test("Must accept the value right below the threshold without redrawing (max = 2)", () => {
    // For max = 2 (total = 3), threshold = UINT32_MAX.
    // UINT32_MAX - 1 is 1 step below the threshold, so it is accepted on the first draw.
    const spy = mockRandomValues([UINT32_MAX - 1])

    expect(randomIntUpTo(2)).toBe((UINT32_MAX - 1) % 3)
    expect(spy).toHaveBeenCalledTimes(1)
})

test("Must map low raw values to themselves", () => {
    // For max = 2 (total = 3), raw values 0, 1, 2 are already in [0, 2],
    // so (raw % 3) maps 0 -> 0, 1 -> 1, 2 -> 2, and wraps 3 -> 0, 4 -> 1.
    mockRandomValues([0, 1, 2, 3, 4])

    expect(randomIntUpTo(2)).toBe(0)
    expect(randomIntUpTo(2)).toBe(1)
    expect(randomIntUpTo(2)).toBe(2)
    expect(randomIntUpTo(2)).toBe(0)
    expect(randomIntUpTo(2)).toBe(1)
})

test("Must never reject when total is a power of two", () => {
    const max = 255
    // total = max + 1 = 256 (a power of two: 2^8).
    // Because 2^32 is a multiple of 256 (remainder = 0), there are no leftover values
    // to cause modulo bias, so even the highest possible uint32 (UINT32_MAX) is accepted.
    const spy = mockRandomValues([UINT32_MAX])

    expect(randomIntUpTo(max)).toBe(max)
    expect(spy).toHaveBeenCalledTimes(1)
})

test("Must never reject when maxValueInclusive is 0", () => {
    // Only 1 possible output (0). total = 1 divides 2^32 evenly (remainder = 0),
    // so nothing is ever rejected and the result is always 0.
    const spy = mockRandomValues([UINT32_MAX])

    expect(randomIntUpTo(0)).toBe(0)
    expect(spy).toHaveBeenCalledTimes(1)
})

test("Must never reject when maxValueInclusive is UINT32_MAX", () => {
    // total = UINT32_MAX + 1 = 2^32 (the full uint32 range).
    // Every uint32 is already inside [0, UINT32_MAX], so nothing is rejected.
    const spy = mockRandomValues([0, UINT32_MAX])

    expect(randomIntUpTo(UINT32_MAX)).toBe(0)
    expect(randomIntUpTo(UINT32_MAX)).toBe(UINT32_MAX)
    expect(spy).toHaveBeenCalledTimes(2)
})

test("Must handle worst-case rejection ratio (total = 2^31 + 1)", () => {
    // For max = 2^31, total = 2^31 + 1.
    // 2^32 divided by (2^31 + 1) equals 1 with remainder (2^31 - 1).
    // Subtracting that remainder from 2^32 gives:
    // threshold = 2^32 - (2^31 - 1) = 2^31 + 1
    // Raw values < 2^31 + 1 (such as 2^31) are accepted; raw values >= 2^31 + 1 are rejected.
    const max = 2 ** 31

    mockRandomValues([2 ** 31, 2 ** 31 + 1, 5])

    expect(randomIntUpTo(max)).toBe(2 ** 31)   // below threshold: accepted on 1st draw
    expect(randomIntUpTo(max)).toBe(5)         // 2^31 + 1 is at threshold: rejected, 5 is accepted
})

test("Must reject exactly from the threshold when total = 3 * 2^30", () => {
    // total = 3 * 2^30 (3,221,225,472).
    // 2^32 = 4 * 2^30, so the remainder of 2^32 / (3 * 2^30) is 1 * 2^30 = 2^30.
    // Subtracting the remainder gives:
    // threshold = 2^32 - 2^30 = 3 * 2^30 (which equals `total`).
    // A buggy implementation checking `<` vs `<=` or forgetting rejection at `threshold`
    // would wrongly accept `total` (returning 0 instead of rejecting it).
    const total = 3 * 2 ** 30
    const max = total - 1

    const spy = mockRandomValues([total - 1, total, 9])

    expect(randomIntUpTo(max)).toBe(total - 1) // 1 below threshold: accepted
    expect(randomIntUpTo(max)).toBe(9)         // equal to threshold: rejected, 9 is accepted
    expect(spy).toHaveBeenCalledTimes(3)
})

test("Threshold must be a multiple of total and sit right at the acceptance boundary", () => {
    const maxValues = [1, 2, 5, 6, 9, 99, 1000, 65535, 65536, 999_999, 2 ** 31 - 1, 2 ** 31, 3 * 2 ** 30 - 1]

    maxValues.forEach((max) => {
        const total = max + 1
        // Remove the remainder (2^32 % total) so `threshold` is the largest multiple of `total` <= 2^32.
        // Any raw value < threshold belongs to complete, equal-sized cycles of `total`.
        const threshold = UINT32_RANGE - (UINT32_RANGE % total)

        expect(threshold % total).toBe(0)

        // Boundary check 1: `threshold - 1` is the highest accepted raw value -> 1 draw
        const accepted = mockRandomValues([threshold - 1])
        expect(randomIntUpTo(max)).toBe((threshold - 1) % total)
        expect(accepted).toHaveBeenCalledTimes(1)
        mock.restore()

        // Boundary check 2: `threshold` is the lowest rejected raw value (only exists when < 2^32) -> 2 draws
        if (threshold < UINT32_RANGE) {
            const rejected = mockRandomValues([threshold, 0])
            expect(randomIntUpTo(max)).toBe(0)
            expect(rejected).toHaveBeenCalledTimes(2)
            mock.restore()
        }
    })
})

test("Must always return a value in [0, max] for every possible raw value near the extremes", () => {
    const maxValues = [1, 2, 7, 1000, 2 ** 31, UINT32_MAX]
    const rawValues = [0, 1, 2, UINT32_MAX - 2, UINT32_MAX - 1, UINT32_MAX]

    maxValues.forEach((max) => {
        rawValues.forEach((raw) => {
            // Provide a fallback `0` in case `raw` is rejected, so the mock never runs out of values
            mockRandomValues([raw, 0])
            const result = randomIntUpTo(max)
            expect(Number.isInteger(result)).toBe(true)
            expect(result).toBeGreaterThanOrEqual(0)
            expect(result).toBeLessThanOrEqual(max)
            mock.restore()
        })
    })
})

test("Must propagate errors from getRandomValues instead of returning a value", () => {
    // If the underlying entropy source fails, the error must bubble up directly
    // rather than being swallowed or retried silently
    spyOn(globalThis.crypto, "getRandomValues").mockImplementation((() => {
        throw new Error("entropy source unavailable")
    }) as never)

    expect(() => randomIntUpTo(10)).toThrow("entropy source unavailable")
})

test("Must request exactly one uint32 per draw", () => {
    // Each draw passes a single-element Uint32Array (length 1) to crypto.getRandomValues
    const spy = mockRandomValues([42])

    randomIntUpTo(100)

    const buffer = spy.mock.calls[0]![0] as Uint32Array
    expect(buffer).toBeInstanceOf(Uint32Array)
    expect(buffer.length).toBe(1)
})

test("Must keep redrawing across multiple consecutive rejections", () => {
    const maxValueInclusive = 2
    const totalAnswerPossibilities = maxValueInclusive + 1 // 3 values: 0, 1, 2

    // For max = 2 (total = 3), threshold = UINT32_MAX.
    // The first two draws are at the threshold and get rejected;
    // the third draw (7) is below the threshold and gets accepted.
    const spy = mockRandomValues([UINT32_MAX, UINT32_MAX, 7])

    expect(randomIntUpTo(maxValueInclusive)).toBe(7 % totalAnswerPossibilities)
    expect(spy).toHaveBeenCalledTimes(3)
})

test("Must pass a fresh Uint32Array buffer on each draw", () => {
    // Each call to randomIntUpTo creates its own Uint32Array(1),
    // so callers or external hooks never share the same buffer reference across calls.
    const spy = mockRandomValues([1, 2])

    randomIntUpTo(10)
    randomIntUpTo(10)

    const firstBuffer = spy.mock.calls[0]![0] as Uint32Array
    const secondBuffer = spy.mock.calls[1]![0] as Uint32Array
    expect(firstBuffer).not.toBe(secondBuffer)
})
