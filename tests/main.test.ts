import { randomIntUpTo, UINT32_MAX, UINT32_RANGE } from "../src"
import { expect, test } from "bun:test"

test("Must generate valid int values", () => {
    const values = Array.from({ length: 100 }).map(() => (
        randomIntUpTo(10)
    ))

    expect(new Set(values).size).toBeGreaterThan(4)

    values.forEach((value) => {
        expect(Number.isInteger(value)).toBe(true)
        expect(value).toBeGreaterThanOrEqual(0)
        expect(value).toBeLessThanOrEqual(10)
    })
})

test("Must always return 0 when maxValueInclusive is 0", () => {
    const values = Array.from({ length: 1000 }).map(() => randomIntUpTo(0))
    expect(values.every((value) => value === 0)).toBe(true)
})

test("Must support maxValueInclusive equal to UINT32_MAX", () => {
    const value = randomIntUpTo(UINT32_MAX)
    expect(Number.isInteger(value)).toBe(true)
    expect(value).toBeGreaterThanOrEqual(0)
    expect(value).toBeLessThanOrEqual(UINT32_MAX)
})

test("Must accept -0 and return 0", () => {
    expect(randomIntUpTo(-0)).toBe(0)
})

test("Must accept the largest allowed value and reject the next one", () => {
    expect(() => randomIntUpTo(UINT32_MAX)).not.toThrow()
    expect(() => randomIntUpTo(UINT32_MAX + 1)).toThrow(RangeError)
})

test("Must throw type error with exact message", () => {
    const invalidTypes: unknown[] = [
        "10",
        null,
        undefined,
        true,
        false,
        {},
        [],
        10n,
        Symbol("10"),
        () => 10,
        () => { },
        new Number(5) as unknown as number
    ]

    invalidTypes.forEach((input) => {
        expect(() => randomIntUpTo(input as number)).toThrow(TypeError)
        expect(() => randomIntUpTo(input as number)).toThrow("maxValueInclusive must be a number")
    })
})

test("Must throw range error with exact message when maxValueInclusive aren't safe integer", () => {
    const unsafeValues: number[] = [
        NaN,
        Infinity,
        -Infinity,
        1.5,
        -0.1,
        Number.MAX_SAFE_INTEGER + 1,
        Number.MIN_SAFE_INTEGER - 1,
    ]

    unsafeValues.forEach((input) => {
        expect(() => randomIntUpTo(input)).toThrow(RangeError)
        expect(() => randomIntUpTo(input)).toThrow("maxValueInclusive must be a safe integer")
    })
})

test("Must throw range error with exact message when maxValueInclusive aren't non-negative", () => {
    const negativeSafeIntegers: number[] = [
        -1,
        -10,
        Number.MIN_SAFE_INTEGER,
    ]

    negativeSafeIntegers.forEach((input) => {
        expect(() => randomIntUpTo(input)).toThrow(RangeError)
        expect(() => randomIntUpTo(input)).toThrow("maxValueInclusive must be non-negative")
    })
})

test("Must throw range error with exact message when maxValueInclusive is too big", () => {
    const tooBigValues: number[] = [
        UINT32_RANGE,
        UINT32_MAX + 1,
        10 ** 12
    ]

    tooBigValues.forEach((input) => {
        expect(() => randomIntUpTo(input)).toThrow(RangeError)
        expect(() => randomIntUpTo(input)).toThrow(`maxValueInclusive is too big (max is ${UINT32_MAX})`)
    })
})

test("Must check safe integer before non-negative when both rules fail", () => {
    expect(() => randomIntUpTo(-1.5)).toThrow(RangeError)
    expect(() => randomIntUpTo(-1.5)).toThrow("maxValueInclusive must be a safe integer")
})

test("Must return positive +0 and never -0", () => {
    const fromMinusZero = randomIntUpTo(-0)
    const fromZeroMax = randomIntUpTo(0)

    expect(Object.is(fromMinusZero, -0)).toBe(false)
    expect(Object.is(fromMinusZero, 0)).toBe(true)
    expect(Object.is(fromZeroMax, -0)).toBe(false)
    expect(Object.is(fromZeroMax, 0)).toBe(true)
})
