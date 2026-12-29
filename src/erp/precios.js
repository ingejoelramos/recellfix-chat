import { useEffect, useState } from 'react'
import { SERVICIOS, claveModelo } from './datos'

const VACIO = []

export function usePrecios(supabase, marca, clave) {
  const [resultado, setResultado] = useState({ busqueda: '', precios: VACIO })
  const busqueda = marca && clave.length >= 2 ? `${marca}|${clave}` : ''

  useEffect(() => {
    if (!busqueda) return
    let activo = true
    const espera = setTimeout(async () => {
      const { data } = await supabase
        .from('precios_servicios')
        .select('id, categoria, modelo, calidad, precio')
        .eq('marca', marca)
        .eq('disponible', true)
        .ilike('modelo', `%${clave}%`)
        .order('precio', { ascending: false })
        .limit(60)
      if (!activo) return
      // Primero el modelo exacto; A34 no debe esconderse detrás de A346
      const exacto = (m) => (claveModelo(m, marca).toLowerCase() === clave.toLowerCase() ? 0 : 1)
      const orden = Object.keys(SERVICIOS)
      const precios = (data || []).sort((a, b) => exacto(a.modelo) - exacto(b.modelo) || orden.indexOf(a.categoria) - orden.indexOf(b.categoria))
      setResultado({ busqueda, precios })
    }, 350)
    return () => {
      activo = false
      clearTimeout(espera)
    }
  }, [supabase, busqueda, marca, clave])

  return resultado.busqueda === busqueda ? resultado.precios : VACIO
}

export const servicioDePrecio = (p) => ({
  descripcion: SERVICIOS[p.categoria],
  pieza: p.categoria,
  calidad: p.calidad || '',
  precio: String(p.precio),
  precio_servicio_id: p.id,
})
