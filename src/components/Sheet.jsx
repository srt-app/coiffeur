import { useEffect } from 'react'
import { createPortal } from 'react-dom'

export default function Sheet({ title, onClose, children }) {
  useEffect(() => {
    const onKey = e => e.key === 'Escape' && onClose()
    document.body.style.overflow = 'hidden'
    addEventListener('keydown', onKey)
    return () => { document.body.style.overflow = ''; removeEventListener('keydown', onKey) }
  }, [])
  return createPortal(
    <div className="backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="sheet" role="dialog" aria-modal="true" aria-label={title}>
        <header><h2>{title}</h2><button type="button" className="link" onClick={onClose}>Fechar</button></header>
        {children}
      </div>
    </div>, document.body)
}
