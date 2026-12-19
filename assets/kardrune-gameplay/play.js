(() => {
  const player = document.querySelector('.gameplay-player');
  const video = player?.querySelector('video');
  const button = player?.querySelector('.gameplay-start');
  const status = player?.querySelector('.gameplay-error');
  if (!video || !button || !status) return;
  const base = new URL('./', document.currentScript.src);
  const playlist = new URL('video.m3u8', base).href;
  let hls, library, starting = false;

  function failed() {
    starting = false;
    hls?.destroy();
    hls = undefined;
    video.removeAttribute('src');
    video.load();
    video.controls = false;
    button.disabled = false;
    button.hidden = false;
    status.textContent = 'The video could not load. Please try again.';
    status.hidden = false;
  }

  function play() {
    video.controls = true;
    button.hidden = true;
    video.play().catch(() => {
      // If the browser requires a second gesture, expose its native Play button.
      video.focus();
    });
  }

  video.addEventListener('error', failed);
  button.addEventListener('click', async () => {
    if (starting) return;
    starting = true;
    status.hidden = true;
    button.disabled = true;
    if (video.canPlayType('application/vnd.apple.mpegurl')) {
      video.src = playlist;
      play();
      return;
    }
    try {
      library ??= new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = new URL('hls.light.min.js', base).href;
        script.onload = () => resolve(window.Hls);
        script.onerror = () => {
          library = undefined;
          script.remove();
          reject(new Error('Video player unavailable'));
        };
        document.head.append(script);
      });
      const Hls = await library;
      if (!Hls?.isSupported()) return failed();
      hls = new Hls({ maxBufferLength: 24 });
      hls.on(Hls.Events.ERROR, (_event, data) => {
        if (data.fatal) failed();
      });
      hls.on(Hls.Events.MANIFEST_PARSED, play);
      hls.loadSource(playlist);
      hls.attachMedia(video);
    } catch {
      failed();
    }
  });
})();
