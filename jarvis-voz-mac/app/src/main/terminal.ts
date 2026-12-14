import { execFile } from 'node:child_process'
import { closeSync, openSync, readSync, readdirSync, statSync } from 'node:fs'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { mascarar } from './mascara'

// Ponte do Jarvis com o Terminal.app (AppleScript) e com o histórico do Claude Code.
// Os textos vão como argumentos do osascript (on run argv), nunca colados no script.

export interface Aba {
  janela: number
  titulo: string
  processos: string
  frente: boolean
}

function osa(script: string, args: string[] = [], timeout = 8000): Promise<string> {
  return new Promise((ok, falha) => {
    execFile('osascript', ['-e', script, ...args], { timeout, maxBuffer: 20 * 1024 * 1024 }, (e, out) =>
      e ? falha(e) : ok(String(out))
    )
  })
}

const SEP_ABA = String.fromCharCode(30)
const SEP_CAMPO = String.fromCharCode(31)

const LISTAR = [
  'on run argv',
  'set sa to item 1 of argv',
  'set sc to item 2 of argv',
  'set comConteudo to item 3 of argv',
  'set out to ""',
  'tell application "Terminal"',
  'set frenteId to -1',
  'try',
  'set frenteId to (id of window 1) as integer',
  'end try',
  'repeat with w in windows',
  'try',
  'set t to selected tab of w',
  'set c to ""',
  'if comConteudo is "1" then set c to (contents of t)',
  'set AppleScript' + "'" + 's text item delimiters to ","',
  'set p to (processes of t) as text',
  'set AppleScript' + "'" + 's text item delimiters to ""',
  'set out to out & (id of w) & sc & (custom title of t) & sc & p & sc & (frontmost of w) & sc & c & sa',
  'end try',
  'end repeat',
  'end tell',
  'return out',
  'end run'
].join('\n')

export async function listarAbas(comConteudo = false): Promise<(Aba & { conteudo: string })[]> {
  const bruto = await osa(LISTAR, [SEP_ABA, SEP_CAMPO, comConteudo ? '1' : '0'])
  return bruto
    .split(SEP_ABA)
    .filter((s) => s.includes(SEP_CAMPO))
    .map((s) => {
      const [janela, titulo, processos, frente, conteudo] = s.replace(/^\n/, '').split(SEP_CAMPO)
      return {
        janela: Number(janela),
        titulo: limparTitulo(titulo ?? ''),
        processos: processos ?? '',
        frente: frente === 'true',
        conteudo: conteudo ?? ''
      }
    })
    .filter((a) => Number.isFinite(a.janela))
}

const limparTitulo = (t: string): string => t.replace(/^[^\p{L}\p{N}]+/u, '').trim()
const normalizar = (t: string): string =>
  t
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()

/** Com nome: o título que mais combina. Sem nome: só se houver uma aba. */
export async function acharAba(nome?: string): Promise<Aba | null> {
  const abas = await listarAbas(false)
  if (!abas.length) return null
  // As abas nativas do Terminal não dizem qual está na frente: sem nome, só decide se houver uma.
  if (!nome?.trim()) return abas.length === 1 ? abas[0] : null
  const palavras = normalizar(nome)
    .split(' ')
    .filter((p) => p.length > 2 && !['aba', 'terminal', 'janela', 'sessao', 'claude', 'code'].includes(p))
  let melhor: Aba | null = null
  let nota = 0
  for (const a of abas) {
    const t = normalizar(a.titulo)
    const n = palavras.filter((p) => t.includes(p)).length
    if (n > nota) {
      nota = n
      melhor = a
    }
  }
  return melhor
}

export { mascarar }

/** Desenho de caixa e linhas vazias repetidas não ajudam o Gemini. */
export function limparTela(t: string): string {
  return t
    .split('\n')
    .map((l) => l.replace(/[─━│┃╭╮╰╯┌┐└┘├┤┬┴┼═║╔╗╚╝▔▁]+/g, ' ').replace(/\s+$/g, ''))
    .filter((l, i, arr) => l.trim() || (i > 0 && arr[i - 1].trim()))
    .join('\n')
    .trim()
}

const LER = 'on run argv\ntell application "Terminal" to return contents of selected tab of window id (item 1 of argv as integer)\nend run'
const DIGITAR = 'on run argv\ntell application "Terminal" to do script (item 2 of argv) in selected tab of window id (item 1 of argv as integer)\nend run'

export async function lerAba(nome?: string, limite = 3500): Promise<{ titulo: string; texto: string } | null> {
  const a = await acharAba(nome)
  if (!a) return null
  const c = await osa(LER, [String(a.janela)])
  const texto = mascarar(limparTela(c))
  return { titulo: a.titulo, texto: texto.length > limite ? '…' + texto.slice(-limite) : texto }
}

/** Escreve o texto na aba e aperta Enter (do script = texto + Enter). */
export async function digitar(janela: number, texto: string): Promise<void> {
  await osa(DIGITAR, [String(janela), texto])
}

// ---------- última resposta do Claude Code (histórico .jsonl) ----------
function cauda(arq: string, bytes: number): string {
  const fd = openSync(arq, 'r')
  try {
    const tam = statSync(arq).size
    const ini = Math.max(0, tam - bytes)
    const buf = Buffer.alloc(tam - ini)
    readSync(fd, buf, 0, buf.length, ini)
    return buf.toString('utf8')
  } finally {
    closeSync(fd)
  }
}

export function ultimaRespostaClaude(): { texto: string; quando: string } | null {
  const raiz = join(homedir(), '.claude', 'projects')
  const arquivos: { arq: string; mt: number }[] = []
  try {
    for (const d of readdirSync(raiz)) {
      const dir = join(raiz, d)
      try {
        for (const f of readdirSync(dir)) {
          if (!f.endsWith('.jsonl')) continue
          const arq = join(dir, f)
          arquivos.push({ arq, mt: statSync(arq).mtimeMs })
        }
      } catch {
        /* não é pasta */
      }
    }
  } catch {
    return null
  }
  arquivos.sort((a, b) => b.mt - a.mt)
  for (const { arq } of arquivos.slice(0, 5)) {
    const linhas = cauda(arq, 1_500_000).split('\n').reverse()
    for (const l of linhas) {
      if (!l.includes('"assistant"')) continue
      try {
        const o = JSON.parse(l) as { type?: string; isSidechain?: boolean; timestamp?: string; message?: { content?: unknown } }
        if (o.type !== 'assistant' || o.isSidechain) continue
        const partes = Array.isArray(o.message?.content) ? (o.message!.content as { type: string; text?: string }[]) : []
        const texto = partes.filter((p) => p.type === 'text' && p.text?.trim()).map((p) => p.text).join('\n').trim()
        if (!texto) continue
        return { texto: mascarar(texto).slice(-4000), quando: o.timestamp ?? '' }
      } catch {
        /* linha cortada */
      }
    }
  }
  return null
}

// ---------- vigia ----------
export type EventoVigia = { aba: string; tipo: 'permissao' | 'terminou' | 'erro'; trecho: string }

const ERRO = /(^|[\s:])(error|erro|failed|falhou|exception|traceback|npm err!|command not found|fatal:|segmentation fault|panic:)/i
const PERMISSAO = /(do you want to (proceed|make this edit|create|allow)|❯\s*1\.\s*yes)/i
const TRABALHANDO = /esc to interrupt/i

export function criarVigia(avisar: (e: EventoVigia) => void): { parar(): void } {
  const antes = new Map<number, { linhas: Set<string>; trabalhando: boolean; perm: boolean }>()
  const ultimoAviso = new Map<string, number>()
  let rodando = false
  let primeira = true

  const emitir = (e: EventoVigia, janela: number): void => {
    const k = janela + e.tipo
    const agora = Date.now()
    if (agora - (ultimoAviso.get(k) ?? 0) < (e.tipo === 'erro' ? 90_000 : 15_000)) return
    ultimoAviso.set(k, agora)
    avisar({ ...e, trecho: mascarar(e.trecho).slice(-600) })
  }

  const passo = async (): Promise<void> => {
    if (rodando) return
    rodando = true
    try {
      const abas = await listarAbas(true)
      for (const a of abas) {
        const tela = limparTela(a.conteudo)
        const linhas = tela.split('\n')
        const ehClaude = /(^|,)claude(,|$)/.test(a.processos)
        const trabalhando = TRABALHANDO.test(tela)
        const perm = PERMISSAO.test(tela)
        const ant = antes.get(a.janela)
        antes.set(a.janela, { linhas: new Set(linhas), trabalhando, perm })
        if (!ant || primeira) continue
        if (perm && !ant.perm) {
          const i = linhas.findIndex((l) => PERMISSAO.test(l))
          emitir({ aba: a.titulo, tipo: 'permissao', trecho: linhas.slice(Math.max(0, i - 12), i + 5).join('\n') }, a.janela)
          continue
        }
        if (ehClaude) {
          if (ant.trabalhando && !trabalhando && !perm) emitir({ aba: a.titulo, tipo: 'terminou', trecho: '' }, a.janela)
          continue
        }
        const novas = linhas.filter((l) => l.trim() && !ant.linhas.has(l))
        const erro = novas.find((l) => ERRO.test(l))
        if (erro) emitir({ aba: a.titulo, tipo: 'erro', trecho: novas.slice(-8).join('\n') }, a.janela)
      }
      primeira = false
    } catch {
      /* Terminal fechado ou sem permissão: tenta de novo no próximo passo */
    } finally {
      rodando = false
    }
  }

  const id = setInterval(() => void passo(), 4000)
  void passo()
  return { parar: () => clearInterval(id) }
}
