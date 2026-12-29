import { useEffect, useState } from 'react'
import { fecha, mensajeError, vigencia } from './datos'

export default function Garantias({ supabase }) {
  const [lista, setLista] = useState(null)
  const [error, setError] = useState('')
  const [ahora] = useState(() => Date.now())

  useEffect(() => {
    let activo = true
    supabase
      .from('garantias')
      .select('id, folio, fecha_limite, orden:ordenes_servicio!garantias_orden_servicio_id_fkey!inner(id, origen, nombre_cliente, marca, modelo, servicio), garantia_reclamos(id, estado, descripcion, orden_id, creado_en)')
      .eq('orden.origen', 'erp')
      .order('fecha_limite')
      .then(({ data, error: e }) => {
        if (!activo) return
        if (e) setError(mensajeError(e))
        else setLista(data)
      })
    return () => {
      activo = false
    }
  }, [supabase])

  if (error) return <p className="erp-error" role="alert">{error}</p>
  if (!lista) return <p className="erp-tenue">Cargando…</p>
  const abierto = (g) => g.garantia_reclamos.find((r) => r.estado === 'abierto')
  const reclamos = lista.filter(abierto)
  const vigentes = lista.filter((g) => !abierto(g) && new Date(g.fecha_limite) >= ahora)

  return (
    <>
      <div className="erp-titulo"><h1>Garantías</h1></div>
      <section>
        <h2>Reclamos por resolver</h2>
        {reclamos.length === 0 && <p className="erp-tenue">No hay reclamos pendientes.</p>}
        <ul className="erp-lista">
          {reclamos.map((g) => (
            <Fila key={g.id} g={g} detalle={abierto(g).descripcion}>
              <span className="erp-alerta">{abierto(g).orden_id ? 'Equipo en taller' : 'Falta recibir el equipo'}</span>
            </Fila>
          ))}
        </ul>
      </section>
      <section>
        <h2>Vigentes</h2>
        {vigentes.length === 0 && <p className="erp-tenue">No hay garantías vigentes. Se crean solas al entregar un equipo.</p>}
        <ul className="erp-lista">
          {vigentes.map((g) => (
            <Fila key={g.id} g={g} detalle={g.orden.servicio}>
              <span>{vigencia(g.fecha_limite, ahora)}</span>
              <span className="erp-tenue">{fecha(g.fecha_limite)}</span>
            </Fila>
          ))}
        </ul>
      </section>
    </>
  )
}

function Fila({ g, detalle, children }) {
  return (
    <li>
      <div>
        <a className="erp-principal" href={`#/orden/${g.orden.id}`}>{g.orden.marca} {g.orden.modelo}</a>
        <span>{g.orden.nombre_cliente}{detalle ? ` · ${detalle}` : ''}</span>
        <span className="erp-tenue">{g.folio}</span>
      </div>
      <div className="erp-derecha">{children}</div>
    </li>
  )
}
