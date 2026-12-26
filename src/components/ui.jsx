import { errorText } from '../lib/format'
export const Button = ({ loading, variant = '', children, ...p }) => (
  <button className={`btn ${variant}`} disabled={loading || p.disabled} {...p}>
    {loading ? <span className="spinner" aria-label="Carregando" /> : children}
  </button>
)
export const Field = ({ label, ...p }) => (
  <label className="field"><span>{label}</span>{p.multiline ? <textarea rows="3" {...p} multiline={undefined} /> : <input {...p} />}</label>
)
export const Splash = () => <div className="center"><span className="spinner lg" aria-label="Carregando" /></div>
export const Notice = ({ title, children }) => (
  <div className="center"><div className="card narrow"><h2>{title}</h2>{children}</div></div>
)

export const Select = ({ label, children, ...p }) => <label className="field"><span>{label}</span><select {...p}>{children}</select></label>
export const Check = ({ label, ...p }) => <label className="check"><input type="checkbox" {...p} /><span>{label}</span></label>
export const Chips = ({ options, value, onChange }) => (
  <div className="chips">{options.map(([k, label]) =>
    <button type="button" key={k} className={value === k ? 'active' : ''} aria-pressed={value === k} onClick={() => onChange(k)}>{label}</button>)}</div>
)
export const Header = ({ title, action, onAction }) => (
  <header className="head"><h1>{title}</h1>{action && onAction && <Button onClick={onAction}>{action}</Button>}</header>
)
export const Empty = ({ children }) => <p className="card muted">{children}</p>
export const Failed = ({ error, retry }) => <div className="card"><p>{errorText(error)}</p><Button onClick={retry}>Tentar novamente</Button></div>
