import { useState } from 'react';
import { Plus, Minus, Wheat, Droplet, Milk, Cookie, Sparkles, ShieldCheck, Package } from 'lucide-react';

const CATEGORY_VISUALS = {
  'Staples & Grains': { icon: Wheat, bg: 'bg-amber-50/80', text: 'text-amber-700' },
  'Oils & Spices': { icon: Droplet, bg: 'bg-orange-50/80', text: 'text-orange-700' },
  'Dairy & Bakery': { icon: Milk, bg: 'bg-sky-50/80', text: 'text-sky-700' },
  'Packaged Foods & Snacks': { icon: Cookie, bg: 'bg-rose-50/80', text: 'text-rose-700' },
  'Household & Cleaning': { icon: Sparkles, bg: 'bg-indigo-50/80', text: 'text-indigo-700' },
  'Personal Care & Hygiene': { icon: ShieldCheck, bg: 'bg-teal-50/80', text: 'text-teal-700' }
};

export function ProductCard({ product, cartQuantity, onAdd, onDecrement, busy }) {
  const [imgFailed, setImgFailed] = useState(false);
  const visual = CATEGORY_VISUALS[product.category] || {
    icon: Package,
    bg: 'bg-neutral-100',
    text: 'text-neutral-600'
  };
  const Icon = visual.icon;
  const outOfStock = !product.isAvailable || product.stock <= 0;
  const imgSrc = !imgFailed ? (product.thumbnailUrl || product.imageUrl) : null;

  return (
    <div className="bg-white rounded-xl border border-neutral-200/80 hover:border-neutral-300 transition-all p-2.5 flex flex-col justify-between gap-2">
      <div>
        <div className={`w-full h-28 rounded-lg ${visual.bg} ${visual.text} flex items-center justify-center relative mb-2.5 overflow-hidden`}>
          {imgSrc ? (
            <img
              src={imgSrc}
              alt={product.name}
              loading="lazy"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <Icon className="w-7 h-7" />
          )}

          <div className="absolute bottom-1.5 right-1.5">
            {outOfStock ? (
              <span className="px-2 py-1 rounded-lg bg-white/95 border border-neutral-200 text-neutral-400 text-[11px] font-semibold shadow-xs">
                Out
              </span>
            ) : cartQuantity > 0 ? (
              <div className="flex items-center bg-[#15803D] text-white rounded-lg overflow-hidden shadow-sm">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => onDecrement(product.id, cartQuantity)}
                  aria-label="Decrease quantity"
                  className="px-2 py-1.5 hover:bg-[#166534] disabled:opacity-50 transition-colors"
                >
                  <Minus className="w-3 h-3" />
                </button>
                <span className="px-1.5 text-xs font-bold min-w-[1.25rem] text-center">
                  {cartQuantity}
                </span>
                <button
                  type="button"
                  disabled={busy || cartQuantity >= product.stock}
                  onClick={() => onAdd(product.id)}
                  aria-label="Increase quantity"
                  className="px-2 py-1.5 hover:bg-[#166534] disabled:opacity-50 transition-colors"
                >
                  <Plus className="w-3 h-3" />
                </button>
              </div>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => onAdd(product.id)}
                className="px-3.5 py-1 rounded-lg bg-white border border-[#15803D] text-[#15803D] hover:bg-[#15803D] hover:text-white disabled:opacity-50 text-xs font-bold shadow-xs transition-colors"
              >
                ADD
              </button>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 mb-1">
          <span className="px-1.5 py-0.5 rounded bg-[#15803D] text-white text-xs font-bold leading-tight">
            ₹{product.apnaMartPrice}
          </span>
          {product.mrp > product.apnaMartPrice && (
            <span className="text-[11px] text-neutral-400 line-through">
              ₹{product.mrp}
            </span>
          )}
        </div>

        <h3 className="text-xs font-semibold text-neutral-900 leading-snug line-clamp-2 min-h-[2rem]">
          {product.name}
        </h3>
        <p className="text-[11px] font-medium text-neutral-500 truncate mt-0.5">
          {product.brand} · {product.unit}
        </p>
      </div>

      {product.discountPercentage > 0 && (
        <div className="pt-1">
          <span className="inline-block px-2 py-0.5 rounded bg-[#DCFCE7] text-[#166534] text-[10px] font-bold">
            {product.discountPercentage}% OFF
          </span>
        </div>
      )}
    </div>
  );
}
