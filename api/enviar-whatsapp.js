// Vercel Serverless Function: única puerta de salida del panel hacia n8n.
// Recibe solo el id de un mensaje ya guardado. Lo lee con la sesión de quien
// llama, así que las reglas de la base deciden si tiene permiso, y toma de ahí
// el número y el contenido: el navegador no puede elegir a quién se envía.
//
// Variable de entorno (solo en Vercel, nunca en git):
//   N8N_ENVIO_SECRET   clave que n8n exige en el encabezado x-recellfix-clave

const SUPABASE_URL = 'https://nraojaytexeayivtjbhr.supabase.co'
// Clave pública del proyecto, la misma que usa el panel
const SUPABASE_KEY = 'sb_publishable_M0tRWCGfyUa1Nd1y96iT_w_aViXo3dp'
const N8N_URL = 'https://ingejoelramos.app.n8n.cloud/webhook/enviar-mensaje-humano'
const ARCHIVOS = `${SUPABASE_URL}/storage/v1/object/public/whatsapp-media/`
const VIGENCIA = 10 * 60 * 1000
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  const responder = (codigo, error) => res.status(codigo).json(error ? { error } : { ok: true })
  if (req.method !== 'POST') return responder(405, 'Método no permitido')

  const sesion = /^Bearer (\S+)$/.exec(req.headers.authorization || '')?.[1]
  if (!sesion) return responder(401, 'Inicia sesión de nuevo.')
  const id = req.body?.mensaje_id
  if (typeof id !== 'string' || !UUID.test(id)) return responder(400, 'Falta el mensaje.')

  const base = (ruta, opciones = {}) =>
    fetch(`${SUPABASE_URL}/rest/v1/${ruta}`, {
      ...opciones,
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${sesion}`, 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(8000),
    })

  let mensaje
  try {
    const r = await base(`mensajes?id=eq.${id}&select=id,remitente,contenido,tipo,media_url,wamid,creado_en,conversacion:conversaciones!mensajes_conversacion_id_fkey(id,numero_whatsapp)`)
    if (r.status === 401 || r.status === 403) return responder(401, 'Inicia sesión de nuevo.')
    if (!r.ok) throw new Error(`Supabase ${r.status}`)
    mensaje = (await r.json())[0]
  } catch (e) {
    console.error('enviar-whatsapp, lectura:', e.message)
    return responder(502, 'No se pudo leer el mensaje.')
  }

  // Sin permiso o inexistente se ven igual
  if (!mensaje?.conversacion) return responder(404, 'No se encontró el mensaje.')
  if (mensaje.remitente !== 'humano') return responder(400, 'Este mensaje no se envía desde el panel.')
  if (mensaje.wamid || Date.now() - new Date(mensaje.creado_en) > VIGENCIA) return responder(409, 'Este mensaje ya se había procesado.')
  if (mensaje.media_url && !mensaje.media_url.startsWith(ARCHIVOS)) return responder(400, 'El archivo no es válido.')

  try {
    const r = await fetch(N8N_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-recellfix-clave': process.env.N8N_ENVIO_SECRET || '' },
      body: JSON.stringify({
        numero_whatsapp: mensaje.conversacion.numero_whatsapp,
        conversacion_id: mensaje.conversacion.id,
        contenido: mensaje.contenido,
        tipo: mensaje.tipo,
        media_url: mensaje.media_url,
        mensaje_id: mensaje.id,
      }),
      signal: AbortSignal.timeout(8000),
    })
    if (r.ok) return responder(200)
    console.error('enviar-whatsapp, n8n respondió', r.status)
  } catch (e) {
    // Sin respuesta no se sabe si salió: no se marca como fallido
    console.error('enviar-whatsapp, n8n:', e.message)
    return responder(504, 'No hubo respuesta del servicio de envío. Revisa el chat antes de repetirlo.')
  }

  // n8n lo rechazó: queda marcado para que se vea en el chat
  await base(`mensajes?id=eq.${id}`, {
    method: 'PATCH',
    body: JSON.stringify({ estado_entrega: 'fallido', motivo_fallo: 'El servicio de envío rechazó el mensaje' }),
  }).catch((e) => console.error('enviar-whatsapp, marca:', e.message))
  return responder(502, 'El servicio de envío rechazó el mensaje.')
}
