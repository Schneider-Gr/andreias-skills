import { execFile } from 'node:child_process'
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { mascarar } from './mascara'

// Leitor de notificações do macOS: observa os banners do NotificationCenter pela Acessibilidade
// (spike 11/12/2026: o banco do usernoted exige Acesso Total ao Disco). Só vê banners na tela.
// O app de origem não aparece na árvore; o aviso traz título, subtítulo e corpo.

export interface Notificacao {
  texto: string // já mascarado
  resumo?: boolean
}

const SEP = String.fromCharCode(30)
const SCRIPT = [
  'tell application "System Events"',
  'if not (exists process "NotificationCenter") then return ""',
  'tell process "NotificationCenter"',
  'set out to ""',
  'repeat with w in windows',
  'try',
  'set els to entire contents of w',
  'repeat with e in els',
  'try',
  'set v to value of e',
  'if v is not missing value then set out to out & (v as text) & (character id 30)',
  'end try',
  'end repeat',
  'end try',
  'end repeat',
  'return out',
  'end tell',
  'end tell'
].join('\n')

function lerBanners(): Promise<string[]> {
  return new Promise((ok) => {
    execFile('osascript', ['-e', SCRIPT], { timeout: 5000 }, (e, out) => {
      if (e) return ok([])
      ok(
        String(out)
          .split(SEP)
          .map((s) => s.trim())
          .filter((s) => s && !/^(agora|now|há \d+|\d+ ?(min|m|h)\b)/i.test(s) && s !== 'Central de Notificações')
      )
    })
  })
}

/** Palavras (uma por linha, minúsculas) que, se aparecerem no texto, descartam a notificação. */
function lerBloqueios(arquivo: string): string[] {
  try {
    if (!existsSync(arquivo)) return []
    return readFileSync(arquivo, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim().toLowerCase())
      .filter((l) => l && !l.startsWith('#'))
  } catch {
    return []
  }
}

export function criarLeitorNotificacoes(
  pasta: string,
  entregar: (n: Notificacao) => void
): { parar(): void } {
  const arqBloqueio = join(pasta, 'bloqueio-notificacoes.txt')
  let antes = new Set<string>()
  let rodando = false
  let primeira = true
  let fila: string[] = []
  const chegadas: number[] = []
  let timer: ReturnType<typeof setTimeout> | null = null

  const esvaziar = (): void => {
    timer = null
    const lote = fila
    fila = []
    if (!lote.length) return
    if (lote.length >= 3) entregar({ texto: `${lote.length} notificações novas. A mais recente: ${lote[lote.length - 1]}`, resumo: true })
    else for (const t of lote) entregar({ texto: t })
  }

  const passo = async (): Promise<void> => {
    if (rodando) return
    rodando = true
    try {
      const atuais = await lerBanners()
      const agora = new Set(atuais)
      if (!primeira) {
        const novos = atuais.filter((t) => !antes.has(t))
        if (novos.length) {
          const bruto = novos.join(' — ')
          const bloqueios = lerBloqueios(arqBloqueio)
          if (!bloqueios.some((b) => bruto.toLowerCase().includes(b))) {
            fila.push(mascarar(bruto).slice(0, 400))
            chegadas.push(Date.now())
            if (timer) clearTimeout(timer)
            timer = setTimeout(esvaziar, 2000)
          }
        }
      }
      antes = agora
      primeira = false
    } finally {
      rodando = false
    }
  }

  const id = setInterval(() => void passo(), 1500)
  void passo()
  return {
    parar: () => {
      clearInterval(id)
      if (timer) clearTimeout(timer)
      fila = []
    }
  }
}

/** Uma linha por conversa em logs/uso.jsonl (tokens de entrada e saída). */
export function registrarUso(pasta: string, uso: { entrada: number; saida: number; total: number; inicio: string }): void {
  try {
    const arq = join(pasta, 'logs', 'uso.jsonl')
    mkdirSync(dirname(arq), { recursive: true })
    appendFileSync(arq, JSON.stringify({ ...uso, fim: new Date().toISOString() }) + '\n')
  } catch {
    /* sem log não derruba o app */
  }
}
