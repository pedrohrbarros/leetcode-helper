import { config } from './config.ts'

// The public server can take a while to wake up after being idle.
const timeout_ms = 60_000

type QuestionSummary = {
  questionFrontendId: string
  title: string
  titleSlug: string
  difficulty: string
  isPaidOnly: boolean
  topicTags: { name: string }[]
}

type QuestionDetails = QuestionSummary & {
  content: string | null
  hints: string[] | null
}

type ProblemsResponse = {
  totalQuestions: number
  problemsetQuestionList: QuestionSummary[]
}

type SelectResponse = {
  question: QuestionDetails | null
}

export class LeetCodeAPIError extends Error {}

export async function listQuestions(page: number, limit: number) {
  const data = await request<ProblemsResponse>(
    '/problems',
    // LeetCode rounds skip down to a multiple of limit, so only whole pages work.
    { limit: String(limit), skip: String((page - 1) * limit) },
    'problemsetQuestionList',
  )

  return {
    total: data.totalQuestions,
    questions: data.problemsetQuestionList.map(normalize),
  }
}

export async function getQuestion(slug: string) {
  // Unlike /select, /select/raw tells a missing question (null) apart from a failure ({}).
  const { question } = await request<SelectResponse>('/select/raw', { titleSlug: slug }, 'question')
  if (!question) return null

  return {
    ...normalize(question),
    link: `https://leetcode.com/problems/${question.titleSlug}`,
    description_html: question.content,
    hints: question.hints ?? [],
  }
}

function normalize(question: QuestionSummary) {
  return {
    id: question.questionFrontendId,
    title: question.title,
    slug: question.titleSlug,
    difficulty: question.difficulty,
    paid_only: question.isPaidOnly,
    tags: question.topicTags.map((tag) => tag.name),
  }
}

// The API reports some failures with a 200 status, so the expected key must be present too.
async function request<T extends object>(
  path: string,
  params: Record<string, string>,
  expected_key: keyof T & string,
): Promise<T> {
  const url = new URL(path, config.leetcode_api_url)
  url.search = new URLSearchParams(params).toString()

  try {
    const response = await fetch(url, { signal: AbortSignal.timeout(timeout_ms) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = (await response.json()) as T
    if (!(expected_key in data)) throw new Error('unexpected response')
    return data
  } catch (cause) {
    throw new LeetCodeAPIError('Could not load data from the LeetCode API', { cause })
  }
}
