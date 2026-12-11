import { spawn, execFileSync, type ChildProcess } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import net from "node:net";

export async function freePort(): Promise<number> {
  return new Promise((res) => {
    const s = net.createServer();
    s.listen(0, () => {
      const p = (s.address() as net.AddressInfo).port;
      s.close(() => res(p));
    });
  });
}

export async function startVideoService(mediaRoot: string): Promise<{ url: string; proc: ChildProcess }> {
  const port = await freePort();
  const proc = spawn("python3", ["-m", "uvicorn", "app.main:app", "--host", "127.0.0.1", "--port", String(port)], {
    cwd: path.resolve(__dirname, "../video-service"),
    env: { ...process.env, MEDIA_ROOT: mediaRoot, RENDER_PRESET: "ultrafast" },
    stdio: "ignore",
  });
  const url = `http://127.0.0.1:${port}`;
  for (let i = 0; i < 100; i++) {
    try {
      if ((await fetch(url + "/health")).ok) return { url, proc };
    } catch { /* not up yet */ }
    await new Promise((r) => setTimeout(r, 150));
  }
  proc.kill();
  throw new Error("video service did not start");
}

export function tmp(prefix: string) {
  return mkdtempSync(path.join(tmpdir(), prefix));
}

/** 40s 1280x720 test video with a tone and scene changes. */
export function makeVideo(file: string, seconds = 40) {
  execFileSync("ffmpeg", ["-v", "error", "-y",
    "-f", "lavfi", "-i", `testsrc2=size=1280x720:rate=25:duration=${seconds}`,
    "-f", "lavfi", "-i", `sine=frequency=330:duration=${seconds}`,
    "-filter_complex", "[0:v]hue=h=t*9[v]", "-map", "[v]", "-map", "1:a",
    "-c:v", "libx264", "-preset", "ultrafast", "-c:a", "aac", "-shortest", file]);
  return file;
}

export const SRT = `1
00:00:00,000 --> 00:00:04,500
Nobody tells you the biggest mistake new creators make.

2
00:00:04,500 --> 00:00:09,000
They post every single day and never look at the numbers.

3
00:00:09,000 --> 00:00:14,000
Here's the truth: three good clips beat thirty bad ones.

4
00:00:14,000 --> 00:00:19,500
I was honestly shocked when our views tripled in one week!

5
00:00:19,500 --> 00:00:25,000
So the lesson is simple, measure everything and cut the rest.

6
00:00:25,000 --> 00:00:31,000
Why does this work? Because people share what surprises them.

7
00:00:31,000 --> 00:00:39,500
And that's why we only clip moments with a real payoff.
`;

export function writeSrt(dir: string) {
  const f = path.join(dir, "t.srt");
  writeFileSync(f, SRT);
  return f;
}
