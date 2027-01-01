import { useState } from 'react';

export function RatingDistributionChart({ data = [] }) {
  const [selected, setSelected] = useState(null);
  const counts = new Map(data.map((item) => [Number(item.rating), Number(item.review_count)]));
  const max = Math.max(1, ...Array.from(counts.values()));
  return <div aria-label="Customer rating distribution">
    {[5, 4, 3, 2, 1].map((stars) => {
      const count = counts.get(stars) || 0;
      return <button type="button" key={stars} className={`performance-rating-row ${selected === stars ? 'is-selected' : ''}`} aria-pressed={selected === stars} title={`${count} ${count === 1 ? 'review' : 'reviews'} at ${stars} stars`} onClick={() => setSelected(selected === stars ? null : stars)}>
        <span className="performance-rating-label">{stars} ★</span>
        <span className="performance-rating-track"><span className="performance-rating-fill" style={{ width: `${(count / max) * 100}%` }} /></span>
        <strong>{count}</strong>
      </button>;
    })}
    <p className="small text-muted mb-0 mt-2">{selected ? `${counts.get(selected) || 0} review${counts.get(selected) === 1 ? '' : 's'} rated ${selected} stars.` : 'Select a bar to inspect its review count.'}</p>
  </div>;
}

export function RatingTrendChart({ data = [], valueKey = 'average_rating', label = 'Average rating', onSelect }) {
  const values = data.map((item) => Number(item[valueKey]) || 0);
  const max = Math.max(5, ...values);
  const min = Math.min(0, ...values);
  const x = (index) => data.length <= 1 ? 320 : 36 + (index * 568) / (data.length - 1);
  const y = (value) => 180 - ((value - min) / Math.max(1, max - min)) * 145;
  const points = data.map((item, index) => `${x(index)},${y(Number(item[valueKey]) || 0)}`).join(' ');
  if (!data.length) return <div className="admin-empty">No monthly performance data yet.</div>;
  return <div className="performance-trend-wrap">
    <svg className="performance-trend-chart" viewBox="0 0 640 220" role="img" aria-label={`${label} by month`}>
      {[0, 1, 2, 3].map((line) => <line key={line} x1="36" x2="604" y1={35 + line * 48} y2={35 + line * 48} stroke="currentColor" opacity="0.1" />)}
      <polyline points={points} fill="none" stroke="var(--rc-primary, #1d4937)" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" />
      {data.map((item, index) => <g key={item.month}>
        <circle cx={x(index)} cy={y(Number(item[valueKey]) || 0)} r="5" fill="var(--rc-primary, #1d4937)" tabIndex="0" role={onSelect ? 'button' : undefined} aria-label={`${item.month}: ${Number(item[valueKey] || 0).toFixed(2)} ${label.toLowerCase()}`} onClick={() => onSelect?.(item)} onKeyDown={(event) => { if (onSelect && (event.key === 'Enter' || event.key === ' ')) onSelect(item); }}>
          <title>{`${item.month}: ${Number(item[valueKey] || 0).toFixed(2)} ${label.toLowerCase()}`}</title>
        </circle>
        {index % Math.max(1, Math.ceil(data.length / 6)) === 0 && <text x={x(index)} y="207" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.65">{item.month.slice(5)}</text>}
      </g>)}
    </svg>
    <p className="small text-muted mb-0">{label}. Select a point for its month’s details.</p>
  </div>;
}
