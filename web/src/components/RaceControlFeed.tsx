import { memo, useMemo, useState } from 'react'
import { RC_KINDS, DEFAULT_RC_KINDS, countByKind, flagClass, visibleMessages, type RcKind } from '../lib/raceControl'
import type { RaceControlMessage } from '../types/data'
import { t } from '../lib/i18n'

interface Props {
  messages: RaceControlMessage[]
  /** Só as primeiras `count` mensagens (as que já saíram no replay, de `countUntil`). null = todas. */
  count: number | null
  /** Rótulo de horário de cada mensagem (relógio da prova no replay, hora local no ao vivo). */
  formatTime: (m: RaceControlMessage) => string
  /** Clique numa mensagem (o replay pula para o instante dela). */
  onPick?: (m: RaceControlMessage) => void
  focus: string[]
  onToggle: (driver: string) => void
  teamColors: ReadonlyMap<string, string | null>
}

/**
 * Feed completo da direção de prova, com filtros por tipo e o piloto citado clicável.
 * Memoizado: com props estáveis, só redesenha quando sai uma mensagem nova (não a cada quadro do replay).
 */
export default memo(function RaceControlFeed({ messages, count, formatTime, onPick, focus, onToggle, teamColors }: Props) {
  const [kinds, setKinds] = useState<ReadonlySet<RcKind>>(DEFAULT_RC_KINDS)
  const counts = useMemo(() => countByKind(messages, count), [messages, count])
  const shown = useMemo(() => visibleMessages(messages, count, kinds), [messages, count, kinds])

  const toggle = (kind: RcKind) =>
    setKinds((cur) => {
      const next = new Set(cur)
      if (next.has(kind)) next.delete(kind)
      else next.add(kind)
      return next
    })

  return (
    <>
      <div className="rc-filters" role="group" aria-label={t('Tipos de mensagem', 'Message types')}>
        {RC_KINDS.filter((k) => counts[k.kind] > 0 || kinds.has(k.kind)).map((k) => (
          <button
            key={k.kind}
            className={`chip ${kinds.has(k.kind) ? 'on' : ''}`}
            aria-pressed={kinds.has(k.kind)}
            onClick={() => toggle(k.kind)}
          >
            {k.label} <span className="muted">{counts[k.kind]}</span>
          </button>
        ))}
      </div>
      <ol className="rc-list" aria-live="polite">
        {shown.length === 0 && (
          <li className="muted">{messages.length === 0 ? t('Nenhuma mensagem ainda.', 'No messages yet.') : t('Nenhuma mensagem com estes filtros.', 'No messages match these filters.')}</li>
        )}
        {shown.map((m, i) => {
          const about = m.driver != null && focus.includes(m.driver)
          return (
            <li
              key={`${m.time}-${m.message}`}
              className={`${i === 0 && count != null ? 'latest' : ''} ${about ? 'focused' : ''} ${onPick ? 'pickable' : ''}`}
              onClick={onPick ? () => onPick(m) : undefined}
              title={onPick ? t('Ir para este momento do replay', 'Jump to this moment in the replay') : undefined}
            >
              <span className="rc-meta">
                {formatTime(m)}
                {m.lap ? ` · ${t('V', 'L')}${m.lap}` : ''}
              </span>
              {m.flag && <span className={`rc-flag ${flagClass(m.flag)}`}>{m.flag}</span>}
              {m.status && !m.flag && <span className="rc-flag">{m.status}</span>}
              {m.driver && (
                <button
                  className={`rc-driver ${about ? 'on' : ''}`}
                  onClick={(e) => {
                    e.stopPropagation()
                    onToggle(m.driver!)
                  }}
                  title={t('Pôr o piloto em foco', 'Focus on this driver')}
                >
                  <i style={{ background: teamColors.get(m.driver) ?? 'var(--muted)' }} />
                  {m.driver}
                </button>
              )}
              <span className="rc-text">{m.message}</span>
            </li>
          )
        })}
      </ol>
    </>
  )
})
