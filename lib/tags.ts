import nlp from "compromise"

import type { CaptureTags, Keyword } from "./schema"

const HASHTAG_PATTERN = /#[\p{L}\p{N}_]+/gu
const MENTION_PATTERN = /@[\p{L}\p{N}_.]+/gu
const RELATIVE_TIME_PATTERN =
  /^(?:(?:\d+\s*)?[smhdw]|(?:\d+\s*)?(?:sec|second|min|minute|hour|day|week)s?\s+ago)$/iu
const UI_WORDS = new Set([
  "ago",
  "comment",
  "comments",
  "follow",
  "following",
  "like",
  "liked",
  "likes",
  "reply",
  "repost",
  "share",
  "shared",
  "views"
])
const STOP_WORDS = new Set([
  "about",
  "after",
  "again",
  "also",
  "because",
  "before",
  "better",
  "from",
  "have",
  "into",
  "just",
  "more",
  "over",
  "that",
  "their",
  "there",
  "this",
  "with",
  "your"
])

export function cleanTextForTags(rawText: string): string {
  return rawText
    .split(/\r?\n/)
    .map((line) => cleanLine(line))
    .filter(Boolean)
    .join("\n")
}

export function extractTags(rawText: string, stripChrome = true): CaptureTags {
  const hashtags = uniqueMatches(rawText, HASHTAG_PATTERN)
  const mentions = uniqueMatches(rawText, MENTION_PATTERN)
  const textForKeywords = stripChrome ? cleanTextForTags(rawText) : rawText
  const prose = textForKeywords
    .replace(HASHTAG_PATTERN, " ")
    .replace(MENTION_PATTERN, " ")
  const keywords = deriveKeywords(prose)

  return {
    hashtags,
    mentions,
    keywords
  }
}

function cleanLine(line: string): string {
  const tokens = line
    .trim()
    .split(/\s+/)
    .map((token) => token.trim())
    .filter(Boolean)

  const meaningful = tokens.filter((token) => {
    const normalized = normalizeToken(token)

    if (!normalized) return false
    if (/^\d+$/.test(normalized)) return false
    if (/^@[\p{L}\p{N}_.]+$/u.test(token)) return false
    if (RELATIVE_TIME_PATTERN.test(normalized)) return false
    if (UI_WORDS.has(normalized)) return false

    return true
  })

  return meaningful.join(" ")
}

function deriveKeywords(text: string): Keyword[] {
  const weighted = new Map<string, number>()
  const normalizedText = text.replace(/[^\p{L}\p{N}\s'-]/gu, " ")

  try {
    const topics = nlp(normalizedText).topics().out("array") as string[]
    topics.forEach((topic, index) => {
      addKeyword(weighted, topic, 1 - index * 0.05)
    })
  } catch {
    // Compromise is a convenience layer; deterministic n-grams below are the fallback.
  }

  getCandidatePhrases(normalizedText).forEach((phrase, index) => {
    addKeyword(weighted, phrase, 0.92 - index * 0.03)
  })

  return [...weighted.entries()]
    .map(([term, score]) => ({ term, score: roundScore(score) }))
    .sort((a, b) => b.score - a.score || a.term.localeCompare(b.term))
    .slice(0, 8)
}

function getCandidatePhrases(text: string): string[] {
  const words = text
    .toLowerCase()
    .split(/\s+/)
    .map((word) => normalizeToken(word))
    .filter((word) => word.length > 2 && !STOP_WORDS.has(word))

  const phrases: string[] = []

  for (let index = 0; index < words.length - 1; index += 1) {
    phrases.push(`${words[index]} ${words[index + 1]}`)
  }

  words.forEach((word) => {
    if (word.length > 4) phrases.push(word)
  })

  return phrases
}

function addKeyword(
  weighted: Map<string, number>,
  term: string,
  score: number
): void {
  const normalized = term
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s'-]/gu, " ")
    .replace(/\s+/g, " ")
    .trim()

  if (normalized.length < 4) return
  if (normalized.split(/\s+/).every((word) => STOP_WORDS.has(word))) return

  weighted.set(normalized, Math.max(weighted.get(normalized) ?? 0, score))
}

function uniqueMatches(text: string, pattern: RegExp): string[] {
  return [...new Set(text.match(pattern) ?? [])]
}

function normalizeToken(token: string): string {
  return token
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}@#]+|[^\p{L}\p{N}_.@#]+$/gu, "")
}

function roundScore(score: number): number {
  return Math.max(0, Math.min(1, Number(score.toFixed(2))))
}
