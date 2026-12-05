# random-int-up-to

[![npm](https://img.shields.io/npm/v/random-int-up-to)](https://www.npmjs.com/package/random-int-up-to)
[![npm bundle size](https://img.shields.io/bundlephobia/minzip/random-int-up-to)](https://bundlephobia.com/package/random-int-up-to)

<img alt="demo" src="https://raw.githubusercontent.com/cicero-mello/random-int-up-to/refs/heads/main/demo.gif" height="240" />

Generates cryptographically secure random integers from `0` to `maxValueInclusive`, with no modulo bias.

*Built on `crypto.getRandomValues` and rejection sampling.*

---

### Why this library?
- **Secure:** powered by the Web Crypto API, not `Math.random()`.
- **Uniform:** rejection sampling removes the modulo bias that `%` introduces, so every value in the range is equally likely.
- **Verified:** boundary tests and statistical checks back the uniformity claim.

### General Usage Example:
```typescript
import { randomIntUpTo } from "random-int-up-to"

console.log(randomIntUpTo(200))
// → an integer from 0 to 200 (both included)
```

### Practical Examples:
```typescript
// A fair six-sided die
const die = randomIntUpTo(5) + 1

// A random item from an array
const item = items[randomIntUpTo(items.length - 1)]
```

### Signature:
```typescript
randomIntUpTo(maxValueInclusive: number): number
```
- `maxValueInclusive`: an integer from `0` to `UINT32_MAX` (`4294967295`), both included
- Returns a uniformly distributed integer from `0` to `maxValueInclusive`, both included.

## Tips
- **Environments without `crypto.getRandomValues`:** Some runtimes don't provide it globally, such as **React Native**, **Node.js older than 19** and custom sandboxes. In these cases, search for a `crypto.getRandomValues` **polyfill** and load it **before** calling `randomIntUpTo`.

## Notes
- **Why not `Math.random`?** It is not cryptographically secure, so its output can be predictable.

- **Why not `random32BitValue % (maxValueInclusive + 1)`?** Modulo bias: whenever `2^32` isn't divisible by `maxValueInclusive + 1`, some results are more likely than others.
