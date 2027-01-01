import { config } from './config.ts'
import { readSignature } from './signature.ts'

// The API in LEETCODE_API_URL can't search and limits how many requests we can send per hour, so
// everything except the list of questions goes straight to LeetCode.
const leetcode_url = 'https://leetcode.com/graphql'
const max_search_results = 10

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
  codeSnippets: { lang: string; langSlug: string; code: string }[] | null
  metaData: string | null
  exampleTestcaseList: string[] | null
}

type ProblemsResponse = {
  totalQuestions: number
  problemsetQuestionList: QuestionSummary[]
}

type LeetCodeResponse<T> = {
  data: T | null
}

export class LeetCodeAPIError extends Error {}

export async function listQuestions(page: number, limit: number) {
  const url = new URL('/problems', config.leetcode_api_url)
  url.searchParams.set('limit', String(limit))
  // LeetCode rounds skip down to a multiple of limit, so only whole pages work.
  url.searchParams.set('skip', String((page - 1) * limit))
  const data = await request<ProblemsResponse>(url, 'problemsetQuestionList')

  return {
    total: data.totalQuestions,
    questions: data.problemsetQuestionList.map(normalize),
  }
}

// Returns null when the question doesn't exist.
export async function getQuestion(slug: string) {
  const query = `query ($slug: String!) {
    question(titleSlug: $slug) {
      questionFrontendId title titleSlug difficulty isPaidOnly topicTags { name }
      content hints codeSnippets { lang langSlug code } metaData exampleTestcaseList
    }
  }`
  const { question } = await queryLeetCode<{ question: QuestionDetails | null }>(query, { slug })
  if (!question) return null

  const code_snippets = question.codeSnippets ?? []
  const example_inputs = question.exampleTestcaseList ?? []
  const javascript_code = code_snippets.find(({ langSlug }) => langSlug === 'javascript')?.code

  return {
    ...normalize(question),
    link: `https://leetcode.com/problems/${question.titleSlug}`,
    description_html: question.content,
    hints: question.hints ?? [],
    languages: code_snippets.map(({ lang, langSlug, code }) => ({
      name: lang,
      slug: langSlug,
      starting_code: code,
    })),
    example_inputs,
    signature: readSignature(question.metaData ?? '', example_inputs, javascript_code),
  }
}

export async function searchQuestions(text: string) {
  const query = `query ($text: String!, $limit: Int!) {
    questionList(categorySlug: "", skip: 0, limit: $limit, filters: { searchKeywords: $text }) {
      data { questionFrontendId title titleSlug difficulty isPaidOnly topicTags { name } }
    }
  }`
  const { questionList } = await queryLeetCode<{ questionList: { data: QuestionSummary[] } }>(
    query,
    { text, limit: max_search_results },
  )
  return questionList.data.map(normalize)
}

// Returns null when the question doesn't exist.
export async function getQuestionTitle(slug: string) {
  const query = 'query ($slug: String!) { question(titleSlug: $slug) { title } }'
  const { question } = await queryLeetCode<{ question: { title: string } | null }>(query, { slug })
  return question?.title ?? null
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

async function queryLeetCode<T>(query: string, variables: Record<string, string | number>) {
  const { data } = await request<LeetCodeResponse<T>>(new URL(leetcode_url), 'data', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Referer: 'https://leetcode.com' },
    body: JSON.stringify({ query, variables }),
  })
  if (!data) throw new LeetCodeAPIError('LeetCode rejected the query')
  return data
}

// Some failures are reported with a 200 status, so the expected key must be present too.
async function request<T extends object>(
  url: URL,
  expected_key: keyof T & string,
  options: RequestInit = {},
): Promise<T> {
  try {
    const response = await fetch(url, { ...options, signal: AbortSignal.timeout(timeout_ms) })
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const data = (await response.json()) as T
    if (!(expected_key in data)) throw new Error('unexpected response')
    return data
  } catch (cause) {
    throw new LeetCodeAPIError('Could not load data from the LeetCode API', { cause })
  }
}
