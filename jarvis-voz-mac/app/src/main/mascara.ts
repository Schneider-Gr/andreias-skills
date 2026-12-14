// Tira do texto o que parece segredo antes de ir para o Google.
const CONTEXTO_CODIGO = /(c[oó]digo|code|verifica|token|senha|otp|pin|2fa|autentica)/i

export function mascarar(t: string): string {
  let r = t
    .replace(/\b(sk|pk|rk)[-_][A-Za-z0-9_-]{16,}/g, '[chave]')
    .replace(/\bAIza[0-9A-Za-z_-]{20,}/g, '[chave]')
    .replace(/\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]*/g, '[token]')
    .replace(/\b(gh[pousr]|github_pat|xox[abp]|vercel|sbp)_[A-Za-z0-9_]{16,}/g, '[chave]')
    .replace(/\b[A-Fa-f0-9]{32,}\b/g, '[hash]')
    .replace(/([A-Z0-9_]*(KEY|TOKEN|SECRET|PASSWORD|SENHA)[A-Z0-9_]*\s*[=:]\s*)\S+/gi, '$1[oculto]')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
    .replace(/(R\$|US\$|€)\s?\d[\d.,]*/g, '[valor]')
  // Código de verificação: número de 4 a 8 dígitos (ou 123-456) em texto que fala de código/senha.
  if (CONTEXTO_CODIGO.test(r)) r = r.replace(/\b\d{3}[- ]?\d{3}\b|\b\d{4,8}\b/g, '[código]')
  return r
}
