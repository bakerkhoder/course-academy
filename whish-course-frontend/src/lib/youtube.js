let loader;
/** Loads the YouTube IFrame Player API once. */
export function loadYouTubeApi() {
  if (window.YT?.Player) return Promise.resolve(window.YT);
  if (!loader) {
    loader = new Promise((resolve, reject) => {
      const prev = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => {
        prev?.();
        resolve(window.YT);
      };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => { loader = null; reject(new Error('Could not load the video player')); };
      document.head.appendChild(s);
    });
  }
  return loader;
}

/** Reads real width/height/duration from a local video file (rotation from phone metadata is applied by the browser). */
export function probeVideoFile(file) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file);
    const v = document.createElement('video');
    v.preload = 'metadata';
    v.muted = true;
    v.onloadedmetadata = () => {
      resolve({ width: v.videoWidth, height: v.videoHeight, duration: Math.round(v.duration) || null, aspectRatio: v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : null });
      URL.revokeObjectURL(url);
    };
    v.onerror = () => { resolve({}); URL.revokeObjectURL(url); };
    v.src = url;
  });
}
