import { MapPin, Search, X, ChevronDown, Clock, User } from 'lucide-react';

export function Header({
  location,
  onOpenLocation,
  searchQuery,
  onSearchChange,
  user,
  onOpenAuth
}) {
  const initial = user?.name ? user.name.trim().charAt(0).toUpperCase() : '';

  return (
    <header className="sticky top-0 z-30 bg-gradient-to-b from-[#1657EB] to-[#1D4ED8] text-white px-4 pt-3.5 pb-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={onOpenLocation}
          className="flex items-center gap-2 flex-1 min-w-0 text-left"
        >
          <MapPin className="w-4 h-4 text-white shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-1">
              <span className="text-sm font-bold text-white truncate">
                {location?.isServiceable ? location.store.city : 'Select Address'}
              </span>
              <ChevronDown className="w-3.5 h-3.5 text-blue-100 shrink-0" />
            </div>
            <p className="text-xs text-blue-100/90 truncate">
              {location?.isServiceable
                ? `${location.pincode} · ${location.store.name}`
                : 'Tap to set delivery location'}
            </p>
          </div>
        </button>

        <button
          type="button"
          onClick={onOpenLocation}
          className="flex items-center gap-1 bg-white/15 hover:bg-white/25 border border-white/20 px-2.5 py-1 rounded-full shrink-0 transition-colors"
        >
          <Clock className="w-3 h-3 text-white" />
          <span className="text-xs font-semibold text-white">
            {location?.isServiceable ? `${location.estimatedDeliveryMinutes} min` : 'Check PIN'}
          </span>
        </button>

        <button
          type="button"
          onClick={onOpenAuth}
          aria-label={user ? `Account (${user.name})` : 'Sign in'}
          className="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 border border-white/20 flex items-center justify-center shrink-0 transition-colors"
        >
          {initial ? (
            <span className="text-xs font-bold text-white">{initial}</span>
          ) : (
            <User className="w-4 h-4 text-white" />
          )}
        </button>
      </div>

      <div className="relative mt-3">
        <Search className="w-4 h-4 text-neutral-500 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder='Search for "Atta", rice, milk...'
          className="w-full h-10 pl-10 pr-8 text-sm bg-white text-neutral-900 rounded-xl shadow-xs outline-none placeholder:text-neutral-400"
        />
        {searchQuery && (
          <button
            type="button"
            onClick={() => onSearchChange('')}
            aria-label="Clear search"
            className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-neutral-400 hover:text-neutral-700"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>
    </header>
  );
}
