import { contextBridge, ipcRenderer } from 'electron'

const api = {
  status: (): Promise<{ temChave: boolean }> => ipcRenderer.invoke('jarvis:status'),
  pedirMicrofone: (): Promise<boolean> => ipcRenderer.invoke('jarvis:mic'),
  pedirToken: (): Promise<{ ok: true; token: string } | { ok: false; erro: string }> => ipcRenderer.invoke('jarvis:token'),
  arrastarInicio: (): void => ipcRenderer.send('jarvis:drag-start'),
  arrastarMover: (): void => ipcRenderer.send('jarvis:drag-move'),
  arrastarFim: (): void => ipcRenderer.send('jarvis:drag-end'),
  menu: (): void => ipcRenderer.send('jarvis:menu'),
  sair: (): void => ipcRenderer.send('jarvis:sair'),
  focar: (): void => ipcRenderer.send('jarvis:focar'),
  ferramenta: (nome: string, args: Record<string, unknown>): Promise<Record<string, unknown>> =>
    ipcRenderer.invoke('jarvis:ferramenta', nome, args),
  vigia: (ligar: boolean): void => ipcRenderer.send('jarvis:vigia', ligar),
  onAvisoVigia: (cb: (e: { aba: string; tipo: string; trecho: string }) => void): (() => void) => {
    const h = (_: unknown, e: { aba: string; tipo: string; trecho: string }): void => cb(e)
    ipcRenderer.on('jarvis:aviso-vigia', h)
    return () => ipcRenderer.removeListener('jarvis:aviso-vigia', h)
  },
  registrarUso: (uso: { entrada: number; saida: number; total: number; inicio: string }): void => ipcRenderer.send('jarvis:uso', uso),
  onNotificacao: (cb: (n: { texto: string; resumo?: boolean }) => void): (() => void) => {
    const h = (_: unknown, n: { texto: string; resumo?: boolean }): void => cb(n)
    ipcRenderer.on('jarvis:notificacao', h)
    return () => ipcRenderer.removeListener('jarvis:notificacao', h)
  },
  onAlternar: (cb: () => void): (() => void) => {
    const h = (): void => cb()
    ipcRenderer.on('jarvis:alternar', h)
    return () => ipcRenderer.removeListener('jarvis:alternar', h)
  }
}

contextBridge.exposeInMainWorld('jarvis', api)

export type JarvisApi = typeof api
