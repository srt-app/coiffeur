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
