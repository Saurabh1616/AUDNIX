'use strict';

/**
 * Curated original catalog + synced lyrics used for offline demo mode,
 * first-run fallback, and visual showcases (100% original artwork).
 */
(function (global) {
  const COVERS = {
    amber: 'assets/cover-amber.jpg',
    violet: 'assets/cover-violet.jpg',
    slate: 'assets/cover-slate.jpg',
    prism: 'assets/cover-prism.jpg',
    rose: 'assets/cover-rose.jpg',
  };

  const DEMO_TRACKS = [
    {
      id: 'demo-amber-pulse',
      title: 'Amber Afterhours',
      artist: 'Kairo Vale',
      duration: '3:24',
      durationSec: 204,
      cover: COVERS.amber,
      accent: '#d97a2b',
      source: 'demo',
      lyrics: [
        { time: 0, text: 'City lights melting down the avenue' },
        { time: 18, text: 'Rain on the glass turns gold to blue' },
        { time: 36, text: 'Hold the frequency, let the room slow down' },
        { time: 52, text: 'Every echo drifting far above the town' },
        { time: 70, text: '♪' },
        { time: 86, text: 'Midnight hums beneath our quiet hands' },
        { time: 105, text: 'Chasing warm horizons nobody has planned' },
        { time: 126, text: 'Stay a little longer in the amber glow' },
        { time: 148, text: 'Turning up the record till the speakers breathe low' },
        { time: 170, text: 'All the noise outside can wait until dawn' },
        { time: 188, text: 'We are still here when the traffic is gone' },
      ],
    },
    {
      id: 'demo-paper-comet',
      title: 'Paper Comet (feat. Nira)',
      artist: 'Soren Sky',
      duration: '3:18',
      durationSec: 198,
      cover: COVERS.violet,
      accent: '#a948dc',
      source: 'demo',
      lyrics: [
        { time: 0, text: 'Folded wings above the neon clouds' },
        { time: 20, text: 'Drifting past the static and the crowds' },
        { time: 42, text: 'Every skyline looks like silver thread' },
        { time: 62, text: 'Promises kept in the words left unsaid' },
        { time: 82, text: 'Paper comet burning bright and clean' },
        { time: 104, text: 'Floating somewhere soft and in between' },
        { time: 128, text: '♪' },
        { time: 146, text: 'Catch the gravity before it fades' },
        { time: 170, text: 'Dancing through the violet arcades' },
      ],
    },
    {
      id: 'demo-silver-fjord',
      title: 'Silver Horizon',
      artist: 'Elin North',
      duration: '4:02',
      durationSec: 242,
      cover: COVERS.slate,
      accent: '#8d96a1',
      source: 'demo',
      lyrics: [
        { time: 0, text: 'Still water carries the morning haze' },
        { time: 18, text: 'Quiet pines remembering winter days' },
        { time: 34, text: 'How bright the silence feels tonight' },
        { time: 52, text: 'When every shadow fades to silver light' },
        { time: 72, text: '♪' },
        { time: 88, text: 'Far beyond the ridges where the clouds divide' },
        { time: 112, text: 'Soft wind whispering across the tide' },
        { time: 138, text: 'Leave the rush behind the open door' },
        { time: 164, text: 'Listen to the echo settle on the shore' },
      ],
    },
    {
      id: 'demo-chrome-wave',
      title: 'Glass Reflection',
      artist: 'Velvet Pulse',
      duration: '3:41',
      durationSec: 221,
      cover: COVERS.prism,
      accent: '#7a72ff',
      source: 'demo',
      lyrics: [
        { time: 0, text: 'Reflections bending through the lavender sky' },
        { time: 25, text: 'Slow motion ripples as the hours go by' },
        { time: 48, text: 'Turn the dial softly, hear the analog hiss' },
        { time: 72, text: 'Nothing sounds as honest as a night like this' },
        { time: 96, text: '♪' },
        { time: 120, text: 'Mirrors on the water spinning out of time' },
        { time: 150, text: 'Every color falling gently into rhyme' },
      ],
    },
    {
      id: 'demo-ruby-rain',
      title: 'Greenhouse Rain',
      artist: 'Maya Sol',
      duration: '3:09',
      durationSec: 189,
      cover: COVERS.rose,
      accent: '#d95382',
      source: 'demo',
      lyrics: [
        { time: 0, text: 'Ruby shadows tapping on the garden glass' },
        { time: 21, text: 'Watch the midnight raindrops gather fast' },
        { time: 44, text: 'Warm breath rising in the neon steam' },
        { time: 68, text: 'Half awake inside a crimson dream' },
        { time: 92, text: '♪' },
        { time: 116, text: 'Every leaf is glowing soft and deep' },
        { time: 142, text: 'Humming melodies for the night to keep' },
      ],
    },
  ];

  const DEMO_ARTISTS = [
    { id: 'art-kairo', name: 'Kairo Vale', subtitle: 'Artist · 4.8M listeners a month', avatar: COVERS.amber },
    { id: 'art-soren', name: 'Soren Sky', subtitle: 'Artist · 9.2M listeners a month', avatar: COVERS.violet },
    { id: 'art-elin', name: 'Elin North', subtitle: 'Artist · 2.1M listeners a month', avatar: COVERS.slate },
    { id: 'art-maya', name: 'Maya Sol', subtitle: 'Artist · 6.4M listeners a month', avatar: COVERS.rose },
  ];

  global.AudnixDemo = {
    COVERS,
    DEMO_TRACKS,
    DEMO_ARTISTS,
  };
})(window);
