import { useEffect, useRef, useState } from 'react'
import { Jarvis, mensagemErro, type Estado } from './voz'

const ROTULO: Record<Estado, string> = {
  parado: 'Pronto',
  conectando: 'Conectando…',
  ouvindo: 'Ouvindo…',
  falando: 'Jarvis falando · voz em tempo real'
}

const cauda = (s: string, n = 160): string => (s.length > n ? '…' + s.slice(-n).trimStart() : s)

export default function App(): React.JSX.Element {
  const [estado, setEstado] = useState<Estado>('parado')
  const [aviso, setAviso] = useState<string | null>(null)
  const [voce, setVoce] = useState('')
  const [ele, setEle] = useState('')
  const [digitando, setDigitando] = useState(false)
  const [texto, setTexto] = useState('')
  const campoRef = useRef<HTMLInputElement>(null)

  const abrirCampo = (): void => {
    const abrir = !digitando
    setDigitando(abrir)
    if (abrir) {
      window.jarvis.focar()
      setTimeout(() => campoRef.current?.focus(), 50)
    }
  }
  const enviar = (): void => {
    const t = texto.trim()
    if (!t) return
    setTexto('')
    void jarvisRef.current?.escrever(t)
  }
  const esferaRef = useRef<HTMLDivElement>(null)
  const jarvisRef = useRef<Jarvis | null>(null)
  const estadoRef = useRef<Estado>('parado')

  if (!jarvisRef.current) {
    jarvisRef.current = new Jarvis({
      onEstado: (e) => {
        estadoRef.current = e
        setEstado(e)
      },
      onAviso: setAviso,
      onFala: (quem, texto, novo) => {
        const set = quem === 'voce' ? setVoce : setEle
        set((t) => (novo ? texto : t + texto).replace(/\s+/g, ' ').trimStart())
        if (quem === 'voce' && novo) setEle('')
      }
    })
  }

  // Situação inicial: avisa logo se a chave não existe.
  useEffect(() => {
    window.jarvis.status().then((s) => {
      if (!s.temChave) setAviso(mensagemErro('sem_chave'))
    })
  }, [])

  // Atalho global Control+Option+J.
  useEffect(() => window.jarvis.onAlternar(() => void jarvisRef.current?.alternar()), [])

  // Laço de animação: brilho e pulso a partir do volume, sem re-render do React.
  useEffect(() => {
    let raf = 0
    let suave = 0
    const passo = (): void => {
      const j = jarvisRef.current!
      const atual = estadoRef.current
      if (atual === 'ouvindo' || atual === 'falando') {
        const fala = j.falando()
        const novo: Estado = fala ? 'falando' : 'ouvindo'
        if (novo !== atual) {
          estadoRef.current = novo
          setEstado(novo)
        }
      }
      j.nivelMic *= 0.92
      const alvo =
        estadoRef.current === 'falando' ? j.nivelSaida() : estadoRef.current === 'ouvindo' ? j.nivelMic * 0.8 : 0
      suave += (alvo - suave) * (alvo > suave ? 0.45 : 0.12)
      esferaRef.current?.style.setProperty('--nivel', suave.toFixed(3))
      raf = requestAnimationFrame(passo)
    }
    raf = requestAnimationFrame(passo)
    return () => cancelAnimationFrame(raf)
  }, [])

  // Clique liga/desliga; arrastar move a janela.
  const toque = useRef<{ x: number; y: number; moveu: boolean } | null>(null)
  const aoPressionar = (e: React.PointerEvent): void => {
    if (e.button !== 0) return
    ;(e.target as Element).setPointerCapture(e.pointerId)
    toque.current = { x: e.screenX, y: e.screenY, moveu: false }
    window.jarvis.arrastarInicio()
  }
  const aoMover = (e: React.PointerEvent): void => {
    const t = toque.current
    if (!t) return
    if (!t.moveu && Math.hypot(e.screenX - t.x, e.screenY - t.y) > 4) t.moveu = true
    if (t.moveu) window.jarvis.arrastarMover()
  }
  const aoSoltar = (): void => {
    const t = toque.current
    toque.current = null
    window.jarvis.arrastarFim()
    if (t && !t.moveu) void jarvisRef.current?.alternar()
  }

  return (
    <div
      className="group relative flex h-screen w-screen select-none flex-col items-center justify-start pt-2"
      onContextMenu={(e) => {
        e.preventDefault()
        window.jarvis.menu()
      }}
    >
      <button
        type="button"
        title="Fechar o Jarvis"
        aria-label="Fechar o Jarvis"
        onClick={() => window.jarvis.sair()}
        className="absolute right-3 top-3 z-10 flex h-7 w-7 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white/70 opacity-40 shadow-lg backdrop-blur-md transition hover:bg-red-500/80 hover:text-white group-hover:opacity-100"
      >
        <svg width="10" height="10" viewBox="0 0 10 10" aria-hidden>
          <path d="M1 1l8 8M9 1l-8 8" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
        </svg>
      </button>

      <div
        ref={esferaRef}
        data-estado={estado}
        className="esfera"
        onPointerDown={aoPressionar}
        onPointerMove={aoMover}
        onPointerUp={aoSoltar}
        onPointerCancel={aoSoltar}
      >
        <div className="esfera-brilho" />
        <div className="esfera-anel" />
        <div className="esfera-tracos" />
        <div className="esfera-miolo">
          <svg viewBox="0 0 200 200" className="nucleo-ticks" aria-hidden>
            {Array.from({ length: 72 }, (_, i) => (
              <line key={i} x1="100" y1="14" x2="100" y2={i % 6 === 0 ? 30 : 22} transform={`rotate(${i * 5} 100 100)`} />
            ))}
          </svg>
          <svg viewBox="0 0 200 200" className="nucleo-arcos" aria-hidden>
            <circle cx="100" cy="100" r="58" strokeDasharray="70 21" />
          </svg>
          <svg viewBox="0 0 200 200" className="nucleo-arcos2" aria-hidden>
            <circle cx="100" cy="100" r="44" strokeDasharray="8 6" />
          </svg>
          <div className="nucleo" />
        </div>
      </div>

      <div className="mt-1 flex items-center gap-2">
      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-black/60 px-3.5 py-1.5 text-[12px] font-medium text-violet-100 shadow-lg backdrop-blur-md">
        <svg width="16" height="12" viewBox="0 0 16 12" className={estado === 'falando' ? 'onda ativa' : 'onda'} aria-hidden>
          {[1, 4, 7, 10, 13].map((x, i) => (
            <rect key={x} x={x} y={2} width="2" height="8" rx="1" style={{ animationDelay: `${i * 0.12}s` }} />
          ))}
        </svg>
        <span>{ROTULO[estado]}</span>
      </div>
      <button
        type="button"
        title={digitando ? 'Fechar o campo de texto' : 'Digitar para o Jarvis'}
        aria-label="Digitar para o Jarvis"
        onClick={abrirCampo}
        className={`flex h-[30px] w-[30px] items-center justify-center rounded-full border shadow-lg backdrop-blur-md transition ${digitando ? 'border-violet-300/60 bg-violet-600/80 text-white' : 'border-white/10 bg-black/60 text-violet-100 hover:bg-violet-600/60'}`}
      >
        <svg width="16" height="12" viewBox="0 0 16 12" fill="none" stroke="currentColor" strokeWidth="1.2" aria-hidden>
          <rect x="0.6" y="0.6" width="14.8" height="10.8" rx="2" />
          <path d="M3 3.5h1M6 3.5h1M9 3.5h1M12 3.5h1M3 6h1M6 6h1M9 6h1M12 6h1M4.5 8.5h7" strokeLinecap="round" />
        </svg>
      </button>
      </div>

      {digitando && (
        <form
          className="mt-2 flex w-[330px] items-center gap-1.5 rounded-full border border-white/15 bg-black/70 py-1 pl-3.5 pr-1 shadow-lg backdrop-blur-md"
          onSubmit={(e) => {
            e.preventDefault()
            enviar()
          }}
        >
          <input
            ref={campoRef}
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setDigitando(false)
            }}
            placeholder="Escreva para o Jarvis…"
            className="min-w-0 flex-1 select-text bg-transparent text-[12.5px] text-white placeholder:text-white/40 outline-none"
          />
          <button
            type="submit"
            title="Enviar (Enter)"
            disabled={!texto.trim()}
            className="flex h-6 w-6 items-center justify-center rounded-full bg-violet-600 text-white transition hover:bg-violet-500 disabled:opacity-30"
          >
            <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" strokeWidth="1.6" aria-hidden>
              <path d="M5.5 9.5v-8M2 5l3.5-3.5L9 5" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          </button>
        </form>
      )}

      <div className="mt-2 flex w-[330px] flex-col gap-1 text-center text-[12.5px] leading-snug">
        {aviso && (
          <p className="rounded-xl bg-black/65 px-3 py-1.5 text-amber-200 backdrop-blur-md">{aviso}</p>
        )}
        {!aviso && voce && (
          <p className="line-clamp-2 rounded-xl bg-black/55 px-3 py-1 text-white/80 backdrop-blur-md">
            <span className="text-violet-300">Você:</span> {cauda(voce)}
          </p>
        )}
        {!aviso && ele && (
          <p className="line-clamp-3 rounded-xl bg-black/55 px-3 py-1 text-white backdrop-blur-md">
            <span className="text-violet-300">Jarvis:</span> {cauda(ele, 220)}
          </p>
        )}
      </div>
    </div>
  )
}
