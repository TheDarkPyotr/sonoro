import { Link } from 'react-router-dom';
import Cover from './Cover.jsx';
import Icon from './Icon.jsx';
import { usePlayer } from '../player.jsx';
import { artistName } from '../data.js';

export default function AlbumCard({ album, sub }) {
  const { playQueue } = usePlayer();
  return (
    <Link className="card" to={`/album/${album.id}`}>
      <div className="card__art">
        <Cover seed={album.seed} />
        <button
          className="play-btn card__play"
          onClick={(e) => { e.preventDefault(); playQueue(album.trackIds, 0); }}
        >
          <Icon name="play" size={16} />
        </button>
      </div>
      <div className="card__title">{album.title}</div>
      <div className="card__sub">{sub ?? artistName(album.artistId)}</div>
    </Link>
  );
}
