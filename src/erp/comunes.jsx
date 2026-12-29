import { SERVICIOS, pesos } from './datos'

export function Campo({ id, t, e, ayuda, children }) {
  return (
    <div className="erp-campo" id={`campo-${id}`}>
      <label>
        <span>{t}</span>
        {children}
      </label>
      {ayuda && <small>{ayuda}</small>}
      {e && <p className="erp-error">{e}</p>}
    </div>
  )
}

export function TresOpciones({ id, t, v, e, al }) {
  return (
    <div className="erp-campo" id={`campo-${id}`} role="group" aria-label={t}>
      <span>{t}</span>
      <div className="erp-segmento">
        {[[true, 'Sí'], [false, 'No'], [null, 'No se revisó']].map(([valor, texto]) => (
          <button key={texto} type="button" aria-pressed={v === valor} onClick={() => al(valor)}>{texto}</button>
        ))}
      </div>
      {e && <p className="erp-error">{e}</p>}
    </div>
  )
}

export function ListaPrecios({ precios, elegidos, al }) {
  if (precios.length === 0) return null
  return (
    <>
      <p className="erp-tenue">Precios de tu lista. Toca uno para agregarlo.</p>
      <div className="erp-chips precios">
        {precios.map((p) => (
          <button key={p.id} type="button" aria-pressed={elegidos.includes(p.id)} onClick={() => al(p)}>
            {SERVICIOS[p.categoria]}{p.calidad ? ` · ${p.calidad}` : ''} <b>{pesos(p.precio)}</b>
            <small>{p.modelo}</small>
          </button>
        ))}
      </div>
    </>
  )
}
