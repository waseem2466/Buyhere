import React from 'react';
import { getYouTubeEmbedUrl, isDirectVideoFileUrl, optimizeCloudinaryVideoUrl } from '../utils/video';

interface ProductVideoPlayerProps {
  url: string;
  title: string;
  poster?: string;
  className?: string;
}

/** Renders either a privacy-enhanced YouTube embed or a mobile-friendly HTML5 product video player. */
const ProductVideoPlayer: React.FC<ProductVideoPlayerProps> = ({
  url,
  title,
  poster,
  className = 'w-full h-full',
}) => {
  const youtubeEmbed = getYouTubeEmbedUrl(url);
  if (youtubeEmbed) {
    return (
      <iframe
        src={youtubeEmbed}
        title={`${title} product video`}
        loading="lazy"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin"
        className={`${className} border-0 bg-black`}
      />
    );
  }

  const videoSrc = isDirectVideoFileUrl(url) ? optimizeCloudinaryVideoUrl(url.trim()) : url.trim();
  return (
    <video
      key={videoSrc}
      controls
      playsInline
      preload="metadata"
      poster={poster || undefined}
      className={`${className} object-contain bg-black`}
    >
      <source src={videoSrc} />
      Your browser does not support embedded product video playback.
    </video>
  );
};

export default ProductVideoPlayer;
