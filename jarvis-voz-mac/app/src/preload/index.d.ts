export interface JarvisApiWeb {
  status(): Promise<{ temChave: boolean }>
  pedirMicrofone(): Promise<boolean>
  pedirToken(): Promise<{ ok: true; token: string } | { ok: false; erro: string }>
  arrastarInicio(): void
  arrastarMover(): void
  arrastarFim(): void
  menu(): void
  sair(): void
  focar(): void
  ferramenta(nome: string, args: Record<string, unknown>): Promise<Record<string, unknown>>
  vigia(ligar: boolean): void
  onAvisoVigia(cb: (e: { aba: string; tipo: string; trecho: string }) => void): () => void
  registrarUso(uso: { entrada: number; saida: number; total: number; inicio: string }): void
  onNotificacao(cb: (n: { texto: string; resumo?: boolean }) => void): () => void
  onAlternar(cb: () => void): () => void
}

declare global {
  interface Window {
    jarvis: JarvisApiWeb
  }
}
