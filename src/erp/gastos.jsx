import { useState } from 'react'
import { CATEGORIAS, METODOS, dia, fechaDia, mensajeError, pesos } from './datos'
import { Campo } from './comunes'

// Registra un gasto. Con ordenId queda ligado a esa reparación.
export function FormaGasto({ supabase, ordenId, inicial, alGuardar, alVolver }) {
  const [g, setG] = useState(() => ({
    id: crypto.randomUUID(), fecha: dia(Date.now()), categoria: ordenId ? 'piezas' : '', descripcion: '', proveedor: '', monto: '', metodo: 'efectivo', ...inicial,
  }))
  const [hoy] = useState(() => dia(Date.now()))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const poner = (c) => setG({ ...g, ...c })
  const valido = g.categoria && Number(g.monto) > 0 && g.fecha && (g.descripcion.trim() || g.categoria !== 'otro')

  async function guardar(e) {
    e.preventDefault()
    if (guardando) return
    setGuardando(true)
    setError('')
    const { error: fallo } = await supabase.from('gastos').insert({
      id: g.id, fecha: g.fecha, categoria: g.categoria, descripcion: g.descripcion.trim() || CATEGORIAS[g.categoria],
      proveedor: g.proveedor.trim() || null, monto: Number(g.monto), metodo: g.metodo, orden_id: ordenId || null,
    })
    setGuardando(false)
    // 23505: el mismo gasto ya se había guardado en un intento anterior
    if (fallo && fallo.code !== '23505') setError(mensajeError(fallo))
    else alGuardar()
  }

  return (
    <form className="erp-confirmar" onSubmit={guardar}>
      <div className="erp-dos">
        {!ordenId && (
          <Campo id="gasto-categoria" t="Tipo de gasto">
            <select autoFocus value={g.categoria} onChange={(e) => poner({ categoria: e.target.value })}>
              <option value="">Elige uno</option>
              {Object.entries(CATEGORIAS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
            </select>
          </Campo>
        )}
        <Campo id="gasto-monto" t={ordenId ? 'Costo' : 'Monto'}>
          <input type="number" inputMode="decimal" min="0" step="any" value={g.monto} onChange={(e) => poner({ monto: e.target.value })} />
        </Campo>
        <Campo id="gasto-descripcion" t={ordenId ? 'Pieza o gasto' : 'Descripción'}>
          <input value={g.descripcion} onChange={(e) => poner({ descripcion: e.target.value })} />
        </Campo>
        <Campo id="gasto-metodo" t="Pagaste con">
          <select value={g.metodo} onChange={(e) => poner({ metodo: e.target.value })}>
            {Object.entries(METODOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </Campo>
        <Campo id="gasto-fecha" t="Fecha">
          <input type="date" max={hoy} value={g.fecha} onChange={(e) => poner({ fecha: e.target.value })} />
        </Campo>
        {g.categoria !== 'retiro' && (
          <Campo id="gasto-proveedor" t="Proveedor (opcional)">
            <input value={g.proveedor} onChange={(e) => poner({ proveedor: e.target.value })} />
          </Campo>
        )}
      </div>
      {error && <p className="erp-error erp-aviso" role="alert">{error}</p>}
      <div className="erp-acciones">
        <button type="submit" className="erp-boton" disabled={guardando || !valido}>{g.categoria === 'retiro' ? 'Guardar retiro' : 'Guardar gasto'}</button>
        <button type="button" className="erp-boton secundario" onClick={alVolver}>Volver</button>
      </div>
    </form>
  )
}

export function ListaGastos({ supabase, gastos, alCambiar }) {
  const [anular, setAnular] = useState(null)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  async function confirmar(e) {
    e.preventDefault()
    setGuardando(true)
    setError('')
    const { error: fallo } = await supabase.from('gastos').update({ anulado: true, motivo_anulacion: anular.motivo.trim() }).eq('id', anular.id)
    setGuardando(false)
    if (fallo) setError(mensajeError(fallo))
    else {
      setAnular(null)
      alCambiar()
    }
  }

  return (
    <>
      <ul className="erp-lista compacta">
        {gastos.map((g) => (
          <li key={g.id}>
            <div>
              <span className={g.anulado ? 'erp-tachado' : ''}>{g.descripcion}</span>
              <span className="erp-tenue">
                {[fechaDia(g.fecha), CATEGORIAS[g.categoria], METODOS[g.metodo], g.proveedor].filter(Boolean).join(' · ')}
                {g.folio && <> · <a className="erp-enlace" href={`#/orden/${g.orden_id}`}>{g.folio}</a></>}
                {g.anulado && ` · Anulado: ${g.motivo_anulacion}`}
              </span>
            </div>
            <div className="erp-derecha">
              <b className={g.anulado ? 'erp-tachado' : ''}>{pesos(g.monto)}</b>
              {!g.anulado && anular?.id !== g.id && <button type="button" className="erp-enlace" aria-label={`Anular ${g.descripcion}`} onClick={() => setAnular({ id: g.id, nombre: g.descripcion, motivo: '' })}>Anular</button>}
            </div>
          </li>
        ))}
      </ul>
      {anular && (
        <form className="erp-confirmar" onSubmit={confirmar}>
          <Campo id="gasto-motivo" t={`¿Por qué anulas "${anular.nombre}"?`}>
            <input autoFocus value={anular.motivo} onChange={(e) => setAnular({ ...anular, motivo: e.target.value })} />
          </Campo>
          {error && <p className="erp-error erp-aviso" role="alert">{error}</p>}
          <div className="erp-acciones">
            <button type="submit" className="erp-boton" disabled={guardando || !anular.motivo.trim()}>Anular gasto</button>
            <button type="button" className="erp-boton secundario" onClick={() => setAnular(null)}>Volver</button>
          </div>
        </form>
      )}
    </>
  )
}
