import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { AvisosDeOrden } from './avisos'
import { METODOS, fecha, hora, mensajeError, pesos, telefonoLegible } from './datos'

export default function Comprobante({ supabase, ordenId }) {
  const [comp, setComp] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let activo = true
    supabase
      .from('orden_comprobantes')
      .select('datos, condiciones, firmante, recibio, creado_en')
      .eq('orden_id', ordenId)
      .eq('tipo', 'recepcion')
      .order('creado_en', { ascending: false })
      .limit(1)
      .maybeSingle()
      .then(({ data, error: e }) => {
        if (!activo) return
        if (e) setError(mensajeError(e))
        else if (!data) setError('Esta orden no tiene comprobante de recepción.')
        else setComp(data)
      })
    return () => {
      activo = false
    }
  }, [supabase, ordenId])

  // Si no cabe en media hoja: primero letra compacta y, si no basta, una hoja por copia
  const hoja = useRef(null)
  const [ajuste, setAjuste] = useState(0)
  useLayoutEffect(() => {
    const copia = hoja.current?.querySelector('.copia')
    if (copia && ajuste < 2 && copia.scrollHeight > copia.clientHeight + 1) setAjuste(ajuste + 1)
  }, [comp, ajuste])

  if (error) return <p className="erp-error" role="alert">{error}</p>
  if (!comp) return <p className="erp-tenue">Cargando…</p>

  return (
    <>
      <div className="erp-titulo no-imprimir">
        <h1>Orden {comp.datos.orden.folio}</h1>
        <div className="erp-acciones">
          <a className="erp-boton secundario" href={`#/orden/${ordenId}`}>Ver orden</a>
          <button type="button" className="erp-boton" onClick={() => window.print()}>Imprimir 2 copias</button>
        </div>
      </div>
      <p className="erp-tenue no-imprimir">{ajuste < 2 ? 'Sale en una hoja carta: una copia para el cliente y otra para ti. El cliente firma ambas.' : 'Esta orden tiene mucho texto: sale una hoja por copia. El cliente firma ambas.'}</p>
      <AvisosDeOrden supabase={supabase} ordenId={ordenId} />
      <div className="hoja-marco">
        <div className={`hoja ${['', 'compacta', 'por-separado'][ajuste]}`} ref={hoja}>
          <Copia comp={comp} para="Copia del cliente" />
          <Copia comp={comp} para="Copia RecellFix" />
        </div>
      </div>
    </>
  )
}

function Copia({ comp, para }) {
  const { orden: o, servicios } = comp.datos
  const siNo = (v) => (v === null || v === undefined ? 'No revisado' : v ? 'Sí' : 'No')
  const lista = (a, otro) => [...(a || []), otro].filter(Boolean).join(', ') || 'Sin anotar'
  return (
    <article className="copia">
      <header>
        <div>
          <b className="copia-logo">RecellFix</b>
          <span>Reparación de celulares · Juventino Espinoza 29, Col. Gobernadores, Tepic</span>
        </div>
        <div className="copia-folio">
          <b>{o.folio}</b>
          <span>{fecha(o.fecha_recepcion)}, {hora(o.fecha_recepcion)}</span>
          <span>Orden de recepción · {para}</span>
        </div>
      </header>

      <div className="copia-datos">
        <Dato n="Cliente" v={o.nombre_cliente} />
        <Dato n="WhatsApp" v={telefonoLegible(o.numero_whatsapp)} />
        <Dato n="Equipo" v={[o.marca, o.modelo, o.variante].filter(Boolean).join(' ')} />
        <Dato n="Color" v={o.color || 'Sin anotar'} />
        <Dato n="IMEI / serie" v={o.imei || 'Sin anotar'} />
        <Dato n="Enciende" v={siNo(o.enciende)} />
        <Dato n="Mojado" v={siNo(o.mojado)} />
        <Dato n="Accesorios" v={lista(o.accesorios, o.accesorios_otro)} />
        <Dato ancho n="Falla reportada" v={o.falla_reportada} />
        <Dato ancho n="Daños visibles" v={lista(o.danos_visibles, o.observaciones_recepcion)} />
      </div>
      {o.enciende !== true && (
        <p className="copia-nota">
          {o.enciende === false ? 'El equipo se recibió sin encender' : 'No se revisó si el equipo enciende'}: no se comprobaron sus demás funciones.
        </p>
      )}

      <div className="copia-costos">
        <table>
          <tbody>
            {servicios.map((s) => (
              <tr key={s.id}>
                <td>{s.cantidad > 1 ? `${s.cantidad} × ` : ''}{s.descripcion}{s.calidad ? ` (${s.calidad})` : ''}</td>
                <td>{pesos(s.cantidad * s.precio_unitario)}</td>
              </tr>
            ))}
            {servicios.length === 0 && <tr><td>Precio por confirmar después del diagnóstico</td><td /></tr>}
          </tbody>
        </table>
        <dl>
          <div><dt>Total</dt><dd>{servicios.length ? pesos(o.precio_cotizado) : 'Por confirmar'}</dd></div>
          <div><dt>Anticipo{o.anticipo_pagado > 0 && METODOS[o.metodo_pago] ? ` (${METODOS[o.metodo_pago].toLowerCase()})` : ''}</dt><dd>{pesos(o.anticipo_pagado)}</dd></div>
          <div className="resta"><dt>Resta</dt><dd>{servicios.length ? pesos(o.saldo_pendiente) : 'Por confirmar'}</dd></div>
        </dl>
      </div>

      <p className="copia-condiciones">{comp.condiciones}</p>

      <footer>
        <div>Firma del cliente<br /><span>{comp.firmante}</span></div>
        <div>Recibió<br /><span>{comp.recibio}</span></div>
      </footer>
    </article>
  )
}

function Dato({ n, v, ancho }) {
  return (
    <div className={ancho ? 'ancho' : undefined}>
      <span>{n}</span>
      <b>{v || '—'}</b>
    </div>
  )
}
