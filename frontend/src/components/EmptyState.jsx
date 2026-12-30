export default function EmptyState({ title, text, action }) {
  return (
    <div className="empty-state">
      <h4>{title}</h4>
      {text ? <p>{text}</p> : null}
      {action ? <div style={{ marginTop: 12 }}>{action}</div> : null}
    </div>
  );
}
