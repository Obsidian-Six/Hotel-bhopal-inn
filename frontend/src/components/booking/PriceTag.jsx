import { inr } from './bookingUtils';

// Tonight's price with the crossed-out MRP and the % off, e.g. "₹2,000  ₹1,299 / night  35% off".
const PriceTag = ({ room, size = 28, label = 'Tonight' }) => {
  const d = room?.details || {};
  const price = Number(d.tonightPrice) || Number(d.startingPrice) || 0;
  if (!price) return null;
  const mrp = Number(d.mrp) > price ? Number(d.mrp) : 0;
  const off = mrp ? Math.round(((mrp - price) / mrp) * 100) : 0;
  return (
    <div className="text-[15px] text-ink-soft">
      <div className="flex items-center gap-2">
        <span className="text-[13px]">{d.tonightPrice ? label : 'From'}</span>
        {mrp > 0 && <span className="line-through text-ink-soft/70">{inr(mrp)}</span>}
        {off > 0 && <span className="text-[12px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">{off}% off</span>}
      </div>
      <p><span className="font-display text-ink" style={{ fontSize: size }}>{inr(price)}</span> / night</p>
    </div>
  );
};

export default PriceTag;
