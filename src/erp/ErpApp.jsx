import { useEffect, useState } from 'react'
import { getSupabaseClient } from '../lib/supabaseClient'
import LoginScreen from '../components/LoginScreen'
import Tablero from './Tablero'
import Recepcion from './Recepcion'
import Comprobante from './Comprobante'
import Orden from './Orden'
import Garantias from './Garantias'
import { ConfigurarAvisos } from './avisos'
import Finanzas from './Finanzas'
import Respaldo from './Respaldo'
import Clientes, { Cliente } from './Clientes'

function leerRuta() {
  const [pantalla = '', id = ''] = window.location.hash.replace(/^#\/?/, '').split('/')
  return { pantalla, id }
}

export default function ErpApp() {
  const [supabase] = useState(getSupabaseClient)
  const [sesion, setSesion] = useState(undefined)
  const [perfil, setPerfil] = useState(undefined)
  const [ruta, setRuta] = useState(leerRuta)

  useEffect(() => {
    const alCambiar = () => {
      setRuta(leerRuta())
      window.scrollTo(0, 0)
    }
    window.addEventListener('hashchange', alCambiar)
    return () => window.removeEventListener('hashchange', alCambiar)
  }, [])

  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSesion(data.session))
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSesion(s))
    return () => data.subscription.unsubscribe()
  }, [supabase])

  const usuario = sesion?.user?.id
  useEffect(() => {
    if (!usuario) return
    let activo = true
    supabase
      .from('perfiles')
      .select('nombre, rol')
      .eq('id', usuario)
      .maybeSingle()
      .then(({ data, error }) => activo && setPerfil(error ? { error } : data))
    return () => {
      activo = false
    }
  }, [supabase, usuario])

  if (!supabase) return <Aviso texto="Primero configura la conexión desde el panel de chat." />
  if (sesion === undefined) return <Aviso texto="Cargando…" />
  if (!sesion) {
    return <LoginScreen titulo="RecellFix Taller" subtitulo="Inicia sesión para entrar al taller." onLoggedIn={setSesion} />
  }
  if (perfil === undefined) return <Aviso texto="Cargando…" />
  if (perfil?.error) return <Aviso texto="No se pudo cargar tu perfil. Revisa tu conexión y recarga la página." />
  if (!perfil) return <Aviso texto="Tu usuario no tiene acceso al taller." />

  return (
    <>
      <header className="erp-barra">
        <a className="erp-marca" href="#/">
          <img src="/favicon-192.png" alt="" />
          <span>RecellFix Taller</span>
        </a>
        <nav className="erp-nav" aria-label="Secciones">
          {[['', 'Taller'], ['garantias', 'Garantías'], ['clientes', 'Clientes'], ...(perfil.rol === 'admin' ? [['finanzas', 'Finanzas']] : [])].map(([k, t]) => (
            <a key={k} href={`#/${k}`} aria-current={ruta.pantalla === k ? 'page' : undefined}>{t}</a>
          ))}
        </nav>
        <a className="boton-panel" href="/" aria-label="Ir al chat" title="Ir al chat">
          <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 5h16v11H9l-5 4z" />
          </svg>
        </a>
      </header>
      <main className="erp-contenido">
        {ruta.pantalla === 'recepcion' ? (
          <Recepcion key={ruta.id} supabase={supabase} citaId={ruta.id} perfil={perfil} />
        ) : ruta.pantalla === 'orden' ? (
          <Orden key={ruta.id} supabase={supabase} ordenId={ruta.id} admin={perfil.rol === 'admin'} />
        ) : ruta.pantalla === 'comprobante' ? (
          <Comprobante key={ruta.id} supabase={supabase} ordenId={ruta.id} />
        ) : ruta.pantalla === 'avisos' ? (
          <ConfigurarAvisos supabase={supabase} admin={perfil.rol === 'admin'} />
        ) : ruta.pantalla === 'garantias' ? (
          <Garantias supabase={supabase} />
        ) : ruta.pantalla === 'finanzas' && perfil.rol === 'admin' ? (
          <Finanzas supabase={supabase} />
        ) : ruta.pantalla === 'respaldo' && perfil.rol === 'admin' ? (
          <Respaldo supabase={supabase} />
        ) : ruta.pantalla === 'clientes' ? (
          <Clientes supabase={supabase} />
        ) : ruta.pantalla === 'cliente' ? (
          <Cliente key={ruta.id} supabase={supabase} clienteId={ruta.id} />
        ) : (
          <Tablero supabase={supabase} admin={perfil.rol === 'admin'} />
        )}
      </main>
    </>
  )
}

function Aviso({ texto }) {
  return (
    <div className="setup-screen">
      <div className="setup-card">
        <p>{texto}</p>
        <a className="erp-enlace" href="/">Ir al chat</a>
      </div>
    </div>
  )
}
