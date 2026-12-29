import { useState } from 'react'
import { mensajeError, textoComprobante } from './datos'
import { dentroDePlazo, enlaceWhatsapp, enviarTexto } from './whatsapp'

export default function EnviarWhatsapp({ supabase, orden, servicios, garantia }) {
  const [texto, setTexto] = useState(null)
  const [ventana, setVentana] = useState(null)
  const [estado, setEstado] = useState({ t: '', error: false })
  const [enviando, setEnviando] = useState(false)

  async function abrir() {
    setTexto(textoComprobante(orden, servicios, garantia))
    setEstado({ t: '', error: false })
    setVentana(null)
    try {
      setVentana(await dentroDePlazo(supabase, orden))
    } catch (e) {
      setEstado({ t: mensajeError(e), error: true })
    }
  }

  async function enviar() {
    if (enviando) return
    setEnviando(true)
    setEstado({ t: 'Enviando…', error: false })
    const r = await enviarTexto(supabase, orden, texto)
    setEnviando(false)
    if (r.resultado === 'enviado') {
      setTexto(null)
      setEstado({ t: 'Comprobante enviado por WhatsApp', error: false })
    } else if (r.resultado === 'fuera_de_plazo') {
      setVentana(false)
      setEstado({ t: '', error: false })
    } else setEstado({ t: r.detalle, error: true })
  }

  return (
    <section className="erp-form no-imprimir">
      {texto === null ? (
        <button type="button" className="erp-boton secundario" onClick={abrir}>Enviar comprobante por WhatsApp</button>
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
            {ventana === false && <a className="erp-boton" target="_blank" rel="noreferrer" href={enlaceWhatsapp(orden, texto)}>Abrir mi WhatsApp</a>}
            <button type="button" className="erp-boton secundario" disabled={enviando} onClick={() => setTexto(null)}>Volver</button>
          </div>
        </div>
      )}
      {estado.t && <p className={estado.error ? 'erp-error' : 'erp-guardado'} role={estado.error ? 'alert' : 'status'}>{estado.t}</p>}
    </section>
  )
}
