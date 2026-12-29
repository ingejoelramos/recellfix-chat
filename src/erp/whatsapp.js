import { getSendWebhookUrl } from '../lib/n8nConfig'
import { llenarAviso, mensajeError, telefono10 } from './datos'

const DIA = 24 * 60 * 60 * 1000
const esperar = (ms) => new Promise((r) => setTimeout(r, ms))

export const enlaceWhatsapp = (orden, texto) => `https://wa.me/52${telefono10(orden.numero_whatsapp)}?text=${encodeURIComponent(texto)}`

// WhatsApp solo acepta mensajes libres hasta 24 horas después del último mensaje del cliente
export async function dentroDePlazo(supabase, orden) {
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

// Devuelve { resultado: 'enviado' | 'fuera_de_plazo' | 'fallido', detalle, mensaje_id }
export async function enviarTexto(supabase, orden, texto) {
  let mensaje_id = null
  const fallo = (detalle) => ({ resultado: 'fallido', detalle, mensaje_id })
  try {
    if (!(await dentroDePlazo(supabase, orden))) return { resultado: 'fuera_de_plazo', detalle: null, mensaje_id }
    const contenido = texto.trim()
    const { data: m, error } = await supabase
      .from('mensajes')
      .insert({ conversacion_id: orden.conversacion_id, remitente: 'humano', contenido, tipo: 'texto' })
      .select('id')
      .single()
    if (error) throw error
    mensaje_id = m.id
    let respuesta = null
    try {
      respuesta = await fetch(getSendWebhookUrl(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ numero_whatsapp: orden.numero_whatsapp, conversacion_id: orden.conversacion_id, contenido, mensaje_id }),
      })
    } catch {
      // Se revisa abajo: pudo haberse enviado aunque no llegara la respuesta
    }
    if (respuesta && !respuesta.ok) return fallo('No se pudo enviar. Revisa el chat antes de intentar de nuevo.')
    for (let i = 0; i < 8; i++) {
      await esperar(1500)
      const { data } = await supabase.from('mensajes').select('wamid, estado_entrega, motivo_fallo').eq('id', mensaje_id).maybeSingle()
      if (data?.estado_entrega === 'fallido') return fallo(`WhatsApp no lo entregó: ${data.motivo_fallo || 'motivo desconocido'}`)
      if (data?.wamid) return { resultado: 'enviado', detalle: null, mensaje_id }
    }
    return fallo('Todavía no hay confirmación. Revisa el chat antes de enviarlo otra vez.')
  } catch (e) {
    return fallo(mensajeError(e))
  }
}

export async function textoDeAviso(supabase, ordenId, evento) {
  const [a, o, s, g] = await Promise.all([
    supabase.from('erp_avisos').select('texto').eq('evento', evento).single(),
    supabase.from('ordenes_servicio').select('*').eq('id', ordenId).single(),
    supabase.from('orden_servicios').select('*').eq('orden_id', ordenId).order('creado_en'),
    supabase.from('garantias').select('fecha_limite').eq('orden_servicio_id', ordenId).maybeSingle(),
  ])
  const error = [a, o, s, g].find((r) => r.error)?.error
  if (error) throw error
  return { orden: o.data, texto: llenarAviso(a.data.texto, o.data, s.data, g.data) }
}

export const CAMBIO_AVISO = 'erp-aviso'
const avisarCambio = () => window.dispatchEvent(new Event(CAMBIO_AVISO))

// Un solo aviso por orden y estado: el renglón único evita mandarlo dos veces.
// No interrumpe a quien llama; el resultado queda en orden_avisos.
export async function enviarAviso(supabase, ordenId, evento, repetir = false) {
  const llave = (c) => c.eq('orden_id', ordenId).eq('evento', evento)
  const tabla = () => supabase.from('orden_avisos')
  const { error } = repetir
    ? await llave(tabla().update({ resultado: 'enviando', detalle: null, actualizado_en: new Date().toISOString() }))
    : await tabla().insert({ orden_id: ordenId, evento })
  if (error) return
  avisarCambio()
  let r
  try {
    const { orden, texto } = await textoDeAviso(supabase, ordenId, evento)
    r = await enviarTexto(supabase, orden, texto)
  } catch (e) {
    r = { resultado: 'fallido', detalle: mensajeError(e), mensaje_id: null }
  }
  await llave(tabla().update({ ...r, actualizado_en: new Date().toISOString() }))
  avisarCambio()
}

export async function marcarManual(supabase, id) {
  await supabase.from('orden_avisos').update({ resultado: 'manual', detalle: null, actualizado_en: new Date().toISOString() }).eq('id', id)
  avisarCambio()
}
