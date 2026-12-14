import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mascarar } from '../src/main/mascara.ts'

test('código de verificação', () => {
  assert.equal(mascarar('Seu código é 123456'), 'Seu código é [código]')
  assert.equal(mascarar('Verification code: 482 913'), 'Verification code: [código]')
})
test('número solto sem contexto de código fica', () => {
  assert.equal(mascarar('Chegou em 2024 pedidos'), 'Chegou em 2024 pedidos')
})
test('chave e e-mail', () => {
  assert.match(mascarar('use sk-abcdefghijklmnopqrstuv'), /\[chave\]/)
  assert.equal(mascarar('de ana@x.com.br'), 'de [email]')
})
test('valor em reais', () => {
  assert.equal(mascarar('Pix de R$ 1.250,00 recebido'), 'Pix de [valor] recebido')
})
