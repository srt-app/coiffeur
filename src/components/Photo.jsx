import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { q } from '../lib/data'

const TYPES = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }

export async function uploadPhoto(salon, file) {
  if (!TYPES[file.type] || file.size > 5 * 1024 * 1024) throw new Error('Use PNG, JPG ou WebP de até 5 MB.')
  const path = `${salon}/${crypto.randomUUID()}.${TYPES[file.type]}`
  await q(supabase.storage.from('photos').upload(path, file))
  return path
}

// Bucket privado: exibe por link temporário
export function Photo({ path, name, className = 'avatar' }) {
  const [url, setUrl] = useState(null)
  useEffect(() => {
    if (path) supabase.storage.from('photos').createSignedUrl(path, 3600).then(({ data }) => setUrl(data?.signedUrl))
  }, [path])
  return url ? <img className={className} src={url} alt={name} /> : <i className={className}>{name?.[0]}</i>
}
