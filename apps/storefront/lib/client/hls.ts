import type HlsType from 'hls.js';

const BUFFER = { maxBufferLength: 15, maxMaxBufferLength: 30 };

const playsStreams = (video: HTMLVideoElement) =>
  navigator.vendor.startsWith('Apple') && video.canPlayType('application/vnd.apple.mpegurl') !== '';

function englishOf(languages: (string | undefined)[]) {
  const british = languages.findIndex((language) => /^en-gb$/i.test(language ?? ''));
  return british >= 0 ? british : languages.findIndex((language) => /^en\b/i.test(language ?? ''));
}

function playDirectly(video: HTMLVideoElement, stream: string) {
  const subtitle = () => {
    const tracks = [...video.textTracks];
    const chosen = englishOf(tracks.map((track) => track.language));
    for (const [i, track] of tracks.entries()) track.mode = i === chosen ? 'showing' : 'disabled';
  };
  video.addEventListener('loadedmetadata', subtitle);
  video.src = stream;
  return () => video.removeEventListener('loadedmetadata', subtitle);
}

function playWithHls(video: HTMLVideoElement, stream: string) {
  let player: HlsType | undefined;
  let left = false;
  // biome-ignore lint/style/useNamingConvention: Hls is the class hls.js exports
  void import('hls.js').then(({ default: Hls }) => {
    if (left || !Hls.isSupported()) return;
    const hls = new Hls(BUFFER);
    hls.on(Hls.Events.SUBTITLE_TRACKS_UPDATED, (_, { subtitleTracks }) => {
      hls.subtitleTrack = englishOf(subtitleTracks.map((track) => track.lang));
    });
    hls.loadSource(stream);
    hls.attachMedia(video);
    player = hls;
  });
  return () => {
    left = true;
    player?.destroy();
  };
}

/** Starts loading `stream` into `video`; the function it returns stops that and empties the video. */
export function attachStream(video: HTMLVideoElement, stream: string): () => void {
  const stop = playsStreams(video) ? playDirectly(video, stream) : playWithHls(video, stream);
  return () => {
    stop();
    video.removeAttribute('src');
    video.load();
  };
}
