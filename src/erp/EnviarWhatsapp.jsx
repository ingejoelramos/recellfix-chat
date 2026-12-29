import { useState } from 'react'
import { getSendWebhookUrl } from '../lib/n8nConfig'
import { mensajeError, telefono10, textoComprobante } from './datos'

const DIA = 24 * 60 * 60 * 1000
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

export default function EnviarWhatsapp({ supabase, orden, servicios, garantia }) {
  const [texto, setTexto] = useState(null)
  const [ventana, setVentana] = useState(null)
  const [estado, setEstado] = useState({ t: '', error: false })
  const [enviando, setEnviando] = useState(false)

  // WhatsApp solo acepta mensajes libres hasta 24 horas después del último mensaje del cliente
  async function dentroDePlazo() {
    if (!orden.conversacion_id) return false
    const { data, error } = await supabase
      .from('mensajes')
      .select('creado_en')
      .eq('conversacion_id', orden.conversacion_id)
      .eq('remitente', 'cliente')
      .order('creado_en', { ascending: false })
      .limit(1)
      .maybeSingle()
    if (error) throw error
    return !!data && Date.now() - new Date(data.creado_en) < DIA
  }

  async function abrir() {
    setTexto(textoComprobante(orden, servicios, garantia))
    setEstado({ t: '', error: false })
    setVentana(null)
    try {
      setVentana(await dentroDePlazo())
    } catch (e) {
      setEstado({ t: mensajeError(e), error: true })
    }
  }

  async function enviar() {
    if (enviando) return
    setEnviando(true)
    setEstado({ t: 'Enviando…', error: false })
    try {
      if (!(await dentroDePlazo())) {
        setVentana(false)
        setEstado({ t: '', error: false })
        return
      }
      const contenido = texto.trim()
      const { data: m, error } = await supabase
        .from('mensajes')
        .insert({ conversacion_id: orden.conversacion_id, remitente: 'humano', contenido, tipo: 'texto' })
        .select('id')
        .single()
      if (error) throw error
      let respuesta = null
      try {
        respuesta = await fetch(getSendWebhookUrl(), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ numero_whatsapp: orden.numero_whatsapp, conversacion_id: orden.conversacion_id, contenido, mensaje_id: m.id }),
        })
      } catch {
        // Se revisa abajo: pudo haberse enviado aunque no llegara la respuesta
      }
      if (respuesta && !respuesta.ok) throw new Error('No se pudo enviar. Revisa el chat antes de intentar de nuevo.')
      for (let i = 0; i < 8; i++) {
        await esperar(1500)
        const { data } = await supabase.from('mensajes').select('wamid, estado_entrega, motivo_fallo').eq('id', m.id).maybeSingle()
        if (data?.estado_entrega === 'fallido') throw new Error(`WhatsApp no lo entregó: ${data.motivo_fallo || 'motivo desconocido'}`)
        if (data?.wamid) {
          setTexto(null)
          setEstado({ t: 'Comprobante enviado por WhatsApp', error: false })
          return
        }
      }
      throw new Error('Todavía no hay confirmación. Revisa el chat antes de enviarlo otra vez.')
    } catch (e) {
      setEstado({ t: mensajeError(e), error: true })
    } finally {
      setEnviando(false)
    }
  }

  return (
    <section className="erp-form no-imprimir">
      {texto === null ? (
        <button type="button" className="erp-boton secundario" onClick={abrir}>Enviar por WhatsApp</button>
      ) : (
        <div className="erp-confirmar">
          <label className="erp-campo">
            <span>Mensaje para {orden.nombre_cliente}</span>
            <textarea className="erp-mensaje" rows="12" value={texto} onChange={(e) => setTexto(e.target.value)} />
          </label>
          {ventana === false && (
            <p className="erp-alerta">{orden.conversacion_id ? 'Pasaron más de 24 horas desde su último mensaje' : 'Este cliente no ha escrito al WhatsApp del taller'}, así que no se puede enviar desde aquí. Puedes mandarlo desde el WhatsApp de tu teléfono.</p>
          )}
          <div className="erp-acciones">
            {ventana && <button type="button" className="erp-boton" disabled={enviando || !texto.trim()} onClick={enviar}>Enviar</button>}
            {ventana === false && <a className="erp-boton" target="_blank" rel="noreferrer" href={`https://wa.me/52${telefono10(orden.numero_whatsapp)}?text=${encodeURIComponent(texto)}`}>Abrir mi WhatsApp</a>}
            <button type="button" className="erp-boton secundario" disabled={enviando} onClick={() => setTexto(null)}>Volver</button>
          </div>
        </div>
      )}
      {estado.t && <p className={estado.error ? 'erp-error' : 'erp-guardado'} role={estado.error ? 'alert' : 'status'}>{estado.t}</p>}
    </section>
  )
}
