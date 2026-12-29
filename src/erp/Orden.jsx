import { useCallback, useEffect, useState } from 'react'
import {
  CERRADOS, ESTADOS, METODOS, SIGUIENTE, TIPOS_PAGO,
  claveModelo, datosFaltantes, fecha, hora, marcaCanonica, mensajeError, pesos, telefonoLegible,
} from './datos'
import { Campo, ListaPrecios, TresOpciones } from './comunes'
import { Garantia, Reclamo } from './Reclamos'
import { AvisosDeOrden, useAvisosActivos } from './avisos'
import { enviarAviso } from './whatsapp'
import CostoOrden from './CostoOrden'
import EnviarWhatsapp from './EnviarWhatsapp'
import { servicioDePrecio, usePrecios } from './precios'

export default function Orden({ supabase, ordenId, admin }) {
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const avisosActivos = useAvisosActivos(supabase)

  const cargar = useCallback(async () => {
    const de = (tabla) => supabase.from(tabla).select('*').eq('orden_id', ordenId)
    const [o, s, p, h, g, r] = await Promise.all([
      supabase.from('ordenes_servicio').select('*').eq('id', ordenId).eq('origen', 'erp').maybeSingle(),
      de('orden_servicios').order('creado_en'),
      de('pagos').order('fecha'),
      de('orden_historial').order('id', { ascending: false }),
      supabase.from('garantias').select('id, fecha_limite, garantia_reclamos(*)').eq('orden_servicio_id', ordenId).maybeSingle(),
      // Si este equipo volvió por garantía: su reclamo y la orden original
      supabase.from('garantia_reclamos').select('*, garantia:garantias(orden_servicio_id, folio)').eq('orden_id', ordenId).maybeSingle(),
    ])
    const fallo = [o, s, p, h, g, r].find((r) => r.error)?.error
    if (fallo) throw fallo
    if (!o.data) throw new Error('No se encontró la orden.')
    return { orden: o.data, servicios: s.data, pagos: p.data, historial: h.data, garantia: g.data, reclamo: r.data }
  }, [supabase, ordenId])

  useEffect(() => {
    let activo = true
    cargar().then((r) => activo && setD(r), (e) => activo && setError(mensajeError(e)))
    return () => {
      activo = false
    }
  }, [cargar])

  // Ejecuta un cambio y vuelve a leer la orden: los totales los calcula la base
  async function hacer(peticion) {
    if (ocupado) return false
    setOcupado(true)
    setError('')
    try {
      const { error: fallo } = await peticion
      if (fallo) throw fallo
      setD(await cargar())
      return true
    } catch (e) {
      setError(mensajeError(e))
      return false
    } finally {
      setOcupado(false)
    }
  }

  if (!d) return error ? <p className="erp-error" role="alert">{error}</p> : <p className="erp-tenue">Cargando…</p>
  const { orden: o, servicios, pagos, historial, garantia, reclamo } = d
  const actualizar = (cambios) => hacer(supabase.from('ordenes_servicio').update(cambios).eq('id', o.id))
  const faltan = CERRADOS.includes(o.estado) ? [] : datosFaltantes(o)
  async function cambiarEstado(estado, avisar) {
    if (!(await actualizar({ estado }))) return false
    if (avisar) enviarAviso(supabase, o.id, estado)
    return true
  }
  const comun = { supabase, o, hacer, ocupado }

  return (
    <div className="erp-form">
      <div className="erp-titulo">
        <div>
          <h1>{o.marca} {o.modelo}</h1>
          <p className="erp-tenue erp-sin-margen">{o.folio} · recibido el {fecha(o.fecha_recepcion)}</p>
        </div>
        <div className="erp-acciones">
          {o.conversacion_id && <a className="erp-boton secundario" href={`/?chat=${o.conversacion_id}`}>Abrir chat</a>}
          <a className="erp-boton secundario" href={`#/comprobante/${o.id}`}>Comprobante</a>
        </div>
      </div>
      {error && <p className="erp-error erp-aviso" role="alert">{error}</p>}

      {reclamo && (
        <section>
          <p>Volvió por garantía de la orden <a className="erp-enlace" href={`#/orden/${reclamo.garantia.orden_servicio_id}`}>{reclamo.garantia.folio}</a></p>
          <Reclamo {...comun} r={reclamo} enTaller />
        </section>
      )}
      <Estado {...comun} cambiar={cambiarEstado} avisosActivos={avisosActivos} sinPrecio={servicios.length === 0} />
      <AvisosDeOrden supabase={supabase} ordenId={o.id} />
      <EnviarWhatsapp supabase={supabase} orden={o} servicios={servicios} garantia={garantia} />
      {garantia && <Garantia {...comun} garantia={garantia} reclamos={[...garantia.garantia_reclamos].sort((a, b) => b.creado_en.localeCompare(a.creado_en))} />}
      <Cobros {...comun} pagos={pagos} />
      <Servicios {...comun} servicios={servicios} />
      {admin && <CostoOrden supabase={supabase} o={o} />}

      <section>
        <h2>Cliente y equipo</h2>
        {faltan.length > 0 && <p className="erp-alerta">Falta: {faltan.join(', ')}</p>}
        <dl className="erp-ficha">
          <Dato n="Cliente" v={o.cliente_id ? <a className="erp-enlace" href={`#/cliente/${o.cliente_id}`}>{o.nombre_cliente}</a> : o.nombre_cliente} />
          <Dato n="WhatsApp" v={telefonoLegible(o.numero_whatsapp)} />
          <Dato n="Falla reportada" v={o.falla_reportada} />
          <Dato n="Daños visibles" v={o.danos_visibles.join(', ')} />
          <Dato n="Accesorios" v={[...o.accesorios, o.accesorios_otro].filter(Boolean).join(', ')} />
          {o.tipo_servicio === 'domicilio' && <Dato n="Domicilio" v={o.direccion} />}
        </dl>
        <Desbloqueo supabase={supabase} orden={o} />
      </section>
      <Detalles key={o.id} o={o} actualizar={actualizar} ocupado={ocupado} />

      <section>
        <h2>Historial</h2>
        <ul className="erp-lista compacta">
          {historial.map((h) => (
            <li key={h.id}><span>{ESTADOS[h.estado_nuevo]}</span><span className="erp-tenue">{fecha(h.creado_en)}, {hora(h.creado_en)}</span></li>
          ))}
        </ul>
      </section>
    </div>
  )
}

function Dato({ n, v }) {
  return <div><dt>{n}</dt><dd>{v || 'Sin anotar'}</dd></div>
}

function Estado({ o, cambiar, ocupado, avisosActivos, sinPrecio }) {
  const [avisar, setAvisar] = useState(true)
  const [pendiente, setPendiente] = useState('')
  const [siguiente, texto] = SIGUIENTE[o.estado] || []
  const saldo = Number(o.saldo_pendiente)

  const manda = (estado) => avisar && avisosActivos.includes(estado)

  // Entregar con saldo, cerrar sin reparar, cancelar y reabrir piden confirmación
  function avisoDe(nuevo) {
    if (nuevo === 'entregado' && saldo > 0) return `Falta cobrar ${pesos(saldo)}. ¿Entregar de todos modos?`
    if (nuevo === 'esperando_autorizacion' && sinPrecio) return `Todavía no hay servicio ni precio${manda(nuevo) ? ' y el cliente recibirá el aviso sin monto' : ''}.`
    if (nuevo === 'cancelado') return `La orden se cierra y ya no se cobra lo pendiente.${o.total_pagado > 0 ? ` El cliente pagó ${pesos(o.total_pagado)}: si se lo regresas, registra la devolución.` : ''}`
    if (nuevo === 'sin_reparacion') return 'La orden se cierra sin garantía. Revisa que en los servicios solo quede lo que vas a cobrar.'
    if (o.estado === 'entregado') return 'La orden se reabre y se quita su garantía si no tiene reclamos.'
    return ''
  }
  function pedir(nuevo) {
    if (!nuevo) return
    if (avisoDe(nuevo)) setPendiente(nuevo)
    else cambiar(nuevo, manda(nuevo))
  }
  async function confirmar() {
    if (await cambiar(pendiente, manda(pendiente))) setPendiente('')
  }

  return (
    <section>
      <p className="erp-estado-actual">{ESTADOS[o.estado]}</p>
      {o.estado === 'entregado' && (
        <p className="erp-tenue">Entregado el {fecha(o.fecha_entrega)}.</p>
      )}
      {pendiente ? (
        <div className="erp-confirmar" role="alertdialog" aria-label="Confirmar cambio">
          <p><b>{ESTADOS[pendiente]}.</b> {avisoDe(pendiente)}{manda(pendiente) ? ' Se le avisará al cliente por WhatsApp.' : ''}</p>
          <div className="erp-acciones">
            <button type="button" className="erp-boton" disabled={ocupado} onClick={confirmar}>Confirmar</button>
            <button type="button" className="erp-boton secundario" onClick={() => setPendiente('')}>Volver</button>
          </div>
        </div>
      ) : (
        <div className="erp-acciones">
          {siguiente && <button type="button" className="erp-boton" disabled={ocupado} onClick={() => pedir(siguiente)}>{texto}</button>}
          <select className="erp-otro-estado" aria-label="Cambiar a otro estado" value="" disabled={ocupado} onChange={(e) => pedir(e.target.value)}>
            <option value="">Cambiar a otro estado</option>
            {Object.entries(ESTADOS).filter(([k]) => k !== o.estado).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
          </select>
        </div>
      )}
      {avisosActivos.length > 0 && o.estado !== 'entregado' && (
        <label className="erp-casilla">
          <input type="checkbox" checked={avisar} onChange={(e) => setAvisar(e.target.checked)} />
          Avisar al cliente{manda(siguiente) ? `: recibirá un WhatsApp al tocar “${texto}”` : avisar ? '. El siguiente paso no manda aviso' : ''}
        </label>
      )}
    </section>
  )
}

function Cobros({ supabase, o, pagos, hacer, ocupado }) {
  const saldo = Number(o.saldo_pendiente)
  const pagado = Number(o.total_pagado)
  const [modo, setModo] = useState('')
  const [p, setP] = useState(null)
  const [anular, setAnular] = useState(null)

  function abrir(m) {
    // El id evita registrar dos veces el mismo pago si se reintenta
    setP({ id: crypto.randomUUID(), monto: String(m === 'cobro' ? saldo : saldo < 0 ? -saldo : pagado), metodo: METODOS[o.metodo_pago] ? o.metodo_pago : 'efectivo', referencia: '' })
    setModo(m)
  }
  async function guardar(e) {
    e.preventDefault()
    const monto = Number(p.monto)
    const tipo = modo === 'devolucion' ? 'devolucion' : monto === saldo ? 'liquidacion' : 'abono'
    const enviar = async () => {
      const r = await supabase.from('pagos').insert({ id: p.id, orden_id: o.id, tipo, monto, metodo: p.metodo, referencia: p.referencia.trim() || null })
      return r.error?.code === '23505' ? { error: null } : r
    }
    if (await hacer(enviar())) setModo('')
  }
  async function confirmarAnulacion(e) {
    e.preventDefault()
    if (await hacer(supabase.from('pagos').update({ anulado: true, motivo_anulacion: anular.motivo.trim() }).eq('id', anular.id))) setAnular(null)
  }
  const limite = modo === 'devolucion' ? pagado : saldo
  const valido = p && Number(p.monto) > 0 && Number(p.monto) <= limite

  return (
    <section>
      <h2>Cobros</h2>
      <dl className="erp-resumen">
        <div><dt>Total</dt><dd>{pesos(o.precio_cotizado)}</dd></div>
        <div><dt>Pagado</dt><dd>{pesos(pagado)}</dd></div>
        <div><dt>{saldo < 0 ? 'A favor del cliente' : 'Resta'}</dt><dd>{pesos(Math.abs(saldo))}</dd></div>
      </dl>
      <ul className="erp-lista compacta">
        {pagos.map((x) => (
          <li key={x.id}>
            <div>
              <span className={x.anulado ? 'erp-tachado' : ''}>{TIPOS_PAGO[x.tipo]} · {METODOS[x.metodo]}{x.referencia ? ` · ${x.referencia}` : ''}</span>
              <span className="erp-tenue">{fecha(x.fecha)}, {hora(x.fecha)}{x.anulado ? ` · Anulado: ${x.motivo_anulacion}` : ''}</span>
            </div>
            <div className="erp-derecha">
              <b className={x.anulado ? 'erp-tachado' : ''}>{x.tipo === 'devolucion' ? '−' : ''}{pesos(x.monto)}</b>
              {!x.anulado && anular?.id !== x.id && <button type="button" className="erp-enlace" onClick={() => setAnular({ id: x.id, motivo: '' })}>Anular</button>}
            </div>
          </li>
        ))}
      </ul>
      {anular && (
        <form className="erp-confirmar" onSubmit={confirmarAnulacion}>
          <Campo id="motivo" t="Motivo de la anulación">
            <input autoFocus value={anular.motivo} onChange={(e) => setAnular({ ...anular, motivo: e.target.value })} />
          </Campo>
          <div className="erp-acciones">
            <button type="submit" className="erp-boton" disabled={ocupado || !anular.motivo.trim()}>Anular pago</button>
            <button type="button" className="erp-boton secundario" onClick={() => setAnular(null)}>Volver</button>
          </div>
        </form>
      )}
      {modo ? (
        <form className="erp-confirmar" onSubmit={guardar}>
          <div className="erp-dos">
            <Campo id="monto" t={modo === 'devolucion' ? 'Monto que devuelves' : 'Monto que recibes'} e={p.monto !== '' && !valido ? `Escribe un monto de hasta ${pesos(limite)}.` : ''}>
              <input type="number" inputMode="decimal" min="0" step="any" value={p.monto} onChange={(e) => setP({ ...p, monto: e.target.value })} />
            </Campo>
            <Campo id="metodo-pago" t="Método">
              <select value={p.metodo} onChange={(e) => setP({ ...p, metodo: e.target.value })}>
                {Object.entries(METODOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
              </select>
            </Campo>
          </div>
          {p.metodo !== 'efectivo' && (
            <Campo id="referencia" t="Referencia (opcional)">
              <input value={p.referencia} onChange={(e) => setP({ ...p, referencia: e.target.value })} />
            </Campo>
          )}
          <div className="erp-acciones">
            <button type="submit" className="erp-boton" disabled={ocupado || !valido}>{modo === 'devolucion' ? 'Registrar devolución' : 'Registrar cobro'}</button>
            <button type="button" className="erp-boton secundario" onClick={() => setModo('')}>Volver</button>
          </div>
        </form>
      ) : (
        <div className="erp-acciones">
          {saldo > 0 && <button type="button" className="erp-boton" onClick={() => abrir('cobro')}>Cobrar</button>}
          {pagado > 0 && <button type="button" className="erp-boton secundario" onClick={() => abrir('devolucion')}>Devolver dinero</button>}
        </div>
      )}
    </section>
  )
}

function Servicios({ supabase, o, servicios, hacer, ocupado }) {
  const [editando, setEditando] = useState(false)
  const [otro, setOtro] = useState({ descripcion: '', precio: '' })
  const marca = marcaCanonica(o.marca)
  const precios = usePrecios(supabase, editando ? marca : '', claveModelo(o.modelo, marca))
  const insertar = (s) => hacer(supabase.from('orden_servicios').insert({
    orden_id: o.id, descripcion: s.descripcion.trim(), pieza: s.pieza || null, calidad: s.calidad || null,
    precio_unitario: Number(s.precio), precio_servicio_id: s.precio_servicio_id || null,
  }))
  const quitar = (id) => hacer(supabase.from('orden_servicios').delete().eq('id', id))

  function alternar(p) {
    if (ocupado) return
    const ya = servicios.find((s) => s.precio_servicio_id === p.id)
    if (ya) quitar(ya.id)
    else insertar(servicioDePrecio(p))
  }
  function cambiarPrecio(s, valor) {
    const n = Number(valor)
    if (valor !== '' && n >= 0 && n !== Number(s.precio_unitario)) hacer(supabase.from('orden_servicios').update({ precio_unitario: n }).eq('id', s.id))
  }
  async function agregarOtro(e) {
    e.preventDefault()
    if (await insertar(otro)) setOtro({ descripcion: '', precio: '' })
  }

  return (
    <section>
      <div className="erp-subtitulo">
        <h2>Servicios</h2>
        <button type="button" className="erp-enlace" onClick={() => setEditando(!editando)}>{editando ? 'Terminar' : 'Editar'}</button>
      </div>
      {servicios.length === 0 && <p className="erp-tenue">Sin servicios. El precio está por confirmar.</p>}
      {editando ? (
        <>
          {servicios.map((s) => (
            <div className="erp-renglon" key={s.id}>
              <span className="erp-renglon-texto">{s.cantidad > 1 ? `${s.cantidad} × ` : ''}{s.descripcion}</span>
              <input key={s.precio_unitario} aria-label={`Precio de ${s.descripcion}`} type="number" inputMode="decimal" min="0" step="any" defaultValue={s.precio_unitario} onBlur={(e) => cambiarPrecio(s, e.target.value)} />
              <button type="button" aria-label={`Quitar ${s.descripcion}`} disabled={ocupado} onClick={() => quitar(s.id)}>✕</button>
              {s.calidad && <small>{s.calidad}</small>}
            </div>
          ))}
          <ListaPrecios precios={precios} elegidos={servicios.map((s) => s.precio_servicio_id)} al={alternar} />
          <form className="erp-renglon" onSubmit={agregarOtro}>
            <input aria-label="Otro servicio" placeholder="Otro servicio" value={otro.descripcion} onChange={(e) => setOtro({ ...otro, descripcion: e.target.value })} />
            <input aria-label="Precio del otro servicio" placeholder="Precio" type="number" inputMode="decimal" min="0" step="any" value={otro.precio} onChange={(e) => setOtro({ ...otro, precio: e.target.value })} />
            <button type="submit" aria-label="Agregar servicio" disabled={ocupado || !otro.descripcion.trim() || otro.precio === ''}>＋</button>
          </form>
        </>
      ) : (
        <ul className="erp-lista compacta">
          {servicios.map((s) => (
            <li key={s.id}><span>{s.cantidad > 1 ? `${s.cantidad} × ` : ''}{s.descripcion}{s.calidad ? ` (${s.calidad})` : ''}</span><b>{pesos(s.cantidad * s.precio_unitario)}</b></li>
          ))}
        </ul>
      )}
    </section>
  )
}

function Desbloqueo({ supabase, orden }) {
  const [v, setV] = useState(null)
  if (CERRADOS.includes(orden.estado)) return null
  async function ver() {
    const { data, error } = await supabase.from('orden_accesos').select('tipo, valor').eq('orden_id', orden.id).maybeSingle()
    if (error) setV(mensajeError(error))
    else if (!data) setV('No se guardó ningún PIN ni patrón.')
    else setV(`${{ pin: 'PIN', contrasena: 'Contraseña', patron: 'Patrón' }[data.tipo]}: ${data.valor}`)
  }
  return v
    ? <p>{v} <button type="button" className="erp-enlace" onClick={() => setV(null)}>Ocultar</button></p>
    : <button type="button" className="erp-enlace" onClick={ver}>Ver desbloqueo</button>
}

function Detalles({ o, actualizar, ocupado }) {
  const inicial = {
    imei: o.imei || '', color: o.color || '', enciende: o.enciende, mojado: o.mojado,
    observaciones_recepcion: o.observaciones_recepcion || '', diagnostico: o.diagnostico || '', notas_tecnico: o.notas_tecnico || '',
  }
  const [f, setF] = useState(inicial)
  const [guardado, setGuardado] = useState(false)
  const poner = (c) => {
    setGuardado(false)
    setF((p) => ({ ...p, ...c }))
  }
  // Solo se envía lo que cambió, para no pisar lo que otro haya escrito
  const cambios = Object.fromEntries(Object.entries(f).filter(([k, v]) => v !== inicial[k]).map(([k, v]) => [k, typeof v === 'string' ? v.trim() || null : v]))
  const hay = Object.keys(cambios).length > 0

  async function guardar(e) {
    e.preventDefault()
    if (await actualizar(cambios)) {
      setF((p) => Object.fromEntries(Object.entries(p).map(([k, v]) => [k, typeof v === 'string' ? v.trim() : v])))
      setGuardado(true)
    }
  }
  return (
    <form onSubmit={guardar}>
      <h2>Datos y diagnóstico</h2>
      <div className="erp-dos">
        <Campo id="imei" t="IMEI o serie"><input inputMode="numeric" autoComplete="off" value={f.imei} onChange={(e) => poner({ imei: e.target.value })} /></Campo>
        <Campo id="color" t="Color"><input autoComplete="off" value={f.color} onChange={(e) => poner({ color: e.target.value })} /></Campo>
        <TresOpciones id="enciende" t="¿Enciende?" v={f.enciende} al={(enciende) => poner({ enciende })} />
        <TresOpciones id="mojado" t="¿Se mojó?" v={f.mojado} al={(mojado) => poner({ mojado })} />
      </div>
      <Campo id="observaciones" t="Observaciones al recibir"><textarea rows="2" value={f.observaciones_recepcion} onChange={(e) => poner({ observaciones_recepcion: e.target.value })} /></Campo>
      <Campo id="diagnostico" t="Diagnóstico"><textarea rows="3" value={f.diagnostico} onChange={(e) => poner({ diagnostico: e.target.value })} /></Campo>
      <Campo id="notas" t="Notas del técnico" ayuda="Alex puede leer el diagnóstico y estas notas cuando el cliente pregunta por su equipo."><textarea rows="2" value={f.notas_tecnico} onChange={(e) => poner({ notas_tecnico: e.target.value })} /></Campo>
      <div className="erp-acciones">
        <button type="submit" className="erp-boton" disabled={ocupado || !hay}>Guardar datos</button>
        {guardado && !hay && <span className="erp-guardado" role="status">Datos guardados</span>}
      </div>
    </form>
  )
}
