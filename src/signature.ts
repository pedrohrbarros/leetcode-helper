type Param = { name: string; type: string }

// Describes what the user must write, so the examples can be run against it.
export type Signature =
  | {
      kind: 'function'
      name: string
      params: Param[]
      return_type: string
      output_param: number | null // The answer is this parameter, changed by the function
      returns_output_size: boolean // Only the first items of that parameter are the answer
    }
  | {
      kind: 'class'
      name: string
      constructor_params: Param[]
      methods: { name: string; params: Param[]; return_type: string }[]
    }

type MetaData = {
  name?: string
  params?: Param[]
  return?: { type: string }
  output?: { paramindex?: number; size?: unknown }
  manual?: boolean // LeetCode prepares the input with code that it doesn't share
  classname?: string
  constructor?: { params?: Param[] }
  methods?: { name: string; params?: Param[]; return?: { type: string } }[]
}

const name_pattern = /^[A-Za-z_]\w*$/
const type_pattern = /^(integer|long|double|boolean|string|character|ListNode|TreeNode)(\[\])*$/

// Returns null when the examples can't be run, such as for SQL questions.
export function readSignature(meta_data: string, example_inputs: string[], javascript_code = '') {
  const signature = parseSignature(meta_data, javascript_code)
  if (!signature || example_inputs.length === 0) return null

  // Each input has one line per parameter. For classes, they are the method names and their values.
  const line_count = signature.kind === 'class' ? 2 : signature.params.length
  const is_valid = example_inputs.every((input) => input.split('\n').length === line_count)
  return is_valid ? signature : null
}

function parseSignature(meta_data: string, javascript_code: string): Signature | null {
  const data = parseJSON(meta_data)
  if (!data) return null

  if (data.classname) {
    // Every object has a "constructor", even when LeetCode doesn't send one.
    const constructor_params = Object.hasOwn(data, 'constructor') ? data.constructor?.params : []
    const signature: Signature = {
      kind: 'class',
      name: data.classname,
      constructor_params: normalizeParams(constructor_params),
      methods: (data.methods ?? []).map((method) => ({
        name: method.name,
        params: normalizeParams(method.params),
        return_type: normalizeType(method.return?.type),
      })),
    }
    const parts = [{ ...signature, params: signature.constructor_params, return_type: 'void' }]
    return !data.manual && [...parts, ...signature.methods].every(isSupported) ? signature : null
  }

  const signature: Signature = {
    kind: 'function',
    name: data.name ?? '',
    params: normalizeParams(data.params),
    return_type: normalizeType(data.return?.type),
    output_param: data.output?.paramindex ?? null,
    returns_output_size: data.output?.size === 'ret',
  }
  const has_answer = signature.return_type !== 'void' || signature.output_param !== null
  if (!isSupported(signature) || !has_answer) return null
  if (data.manual && !matchesCode(signature.params, javascript_code)) return null
  return signature
}

function parseJSON(text: string): MetaData | null {
  try {
    return JSON.parse(text)
  } catch {
    return null
  }
}

function normalizeParams(params: Param[] = []) {
  return params.map(({ name, type }) => ({ name, type: normalizeType(type) }))
}

// Writes list<list<integer>> as integer[][].
function normalizeType(type = 'void') {
  const depth = type.split('list<').length - 1
  return type.replaceAll('list<', '').replaceAll('>', '') + '[]'.repeat(depth)
}

function isSupported(callable: { name: string; params: Param[]; return_type: string }) {
  return (
    name_pattern.test(callable.name) &&
    callable.params.every(({ type }) => type_pattern.test(type)) &&
    (callable.return_type === 'void' || type_pattern.test(callable.return_type))
  )
}

// Many "manual" questions work like the others. Those that don't have different parameters in the
// starting code, whose comments say their types.
function matchesCode(params: Param[], javascript_code: string) {
  const code_types = [...javascript_code.matchAll(/@param \{(.+?)\}/g)].map(([, type]) => type)
  const expected_types = params.map(({ type }) => type.replace(/integer|long|double/, 'number'))
  return code_types.join() === expected_types.join()
}
