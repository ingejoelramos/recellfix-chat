import { useEffect, useState } from 'react'
import { fecha, hora, mensajeError } from './datos'
import { DIAS_RESPALDO, crearRespaldo, descargar } from './copiaDatos'

const RESUMEN = [
  ['ordenes_servicio', 'Órdenes'], ['clientes', 'Clientes'], ['pagos', 'Pagos'], ['gastos', 'Gastos'], ['garantias', 'Garantías'],
  ['citas_agendadas', 'Citas'], ['precios_servicios', 'Precios'], ['conversaciones', 'Conversaciones'], ['mensajes', 'Mensajes'],
]

export default function Respaldo({ supabase }) {
  const [ultimo, setUltimo] = useState(undefined)
  const [avance, setAvance] = useState('')
  const [error, setError] = useState('')
  const [hecho, setHecho] = useState(null)

  useEffect(() => {
    let vivo = true
    supabase.from('erp_config').select('ultimo_respaldo').single().then(({ data, error: e }) => {
      if (!vivo) return
      if (e) setError(mensajeError(e))
      else setUltimo(data.ultimo_respaldo)
    })
    return () => {
      vivo = false
    }
  }, [supabase])

  async function respaldar() {
    setError('')
    setHecho(null)
    setAvance('Preparando…')
    try {
      const copia = await crearRespaldo(supabase, setAvance)
      descargar(copia)
      setHecho(copia)
      const { creado } = copia.contenido
      const { data, error: e } = await supabase.from('erp_config').update({ ultimo_respaldo: creado }).eq('id', true).select('ultimo_respaldo')
      if (e || !data.length) setError('El archivo se descargó, pero no se pudo anotar la fecha de la copia.')
      else setUltimo(creado)
    } catch (e) {
      setError(mensajeError(e))
    }
    setAvance('')
  }

  return (
    <>
      <div className="erp-titulo"><h1>Respaldo</h1></div>
      <p>Descarga una copia de tus datos: clientes, órdenes, pagos, gastos, garantías, citas, precios y chats.</p>
      {ultimo !== undefined && (
        <p className="erp-tenue">{ultimo ? `Última copia: ${fecha(ultimo)}, ${hora(ultimo)}` : 'Todavía no has hecho ninguna copia.'}</p>
      )}
      <button type="button" className="erp-boton grande" disabled={!!avance} onClick={respaldar}>{avance || 'Descargar respaldo'}</button>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {hecho && (
        <section role="status">
          <h2>Copia lista</h2>
          <p>Comprueba que <strong>{hecho.nombre}</strong> esté en tus descargas y guárdalo en un lugar privado.</p>
          <dl className="erp-resumen erp-respaldo">
            {RESUMEN.map(([t, n]) => <div key={t}><dt>{n}</dt><dd>{hecho.contenido.conteos[t].toLocaleString('es-MX')}</dd></div>)}
          </dl>
        </section>
      )}
      <section>
        <h2>Antes de guardarlo</h2>
        <ul className="erp-puntos">
          <li>El archivo tiene nombres, teléfonos y conversaciones de tus clientes. No lo compartas.</li>
          <li>No incluye el PIN de los equipos ni las fotos y archivos del chat.</li>
          <li>Sirve para recuperar tus datos con ayuda técnica; no se restaura solo.</li>
        </ul>
      </section>
    </>
  )
}

// Recordatorio en el taller cuando pasó una semana sin copia
export function RecordarRespaldo({ supabase }) {
  const [texto, setTexto] = useState('')
  useEffect(() => {
    let vivo = true
    supabase.from('erp_config').select('ultimo_respaldo').single().then(({ data }) => {
      if (!vivo || !data) return
      const dias = data.ultimo_respaldo ? Math.floor((Date.now() - new Date(data.ultimo_respaldo)) / 864e5) : null
      if (dias === null) setTexto('Todavía no tienes un respaldo de tus datos.')
      else if (dias >= DIAS_RESPALDO) setTexto(`Han pasado ${dias} días desde tu último respaldo.`)
    })
    return () => {
      vivo = false
    }
  }, [supabase])
  if (!texto) return null
  return <p className="erp-recordar">{texto} <a className="erp-enlace" href="#/respaldo">Hacer respaldo</a></p>
}
