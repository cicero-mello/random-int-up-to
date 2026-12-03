export const UINT32_RANGE = 2 ** 32
export const UINT32_MAX = UINT32_RANGE - 1

/**
 * Generates a random int number using crypto.getRandomValues.
 * @param maxValueInclusive Max random int number (inclusive)
 * @returns Random int number from 0 to max
 * @throws {TypeError} If maxValueInclusive is not a number
 * @throws {RangeError} If maxValueInclusive is not a safe integer, is negative or is greater than 2^32 - 1
 */
export const randomIntUpTo = (maxValueInclusive: number): number => {
    if (typeof maxValueInclusive !== "number") {
        throw new TypeError("maxValueInclusive must be a number")
    }
    if (!Number.isSafeInteger(maxValueInclusive)) {
        throw new RangeError("maxValueInclusive must be a safe integer")
    }
    if (maxValueInclusive < 0) {
        throw new RangeError("maxValueInclusive must be non-negative")
    }
    if (maxValueInclusive > UINT32_MAX) {
        throw new RangeError(`maxValueInclusive is too big (max is ${UINT32_MAX})`)
    }

    const totalPossibleValues = maxValueInclusive + 1
    const rejectionThreshold = UINT32_RANGE - (UINT32_RANGE % totalPossibleValues)

    let generatedRandomValue: number

    const uint32RandomBuffer = new Uint32Array(1)

    do {
        crypto.getRandomValues(uint32RandomBuffer)
        generatedRandomValue = uint32RandomBuffer[0]!
    } while (generatedRandomValue >= rejectionThreshold)

    return generatedRandomValue % totalPossibleValues
}
