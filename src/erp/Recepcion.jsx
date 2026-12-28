import { useEffect, useState } from 'react'
import {
  ACCESORIOS, DANOS, FALLAS, MARCAS, METODOS, SERVICIOS,
  claveModelo, marcaCanonica, mensajeError, pesos, serviciosDeCita, telefono10,
} from './datos'

const BORRADOR = 'recellfix_erp_recepcion'

const nueva = (recibio) => ({
  id: crypto.randomUUID(),
  telefono: '', nombre: '', marca: '', modelo: '', imei: '', color: '',
  falla: '', enciende: undefined, mojado: undefined, danos: [], observaciones: '',
  accesorios: [], accesorios_otro: '', servicios: [], anticipo: '', metodo: 'efectivo', recibio,
  tipo_servicio: 'droppoint', direccion: '',
})

function leerBorrador() {
  try {
    return JSON.parse(sessionStorage.getItem(BORRADOR))
  } catch {
    return null
  }
}

// "Ninguno" se excluye con las demás opciones
function alternar(lista, valor) {
  if (lista.includes(valor)) return lista.filter((v) => v !== valor)
  if (valor === 'Ninguno') return ['Ninguno']
  return [...lista.filter((v) => v !== 'Ninguno'), valor]
}

export default function Recepcion({ supabase, citaId, perfil }) {
  const [f, setF] = useState(() => {
    const b = leerBorrador()
    return b && (b.citaId || '') === (citaId || '') ? { ...nueva(perfil.nombre), ...b.f } : nueva(perfil.nombre)
  })
  const [acceso, setAcceso] = useState({ tipo: 'pin', valor: '' })
  const [precios, setPrecios] = useState([])
  const [intentado, setIntentado] = useState(false)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const poner = (cambios) => setF((p) => ({ ...p, ...cambios }))

  // El borrador no incluye el PIN
  useEffect(() => {
    sessionStorage.setItem(BORRADOR, JSON.stringify({ citaId, f }))
  }, [f, citaId])

  useEffect(() => {
    if (!citaId || leerBorrador()?.f?.nombre) return
    let activo = true
    supabase
      .from('citas_agendadas')
      .select('*')
      .eq('id', citaId)
      .maybeSingle()
      .then(({ data: c, error: e }) => {
        if (!activo) return
        if (e || !c) {
          setError(e ? mensajeError(e) : 'No se encontró la cita.')
          return
        }
        setF((p) => ({
          ...p,
          telefono: telefono10(c.numero_whatsapp),
          nombre: c.nombre_cliente || '',
          marca: marcaCanonica(c.marca),
          modelo: c.modelo || '',
          falla: c.falla_reportada || '',
          tipo_servicio: c.tipo_servicio || 'droppoint',
          direccion: c.direccion || '',
          metodo: METODOS[c.metodo_pago] ? c.metodo_pago : 'efectivo',
          servicios: serviciosDeCita(c.servicios).map((s) => ({ descripcion: s.servicio, precio: String(s.precio ?? ''), calidad: '' })),
        }))
      })
    return () => {
      activo = false
    }
  }, [supabase, citaId])

  // Si el teléfono ya es conocido, completa el nombre
  async function buscarCliente() {
    const tel = telefono10(f.telefono)
    if (tel.length !== 10 || f.nombre.trim()) return
    const numero = `521${tel}`
    const { data: c } = await supabase.from('clientes').select('nombre').eq('telefono', numero).maybeSingle()
    let nombre = c?.nombre
    if (!nombre) {
      const { data: v } = await supabase.from('conversaciones').select('nombre_cliente').eq('numero_whatsapp', numero).maybeSingle()
      nombre = v?.nombre_cliente
    }
    if (nombre) setF((p) => (p.nombre.trim() ? p : { ...p, nombre }))
  }

  const marca = marcaCanonica(f.marca)
  const clave = claveModelo(f.modelo, marca)
  useEffect(() => {
    let activo = true
    const espera = setTimeout(async () => {
      if (!marca || clave.length < 2) {
        setPrecios([])
        return
      }
      const { data } = await supabase
        .from('precios_servicios')
        .select('id, categoria, modelo, calidad, precio')
        .eq('marca', marca)
        .eq('disponible', true)
        .ilike('modelo', `%${clave}%`)
        .order('precio', { ascending: false })
        .limit(60)
      if (!activo) return
      // Primero el modelo exacto; A34 no debe esconderse detrás de A346
      const exacto = (m) => (claveModelo(m, marca).toLowerCase() === clave.toLowerCase() ? 0 : 1)
      const orden = Object.keys(SERVICIOS)
      setPrecios((data || []).sort((a, b) => exacto(a.modelo) - exacto(b.modelo) || orden.indexOf(a.categoria) - orden.indexOf(b.categoria)))
    }, 350)
    return () => {
      activo = false
      clearTimeout(espera)
    }
  }, [supabase, marca, clave])

  const total = f.servicios.reduce((t, s) => t + (Number(s.precio) || 0), 0)
  const anticipo = Number(f.anticipo) || 0

  const agregar = (s) => poner({ servicios: [...f.servicios, s] })
  // Si la cita ya traía ese servicio, lo reemplaza en vez de cobrarlo dos veces
  function elegirPrecio(p) {
    const s = { descripcion: SERVICIOS[p.categoria], pieza: p.categoria, calidad: p.calidad || '', precio: String(p.precio), precio_servicio_id: p.id }
    const i = f.servicios.findIndex((x) => !x.precio_servicio_id && SERVICIOS[p.categoria].split(' ').pop() === x.descripcion.trim().toLowerCase().split(' ').pop())
    poner({ servicios: i < 0 ? [...f.servicios, s] : f.servicios.map((x, j) => (j === i ? s : x)) })
  }
  const cambiarServicio = (i, c) => poner({ servicios: f.servicios.map((s, j) => (j === i ? { ...s, ...c } : s)) })

  function validar() {
    const e = {}
    if (telefono10(f.telefono).length !== 10) e.telefono = 'Escribe los 10 dígitos.'
    if (!f.nombre.trim()) e.nombre = 'Escribe el nombre.'
    if (!marca) e.marca = 'Elige la marca.'
    if (!f.modelo.trim()) e.modelo = 'Escribe el modelo.'
    if (!f.falla.trim()) e.falla = 'Elige o escribe la falla.'
    if (f.enciende === undefined) e.enciende = 'Elige una opción.'
    if (f.mojado === undefined) e.mojado = 'Elige una opción.'
    if (f.servicios.some((s) => !s.descripcion.trim() || s.precio === '' || !(Number(s.precio) >= 0))) e.servicios = 'Completa el nombre y el precio de cada servicio.'
    if (anticipo < 0 || anticipo > total) e.anticipo = `El anticipo no puede pasar de ${pesos(total)}.`
    if (!f.recibio.trim()) e.recibio = 'Escribe quién recibe.'
    return e
  }

  const errores = intentado ? validar() : {}

  async function guardar(ev) {
    ev.preventDefault()
    if (guardando) return
    const e = validar()
    setIntentado(true)
    const primero = Object.keys(e)[0]
    if (primero) {
      const campo = document.getElementById(`campo-${primero}`)
      campo?.scrollIntoView({ block: 'center' })
      campo?.querySelector('input, select, textarea, button')?.focus({ preventScroll: true })
      return
    }
    setGuardando(true)
    setError('')
    const { error: fallo } = await supabase.rpc('erp_recibir_equipo', {
      d: {
        id: f.id,
        cita_id: citaId || null,
        cliente: { nombre: f.nombre, telefono: telefono10(f.telefono), direccion: f.direccion },
        equipo: { marca, modelo: f.modelo.trim(), imei: f.imei, color: f.color },
        falla: f.falla.trim(),
        enciende: f.enciende,
        mojado: f.mojado,
        danos: f.danos,
        observaciones: f.observaciones,
        accesorios: f.accesorios,
        accesorios_otro: f.accesorios_otro,
        tipo_servicio: f.tipo_servicio,
        servicios: f.servicios.map((s) => ({ ...s, precio: Number(s.precio) })),
        anticipo: anticipo > 0 ? { monto: anticipo, metodo: f.metodo } : null,
        acceso: acceso.valor.trim() ? acceso : null,
        recibio: f.recibio,
      },
    })
    if (fallo) {
      setGuardando(false)
      setError(mensajeError(fallo))
      return
    }
    sessionStorage.removeItem(BORRADOR)
    window.location.replace(`#/comprobante/${f.id}`)
  }

  function descartar() {
    if (!window.confirm('¿Borrar lo que llevas escrito?')) return
    sessionStorage.removeItem(BORRADOR)
    window.location.hash = '#/'
  }

  const aniadirFalla = (t) => poner({ falla: f.falla.includes(t) ? f.falla : [f.falla.trim(), t].filter(Boolean).join(', ') })

  return (
    <form className="erp-form" onSubmit={guardar} noValidate>
      <div className="erp-titulo">
        <h1>Recibir equipo</h1>
        <button type="button" className="erp-boton secundario" onClick={descartar}>Descartar</button>
      </div>

      <fieldset>
        <legend>Cliente</legend>
        <div className="erp-dos">
          <Campo id="telefono" t="WhatsApp" e={errores.telefono}>
            <input type="tel" inputMode="numeric" autoComplete="off" value={f.telefono} onChange={(e) => poner({ telefono: e.target.value })} onBlur={buscarCliente} />
          </Campo>
          <Campo id="nombre" t="Nombre" e={errores.nombre}>
            <input autoComplete="off" value={f.nombre} onChange={(e) => poner({ nombre: e.target.value })} />
          </Campo>
        </div>
      </fieldset>

      <fieldset>
        <legend>Equipo</legend>
        <div className="erp-dos">
          <Campo id="marca" t="Marca" e={errores.marca}>
            <input list="marcas" autoComplete="off" value={f.marca} onChange={(e) => poner({ marca: e.target.value })} onBlur={() => poner({ marca })} />
            <datalist id="marcas">{MARCAS.map((m) => <option key={m} value={m} />)}</datalist>
          </Campo>
          <Campo id="modelo" t="Modelo" e={errores.modelo}>
            <input autoComplete="off" placeholder="A34, G20, iPhone 13" value={f.modelo} onChange={(e) => poner({ modelo: e.target.value })} />
          </Campo>
        </div>
        <Campo id="falla" t="Falla reportada" e={errores.falla}>
          <textarea rows="2" value={f.falla} onChange={(e) => poner({ falla: e.target.value })} />
        </Campo>
        <div className="erp-chips">
          {FALLAS.map((t) => <button key={t} type="button" aria-pressed={f.falla.includes(t)} onClick={() => aniadirFalla(t)}>{t}</button>)}
        </div>
        <div className="erp-dos">
          <TresOpciones id="enciende" t="¿Enciende?" v={f.enciende} e={errores.enciende} al={(enciende) => poner({ enciende })} />
          <TresOpciones id="mojado" t="¿Se mojó?" v={f.mojado} e={errores.mojado} al={(mojado) => poner({ mojado })} />
        </div>
      </fieldset>

      <fieldset id="campo-servicios">
        <legend>Servicios y precio</legend>
        {precios.length > 0 && (
          <>
            <p className="erp-tenue">Precios de tu lista. Toca uno para agregarlo.</p>
            <div className="erp-chips precios">
              {precios.map((p) => (
                <button key={p.id} type="button" aria-pressed={f.servicios.some((s) => s.precio_servicio_id === p.id)}
                  onClick={() => f.servicios.some((s) => s.precio_servicio_id === p.id)
                    ? poner({ servicios: f.servicios.filter((s) => s.precio_servicio_id !== p.id) })
                    : elegirPrecio(p)}>
                  {SERVICIOS[p.categoria]}{p.calidad ? ` · ${p.calidad}` : ''} <b>{pesos(p.precio)}</b>
                  <small>{p.modelo}</small>
                </button>
              ))}
            </div>
          </>
        )}
        {marca && clave.length > 1 && precios.length === 0 && <p className="erp-tenue">Este modelo no está en tu lista de precios. Agrega el servicio a mano o déjalo para después del diagnóstico.</p>}
        {f.servicios.map((s, i) => (
          <div className="erp-renglon" key={i}>
            <input aria-label="Servicio" value={s.descripcion} onChange={(e) => cambiarServicio(i, { descripcion: e.target.value })} />
            <input aria-label="Precio" type="number" inputMode="decimal" min="0" step="any" value={s.precio} onChange={(e) => cambiarServicio(i, { precio: e.target.value })} />
            <button type="button" aria-label={`Quitar ${s.descripcion || 'servicio'}`} onClick={() => poner({ servicios: f.servicios.filter((_, j) => j !== i) })}>✕</button>
            {s.calidad && <small>{s.calidad}</small>}
          </div>
        ))}
        <div className="erp-chips">
          <button type="button" onClick={() => agregar({ descripcion: 'Diagnóstico', precio: '250', calidad: '' })}>+ Diagnóstico $250</button>
          <button type="button" onClick={() => agregar({ descripcion: '', precio: '', calidad: '' })}>+ Otro servicio</button>
        </div>
        {errores.servicios && <p className="erp-error">{errores.servicios}</p>}
        {total > 0 && (
          <>
            <div className="erp-dos">
              <Campo id="anticipo" t="Anticipo" e={errores.anticipo}>
                <div className="erp-junto">
                  <input type="number" inputMode="decimal" min="0" step="any" value={f.anticipo} onChange={(e) => poner({ anticipo: e.target.value })} />
                  <button type="button" className="erp-boton secundario" onClick={() => poner({ anticipo: String(total / 2) })}>50%</button>
                </div>
              </Campo>
              <Campo id="metodo" t="Método de pago">
                <select value={f.metodo} onChange={(e) => poner({ metodo: e.target.value })}>
                  {Object.entries(METODOS).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                </select>
              </Campo>
            </div>
            <p className="erp-total"><span>Total {pesos(total)}</span><b>Resta {pesos(Math.max(0, total - anticipo))}</b></p>
          </>
        )}
      </fieldset>

      <fieldset>
        <legend>Estado y accesorios</legend>
        <Opciones t="Daños visibles" opciones={DANOS} v={f.danos} al={(danos) => poner({ danos })} />
        <Opciones t="Accesorios que deja" opciones={ACCESORIOS} v={f.accesorios} al={(accesorios) => poner({ accesorios })} />
        <details open={!!(f.imei || f.color || f.observaciones || f.accesorios_otro) || undefined}>
          <summary>IMEI, color, PIN y observaciones</summary>
          <div className="erp-dos">
            <Campo id="imei" t="IMEI o serie" ayuda="Marca *#06# si el equipo enciende.">
              <input inputMode="numeric" autoComplete="off" value={f.imei} onChange={(e) => poner({ imei: e.target.value })} />
            </Campo>
            <Campo id="color" t="Color">
              <input autoComplete="off" value={f.color} onChange={(e) => poner({ color: e.target.value })} />
            </Campo>
          </div>
          <Campo id="otro" t="Otro accesorio">
            <input autoComplete="off" value={f.accesorios_otro} onChange={(e) => poner({ accesorios_otro: e.target.value })} />
          </Campo>
          <Campo id="observaciones" t="Observaciones">
            <textarea rows="2" value={f.observaciones} onChange={(e) => poner({ observaciones: e.target.value })} />
          </Campo>
          <Acceso v={acceso} al={setAcceso} />
        </details>
      </fieldset>

      <Campo id="recibio" t="Recibe" e={errores.recibio}>
        <input autoComplete="off" value={f.recibio} onChange={(e) => poner({ recibio: e.target.value })} />
      </Campo>

      {error && <p className="erp-error" role="alert">{error}</p>}
      <div className="erp-guardar">
        <button type="submit" className="erp-boton grande" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar y ver comprobante'}</button>
      </div>
    </form>
  )
}

function Campo({ id, t, e, ayuda, children }) {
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

function TresOpciones({ id, t, v, e, al }) {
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

function Opciones({ t, opciones, v, al }) {
  return (
    <div className="erp-campo" role="group" aria-label={t}>
      <span>{t}</span>
      <div className="erp-chips">
        {opciones.map((o) => <button key={o} type="button" aria-pressed={v.includes(o)} onClick={() => al(alternar(v, o))}>{o}</button>)}
      </div>
    </div>
  )
}

function Acceso({ v, al }) {
  const puntos = v.tipo === 'patron' && v.valor ? v.valor.split('-') : []
  return (
    <div className="erp-campo" role="group" aria-label="Desbloqueo">
      <span>Desbloqueo, solo si es necesario</span>
      <div className="erp-segmento">
        {[['pin', 'PIN'], ['contrasena', 'Contraseña'], ['patron', 'Patrón']].map(([k, t]) => (
          <button key={k} type="button" aria-pressed={v.tipo === k} onClick={() => al({ tipo: k, valor: '' })}>{t}</button>
        ))}
      </div>
      {v.tipo === 'patron' ? (
        <>
          <div className="erp-patron">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((n) => (
              <button key={n} type="button" aria-label={`Punto ${n}`} aria-pressed={puntos.includes(n)} disabled={puntos.includes(n)} onClick={() => al({ ...v, valor: [...puntos, n].join('-') })}>
                {puntos.includes(n) ? puntos.indexOf(n) + 1 : ''}
              </button>
            ))}
          </div>
          <small>Toca los puntos en orden. {puntos.length > 0 && <button type="button" className="erp-enlace" onClick={() => al({ ...v, valor: '' })}>Borrar patrón</button>}</small>
        </>
      ) : (
        <input aria-label={v.tipo === 'pin' ? 'PIN' : 'Contraseña'} autoComplete="off" inputMode={v.tipo === 'pin' ? 'numeric' : 'text'} value={v.valor} onChange={(e) => al({ ...v, valor: e.target.value })} />
      )}
      <small>No sale en el comprobante y se borra al cerrar la orden.</small>
    </div>
  )
}
