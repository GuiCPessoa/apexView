import type { ReactNode } from 'react'
import { helmetUrl, tierName, tierOf, fmtNum, type Profile, type TeamEntry } from '../lib/bolao'
import { driverPhotoUrl, teamLogoUrl } from '../lib/h2h'
import { t } from '../lib/i18n'

/** Rosto do piloto num círculo com a cor da equipe. */
export function Face({ code, color, size }: { code: string; color?: string; size?: number }) {
  return (
    <span className="bl-face" style={{ ['--c' as string]: color ?? '#444', ...(size ? { width: size, height: size } : {}) }}>
      <img src={driverPhotoUrl(code)} alt="" loading="lazy" onError={(e) => (e.currentTarget.style.visibility = 'hidden')} />
    </span>
  )
}

/** Logo da equipe (pela chave do Bolão, igual à do site). */
export function TeamLogo({ team }: { team: Pick<TeamEntry, 'key' | 'name'> }) {
  const url = teamLogoUrl(team.name) ?? teamLogoUrl(team.key)
  return url ? <img src={url} alt="" loading="lazy" /> : <b>{team.name.slice(0, 3).toUpperCase()}</b>
}

/** Capacete (nível ou especial). */
export function Helmet({ k, size = 24, locked = false, title }: { k: string; size?: number; locked?: boolean; title?: string }) {
  return <img className={`bl-helmet${locked ? ' locked' : ''}`} src={helmetUrl(k)} width={size} height={size} alt={title ?? ''} title={title} loading="lazy" />
}

/** Capacete do nível pela pontuação da conta. */
export function TierHelmet({ pts, size }: { pts: number; size?: number }) {
  const tier = tierOf(pts)
  return <Helmet k={tier.key} size={size} title={`${tierName(tier)} · ${fmtNum(pts)} ${t('pts na conta', 'account pts')}`} />
}

/** Foto do jogador ou a inicial na cor escolhida. */
export function Avatar({ profile, nick, color, size = 26 }: { profile?: Profile | null; nick: string; color?: string; size?: number }) {
  const bg = profile?.color ?? color ?? '#f5c400'
  return (
    <i className="bl-avatar" style={{ background: bg, width: size, height: size, fontSize: Math.round(size * 0.45) }} aria-hidden="true">
      {profile?.photo ? <img src={profile.photo} alt="" /> : (nick[0] ?? '?').toUpperCase()}
    </i>
  )
}


/** Cartão no estilo do site, com as colunas do Bolão (grade de 12). */
export function BCard({ title, aside, span, className, children }: { title: string; aside?: ReactNode; span?: number; className?: string; children: ReactNode }) {
  return (
    <section className={`card bl-card${span ? ` bl-s${span}` : ''}${className ? ` ${className}` : ''}`}>
      <header className="card-head">
        <h2>{title}</h2>
        {aside != null && <div className="card-aside">{aside}</div>}
      </header>
      {children}
    </section>
  )
}

/** Convite para entrar (quem não está logado vê tudo, mas não palpita). */
export function LoginCard({ onLogin, title, text }: { onLogin: () => void; title?: string; text?: string }) {
  return (
    <div className="bl-login-card">
      <div>
        <b>{title ?? t('Entre para palpitar', 'Sign in to play')}</b>
        <span>{text ?? t('Só pedimos um apelido para o ranking. O ranking e os resultados ficam abertos para todos.', 'We only ask for a nickname for the ranking. Rankings and results are open to everyone.')}</span>
      </div>
      <button type="button" className="bl-google" onClick={onLogin}>
        <b>G</b> {t('Entrar com Google', 'Sign in with Google')}
      </button>
    </div>
  )
}

