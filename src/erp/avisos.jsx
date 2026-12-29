import { useEffect, useState } from 'react'
import { ESTADOS, fecha, hora, llenarAviso, mensajeError } from './datos'
import { CAMBIO_AVISO, enlaceWhatsapp, enviarAviso, marcarManual, textoDeAviso } from './whatsapp'

// Estados que tienen aviso activo
export function useAvisosActivos(supabase) {
  const [activos, setActivos] = useState([])
  useEffect(() => {
    let vivo = true
    supabase.from('erp_avisos').select('evento').eq('activo', true).then(({ data }) => vivo && setActivos((data || []).map((a) => a.evento)))
    return () => {
      vivo = false
    }
  }, [supabase])
  return activos
}

export function AvisosDeOrden({ supabase, ordenId }) {
  const [lista, setLista] = useState([])
  const [propio, setPropio] = useState(null)
  const [error, setError] = useState('')
  const [ahora, setAhora] = useState(0)

  useEffect(() => {
    let vivo = true
    const cargar = () =>
      supabase.from('orden_avisos').select('*').eq('orden_id', ordenId).order('creado_en').then(({ data }) => {
        if (!vivo || !data) return
        setLista(data)
        setAhora(Date.now())
      })
    cargar()
    window.addEventListener(CAMBIO_AVISO, cargar)
    return () => {
      vivo = false
      window.removeEventListener(CAMBIO_AVISO, cargar)
    }
  }, [supabase, ordenId])

  // El texto se prepara antes para que el teléfono no bloquee la ventana de WhatsApp
  async function preparar(a) {
    setError('')
    try {
      const { orden, texto } = await textoDeAviso(supabase, ordenId, a.evento)
      setPropio({ id: a.id, href: enlaceWhatsapp(orden, texto) })
    } catch (e) {
      setError(mensajeError(e))
    }
  }

  if (lista.length === 0) return null
  const colgado = (a) => a.resultado === 'enviando' && ahora - new Date(a.actualizado_en) > 60000
  const texto = (a) => {
    if (colgado(a)) return 'Sin confirmar. Revisa el chat antes de repetirlo.'
    return {
      enviando: 'Enviando…',
      enviado: 'Enviado',
      manual: 'Lo mandaste desde tu WhatsApp',
      fuera_de_plazo: 'No se envió: el cliente no ha escrito en las últimas 24 horas',
      fallido: a.detalle || 'No se envió',
    }[a.resultado]
  }
  const problema = (a) => colgado(a) || a.resultado === 'fuera_de_plazo' || a.resultado === 'fallido'

  return (
    <section className="no-imprimir">
      <h2>Avisos al cliente</h2>
      <ul className="erp-lista compacta">
        {lista.map((a) => (
          <li key={a.id}>
            <div>
              <span>{ESTADOS[a.evento]}</span>
              <span className={problema(a) ? 'erp-alerta' : 'erp-tenue'} role="status">{texto(a)}</span>
              <span className="erp-tenue">{fecha(a.actualizado_en)}, {hora(a.actualizado_en)}</span>
            </div>
            <div className="erp-derecha">
              {problema(a) && (propio?.id === a.id
                ? <a className="erp-boton" target="_blank" rel="noreferrer" href={propio.href} onClick={() => marcarManual(supabase, a.id)}>Abrir WhatsApp</a>
                : <button type="button" className="erp-enlace" onClick={() => preparar(a)}>Usar mi WhatsApp</button>)}
              {(problema(a) || a.resultado === 'enviado') && <button type="button" className="erp-enlace" onClick={() => enviarAviso(supabase, ordenId, a.evento, true)}>Enviar otra vez</button>}
            </div>
          </li>
        ))}
      </ul>
      {error && <p className="erp-error" role="alert">{error}</p>}
    </section>
  )
}

const EJEMPLO = {
  folio: 'RF-ABCD-1234', nombre_cliente: 'Ana', marca: 'Samsung', modelo: 'A34', falla_reportada: 'Pantalla rota', diagnostico: 'La pantalla está dañada',
  precio_cotizado: 1620, total_pagado: 810, saldo_pendiente: 810,
}
const ORDEN_EVENTOS = ['recibido', 'diagnosticando', 'esperando_autorizacion', 'en_reparacion', 'listo_para_entrega', 'entregado', 'sin_reparacion']

export function ConfigurarAvisos({ supabase, admin }) {
  const [avisos, setAvisos] = useState(null)
  const [error, setError] = useState('')
  const [ahora] = useState(() => new Date().toISOString())

  useEffect(() => {
    let vivo = true
    supabase.from('erp_avisos').select('evento, activo, texto').then(({ data, error: e }) => {
      if (!vivo) return
      if (e) setError(mensajeError(e))
      else setAvisos(data.sort((a, b) => ORDEN_EVENTOS.indexOf(a.evento) - ORDEN_EVENTOS.indexOf(b.evento)))
    })
    return () => {
      vivo = false
    }
  }, [supabase])

  async function guardar(evento, cambios) {
    setError('')
    const { error: e } = await supabase.from('erp_avisos').update({ ...cambios, actualizado_en: new Date().toISOString() }).eq('evento', evento)
    if (e) {
      setError(mensajeError(e))
      return false
    }
    setAvisos((l) => l.map((a) => (a.evento === evento ? { ...a, ...cambios } : a)))
    return true
  }

  return (
    <div className="erp-form">
      <div className="erp-titulo"><h1>Avisos al cliente</h1></div>
      <p className="erp-tenue">Se mandan por WhatsApp al cambiar el estado de una orden, una sola vez por estado. WhatsApp solo los acepta si el cliente escribió en las últimas 24 horas; si no, la orden te lo indica.</p>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {!avisos && !error && <p className="erp-tenue">Cargando…</p>}
      {avisos?.map((a) => <Aviso key={a.evento} a={a} ahora={ahora} admin={admin} guardar={guardar} />)}
    </div>
  )
}

function Aviso({ a, ahora, admin, guardar }) {
  const [texto, setTexto] = useState(null)
  const [ocupado, setOcupado] = useState(false)
  const orden = { ...EJEMPLO, estado: a.evento, fecha_recepcion: ahora, fecha_entrega: ahora, ...(a.evento === 'entregado' ? { total_pagado: 1620, saldo_pendiente: 0 } : {}) }
  const garantia = a.evento === 'entregado' ? { fecha_limite: new Date(new Date(ahora).getTime() + 30 * 86400000) } : null
  const ejemplo = llenarAviso(texto ?? a.texto, orden, [{ descripcion: 'Cambio de pantalla', calidad: '', cantidad: 1, precio_unitario: 1620 }], garantia)

  async function hacer(cambios) {
    setOcupado(true)
    const bien = await guardar(a.evento, cambios)
    setOcupado(false)
    return bien
  }
  return (
    <section>
      <div className="erp-subtitulo">
        <h2>{ESTADOS[a.evento]}</h2>
        <label className="erp-casilla">
          <input type="checkbox" checked={a.activo} disabled={!admin || ocupado} onChange={(e) => hacer({ activo: e.target.checked })} />
          {a.activo ? 'Activo' : 'Apagado'}
        </label>
      </div>
      {texto !== null && (
        <>
          <textarea className="erp-mensaje" aria-label={`Texto de ${ESTADOS[a.evento]}`} rows="8" maxLength="2000" value={texto} onChange={(e) => setTexto(e.target.value)} />
          <p className="erp-tenue">Puedes usar {'{nombre} {equipo} {folio} {servicios} {total} {pagado} {resta} {diagnostico} {garantia} {comprobante}'}. Si un dato está vacío, se omite su renglón.</p>
        </>
      )}
      <p className="erp-burbuja">{ejemplo}</p>
      {admin && (texto === null ? (
        <button type="button" className="erp-enlace" onClick={() => setTexto(a.texto)}>Editar texto</button>
      ) : (
        <div className="erp-acciones">
          <button type="button" className="erp-boton" disabled={ocupado || !texto.trim()} onClick={async () => (await hacer({ texto: texto.trim() })) && setTexto(null)}>Guardar texto</button>
          <button type="button" className="erp-boton secundario" onClick={() => setTexto(null)}>Volver</button>
        </div>
      ))}
    </section>
  )
}
