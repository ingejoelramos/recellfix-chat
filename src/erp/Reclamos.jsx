import { useState } from 'react'
import { fecha, vigencia } from './datos'
import { Campo } from './comunes'

const TIPOS = { pieza: 'Falla de la pieza', mano_obra: 'Falla de la instalación' }

// En la orden original: vigencia, reclamos anteriores y registro de uno nuevo
export function Garantia({ supabase, garantia, reclamos, hacer, ocupado }) {
  const [ahora] = useState(() => Date.now())
  const [nuevo, setNuevo] = useState(null)
  const abierto = reclamos.some((r) => r.estado === 'abierto')
  const vigente = new Date(garantia.fecha_limite) >= ahora

  async function guardar(e) {
    e.preventDefault()
    const fila = { garantia_id: garantia.id, descripcion: nuevo.descripcion.trim(), tipo: nuevo.tipo || null }
    if (await hacer(supabase.from('garantia_reclamos').insert(fila))) setNuevo(null)
  }

  return (
    <section>
      <h2>Garantía</h2>
      <p className={vigente ? '' : 'erp-tenue'}>{vigencia(garantia.fecha_limite, ahora)} · {vigente ? 'hasta' : 'venció'} el {fecha(garantia.fecha_limite)}</p>
      {reclamos.map((r) => <Reclamo key={r.id} r={r} supabase={supabase} hacer={hacer} ocupado={ocupado} />)}
      {vigente && !abierto && !nuevo && (
        <button type="button" className="erp-boton secundario" onClick={() => setNuevo({ descripcion: '', tipo: '' })}>Registrar reclamo</button>
      )}
      {nuevo && (
        <form className="erp-confirmar" onSubmit={guardar}>
          <Campo id="reclamo" t="¿Qué falla reporta el cliente?">
            <textarea rows="2" autoFocus value={nuevo.descripcion} onChange={(e) => setNuevo({ ...nuevo, descripcion: e.target.value })} />
          </Campo>
          <Tipo v={nuevo.tipo} al={(tipo) => setNuevo({ ...nuevo, tipo })} />
          <div className="erp-acciones">
            <button type="submit" className="erp-boton" disabled={ocupado || !nuevo.descripcion.trim()}>Guardar reclamo</button>
            <button type="button" className="erp-boton secundario" onClick={() => setNuevo(null)}>Volver</button>
          </div>
        </form>
      )}
    </section>
  )
}

function Tipo({ v, al }) {
  return (
    <Campo id="tipo-reclamo" t="Tipo de falla">
      <select value={v} onChange={(e) => al(e.target.value)}>
        <option value="">Por revisar</option>
        {Object.entries(TIPOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
      </select>
    </Campo>
  )
}

const TITULOS = { abierto: 'Reclamo por resolver', aprobado: 'Reclamo aprobado', rechazado: 'Reclamo rechazado' }

export function Reclamo({ r, supabase, hacer, ocupado, enTaller = false }) {
  const [f, setF] = useState(null)
  const actualizar = (cambios) => hacer(supabase.from('garantia_reclamos').update(cambios).eq('id', r.id))

  async function resolver(e) {
    e.preventDefault()
    if (await actualizar({ estado: f.estado, tipo: f.tipo || null, resolucion: f.resolucion.trim() || null })) setF(null)
  }
  const abrir = (estado) => setF({ estado, tipo: r.tipo || '', resolucion: r.resolucion || '' })

  return (
    <div className="erp-confirmar">
      <p>
        <b className={r.estado === 'abierto' ? 'erp-alerta' : ''}>{TITULOS[r.estado]}</b> <span className="erp-tenue">{fecha(r.creado_en)}</span><br />
        {r.descripcion}
        {r.tipo && <><br /><span className="erp-tenue">{TIPOS[r.tipo]}</span></>}
        {r.resolucion && <><br />Resolución: {r.resolucion}</>}
      </p>
      {f ? (
        <form onSubmit={resolver}>
          <Tipo v={f.tipo} al={(tipo) => setF({ ...f, tipo })} />
          <Campo id="resolucion" t={f.estado === 'rechazado' ? 'Motivo del rechazo' : 'Qué se hará (opcional)'} ayuda={f.estado === 'rechazado' ? 'Alex puede decirle este motivo al cliente.' : ''}>
            <textarea rows="2" autoFocus value={f.resolucion} onChange={(e) => setF({ ...f, resolucion: e.target.value })} />
          </Campo>
          <div className="erp-acciones">
            <button type="submit" className="erp-boton" disabled={ocupado || (f.estado === 'rechazado' && !f.resolucion.trim())}>{f.estado === 'rechazado' ? 'Rechazar reclamo' : 'Aprobar reclamo'}</button>
            <button type="button" className="erp-boton secundario" onClick={() => setF(null)}>Volver</button>
          </div>
        </form>
      ) : (
        <div className="erp-acciones">
          {r.estado === 'abierto' && !r.orden_id && <a className="erp-boton" href={`#/recepcion/garantia-${r.id}`}>Recibir equipo</a>}
          {r.estado === 'abierto' && (
            <>
              <button type="button" className="erp-boton secundario" onClick={() => abrir('aprobado')}>Aprobar</button>
              <button type="button" className="erp-boton secundario" onClick={() => abrir('rechazado')}>Rechazar</button>
            </>
          )}
          {r.orden_id && !enTaller && <a className="erp-enlace" href={`#/orden/${r.orden_id}`}>Ver orden de garantía</a>}
        </div>
      )}
    </div>
  )
}
