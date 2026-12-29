import { useCallback, useEffect, useState } from 'react'
import { CATEGORIAS, METODOS, dia, fechaDia, mensajeError, pesos } from './datos'
import { Campo } from './comunes'
import { FormaGasto, ListaGastos } from './gastos'

const sumar = (d, n) => {
  const f = new Date(`${d}T12:00:00Z`)
  f.setUTCDate(f.getUTCDate() + n)
  return f.toISOString().slice(0, 10)
}

const PERIODOS = { hoy: 'Hoy', semana: 'Esta semana', mes: 'Este mes', anterior: 'Mes anterior', otro: 'Otras fechas' }

function rango(periodo) {
  const hoy = dia(Date.now())
  const inicioMes = `${hoy.slice(0, 7)}-01`
  if (periodo === 'hoy') return { desde: hoy, hasta: hoy }
  // La semana empieza en lunes
  if (periodo === 'semana') return { desde: sumar(hoy, -((new Date(`${hoy}T12:00:00Z`).getUTCDay() + 6) % 7)), hasta: hoy }
  if (periodo === 'anterior') {
    const fin = sumar(inicioMes, -1)
    return { desde: `${fin.slice(0, 7)}-01`, hasta: fin }
  }
  return { desde: inicioMes, hasta: hoy }
}

export default function Finanzas({ supabase }) {
  const [periodo, setPeriodo] = useState('mes')
  const [r, setR] = useState(() => rango('mes'))
  const [d, setD] = useState(null)
  const [error, setError] = useState('')
  const [nuevo, setNuevo] = useState(false)
  const [vuelta, setVuelta] = useState(0)
  const recargar = useCallback(() => setVuelta((v) => v + 1), [])
  const { desde, hasta } = r
  const fechasMal = !desde || !hasta || desde > hasta

  useEffect(() => {
    if (fechasMal) return
    let activo = true
    supabase.rpc('erp_finanzas', { desde, hasta }).then(({ data, error: e }) => {
      if (!activo) return
      setError(e ? mensajeError(e) : '')
      setD(e ? null : data)
    })
    return () => {
      activo = false
    }
  }, [supabase, desde, hasta, fechasMal, vuelta])

  function elegir(p) {
    setPeriodo(p)
    if (p !== 'otro') setR(rango(p))
  }

  return (
    <div className="erp-form">
      <div className="erp-titulo">
        <h1>Finanzas</h1>
        {!nuevo && <button type="button" className="erp-boton" onClick={() => setNuevo(true)}>Registrar gasto</button>}
      </div>
      {nuevo && <FormaGasto supabase={supabase} alVolver={() => setNuevo(false)} alGuardar={() => { setNuevo(false); recargar() }} />}

      <div className="erp-chips" role="group" aria-label="Periodo">
        {Object.entries(PERIODOS).map(([k, t]) => <button key={k} type="button" aria-pressed={periodo === k} onClick={() => elegir(k)}>{t}</button>)}
      </div>
      {periodo === 'otro' && (
        <div className="erp-dos">
          <Campo id="desde" t="Desde"><input type="date" value={desde} onChange={(e) => setR({ ...r, desde: e.target.value })} /></Campo>
          <Campo id="hasta" t="Hasta" e={fechasMal ? 'Revisa las fechas.' : ''}><input type="date" value={hasta} onChange={(e) => setR({ ...r, hasta: e.target.value })} /></Campo>
        </div>
      )}
      {error && <p className="erp-error" role="alert">{error}</p>}
      {!d && !error && <p className="erp-tenue">Cargando…</p>}
      {d && !fechasMal && <Resumen d={d} r={r} supabase={supabase} recargar={recargar} />}
    </div>
  )
}

function Resumen({ d, r, supabase, recargar }) {
  const ganancia = d.ingresos - d.gastos
  const sinCosto = d.reparaciones.filter((x) => !x.con_costo).length
  return (
    <>
      <p className="erp-tenue">{r.desde === r.hasta ? fechaDia(r.desde) : `Del ${fechaDia(r.desde)} al ${fechaDia(r.hasta)}`}</p>
      <dl className="erp-resumen">
        <div><dt>Ingresos</dt><dd>{pesos(d.ingresos)}</dd></div>
        <div><dt>Gastos</dt><dd>{pesos(d.gastos)}</dd></div>
        <div><dt>{ganancia < 0 ? 'Pérdida' : 'Ganancia'}</dt><dd className={ganancia < 0 ? 'erp-negativo' : 'erp-positivo'}>{pesos(Math.abs(ganancia))}</dd></div>
      </dl>
      <p className="erp-tenue">
        {d.retiros > 0 && `Además retiraste ${pesos(d.retiros)} para ti. `}
        {d.por_cobrar > 0 && `Hoy te deben ${pesos(d.por_cobrar)} en total.`}
      </p>

      <section>
        <h2>Dinero por método</h2>
        {d.metodos.length === 0 ? <p className="erp-tenue">Sin movimientos en estas fechas.</p> : (
          <table className="erp-tabla">
            <thead><tr><th>Método</th><th>Entró</th><th>Salió</th><th>Diferencia</th></tr></thead>
            <tbody>
              {d.metodos.map((m) => (
                <tr key={m.metodo}><td>{METODOS[m.metodo]}</td><td>{pesos(m.entro)}</td><td>{pesos(m.salio)}</td><td><b>{pesos(m.entro - m.salio)}</b></td></tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section>
        <h2>Ganancia por reparación entregada</h2>
        {sinCosto > 0 && <p className="erp-alerta">{sinCosto === 1 ? 'A 1 reparación le falta' : `A ${sinCosto} reparaciones les falta`} el costo de la pieza. Ábrela para agregarlo si usaste alguna.</p>}
        {d.reparaciones.length === 0 && <p className="erp-tenue">No entregaste equipos en estas fechas.</p>}
        <ul className="erp-lista">
          {d.reparaciones.map((x) => (
            <li key={x.id}>
              <div>
                <a className="erp-principal" href={`#/orden/${x.id}`}>{x.marca} {x.modelo}</a>
                <span>{x.servicio || 'Sin servicio'}</span>
                <span className="erp-tenue">{x.nombre_cliente} · {x.folio}</span>
              </div>
              <div className="erp-derecha">
                <b className={x.pagado - x.costo < 0 ? 'erp-negativo' : ''}>{pesos(x.pagado - x.costo)}</b>
                <span className="erp-tenue">{pesos(x.pagado)} − {x.con_costo ? pesos(x.costo) : 'sin costo'}</span>
                {x.saldo > 0 && <span className="erp-alerta">Debe {pesos(x.saldo)}</span>}
              </div>
            </li>
          ))}
        </ul>
      </section>

      {d.dias.length > 1 && (
        <section>
          <h2>Por día</h2>
          <table className="erp-tabla">
            <thead><tr><th>Día</th><th>Ingresos</th><th>Gastos</th></tr></thead>
            <tbody>{d.dias.map((x) => <tr key={x.dia}><td>{fechaDia(x.dia)}</td><td>{pesos(x.ingresos)}</td><td>{pesos(x.gastos)}</td></tr>)}</tbody>
          </table>
        </section>
      )}

      <section>
        <h2>Gastos y retiros</h2>
        {d.categorias.length > 1 && <p className="erp-tenue">{d.categorias.map((c) => `${CATEGORIAS[c.categoria]} ${pesos(c.monto)}`).join(' · ')}</p>}
        {d.lista_gastos.length === 0 && <p className="erp-tenue">Sin gastos en estas fechas.</p>}
        <ListaGastos supabase={supabase} gastos={d.lista_gastos} alCambiar={recargar} />
      </section>
    </>
  )
}
