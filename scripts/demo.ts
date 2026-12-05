import { randomIntUpTo } from "../src"

const max = 10
const MAX_DOTS = 17

process.stdout.write("\x1B[?25l")

const CLEAR_SCREEN = "\x1b[2J\x1b[H"
const MOVE_TO_SECOND_LINE = "\x1b[2;1H\x1b[K"
const MOVE_TO_THIRD_LINE = "\x1b[3;1H\x1b[K"

process.stdout.write(`${CLEAR_SCREEN}randomIntUpTo(${max})\n\n`)

let dotCount = 0

const renderResult = () => {
    const value = randomIntUpTo(max)
    process.stdout.write(`${MOVE_TO_SECOND_LINE}→ ${value}`)
    process.stdout.write(`${MOVE_TO_THIRD_LINE}${"■".repeat(dotCount)}`)

    dotCount = dotCount >= MAX_DOTS ? 0 : dotCount + 1
}

renderResult()
const interval = setInterval(renderResult, 500)

process.on("SIGINT", () => {
    clearInterval(interval)
    process.stdout.write("\x1B[?25h\n")
    process.exit(0)
})
