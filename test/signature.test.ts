import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readSignature } from '../src/signature.ts'

const integer = { name: 'n', type: 'integer' }

function read(meta_data: object, input = '1', javascript_code = '') {
  return readSignature(JSON.stringify(meta_data), [input], javascript_code)
}

test('reads an answer written into a parameter', () => {
  const signature = read({
    name: 'removeElement',
    params: [{ name: 'nums', type: 'integer[]' }],
    return: { type: 'integer' },
    output: { paramindex: 0, size: 'ret' },
  })

  assert.equal(signature?.kind === 'function' && signature.output_param, 0)
  assert.equal(signature?.kind === 'function' && signature.returns_output_size, true)
})

test('reads a class', () => {
  const signature = read(
    {
      classname: 'LRUCache',
      constructor: { params: [integer] },
      methods: [{ name: 'get', params: [integer], return: { type: 'list<list<integer>>' } }],
    },
    '["LRUCache"]\n[[1]]',
  )

  assert.deepEqual(signature, {
    kind: 'class',
    name: 'LRUCache',
    constructor_params: [integer],
    methods: [{ name: 'get', params: [integer], return_type: 'integer[][]' }],
  })
})

test('reads a class without a constructor', () => {
  const signature = read({ classname: 'MyQueue', methods: [] }, '["MyQueue"]\n[[]]')

  assert.deepEqual(signature?.kind === 'class' && signature.constructor_params, [])
})

test('accepts manual questions only when the code has the same parameters', () => {
  const meta_data = { name: 'f', params: [integer], return: { type: 'integer' }, manual: true }

  assert.ok(read(meta_data, '1', '@param {number} n'))
  assert.equal(read(meta_data, '1', '@param {_Node} node'), null)
  assert.equal(read(meta_data, '1', '@param {number} a @param {number} b'), null)
  assert.equal(read(meta_data, '1'), null)
})

test('returns null for questions whose examples cannot be run', () => {
  const question = { name: 'f', params: [integer], return: { type: 'integer' } }

  assert.ok(read(question))
  assert.equal(read({ mysql: [] }), null)
  assert.equal(read({ ...question, name: 'f()' }), null)
  assert.equal(read({ ...question, params: [{ name: 'n', type: 'Matrix' }] }), null)
  assert.equal(read({ ...question, return: { type: 'void' } }), null)
  assert.equal(read(question, '1\n2'), null)
  assert.equal(readSignature('not JSON', ['1']), null)
  assert.equal(readSignature(JSON.stringify(question), []), null)
})
