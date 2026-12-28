import { useEffect, useState } from 'react'
import { CERRADOS, ESTADOS, datosFaltantes, dia, fecha, hora, mensajeError, pesos, serviciosDeCita, telefonoLegible } from './datos'

export default function Tablero({ supabase }) {
  const [ordenes, setOrdenes] = useState(null)
  const [citas, setCitas] = useState([])
  const [error, setError] = useState('')
  const [hoy, setHoy] = useState('')

  useEffect(() => {
    let activo = true
    async function cargar() {
      const [o, c] = await Promise.all([
        supabase
          .from('ordenes_servicio')
          .select('id, folio, nombre_cliente, numero_whatsapp, marca, modelo, servicio, estado, saldo_pendiente, fecha_recepcion, enciende, imei, color')
          .eq('origen', 'erp')
          .not('estado', 'in', `(${CERRADOS.join(',')})`)
          .order('fecha_recepcion', { ascending: false }),
        supabase
          .from('citas_agendadas')
          .select('id, nombre_cliente, numero_whatsapp, marca, modelo, servicios, fecha_hora_cita, tipo_servicio')
          .eq('estado', 'pendiente')
          .order('fecha_hora_cita', { ascending: true }),
      ])
      if (!activo) return
      const fallo = o.error || c.error
      setError(fallo ? mensajeError(fallo) : '')
      if (!fallo) {
        setOrdenes(o.data)
        setCitas(c.data)
        setHoy(dia(Date.now()))
      }
    }
    cargar()
    const alVolver = () => document.visibilityState === 'visible' && cargar()
    document.addEventListener('visibilitychange', alVolver)
    return () => {
      activo = false
      document.removeEventListener('visibilitychange', alVolver)
    }
  }, [supabase])

  const lista = ordenes || []
  const listos = lista.filter((o) => ['listo_para_entrega', 'entrega_agendada'].includes(o.estado)).length
  const porCobrar = lista.reduce((t, o) => t + Number(o.saldo_pendiente || 0), 0)

  return (
    <>
      <div className="erp-titulo">
        <h1>Taller</h1>
        <a className="erp-boton" href="#/recepcion">Recibir equipo</a>
      </div>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {!ordenes && !error && <p className="erp-tenue">Cargando…</p>}
      {ordenes && (
        <>
          <dl className="erp-resumen">
            <div><dt>En taller</dt><dd>{lista.length}</dd></div>
            <div><dt>Listos</dt><dd>{listos}</dd></div>
            <div><dt>Por cobrar</dt><dd>{pesos(porCobrar)}</dd></div>
          </dl>

          <section>
            <h2>Citas por recibir</h2>
            {citas.length === 0 && <p className="erp-tenue">No hay citas pendientes.</p>}
            <ul className="erp-lista">
              {citas.map((c) => {
                const d = c.fecha_hora_cita ? dia(c.fecha_hora_cita) : ''
                return (
                  <li key={c.id}>
                    <div>
                      <strong>{c.nombre_cliente || telefonoLegible(c.numero_whatsapp)}</strong>
                      <span>{[c.marca, c.modelo].filter(Boolean).join(' ')} · {serviciosDeCita(c.servicios).map((s) => s.servicio).join(', ') || 'Sin servicio'}</span>
                      <span className={d && d < hoy ? 'erp-alerta' : 'erp-tenue'}>
                        {!d ? 'Sin fecha' : `${d === hoy ? 'Hoy' : fecha(c.fecha_hora_cita)}, ${hora(c.fecha_hora_cita)}`}
                        {d && d < hoy ? ' · ya pasó' : ''}
                        {c.tipo_servicio === 'domicilio' ? ' · a domicilio' : ''}
                      </span>
                    </div>
                    <a className="erp-boton secundario" href={`#/recepcion/${c.id}`}>Recibir</a>
                  </li>
                )
              })}
            </ul>
          </section>

          <section>
            <h2>Equipos en taller</h2>
            {lista.length === 0 && <p className="erp-tenue">No hay equipos en el taller.</p>}
            <ul className="erp-lista">
              {lista.map((o) => {
                const faltan = datosFaltantes(o)
                return (
                  <li key={o.id}>
                    <div>
                      <strong>{o.marca} {o.modelo}</strong>
                      <span>{o.nombre_cliente} · {o.servicio || 'Por diagnosticar'}</span>
                      <span className="erp-tenue">{o.folio} · {fecha(o.fecha_recepcion)}</span>
                      {faltan.length > 0 && <span className="erp-alerta">Falta: {faltan.join(', ')}</span>}
                    </div>
                    <div className="erp-derecha">
                      <span className="erp-estado">{ESTADOS[o.estado]}</span>
                      <span>Resta {pesos(o.saldo_pendiente)}</span>
                      <a className="erp-enlace" href={`#/comprobante/${o.id}`}>Comprobante</a>
                    </div>
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}
    </>
  )
}
