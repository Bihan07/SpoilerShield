import { useState } from 'react'
import { getShowArtwork } from '../data/showArtwork'

function ShowPoster({ show, className = '' }) {
  const posterSrc = getShowArtwork(show)?.posterSrc
  const [failedPosterSrc, setFailedPosterSrc] = useState(null)
  const hasPoster = posterSrc && posterSrc !== failedPosterSrc

  return (
    <div
      className={`relative aspect-[2/3] overflow-hidden bg-[#22252d] ${className}`}
      role={hasPoster ? undefined : 'img'}
      aria-label={hasPoster ? undefined : `${show} poster artwork unavailable`}
    >
      {hasPoster ? (
        <img
          src={posterSrc}
          alt={`${show} poster`}
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          onError={() => setFailedPosterSrc(posterSrc)}
        />
      ) : (
        <div className="flex h-full items-center justify-center px-3 text-center text-[10px] font-medium uppercase tracking-[0.14em] text-slate-500">
          Artwork unavailable
        </div>
      )}
    </div>
  )
}

export default ShowPoster
