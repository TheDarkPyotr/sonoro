import { useState } from 'react';
import Icon from './Icon.jsx';
import { favorites } from '../api/favorites.js';
import { useStore } from '../store.jsx';

export function FavoriteButton({ id, isFavorite, kind, style, className }) {
  const [isFav, setIsFav] = useState(isFavorite);
  const { bumpFavorites } = useStore();

  const toggleFavorite = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    const previousFav = isFav;
    setIsFav(!isFav);
    try {
      if (previousFav) await favorites.remove(id);
      else await favorites.set(id);
      bumpFavorites(); // keep the Liked Songs view + sidebar count in sync
    } catch (e) {
      setIsFav(previousFav);
      alert(`Failed to update favorite status for ${kind}.`);
    }
  };

  return (
    <button
      onClick={toggleFavorite}
      className={className}
      aria-label={`${isFav ? 'Remove' : 'Add'} ${kind || 'item'} ${isFav ? 'from' : 'to'} favorites`}
      aria-pressed={isFav}
      style={{ background: 'none', padding: 8, ...style }}
    >
      <Icon name={isFav ? 'heartFill' : 'heart'} size={20} style={{ color: isFav ? 'var(--acc)' : 'white' }} />
    </button>
  );
}
