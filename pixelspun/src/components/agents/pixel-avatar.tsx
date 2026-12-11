// 8x8 pixel face from an agent's avatar colours (pure SVG, no assets).
const FACE = [
  "..hhhh..",
  ".hhhhhh.",
  "hhssssh.",
  "hsesseSh",
  ".ssssss.",
  ".ssmmss.",
  "..cccc..",
  ".cccacc.",
];
export function PixelAvatar({ avatar, size = 40, title }: { avatar: { skin: string; hair: string; shirt: string; accent: string }; size?: number; title?: string }) {
  const col: Record<string, string> = { h: avatar.hair, s: avatar.skin, S: avatar.skin, e: "#080D17", m: "#7F1D1D", c: avatar.shirt, a: avatar.accent };
  return (
    <svg width={size} height={size} viewBox="0 0 8 8" shapeRendering="crispEdges" role="img" aria-label={title ?? "agent avatar"} className="shrink-0 rounded-md bg-panel-2">
      {FACE.flatMap((row, y) => [...row].map((ch, x) => (ch === "." ? null : <rect key={`${x}-${y}`} x={x} y={y} width={1} height={1} fill={ch === "S" ? "#080D17" : col[ch]} />)))}
    </svg>
  );
}
