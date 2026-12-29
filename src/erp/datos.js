export const MARCAS = ['Samsung', 'Motorola', 'Apple', 'Xiaomi', 'Huawei', 'Oppo', 'Honor', 'ZTE', 'Vivo', 'Hisense', 'Realme', 'Alcatel', 'TCL', 'OnePlus']

export const FALLAS = ['Pantalla rota', 'Sin imagen', 'No carga', 'No enciende', 'Batería dura poco', 'Se mojó', 'Cámara', 'Bocina o micrófono', 'Botones', 'Software']
export const DANOS = ['Pantalla rota', 'Pantalla sin imagen', 'Tapa trasera', 'Golpes / marcos', 'Cámara', 'Botones', 'Batería inflada', 'Ninguno']
export const ACCESORIOS = ['SIM', 'Funda', 'Cargador', 'Cable', 'Memoria SD', 'Ninguno']
export const METODOS = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' }

export const SERVICIOS = {
  pantalla: 'Cambio de pantalla',
  bateria: 'Cambio de batería',
  puerto_carga: 'Cambio de centro de carga',
  tapa_trasera: 'Cambio de tapa trasera',
  camara: 'Cambio de cámara',
  boton: 'Cambio de botón',
  bocina: 'Cambio de bocina',
  marco: 'Cambio de marco',
  otro: 'Otra pieza',
}

export const ESTADOS = {
  recibido: 'Recibido',
  diagnosticando: 'En diagnóstico',
  pruebas_adicionales: 'Pruebas adicionales',
  esperando_autorizacion: 'Espera autorización',
  reparacion_autorizada: 'Autorizado',
  en_reparacion: 'En reparación',
  pruebas_finales: 'Pruebas finales',
  listo_para_entrega: 'Listo para entregar',
  entrega_agendada: 'Entrega agendada',
  entregado: 'Entregado',
  sin_reparacion: 'Sin reparación',
  cancelado: 'Cancelado',
}
export const CERRADOS = ['entregado', 'sin_reparacion', 'cancelado']

// Siguiente paso habitual desde cada estado
export const SIGUIENTE = {
  recibido: ['diagnosticando', 'Empezar diagnóstico'],
  diagnosticando: ['esperando_autorizacion', 'Pedir autorización'],
  pruebas_adicionales: ['esperando_autorizacion', 'Pedir autorización'],
  esperando_autorizacion: ['reparacion_autorizada', 'El cliente autorizó'],
  reparacion_autorizada: ['en_reparacion', 'Empezar reparación'],
  en_reparacion: ['pruebas_finales', 'Pasar a pruebas finales'],
  pruebas_finales: ['listo_para_entrega', 'Marcar como listo'],
  listo_para_entrega: ['entregado', 'Entregar equipo'],
  entrega_agendada: ['entregado', 'Entregar equipo'],
}
export const TIPOS_PAGO = { anticipo: 'Anticipo', abono: 'Abono', liquidacion: 'Liquidación', devolucion: 'Devolución' }

export const CATEGORIAS = {
  piezas: 'Piezas',
  herramienta: 'Herramienta y material',
  renta: 'Renta',
  servicios: 'Luz, internet y teléfono',
  publicidad: 'Publicidad',
  transporte: 'Transporte',
  comisiones: 'Comisiones',
  sueldos: 'Sueldos y ayuda',
  otro: 'Otro gasto',
  retiro: 'Retiro para mí',
}

const ZONA = 'America/Mazatlan'

export const pesos = (n) =>
  Number(n || 0).toLocaleString('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: Number(n || 0) % 1 ? 2 : 0 })

export const fecha = (v) =>
  new Date(v).toLocaleDateString('es-MX', { timeZone: ZONA, day: '2-digit', month: 'short', year: 'numeric' })

// Para fechas sin hora: "2026-12-29"
export const fechaDia = (d) => fecha(`${d}T12:00:00-07:00`)

export const hora = (v) =>
  new Date(v).toLocaleTimeString('es-MX', { timeZone: ZONA, hour: 'numeric', minute: '2-digit' })

export const dia = (v) => new Date(v).toLocaleDateString('en-CA', { timeZone: ZONA })

// 5213111234567 -> 3111234567
export const telefono10 = (t) => String(t || '').replace(/\D/g, '').slice(-10)

export function telefonoLegible(t) {
  const d = telefono10(t)
  return d.length === 10 ? `${d.slice(0, 3)} ${d.slice(3, 6)} ${d.slice(6)}` : t || ''
}

export function marcaCanonica(texto) {
  const t = String(texto || '').trim().toLowerCase()
  if (!t) return ''
  if (/galaxy|samsung/.test(t)) return 'Samsung'
  if (/moto/.test(t)) return 'Motorola'
  if (/iphone|apple/.test(t)) return 'Apple'
  if (/redmi|poco|xiaomi/.test(t)) return 'Xiaomi'
  return MARCAS.find((m) => m.toLowerCase() === t) || String(texto).trim()
}

// "Galaxy A34" -> "A34": así aparece en la lista de precios
export function claveModelo(modelo, marca) {
  return String(modelo || '')
    .replace(/\b(galaxy|moto)\b/gi, ' ')
    .replace(new RegExp(`\\b${String(marca || '').replace(/[^\p{L}\p{N} ]/gu, '')}\\b`, 'gi'), marca ? ' ' : '$&')
    .replace(/[%_,()*\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

// Las citas guardan los servicios como JSON dentro de un texto
export function serviciosDeCita(valor) {
  let v = valor
  for (let i = 0; i < 2 && typeof v === 'string'; i++) {
    try {
      v = JSON.parse(v)
    } catch {
      return []
    }
  }
  return Array.isArray(v) ? v.filter((s) => s?.servicio) : []
}

export function vigencia(limite, ahora) {
  const dias = Math.ceil((new Date(limite) - ahora) / 86400000)
  if (dias <= 0) return 'Vencida'
  return dias === 1 ? 'Queda 1 día' : `Quedan ${dias} días`
}

// Quita lo que rompería un filtro; tel solo si se escribió un número
export function limpiarBusqueda(texto) {
  const q = texto.replace(/[%_,()*\\"]/g, ' ').replace(/\s+/g, ' ').trim()
  const digitos = q.replace(/\D/g, '')
  return { q, tel: digitos.length >= 4 && !/[a-z]/i.test(q) ? digitos : '' }
}

export function textoComprobante(o, servicios, garantia) {
  const entregado = o.estado === 'entregado'
  const saldo = Number(o.saldo_pendiente)
  const lineas = [
    `Hola, ${o.nombre_cliente}. ${entregado ? 'Entregamos tu equipo. Gracias por tu confianza.' : 'Recibimos tu equipo en RecellFix.'}`,
    '',
    `*Orden:* ${o.folio}`,
    `*Equipo:* ${[o.marca, o.modelo].join(' ')}`,
    `*${entregado ? 'Entrega' : 'Recepción'}:* ${fecha(entregado ? o.fecha_entrega : o.fecha_recepcion)}`,
  ]
  if (!entregado) lineas.push(`*Falla reportada:* ${o.falla_reportada}`)
  lineas.push('')
  if (servicios.length) {
    lineas.push(...servicios.map((s) => `• ${s.descripcion}${s.calidad ? ` (${s.calidad})` : ''}: ${pesos(s.cantidad * s.precio_unitario)}`))
    lineas.push(`*Total:* ${pesos(o.precio_cotizado)}`, `*Pagado:* ${pesos(o.total_pagado)}`)
    if (saldo > 0) lineas.push(`*Resta:* ${pesos(saldo)}`)
  } else lineas.push('El precio se confirma después del diagnóstico.')
  if (entregado && garantia) lineas.push('', `*Garantía hasta:* ${fecha(garantia.fecha_limite)}. Cubre solo la reparación realizada y se pierde por golpes, humedad o manipulación posterior.`)
  if (!entregado) lineas.push('', 'Para recoger tu equipo, presenta esta orden.')
  lineas.push('', 'RecellFix · Juventino Espinoza 29, Col. Gobernadores, Tepic')
  return lineas.join('\n')
}

// Llena un aviso. Si un dato está vacío, se omite el renglón que lo usa.
export function llenarAviso(plantilla, o, servicios, garantia) {
  const hay = servicios.length > 0
  const datos = {
    nombre: o.nombre_cliente,
    equipo: [o.marca, o.modelo].filter(Boolean).join(' '),
    folio: o.folio,
    diagnostico: o.diagnostico,
    servicios: servicios.map((s) => `• ${s.descripcion}${s.calidad ? ` (${s.calidad})` : ''}: ${pesos(s.cantidad * s.precio_unitario)}`).join('\n'),
    total: hay && pesos(o.precio_cotizado),
    pagado: hay && pesos(o.total_pagado),
    resta: Number(o.saldo_pendiente) > 0 && pesos(o.saldo_pendiente),
    garantia: garantia && fecha(garantia.fecha_limite),
    comprobante: textoComprobante(o, servicios, garantia),
  }
  return plantilla
    .split('\n')
    .filter((r) => [...r.matchAll(/\{(\w+)\}/g)].every(([, k]) => !(k in datos) || datos[k]))
    .map((r) => r.replace(/\{(\w+)\}/g, (t, k) => (k in datos ? datos[k] : t)))
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export function datosFaltantes(o) {
  const faltan = []
  if (o.enciende === null) faltan.push('si enciende')
  if (!o.imei) faltan.push('IMEI')
  if (!o.color) faltan.push('color')
  if (!o.servicio) faltan.push('servicio y precio')
  return faltan
}

export function mensajeError(error) {
  const m = error?.message || ''
  if (/fetch|network/i.test(m)) return 'No hay conexión. Tus datos siguen aquí: revisa el internet y vuelve a intentar.'
  if (/idx_ordenes_cita_unica/.test(m)) return 'Esta cita ya tiene una orden abierta.'
  if (/garantia_reclamos_uno_abierto/.test(m)) return 'Esta garantía ya tiene un reclamo por resolver.'
  if (/jwt|expired/i.test(m)) return 'Tu sesión venció. Vuelve a iniciar sesión.'
  return m || 'Ocurrió un error. Intenta de nuevo.'
}
