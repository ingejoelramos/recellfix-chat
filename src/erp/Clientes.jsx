import { useEffect, useState } from 'react'
import { CERRADOS, ESTADOS, fecha, limpiarBusqueda, mensajeError, pesos, telefonoLegible, vigencia } from './datos'
import { Campo } from './comunes'

export default function Clientes({ supabase }) {
  const [texto, setTexto] = useState('')
  const [res, setRes] = useState(null)
  const { q, tel } = limpiarBusqueda(texto)

  useEffect(() => {
    let activo = true
    const espera = setTimeout(async () => {
      let c = supabase.from('clientes').select('id, nombre, telefono, actualizado_en').order('actualizado_en', { ascending: false }).limit(50)
      if (tel) c = c.ilike('telefono', `%${tel}%`)
      else if (q) c = c.ilike('nombre', `%${q}%`)
      const { data, error } = await c
      if (activo) setRes({ lista: data || [], error: error ? mensajeError(error) : '', q })
    }, q ? 300 : 0)
    return () => {
      activo = false
      clearTimeout(espera)
    }
  }, [supabase, q, tel])

  return (
    <div className="erp-form">
      <div className="erp-titulo"><h1>Clientes</h1></div>
      <input type="search" aria-label="Buscar cliente" placeholder="Buscar por nombre o teléfono" value={texto} onChange={(e) => setTexto(e.target.value)} />
      {!res && <p className="erp-tenue">Cargando…</p>}
      {res?.error && <p className="erp-error" role="alert">{res.error}</p>}
      {res && !res.error && res.lista.length === 0 && <p className="erp-tenue">{res.q ? 'No se encontraron clientes.' : 'Todavía no hay clientes. Se agregan solos al recibir un equipo.'}</p>}
      <ul className="erp-lista">
        {res?.lista.map((c) => (
          <li key={c.id}>
            <a className="erp-principal" href={`#/cliente/${c.id}`}>{c.nombre}</a>
            <span className="erp-tenue">{telefonoLegible(c.telefono)}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

export function Cliente({ supabase, clienteId }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [ahora] = useState(() => Date.now())

  useEffect(() => {
    let activo = true
    Promise.all([
      supabase.from('clientes').select('*').eq('id', clienteId).maybeSingle(),
      supabase
        .from('ordenes_servicio')
        .select('id, folio, marca, modelo, servicio, estado, fecha_recepcion, conversacion_id, total_pagado, saldo_pendiente, garantias!garantias_orden_servicio_id_fkey(fecha_limite)')
        .eq('cliente_id', clienteId)
        .eq('origen', 'erp')
        .order('fecha_recepcion', { ascending: false }),
    ]).then(([c, o]) => {
      if (!activo) return
      if (c.error || o.error) setError(mensajeError(c.error || o.error))
      else if (!c.data) setError('No se encontró el cliente.')
      else setD({ cliente: c.data, ordenes: o.data })
    })
    return () => {
      activo = false
    }
  }, [supabase, clienteId])

  if (error) return <p className="erp-error" role="alert">{error}</p>
  if (!d) return <p className="erp-tenue">Cargando…</p>
  const { cliente: c, ordenes } = d
  const suma = (campo) => ordenes.reduce((t, o) => t + Number(o[campo]), 0)
  const chat = ordenes.find((o) => o.conversacion_id)?.conversacion_id
  // garantias llega como objeto o como lista según detecte la relación
  const limite = (o) => [o.garantias].flat()[0]?.fecha_limite

  return (
    <div className="erp-form">
      <div className="erp-titulo">
        <div>
          <h1>{c.nombre}</h1>
          <p className="erp-tenue erp-sin-margen">{telefonoLegible(c.telefono)} · cliente desde el {fecha(c.creado_en)}</p>
        </div>
        {chat && <a className="erp-boton secundario" href={`/?chat=${chat}`}>Abrir chat</a>}
      </div>
      <dl className="erp-resumen">
        <div><dt>Equipos</dt><dd>{ordenes.length}</dd></div>
        <div><dt>Pagado</dt><dd>{pesos(suma('total_pagado'))}</dd></div>
        <div><dt>Debe</dt><dd>{pesos(Math.max(0, suma('saldo_pendiente')))}</dd></div>
      </dl>
      <section>
        <h2>Equipos</h2>
        <ul className="erp-lista">
          {ordenes.map((o) => (
            <li key={o.id}>
              <div>
                <a className="erp-principal" href={`#/orden/${o.id}`}>{o.marca} {o.modelo}</a>
                <span>{o.servicio || 'Precio por confirmar'}</span>
                <span className="erp-tenue">{o.folio} · {fecha(o.fecha_recepcion)}</span>
              </div>
              <div className="erp-derecha">
                <span className="erp-estado">{ESTADOS[o.estado]}</span>
                {!CERRADOS.includes(o.estado) && <span>Resta {pesos(o.saldo_pendiente)}</span>}
                {limite(o) && <span className="erp-tenue">Garantía: {vigencia(limite(o), ahora).toLowerCase()}</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>
      <Ficha supabase={supabase} c={c} alGuardar={(cliente) => setD({ ...d, cliente })} />
    </div>
  )
}

function Ficha({ supabase, c, alGuardar }) {
  const [f, setF] = useState({ nombre: c.nombre, direccion: c.direccion || '', notas: c.notas || '' })
  const [aviso, setAviso] = useState('')
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)
  const poner = (x) => {
    setAviso('')
    setF({ ...f, ...x })
  }
  async function guardar(e) {
    e.preventDefault()
    setGuardando(true)
    setError('')
    const { data, error: fallo } = await supabase
      .from('clientes')
      .update({ nombre: f.nombre.trim(), direccion: f.direccion.trim() || null, notas: f.notas.trim() || null })
      .eq('id', c.id)
      .select()
      .single()
    setGuardando(false)
    if (fallo) setError(mensajeError(fallo))
    else {
      alGuardar(data)
      setAviso('Datos guardados')
    }
  }
  return (
    <form onSubmit={guardar}>
      <h2>Datos del cliente</h2>
      <div className="erp-dos">
        <Campo id="cliente-nombre" t="Nombre"><input value={f.nombre} onChange={(e) => poner({ nombre: e.target.value })} /></Campo>
        <Campo id="cliente-direccion" t="Dirección"><input value={f.direccion} onChange={(e) => poner({ direccion: e.target.value })} /></Campo>
      </div>
      <Campo id="cliente-notas" t="Notas" ayuda="Solo las ves tú. Alex no usa esta ficha."><textarea rows="2" value={f.notas} onChange={(e) => poner({ notas: e.target.value })} /></Campo>
      {error && <p className="erp-error" role="alert">{error}</p>}
      <div className="erp-acciones">
        <button type="submit" className="erp-boton" disabled={guardando || !f.nombre.trim()}>Guardar datos</button>
        {aviso && <span className="erp-guardado" role="status">{aviso}</span>}
      </div>
    </form>
  )
}
