import { useCallback, useEffect, useState } from 'react'
import { CERRADOS, mensajeError, pesos } from './datos'
import { FormaGasto, ListaGastos } from './gastos'

// Solo para el administrador: lo que costó la reparación y lo que deja
export default function CostoOrden({ supabase, o }) {
  const [gastos, setGastos] = useState(null)
  const [error, setError] = useState('')
  const [nuevo, setNuevo] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  const recargar = useCallback(() => setVuelta((v) => v + 1), [])

  useEffect(() => {
    let activo = true
    supabase.from('gastos').select('*').eq('orden_id', o.id).order('creado_en').then(({ data, error: e }) => {
      if (!activo) return
      setError(e ? mensajeError(e) : '')
      if (!e) setGastos(data)
    })
    return () => {
      activo = false
    }
  }, [supabase, o.id, vuelta])

  const costo = (gastos || []).filter((g) => !g.anulado).reduce((t, g) => t + Number(g.monto), 0)
  const cerrada = CERRADOS.includes(o.estado)
  const ganancia = Number(cerrada ? o.total_pagado : o.precio_cotizado) - costo

  return (
    <section>
      <h2>Costo y ganancia</h2>
      {error && <p className="erp-error" role="alert">{error}</p>}
      {gastos && (
        <>
          {gastos.length === 0 && <p className="erp-tenue">Sin costo registrado.</p>}
          <ListaGastos supabase={supabase} gastos={gastos} alCambiar={recargar} />
          {costo > 0 && <p className="erp-total"><span>Costo {pesos(costo)}</span><b className={ganancia < 0 ? 'erp-negativo' : ''}>{cerrada ? 'Ganancia' : 'Ganancia esperada'} {pesos(ganancia)}</b></p>}
          {nuevo
            ? <FormaGasto supabase={supabase} ordenId={o.id} alVolver={() => setNuevo(false)} alGuardar={() => { setNuevo(false); recargar() }} />
            : <button type="button" className="erp-boton secundario" onClick={() => setNuevo(true)}>Agregar costo</button>}
        </>
      )}
    </section>
  )
}
