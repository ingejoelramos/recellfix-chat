// Pide enviar por WhatsApp un mensaje que ya está guardado en la base
export async function pedirEnvio(supabase, mensajeId) {
  const { data } = await supabase.auth.getSession()
  const respuesta = await fetch('/api/enviar-whatsapp', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token || ''}` },
    body: JSON.stringify({ mensaje_id: mensajeId }),
  })
  if (respuesta.ok) return
  const { error } = await respuesta.json().catch(() => ({}))
  const fallo = new Error(error || 'No se pudo enviar el mensaje.')
  fallo.respondido = true
  throw fallo
}
