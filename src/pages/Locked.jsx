import { supabase } from '../lib/supabase'
import { useApp } from '../context'
import { date, fromISO } from '../lib/format'
import { whatsapp } from '../lib/whatsapp'
import { Button } from '../components/ui'

// Tela de quem ainda não foi liberada, está bloqueada ou com o prazo vencido
export default function Locked() {
  const { workspace, reload } = useApp()
  const { access, salon } = workspace
  const title = access.status === 'pendente' ? 'Aguardando liberação' : 'Acesso suspenso'
  const link = whatsapp(access.contact, `Olá! Sou do salão ${salon.name} e gostaria de liberar meu acesso ao sistema.`)
  return (
    <div className="center"><div className="card narrow">
      <p className="eyebrow">{salon.name}</p><h1>{title}</h1>
      <p className="muted">{access.status === 'ativo' && access.paid_until ? `Seu acesso venceu em ${date(fromISO(access.paid_until))}. ` : ''}Seus dados estão guardados. Fale conosco para liberar.</p>
      {link && <a className="btn" href={link} target="_blank" rel="noreferrer">Falar no WhatsApp</a>}
      <Button variant="ghost" onClick={reload}>Já fui liberada</Button>
      <button className="link" onClick={() => supabase.auth.signOut()}>Sair</button>
    </div></div>
  )
}
