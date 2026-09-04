import { NextRequest, NextResponse } from "next/server";
import {
  mkdir,
  rm,
  readFile,
  stat,
  writeFile,
} from "fs/promises";
import { createReadStream } from "fs";
import { Readable } from "stream";
import { join } from "path";
import { tmpdir } from "os";
import { existsSync } from "fs";
import { execFile } from "child_process";
import { promisify } from "util";
import { interpolateProps } from "@/lib/replay";
import type { TimelineState } from "@/lib/replay";

const execFileAsync = promisify(execFile);

interface ExportJob {
  id: string;
  status: "running" | "done" | "error";
  logs: string[];
  frameCount: number;
  totalFrames: number;
  message: string;
  outputPath: string | null;
  tmpDir: string;
  createdAt: number;
  fileName?: string;
  format?: string;
}

const jobs = new Map<string, ExportJob>();

function log(job: ExportJob, message: string) {
  const ts = new Date().toLocaleTimeString();
  job.logs.push(`[${ts}] ${message}`);
}

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  process.env.PUPPETEER_EXECUTABLE_PATH,
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/Applications/Chromium.app/Contents/MacOS/Chromium",
  "/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge",
].filter(Boolean) as string[];

function findChrome(): string | null {
  for (const candidate of CHROME_CANDIDATES) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

async function findExecutable(name: string): Promise<string | null> {
  const [cmd, ...args] =
    process.platform === "win32" ? ["where", name] : ["which", name];
  try {
    const { stdout } = await execFileAsync(cmd, args);
    return stdout.trim().split("\n")[0];
  } catch {
    return null;
  }
}

interface RenderPayload {
  timeline: TimelineState;
  width?: number;
  height?: number;
  name?: string;
  format?: "mp4" | "mov";
}

async function runExport(job: ExportJob, payload: RenderPayload) {
  const { timeline, width = 1920, height = 1080 } = payload;

  try {
    if (!timeline?.tracks?.length) {
      job.status = "error";
      job.message = "No tracks to export";
      log(job, "Error: no tracks to export");
      return;
    }

    job.totalFrames = Math.ceil(timeline.duration * timeline.fps);
    job.frameCount = 0;

    log(
      job,
      `Preparing export: ${timeline.tracks.length} overlay(s), ${timeline.duration}s @ ${timeline.fps}fps, ${width}x${height}`
    );

    // ── 1. ffmpeg check ──
    log(job, "Locating ffmpeg...");
    const ffmpegPath = await findExecutable("ffmpeg");
    if (!ffmpegPath) {
      job.status = "error";
      job.message =
        "ffmpeg not found. Install ffmpeg and make sure it's in your PATH, then restart.";
      log(job, `Error: ${job.message}`);
      return;
    }
    log(job, `Found ffmpeg: ${ffmpegPath}`);

    // ── 2. Browser check ──
    const chromePath = findChrome();
    if (chromePath) {
      log(job, `Found browser: ${chromePath}`);
    } else {
      log(job, "No Chrome/Edge found — frame fallback renderer will be used");
    }

    let renderedPng = false;

    // ── 3. Attempt real browser rendering with Chrome/Edge ──
    if (chromePath && !renderedPng) {
      let puppeteer: any = null;
      try {
        puppeteer = await import("puppeteer-core");
      } catch {
        puppeteer = null;
      }

      if (puppeteer) {
        log(job, "Launching headless browser...");
        try {
          const browser = await puppeteer.launch({
            headless: true,
            executablePath: chromePath,
            args: [
              "--no-sandbox",
              "--disable-setuid-sandbox",
              "--disable-gpu",
              "--hide-scrollbars",
            ],
          });

          const page = await browser.newPage();
          await page.setViewport({ width, height, deviceScaleFactor: 1 });

          const baseUrl =
            process.env.NEXT_PUBLIC_BASE_URL ||
            `http://localhost:${process.env.PORT ?? 3001}`;

          log(job, `Opening ${baseUrl}/replay/render ...`);
          try {
            await page.goto(`${baseUrl}/replay/render`, {
              waitUntil: "networkidle0",
              timeout: 25000,
            });
            log(job, "Render page loaded.");
          } catch (e: any) {
            log(job, `Failed to open render page: ${e.message}`);
          }

          await new Promise((r) => setTimeout(r, 800));

          log(job, `Rendering ${job.totalFrames} frame(s) at ${timeline.fps}fps...`);
          const frameInterval = 1 / timeline.fps;
          const logEvery = Math.max(1, Math.round(job.totalFrames / 10));

          for (let frame = 0; frame < job.totalFrames; frame++) {
            const t = frame * frameInterval;

            await page.evaluate(
              (data: { time: number; timeline: TimelineState }) => {
                window.postMessage(
                  { type: "set-time", time: data.time, timeline: data.timeline },
                  "*"
                );
              },
              { time: t, timeline }
            );

            await new Promise((r) => setTimeout(r, Math.max(30, frameInterval * 1000)));

            const framePath = join(
              job.tmpDir,
              `frame-${String(frame).padStart(6, "0")}.png`
            );
            await page.screenshot({ path: framePath, omitBackground: true });

            job.frameCount++;
            if (job.frameCount === 1 || job.frameCount % logEvery === 0 || job.frameCount === job.totalFrames) {
              log(job, `Frame ${job.frameCount}/${job.totalFrames} captured`);
            }
          }

          renderedPng = true;
          await browser.close();
          log(job, "All frames captured with browser.");
        } catch (e: any) {
          log(job, `Browser rendering failed: ${e.message}`);
        }
      } else {
        log(job, "puppeteer-core is not installed — using fallback renderer.");
      }
    }

    // ── 4. Fallback renderer (SVG placeholder frames) ──
    if (!renderedPng) {
      log(job, "Using fallback renderer (SVG placeholder frames)...");
      const svgFramesDir = join(job.tmpDir, "svg-frames");
      await mkdir(svgFramesDir, { recursive: true });

      for (let frame = 0; frame < job.totalFrames; frame++) {
        const t = frame / timeline.fps;
        const active = timeline.tracks.filter((track) => {
          const props = interpolateProps(track, t);
          return props && props.enabled !== false;
        });

        const texts = active
          .map(
            (track, i) =>
              `<text x="40" y="${90 + i * 60}" fill="white" font-family="Arial" font-size="36" font-weight="bold">◼ ${track.overlayId}</text>`
          )
          .join("\n  ");
        const timeText = `<text x="${width - 260}" y="60" fill="#888" font-family="monospace" font-size="28" text-anchor="end">${t.toFixed(2)}s</text>`;

        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">
  <rect width="100%" height="100%" fill="transparent"/>
  ${texts}
  ${timeText}
</svg>`;
        await writeFile(
          join(svgFramesDir, `frame-${String(frame).padStart(6, "0")}.svg`),
          svg
        );

        job.frameCount++;
      }

      try {
        log(job, "Converting SVG frames to PNG...");
        await execFileAsync(ffmpegPath, [
          "-y",
          "-framerate", String(timeline.fps),
          "-i", join(svgFramesDir, "frame-%06d.svg"),
          "-pix_fmt", "rgba",
          join(job.tmpDir, "frame-%06d.png"),
        ]);
        renderedPng = true;
        log(job, "SVG frame conversion complete.");
      } catch (e: any) {
        log(job, `SVG→PNG conversion failed: ${e.message}`);
        job.status = "error";
        job.message =
          "Rendering failed: no browser available and ffmpeg could not render SVG frames.";
        return;
      }
    }

    const frameFiles = await readFile(join(job.tmpDir, "frame-000000.png"));
    if (!frameFiles) {
      job.status = "error";
      job.message = "No frames were produced.";
      return;
    }

    // ── 5. Encode ──
    const isMov = payload.format === "mov";
    const ext = isMov ? "mov" : "mp4";
    const outputPath = join(job.tmpDir, `replay-export.${ext}`);

    if (isMov) {
      log(job, "Encoding MOV (ProRes 4444, alpha channel)...");
      const encodeArgs = [
        "-y",
        "-framerate", String(timeline.fps),
        "-i", join(job.tmpDir, "frame-%06d.png"),
        "-c:v", "prores_ks",
        "-profile:v", "4444",
        "-pix_fmt", "yuva444p10le",
        "-strict", "-2",
        "-an",
        outputPath,
      ];
      try {
        await execFileAsync(ffmpegPath, encodeArgs);
      } catch (e: any) {
        log(job, `prores_ks encode failed (${e.message}). Trying 'prores' encoder...`);
        const fallbackArgs = [
          "-y",
          "-framerate", String(timeline.fps),
          "-i", join(job.tmpDir, "frame-%06d.png"),
          "-c:v", "prores",
          "-pix_fmt", "yuva444p10le",
          "-an",
          outputPath,
        ];
        try {
          await execFileAsync(ffmpegPath, fallbackArgs);
        } catch (e2: any) {
          log(job, `'prores' encode also failed: ${e2.message}`);
          job.status = "error";
          job.message = `Video encoding failed: ${e2.message}`;
          return;
        }
      }
    } else {
      log(job, "Encoding MP4 (H.264, yuv420p — plays on Windows)...");
      const mp4Args = [
        "-y",
        "-framerate", String(timeline.fps),
        "-i", join(job.tmpDir, "frame-%06d.png"),
        "-c:v", "libx264",
        "-pix_fmt", "yuv420p",
        "-profile:v", "high",
        "-crf", "18",
        "-preset", "medium",
        "-movflags", "+faststart",
        "-an",
        outputPath,
      ];
      try {
        await execFileAsync(ffmpegPath, mp4Args);
      } catch (e: any) {
        log(job, `MP4 encode failed: ${e.message}`);
        job.status = "error";
        job.message = `Video encoding failed: ${e.message}`;
        return;
      }
    }

    const outStat = await stat(outputPath);
    log(job, `Encoding complete: ${(outStat.size / 1048576).toFixed(1)} MB`);
    log(job, "Export finished successfully.");

    job.outputPath = outputPath;
    job.status = "done";
    job.message = "Export complete";
  } catch (e: any) {
    job.status = "error";
    job.message = e?.message || "Export failed";
    log(job, `Error: ${e?.message || "Export failed"}`);
  } finally {
    if (job.status === "error") {
      try {
        await rm(job.tmpDir, { recursive: true, force: true });
      } catch {}
    }
  }
}

export async function POST(request: NextRequest) {
  try {
    const payload = (await request.json()) as RenderPayload;
    if (!payload?.timeline?.tracks?.length) {
      return NextResponse.json({ error: "No tracks to export" }, { status: 400 });
    }

    const jobId = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    const tmpDir = join(
      tmpdir(),
      `vmix-replay-${jobId}`
    );
    await mkdir(tmpDir, { recursive: true });

    const job: ExportJob = {
      id: jobId,
      status: "running",
      logs: [],
      frameCount: 0,
      totalFrames: 0,
      message: "",
      outputPath: null,
      tmpDir,
      createdAt: Date.now(),
    };
    const safeName =
      String(payload.name ?? "replay")
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-+|-+$/g, "") || "replay";
    job.fileName = safeName;
    job.format = payload.format === "mov" ? "mov" : "mp4";
    jobs.set(jobId, job);
    log(job, `Job started: ${jobId}`);
    log(job, `Rendering ${payload.width ?? 1920}x${payload.height ?? 1080} at ${payload.timeline.fps}fps`);

    // Run asynchronously so the client can poll detailed logs.
    void runExport(job, payload);

    return NextResponse.json({ jobId });
  } catch (e: any) {
    return NextResponse.json(
      { error: e?.message || "Failed to start export" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const url = new URL(request.url);
  const jobId = url.searchParams.get("jobId");

  if (!jobId) {
    return NextResponse.json({ error: "Missing jobId" }, { status: 400 });
  }

  const job = jobs.get(jobId);
  if (!job) {
    return NextResponse.json({ error: "Job not found" }, { status: 404 });
  }

  if (url.searchParams.get("download") === "1") {
    if (job.status !== "done" || !job.outputPath) {
      return NextResponse.json({ error: "Job not ready for download" }, { status: 409 });
    }
    if (!existsSync(job.outputPath)) {
      return NextResponse.json({ error: "Output file missing" }, { status: 404 });
    }

    const st = await stat(job.outputPath);
    const stream = Readable.toWeb(
      createReadStream(job.outputPath)
    ) as unknown as ReadableStream;

    // Clean up job + temp files after the video has been fully streamed.
    const tmpDir = job.tmpDir;
    Promise.resolve().then(() => {
      jobs.delete(jobId);
      rm(tmpDir, { recursive: true, force: true }).catch(() => {});
    });

    return new NextResponse(stream, {
      headers: {
        "Content-Type": job.format === "mov" ? "video/quicktime" : "video/mp4",
        "Content-Length": String(st.size),
        "Content-Disposition": `attachment; filename="${job.fileName ?? "replay"}.${job.format === "mov" ? "mov" : "mp4"}"`,
      },
    });
  }

  if (url.searchParams.get("preview") === "1") {
    const idx = Math.max(0, (job.frameCount ?? 0) - 1);
    const framePath = join(
      job.tmpDir,
      `frame-${String(idx).padStart(6, "0")}.png`
    );
    if (!existsSync(framePath)) {
      return new NextResponse(null, { status: 404 });
    }
    const st = await stat(framePath);
    const stream = Readable.toWeb(
      createReadStream(framePath)
    ) as unknown as ReadableStream;
    return new NextResponse(stream, {
      headers: {
        "Content-Type": "image/png",
        "Content-Length": String(st.size),
        "Cache-Control": "no-store",
      },
    });
  }

  return NextResponse.json({
    jobId,
    status: job.status,
    logs: job.logs,
    frameCount: job.frameCount,
    totalFrames: job.totalFrames,
    message: job.message,
    done: job.status === "done",
    error: job.status === "error" ? job.message : undefined,
  });
}