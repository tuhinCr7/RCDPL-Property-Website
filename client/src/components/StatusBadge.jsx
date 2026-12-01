const colors = { available: 'success', booked: 'warning', sold: 'danger' };
export default function StatusBadge({ status }) {
  return <span className={`badge bg-${colors[status] || 'secondary'} text-capitalize`}>{status}</span>;
}