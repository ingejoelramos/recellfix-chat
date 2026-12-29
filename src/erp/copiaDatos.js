import { dia } from './datos'

// En orden de restauración: primero las tablas de las que dependen las demás.
// Quedan fuera los accesos de los equipos (PIN) y los avisos de cada navegador.
const TABLAS = [
  ['perfiles', 'usuarios'],
  ['erp_config', 'configuración'],
  ['erp_avisos', 'avisos'],
  ['precios_servicios', 'precios'],
  ['clientes', 'clientes'],
  ['listas_chat', 'listas'],
  ['conversaciones', 'conversaciones'],
  ['mensajes', 'mensajes'],
  ['conversacion_listas', 'listas'],
  ['citas_agendadas', 'citas'],
  ['ordenes_servicio', 'órdenes'],
  ['orden_servicios', 'servicios'],
  ['pagos', 'pagos'],
  ['orden_historial', 'historial'],
  ['orden_comprobantes', 'comprobantes'],
  ['orden_fotos', 'fotos'],
  ['orden_avisos', 'avisos'],
  ['garantias', 'garantías'],
  ['garantia_reclamos', 'reclamos'],
  ['gastos', 'gastos'],
]
const LLAVE = { erp_avisos: 'evento' }
// Sin id propio y con pocas filas: se lee completa en una sola página
const UNA_PAGINA = ['conversacion_listas', 'erp_config']

export const DIAS_RESPALDO = 7

async function leerTabla(supabase, tabla) {
  const { count, error } = await supabase.from(tabla).select('*', { count: 'exact', head: true })
  if (error) throw error
  const filas = []
  if (UNA_PAGINA.includes(tabla)) {
    const { data, error: fallo } = await supabase.from(tabla).select('*')
    if (fallo) throw fallo
    filas.push(...data)
  } else {
    // Avanza por llave y no por posición: un mensaje nuevo a media copia no desplaza las páginas
    const llave = LLAVE[tabla] || 'id'
    for (;;) {
      let consulta = supabase.from(tabla).select('*').order(llave).limit(1000)
      if (filas.length) consulta = consulta.gt(llave, filas.at(-1)[llave])
      const { data, error: fallo } = await consulta
      if (fallo) throw fallo
      if (data.length === 0) break
      filas.push(...data)
    }
  }
  if (count === null || filas.length < count) throw new Error(`La copia de ${tabla} salió incompleta. Inténtalo de nuevo.`)
  return filas
}

export async function crearRespaldo(supabase, alAvanzar) {
  const { data: admin, error } = await supabase.rpc('es_admin')
  if (error) throw error
  if (!admin) throw new Error('Solo el administrador puede descargar el respaldo.')
  const tablas = {}
  for (const [i, [tabla, nombre]] of TABLAS.entries()) {
    alAvanzar(`Copiando ${nombre}… ${i + 1} de ${TABLAS.length}`)
    tablas[tabla] = await leerTabla(supabase, tabla)
  }
  const creado = new Date().toISOString()
  return {
    nombre: `respaldo-recellfix-${dia(creado)}.json`,
    contenido: {
      sistema: 'RecellFix',
      version: 1,
      creado,
      no_incluye: ['PIN o patrón de los equipos', 'fotos y archivos del chat', 'suscripciones a notificaciones'],
      conteos: Object.fromEntries(Object.entries(tablas).map(([t, f]) => [t, f.length])),
      tablas,
    },
  }
}

export function descargar({ nombre, contenido }) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(contenido)], { type: 'application/json' }))
  const enlace = document.createElement('a')
  enlace.href = url
  enlace.download = nombre
  document.body.append(enlace)
  enlace.click()
  enlace.remove()
  setTimeout(() => URL.revokeObjectURL(url), 60000)
}
