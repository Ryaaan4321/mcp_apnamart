export function CategoryBar({ categories, selectedCategory, onSelectCategory, totalCount }) {
  return (
    <div className="px-4 pt-1 pb-0 flex items-center gap-4 overflow-x-auto no-scrollbar bg-[#1D4ED8] text-white border-b border-blue-800/40">
      <button
        type="button"
        onClick={() => onSelectCategory('')}
        className={`shrink-0 pb-2.5 pt-1 text-xs transition-colors border-b-2 ${
          selectedCategory === ''
            ? 'border-white text-white font-semibold'
            : 'border-transparent text-blue-100/85 hover:text-white font-medium'
        }`}
      >
        All{totalCount !== undefined ? ` (${totalCount})` : ''}
      </button>

      {categories.map((cat) => {
        const isActive = selectedCategory === cat.name;
        return (
          <button
            key={cat.name}
            type="button"
            onClick={() => onSelectCategory(isActive ? '' : cat.name)}
            className={`shrink-0 pb-2.5 pt-1 text-xs transition-colors border-b-2 ${
              isActive
                ? 'border-white text-white font-semibold'
                : 'border-transparent text-blue-100/85 hover:text-white font-medium'
            }`}
          >
            {cat.name}
          </button>
        );
      })}
    </div>
  );
}
