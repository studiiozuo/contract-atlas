import { setPrefs } from '../lib/prefs';
import { usePrefs } from '../lib/hooks';
import { systemReducedMotion } from '../lib/prefs';

const Icon = ({ d }: { d: string }) => (
  <svg className="zuo-iconbtn__icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false">
    <path d={d} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
  </svg>
);
const ICONS = {
  soundOn: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z M15.5 9a4 4 0 0 1 0 6 M18 6.5a7.5 7.5 0 0 1 0 11',
  soundOff: 'M4 9.5h3.5L12 5.5v13l-4.5-4H4z M16 9.5l5 5 M21 9.5l-5 5',
  motion: 'M3 12c3-5 6-5 9 0s6 5 9 0',
  cube: 'M12 3l8 4.5v9L12 21l-8-4.5v-9z M4 7.5l8 4.5 8-4.5 M12 12v9',
};

/** Persistent header controls: sound, motion, 3D. Stored per visitor in localStorage. */
export function Controls() {
  const p = usePrefs();
  const sysReduced = systemReducedMotion();
  const reloadFor3d = (q: 'auto' | 'static') => { setPrefs({ quality: q }); location.reload(); };
  return (
    <>
      <button type="button" className="zuo-iconbtn" aria-pressed={!p.muted} onClick={() => setPrefs({ muted: !p.muted })} title={p.muted ? 'Turn ambient sound on' : 'Mute ambient sound'}>
        <Icon d={p.muted ? ICONS.soundOff : ICONS.soundOn} /><span className="zuo-iconbtn__text" aria-hidden="true">{p.muted ? 'Sound off' : 'Sound on'}</span>
        <span className="screen-reader-text">Ambient sound</span>
      </button>
      <button type="button" className="zuo-iconbtn" aria-pressed={p.motion === 'reduced' || sysReduced} disabled={sysReduced} onClick={() => setPrefs({ motion: p.motion === 'reduced' ? 'auto' : 'reduced' })} title="Reduce motion">
        <Icon d={ICONS.motion} /><span className="zuo-iconbtn__text" aria-hidden="true">{p.motion === 'reduced' || sysReduced ? 'Motion low' : 'Motion'}</span>
        <span className="screen-reader-text">Reduced motion</span>
      </button>
      <button type="button" className="zuo-iconbtn" aria-pressed={p.quality !== 'static'} onClick={() => reloadFor3d(p.quality === 'static' ? 'auto' : 'static')} title={p.quality === 'static' ? 'Turn 3D on' : 'Turn 3D off'}>
        <Icon d={ICONS.cube} /><span className="zuo-iconbtn__text" aria-hidden="true">{p.quality === 'static' ? '3D off' : '3D'}</span>
        <span className="screen-reader-text">3D scenes</span>
      </button>
    </>
  );
}
