import { useEffect, useRef, useState } from 'react';
import { str } from '../lib/data';
import type { IslandProps } from './context';

interface Ep { title: string; src: string; captions: string; poster: string }

const fmt = (s: number) => (Number.isFinite(s) ? `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}` : '0:00');

/**
 * Custom player: episode selection, captions toggle, fullscreen, keyboard
 * shortcuts and large touch targets. Native <video> remains underneath.
 */
export function Player({ ctx, props }: IslandProps<{ single?: Ep }>) {
  const episodes: Ep[] = props.single
    ? [props.single]
    : ctx.data.episodes.filter((e) => str(e.video_url)).map((e) => ({
      title: e.title, src: str(e.video_url), captions: str(e.captions_url), poster: (e.poster as { url?: string } | null)?.url ?? '',
    }));
  const [i, setI] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [t, setT] = useState(0);
  const [d, setD] = useState(0);
  const [cc, setCc] = useState(true);
  const [muted, setMuted] = useState(false);
  const v = useRef<HTMLVideoElement>(null);
  const box = useRef<HTMLDivElement>(null);
  const ep = episodes[i];

  useEffect(() => {
    const tr = v.current?.textTracks?.[0];
    if (tr) tr.mode = cc ? 'showing' : 'hidden';
  }, [cc, i]);

  if (!ep) return null;
  const toggle = () => { const el = v.current; if (!el) return; if (el.paused) void el.play(); else el.pause(); };
  const fs = () => {
    const el = box.current as HTMLDivElement & { webkitRequestFullscreen?: () => void };
    const vid = v.current as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
    if (document.fullscreenElement) void document.exitFullscreen();
    else if (el.requestFullscreen) void el.requestFullscreen();
    else vid.webkitEnterFullscreen?.(); // iOS Safari
  };
  const onKey = (e: React.KeyboardEvent) => {
    const el = v.current;
    if (!el) return;
    if (e.key === ' ' || e.key === 'k') { e.preventDefault(); toggle(); }
    if (e.key === 'ArrowRight') el.currentTime += 5;
    if (e.key === 'ArrowLeft') el.currentTime -= 5;
    if (e.key === 'f') fs();
    if (e.key === 'c') setCc((x) => !x);
  };

  return (
    <div>
      <div className="zuo-vp" ref={box} onKeyDown={onKey}>
        <video
          key={ep.src}
          ref={v}
          playsInline
          preload="metadata"
          poster={ep.poster || undefined}
          onClick={toggle}
          onPlay={() => setPlaying(true)}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setT(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => setD(e.currentTarget.duration)}
          muted={muted}
          crossOrigin="anonymous"
        >
          <source src={ep.src} />
          {ep.captions && <track kind="captions" srcLang="en" label="English" src={ep.captions} default />}
        </video>
        <div className="zuo-vp__bar">
          <button type="button" onClick={toggle} aria-label={playing ? 'Pause' : 'Play'}>{playing ? 'Pause' : 'Play'}</button>
          <input type="range" min={0} max={d || 0} step={0.1} value={t} aria-label="Seek" aria-valuetext={`${fmt(t)} of ${fmt(d)}`} onChange={(e) => { if (v.current) v.current.currentTime = Number(e.target.value); }} />
          <span className="zuo-vp__time">{fmt(t)} / {fmt(d)}</span>
          <button type="button" aria-pressed={muted} onClick={() => setMuted((m) => !m)}>{muted ? 'Unmute' : 'Mute'}</button>
          {ep.captions && <button type="button" aria-pressed={cc} onClick={() => setCc((c) => !c)} aria-label="Captions">CC</button>}
          <button type="button" onClick={fs} aria-label="Fullscreen">Full</button>
        </div>
      </div>
      {episodes.length > 1 && (
        <ol className="zuo-episodes" aria-label="Episodes">
          {episodes.map((e, k) => (
            <li key={e.src}><button type="button" aria-current={k === i} onClick={() => { setI(k); setPlaying(false); setT(0); }}>{e.title}</button></li>
          ))}
        </ol>
      )}
    </div>
  );
}
