import { app, BrowserWindow, globalShortcut, ipcMain, Menu, screen, session, systemPreferences } from 'electron'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { GoogleGenAI } from '@google/genai'
import { acharAba, criarVigia, digitar, lerAba, listarAbas, ultimaRespostaClaude } from './terminal'
import { criarLeitorNotificacoes, registrarUso } from './notificacoes'

const LARGURA = 520
const ALTURA = 680
const MARGEM = 16

// A voz precisa tocar mesmo quando a conversa é ligada pelo atalho global (sem clique na janela).
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')

let win: BrowserWindow | null = null
let vigia: { parar(): void } | null = null
let leitor: { parar(): void } | null = null

// ---------- chave (só aqui no processo principal; nunca vai para a janela nem para o log) ----------
function lerChave(): string | null {
  const candidatos = [join(app.getAppPath(), '.env'), join(process.cwd(), '.env')]
  for (const arq of candidatos) {
    if (!existsSync(arq)) continue
    try {
      for (const linha of readFileSync(arq, 'utf8').split(/\r?\n/)) {
        const m = linha.match(/^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(.*)\s*$/)
        if (m) {
          const v = m[1].trim().replace(/^['"]|['"]$/g, '')
          if (v) return v
        }
      }
    } catch {
      /* arquivo ilegível: segue para a próxima fonte */
    }
  }
  const env = process.env.GEMINI_API_KEY?.trim()
  return env ? env : null
}

type RespostaToken = { ok: true; token: string } | { ok: false; erro: string }

function classificarErro(e: unknown): string {
  const anyE = e as { status?: number; message?: string }
  const msg = String(anyE?.message ?? '').toLowerCase()
  const status = anyE?.status
  if (msg.includes('prepayment') || msg.includes('credit') || msg.includes('billing')) return 'sem_credito'
  if (status === 429 || msg.includes('quota') || msg.includes('resource_exhausted')) return 'sem_credito'
  if (msg.includes('api key') || msg.includes('api_key') || status === 400 || status === 401 || status === 403) return 'chave_recusada'
  if (msg.includes('fetch failed') || msg.includes('enotfound') || msg.includes('network') || msg.includes('etimedout')) return 'sem_internet'
  return 'falha_token'
}

async function criarToken(): Promise<RespostaToken> {
  const chave = lerChave()
  if (!chave) return { ok: false, erro: 'sem_chave' }
  try {
    const client = new GoogleGenAI({ apiKey: chave, httpOptions: { apiVersion: 'v1beta' } })
    // Sem expireTime e sem newSessionExpireTime: o padrão do Google usa o relógio do Google
    // (armadilha do relógio atrasado, GEMINI-LIVE.md seção 8).
    const token = await client.authTokens.create({ config: { uses: 1 } })
    if (!token.name) return { ok: false, erro: 'falha_token' }
    return { ok: true, token: token.name }
  } catch (e) {
    return { ok: false, erro: classificarErro(e) }
  }
}

// ---------- posição da janela ----------
const arquivoPosicao = (): string => join(app.getPath('userData'), 'janela.json')

function posicaoInicial(): { x: number; y: number } {
  try {
    const p = JSON.parse(readFileSync(arquivoPosicao(), 'utf8')) as { x: number; y: number }
    if (Number.isFinite(p.x) && Number.isFinite(p.y)) {
      const visivel = screen.getAllDisplays().some((d) => {
        const a = d.workArea
        return p.x + LARGURA / 2 >= a.x && p.x + LARGURA / 2 <= a.x + a.width && p.y + 40 >= a.y && p.y + 40 <= a.y + a.height
      })
      if (visivel) return { x: Math.round(p.x), y: Math.round(p.y) }
    }
  } catch {
    /* primeira vez: canto inferior direito */
  }
  const a = screen.getPrimaryDisplay().workArea
  return { x: a.x + a.width - LARGURA - MARGEM, y: a.y + a.height - ALTURA - MARGEM }
}

let timerSalvar: NodeJS.Timeout | null = null
function salvarPosicao(): void {
  if (!win) return
  if (timerSalvar) clearTimeout(timerSalvar)
  timerSalvar = setTimeout(() => {
    if (!win) return
    const [x, y] = win.getPosition()
    try {
      writeFileSync(arquivoPosicao(), JSON.stringify({ x, y }))
    } catch {
      /* sem permissão de escrita: só não lembra */
    }
  }, 300)
}

// ---------- janela ----------
function criarJanela(): void {
  const { x, y } = posicaoInicial()
  win = new BrowserWindow({
    x,
    y,
    width: LARGURA,
    height: ALTURA,
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    hasShadow: false,
    resizable: false,
    movable: true,
    minimizable: false,
    maximizable: false,
    fullscreenable: false,
    skipTaskbar: true,
    alwaysOnTop: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  })
  win.setAlwaysOnTop(true, 'screen-saver')
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true })
  win.once('ready-to-show', () => win?.showInactive())
  win.on('moved', salvarPosicao)
  win.on('closed', () => {
    win = null
  })

  if (process.env['ELECTRON_RENDERER_URL']) win.loadURL(process.env['ELECTRON_RENDERER_URL'])
  else win.loadFile(join(__dirname, '../renderer/index.html'))
}

// ---------- arrastar (manual, para o clique na esfera continuar funcionando) ----------
let arrasto: { cx: number; cy: number; wx: number; wy: number } | null = null

function registrarIpc(): void {
  ipcMain.handle('jarvis:status', () => ({ temChave: !!lerChave() }))
  ipcMain.handle('jarvis:token', () => criarToken())
  ipcMain.handle('jarvis:mic', async () => {
    if (process.platform !== 'darwin') return true
    const st = systemPreferences.getMediaAccessStatus('microphone')
    if (st === 'granted') return true
    if (st === 'denied' || st === 'restricted') return false
    try {
      return await systemPreferences.askForMediaAccess('microphone')
    } catch {
      return false
    }
  })
  // Terminal e Claude Code (a confirmação por voz é conferida na janela antes de pedir 'digitar').
  ipcMain.handle('jarvis:ferramenta', async (_e, nome: string, args: Record<string, unknown>) => {
    try {
      const aba = typeof args?.aba === 'string' ? args.aba : undefined
      if (nome === 'listar_abas') return { abas: (await listarAbas(false)).map((a) => a.titulo) }
      if (nome === 'ler_terminal') {
        const r = await lerAba(aba)
        if (r) return r
        return { erro: 'Não sei qual aba. Pergunte qual delas.', abas: (await listarAbas(false)).map((a) => a.titulo) }
      }
      if (nome === 'ultima_resposta_claude') return ultimaRespostaClaude() ?? { erro: 'Não achei resposta do Claude Code.' }
      if (nome === 'achar_aba') {
        const a = await acharAba(aba)
        if (a) return { janela: a.janela, titulo: a.titulo }
        return { erro: 'Não sei qual aba. Pergunte qual delas.', abas: (await listarAbas(false)).map((x) => x.titulo) }
      }
      if (nome === 'digitar' && typeof args.janela === 'number' && typeof args.texto === 'string') {
        await digitar(args.janela, args.texto)
        return { ok: true }
      }
      return { erro: 'Ferramenta desconhecida.' }
    } catch (e) {
      const msg = String((e as Error)?.message ?? e)
      if (msg.includes('-1743') || msg.toLowerCase().includes('not authorized'))
        return { erro: 'Sem permissão para controlar o Terminal. Libere em Ajustes do Sistema > Privacidade e Segurança > Automação.' }
      return { erro: 'Falhou ao falar com o Terminal.' }
    }
  })
  ipcMain.on('jarvis:vigia', (_e, ligar: boolean) => {
    vigia?.parar()
    vigia = ligar ? criarVigia((ev) => win?.webContents.send('jarvis:aviso-vigia', ev)) : null
    // Notificações: só com a conversa ligada; com ela desligada nada é lido nem enviado.
    leitor?.parar()
    leitor = ligar ? criarLeitorNotificacoes(app.getAppPath(), (n) => win?.webContents.send('jarvis:notificacao', n)) : null
  })
  ipcMain.on('jarvis:uso', (_e, uso) => registrarUso(app.getAppPath(), uso))
  ipcMain.on('jarvis:drag-start', () => {
    if (!win) return
    const c = screen.getCursorScreenPoint()
    const [wx, wy] = win.getPosition()
    arrasto = { cx: c.x, cy: c.y, wx, wy }
  })
  ipcMain.on('jarvis:drag-move', () => {
    if (!win || !arrasto) return
    const c = screen.getCursorScreenPoint()
    win.setPosition(arrasto.wx + c.x - arrasto.cx, arrasto.wy + c.y - arrasto.cy)
  })
  ipcMain.on('jarvis:drag-end', () => {
    arrasto = null
    salvarPosicao()
  })
  ipcMain.on('jarvis:sair', () => app.quit())
  // Campo de digitar: a janela abre sem foco (showInactive), então pede o teclado.
  ipcMain.on('jarvis:focar', () => {
    if (!win) return
    if (process.platform === 'darwin') app.focus({ steal: true })
    win.focus()
  })
  ipcMain.on('jarvis:menu', () => {
    if (!win) return
    Menu.buildFromTemplate([{ label: 'Sair', click: () => app.quit() }]).popup({ window: win })
  })
}

function alternarVisibilidade(): void {
  if (!win) return
  if (win.isVisible()) win.hide()
  else {
    win.showInactive()
    win.setAlwaysOnTop(true, 'screen-saver')
  }
}

app.whenReady().then(() => {
  if (process.platform === 'darwin') app.dock?.hide()

  // Microfone liberado só para a própria janela.
  session.defaultSession.setPermissionRequestHandler((wc, permissao, callback) => {
    callback(permissao === 'media' && !!win && wc.id === win.webContents.id)
  })
  session.defaultSession.setPermissionCheckHandler((_wc, permissao) => permissao === 'media')

  registrarIpc()
  criarJanela()

  globalShortcut.register('Control+Alt+J', () => {
    if (win && !win.isVisible()) win.showInactive()
    win?.webContents.send('jarvis:alternar')
  })
  globalShortcut.register('Control+Alt+H', alternarVisibilidade)
})

app.on('will-quit', () => globalShortcut.unregisterAll())
app.on('window-all-closed', () => app.quit())
