import { describe, expect, it } from 'vitest';
import {
  extractYouTubeVideoId,
  getYouTubeEmbedUrl,
  isDirectVideoFileUrl,
  isPlayableProductVideoUrl,
  optimizeCloudinaryVideoUrl,
} from '../utils/video';

describe('product video helpers', () => {
  it('parses YouTube watch, short, Shorts, and embed links cleanly', () => {
    expect(extractYouTubeVideoId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://youtu.be/dQw4w9WgXcQ?t=12')).toBe('dQw4w9WgXcQ');
    expect(extractYouTubeVideoId('https://www.youtube.com/shorts/abcDEF12345')).toBe('abcDEF12345');
    expect(getYouTubeEmbedUrl('https://youtu.be/dQw4w9WgXcQ')).toBe(
      'https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?rel=0'
    );
  });

  it('validates direct video files and optimizes Cloudinary video CDN URLs', () => {
    expect(isDirectVideoFileUrl('https://cdn.example.com/demos/watch.mp4?v=1')).toBe(true);
    expect(isDirectVideoFileUrl('https://cdn.example.com/photos/watch.jpg')).toBe(false);
    expect(
      isDirectVideoFileUrl('https://res.cloudinary.com/wrsmile/video/upload/v1/wr-smile-supplies/videos/demo.mov')
    ).toBe(true);

    expect(
      optimizeCloudinaryVideoUrl('https://res.cloudinary.com/wrsmile/video/upload/v1/wr-smile-supplies/videos/demo.mp4')
    ).toBe('https://res.cloudinary.com/wrsmile/video/upload/f_auto,q_auto/v1/wr-smile-supplies/videos/demo.mp4');

    expect(isPlayableProductVideoUrl('https://youtube.com/shorts/abcDEF12345')).toBe(true);
    expect(isPlayableProductVideoUrl('javascript:alert(1)')).toBe(false);
  });
});
