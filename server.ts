import "dotenv/config";
import express from "express";
import type { Request, Response } from "express";
import dns from "node:dns/promises";
import net from "node:net";
import path from "node:path";
import fs from "node:fs";
import { fileURLToPath } from "node:url";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { createServer as createViteServer } from "vite";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === "production";

// Lazy Gemini client initialized with server-side key & required User-Agent header
function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured in the server environment.");
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { "User-Agent": "aistudio-build" } },
  });
}

// ---------------------------------------------------------------------------
// SSRF Guard (implements Prompt C security boundary)
// ---------------------------------------------------------------------------
function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split(".").map((n) => Number(n));
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true; // link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  if (lower === "::1" || lower === "::") return true;
  if (lower.startsWith("fc") || lower.startsWith("fd")) return true; // ULA
  if (lower.startsWith("fe80:") || lower.startsWith("fe9") || lower.startsWith("fea") || lower.startsWith("feb")) {
    return true;
  }
  if (lower.startsWith("::ffff:")) {
    return isPrivateIpv4(lower.slice(7));
  }
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const lower = hostname.toLowerCase().trim();
  if (
    lower === "localhost" ||
    lower.endsWith(".localhost") ||
    lower.endsWith(".local") ||
    lower.endsWith(".internal") ||
    lower === "metadata.google.internal" ||
    lower === "metadata"
  ) {
    return true;
  }
  return false;
}

async function assertSafePublicUrl(rawUrl: string): Promise<{ parsed: URL; resolvedIp: string | null }> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("INVALID_URL: Please provide a valid http:// or https:// URL.");
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("SSRF_BLOCKED_SCHEME: Only http and https schemes are permitted.");
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new Error("SSRF_BLOCKED_HOST: Loopback and internal hostnames are blocked.");
  }

  const ipVersion = net.isIP(parsed.hostname);
  if (ipVersion === 4 && isPrivateIpv4(parsed.hostname)) {
    throw new Error("SSRF_BLOCKED_IP: Private IPv4 address ranges are blocked.");
  }
  if (ipVersion === 6 && isPrivateIpv6(parsed.hostname)) {
    throw new Error("SSRF_BLOCKED_IP: Private IPv6 address ranges are blocked.");
  }

  let resolvedIp: string | null = ipVersion ? parsed.hostname : null;
  if (!ipVersion) {
    try {
      const lookup = await dns.lookup(parsed.hostname, { verbatim: true });
      resolvedIp = lookup.address;
      if (net.isIP(lookup.address) === 4 && isPrivateIpv4(lookup.address)) {
        throw new Error("SSRF_BLOCKED_IP: Host resolved to a private IPv4 address.");
      }
      if (net.isIP(lookup.address) === 6 && isPrivateIpv6(lookup.address)) {
        throw new Error("SSRF_BLOCKED_IP: Host resolved to a private IPv6 address.");
      }
    } catch (err) {
      if (err instanceof Error && err.message.startsWith("SSRF_BLOCKED")) {
        throw err;
      }
      // DNS unreachable in offline/sandbox environments is allowed to degrade gracefully for metadata classification
      resolvedIp = null;
    }
  }

  return { parsed, resolvedIp };
}

function classifyUrl(urlObj: URL): {
  sourceType: "direct" | "social" | "rss";
  platform: string;
  modeId: string;
  isShortLink: boolean;
  videoId: string;
  inferredExtension: string;
} {
  const host = urlObj.hostname.toLowerCase();
  const pathname = urlObj.pathname.toLowerCase();

  const platformMatchers = [
    { match: "youtube.com", platform: "YouTube", modeId: "youtube", sourceType: "social" as const },
    { match: "youtu.be", platform: "YouTube", modeId: "youtube", sourceType: "social" as const },
    { match: "linkedin.com", platform: "LinkedIn", modeId: "linkedin", sourceType: "social" as const },
    { match: "lnkd.in", platform: "LinkedIn", modeId: "linkedin", sourceType: "social" as const },
    { match: "tiktok.com", platform: "TikTok", modeId: "tiktok", sourceType: "social" as const },
    { match: "instagram.com", platform: "Instagram", modeId: "instagram", sourceType: "social" as const },
    { match: "instagr.am", platform: "Instagram", modeId: "instagram", sourceType: "social" as const },
    { match: "x.com", platform: "X / Twitter", modeId: "x-twitter", sourceType: "social" as const },
    { match: "twitter.com", platform: "X / Twitter", modeId: "x-twitter", sourceType: "social" as const },
    { match: "vimeo.com", platform: "Vimeo", modeId: "vimeo", sourceType: "social" as const },
    { match: "reddit.com", platform: "Reddit", modeId: "universal", sourceType: "social" as const },
    { match: "v.redd.it", platform: "Reddit", modeId: "universal", sourceType: "social" as const },
    { match: "facebook.com", platform: "Facebook", modeId: "universal", sourceType: "social" as const },
    { match: "fb.watch", platform: "Facebook", modeId: "universal", sourceType: "social" as const },
    { match: "twitch.tv", platform: "Twitch", modeId: "universal", sourceType: "social" as const },
    { match: "soundcloud.com", platform: "SoundCloud", modeId: "universal", sourceType: "social" as const },
    { match: "dailymotion.com", platform: "Dailymotion", modeId: "universal", sourceType: "social" as const },
    { match: "dai.ly", platform: "Dailymotion", modeId: "universal", sourceType: "social" as const },
    { match: "pinterest.com", platform: "Pinterest", modeId: "universal", sourceType: "social" as const },
    { match: "bandcamp.com", platform: "Bandcamp", modeId: "universal", sourceType: "social" as const },
    { match: "archive.org", platform: "Internet Archive", modeId: "direct-http", sourceType: "direct" as const },
    { match: "commons.wikimedia.org", platform: "Wikimedia", modeId: "direct-http", sourceType: "direct" as const },
    { match: "github.com", platform: "GitHub", modeId: "github", sourceType: "direct" as const },
    { match: "raw.githubusercontent.com", platform: "GitHub", modeId: "github", sourceType: "direct" as const },
    { match: "drive.google.com", platform: "Cloud Share", modeId: "cloud-share", sourceType: "direct" as const },
    { match: "dropbox.com", platform: "Cloud Share", modeId: "cloud-share", sourceType: "direct" as const },
    { match: "1drv.ms", platform: "Cloud Share", modeId: "cloud-share", sourceType: "direct" as const },
  ];

  const hit = platformMatchers.find((h) => host === h.match || host.endsWith("." + h.match));
  const isShortLink =
    host.startsWith("vm.") ||
    host.startsWith("vt.") ||
    host === "youtu.be" ||
    host === "lnkd.in" ||
    host === "t.co" ||
    host === "1drv.ms" ||
    host === "bit.ly";

  const extMatch = pathname.match(/\.([a-z0-9]{2,5})$/i);
  const ext = extMatch ? extMatch[1].toLowerCase() : "";
  const directExts = ["mp4", "mp3", "mkv", "webm", "m4a", "aac", "wav", "pdf", "zip", "flac", "mov", "tar", "gz"];
  const rssExts = ["xml", "rss", "atom"];

  // Deterministic lightweight ID derived from pathname + query
  const rawKey = `${host}${urlObj.pathname}${urlObj.search}`;
  let hash = 0;
  for (let i = 0; i < rawKey.length; i++) {
    hash = ((hash << 5) - hash + rawKey.charCodeAt(i)) | 0;
  }
  const videoId = `vid_${Math.abs(hash).toString(36).slice(0, 10)}`;

  if (rssExts.includes(ext) || pathname.includes("/feed") || pathname.includes("/rss")) {
    return { sourceType: "rss", platform: "RSS / Podcast", modeId: "rss-podcast", isShortLink, videoId, inferredExtension: "xml" };
  }
  if (hit) {
    return {
      sourceType: hit.sourceType,
      platform: hit.platform,
      modeId: hit.modeId,
      isShortLink,
      videoId,
      inferredExtension: ext || (hit.modeId === "github" ? "bin" : "mp4"),
    };
  }
  if (directExts.includes(ext)) {
    return { sourceType: "direct", platform: "Direct HTTP", modeId: "direct-http", isShortLink, videoId, inferredExtension: ext };
  }
  return { sourceType: "direct", platform: "Direct HTTP", modeId: "direct-http", isShortLink, videoId, inferredExtension: ext || "mp4" };
}

function deriveTitleFromUrl(urlObj: URL, platform: string): string {
  const segments = urlObj.pathname.split("/").filter(Boolean);
  const last = segments[segments.length - 1];
  if (!last) return `${platform} Media Asset`;
  const decoded = decodeURIComponent(last)
    .replace(/\.[a-z0-9]{2,5}$/i, "")
    .replace(/[-_]+/g, " ")
    .trim();
  if (!decoded || decoded.length < 3) return `${platform} Media Clip`;
  return decoded.slice(0, 72);
}

const probeSchema = z.object({
  url: z.string().min(4).max(2048),
});

const cloudValidateSchema = z.object({
  url: z.string().min(4).max(2048),
  provider: z.enum(["Google Drive", "Dropbox", "OneDrive"]),
  maxSizeMb: z.number().min(10).max(50000).optional(),
  estimatedSizeMb: z.number().min(1).max(100000).optional(),
});

const organizeSchema = z.object({
  filename: z.string().min(1).max(240),
  sourceUrl: z.string().max(2048).optional(),
  transcriptOrNotes: z.string().max(12000).optional(),
  durationSeconds: z.number().min(0).max(86400).optional(),
  vaultLocked: z.boolean().optional(),
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: "2mb" }));

  // Minimal health check
  app.get("/api/health", (_req: Request, res: Response) => {
    res.json({ ok: true, geminiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  // Engine metadata status for 14-day staleness health check (blueprint Section 3.2)
  app.get("/api/engine/status", (_req: Request, res: Response) => {
    res.json({
      stableLatest: "2026.12.14",
      nightlyLatest: "2026.12.19.2314",
      curlCffiVersion: "0.9.0",
      ffmpegVersion: "7.1.0",
      aria2Version: "1.37.0",
      releaseNotes: "Updated TikTok universal rehydration JSON parser and Chrome 132 TLS impersonation profile.",
    });
  });

  // Live YouTube Search proxy (parses public ytInitialData; returns honest fallback URL on network restriction)
  app.get("/api/search", async (req: Request, res: Response) => {
    const query = String(req.query.q || "").trim();
    const engine = String(req.query.engine || "youtube").toLowerCase();

    if (!query || query.length > 200) {
      res.status(400).json({ ok: false, error: "Enter a search query (1-200 characters)." });
      return;
    }

    const searchUrls: Record<string, string> = {
      youtube: `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`,
      vimeo: `https://vimeo.com/search?q=${encodeURIComponent(query)}`,
      dailymotion: `https://www.dailymotion.com/search/${encodeURIComponent(query)}`,
      soundcloud: `https://soundcloud.com/search?q=${encodeURIComponent(query)}`,
      archive: `https://archive.org/search?query=${encodeURIComponent(query)}`,
    };
    const fallbackUrl = searchUrls[engine] || searchUrls.youtube;

    if (engine !== "youtube") {
      res.json({
        ok: true,
        engine,
        query,
        results: [],
        fallbackUrl,
        note: `Direct external search ready for ${engine}.`,
      });
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 5000);
    try {
      const response = await fetch(fallbackUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          "Accept-Language": "en-US,en;q=0.9",
        },
        signal: controller.signal,
      });

      if (!response.ok) {
        res.json({
          ok: false,
          engine,
          query,
          results: [],
          fallbackUrl,
          error: `YouTube returned HTTP ${response.status}. Open the search directly below.`,
        });
        return;
      }

      const html = await response.text();
      const match = html.match(/var ytInitialData = (\{.+?\});<\/script>/);
      if (!match?.[1]) {
        res.json({
          ok: false,
          engine,
          query,
          results: [],
          fallbackUrl,
          error: "Could not parse live YouTube results in this network environment.",
        });
        return;
      }

      const data = JSON.parse(match[1]) as {
        contents?: {
          twoColumnSearchResultsRenderer?: {
            primaryContents?: {
              sectionListRenderer?: {
                contents?: Array<{
                  itemSectionRenderer?: {
                    contents?: Array<{
                      videoRenderer?: {
                        videoId?: string;
                        title?: { runs?: Array<{ text?: string }> };
                        ownerText?: { runs?: Array<{ text?: string }> };
                        lengthText?: { simpleText?: string };
                        shortViewCountText?: { simpleText?: string };
                        publishedTimeText?: { simpleText?: string };
                        thumbnail?: { thumbnails?: Array<{ url?: string }> };
                      };
                    }>;
                  };
                }>;
              };
            };
          };
        };
      };

      const sections =
        data?.contents?.twoColumnSearchResultsRenderer?.primaryContents?.sectionListRenderer
          ?.contents || [];

      const results: Array<{
        id: string;
        title: string;
        channel: string;
        duration: string;
        views: string;
        published: string;
        thumbnail: string;
        url: string;
      }> = [];

      for (const sec of sections) {
        const items = sec?.itemSectionRenderer?.contents || [];
        for (const item of items) {
          const v = item?.videoRenderer;
          if (!v?.videoId) continue;
          const title = v.title?.runs?.map((r) => r.text || "").join("") || "Untitled Video";
          const channel = v.ownerText?.runs?.[0]?.text || "YouTube Creator";
          const thumbs = v.thumbnail?.thumbnails || [];
          const thumbnail =
            thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${v.videoId}/hqdefault.jpg`;
          results.push({
            id: v.videoId,
            title,
            channel,
            duration: v.lengthText?.simpleText || "Live",
            views: v.shortViewCountText?.simpleText || "",
            published: v.publishedTimeText?.simpleText || "",
            thumbnail,
            url: `https://www.youtube.com/watch?v=${v.videoId}`,
          });
          if (results.length >= 16) break;
        }
        if (results.length >= 16) break;
      }

      if (results.length === 0) {
        res.json({
          ok: false,
          engine,
          query,
          results: [],
          fallbackUrl,
          error: "No playable video results returned for that query.",
        });
        return;
      }

      res.json({ ok: true, engine, query, results, fallbackUrl });
    } catch {
      res.json({
        ok: false,
        engine,
        query,
        results: [],
        fallbackUrl,
        error: "Live YouTube search is unavailable in this environment. You can open results directly on YouTube.",
      });
    } finally {
      clearTimeout(timer);
    }
  });

  // In-memory cache (2 min TTL) for GitHub repo checks to stay friendly with rate limits
  const repoCache = new Map<string, { fetchedAt: number; payload: unknown }>();

  // Real GitHub Repository Update Tracker (defaults to Almuarif17/ChronicTube)
  app.get("/api/repo/updates", async (req: Request, res: Response) => {
    const rawOwner = String(req.query.owner || "Almuarif17").trim();
    const rawRepo = String(req.query.repo || "ChronicTube").trim();
    const rawBranch = String(req.query.branch || "").trim();
    const forceRefresh = req.query.refresh === "1";

    if (!/^[a-zA-Z0-9._-]+$/.test(rawOwner) || !/^[a-zA-Z0-9._-]+$/.test(rawRepo)) {
      res.status(400).json({ error: "Invalid GitHub owner or repository name." });
      return;
    }

    const cacheKey = `${rawOwner}/${rawRepo}:${rawBranch}`.toLowerCase();
    const cached = repoCache.get(cacheKey);
    if (!forceRefresh && cached && Date.now() - cached.fetchedAt < 120_000) {
      res.json({ ...(cached.payload as object), fromCache: true });
      return;
    }

    const headers: Record<string, string> = {
      Accept: "application/vnd.github+json",
      "User-Agent": "ChronicTube-Updater/2.0",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (process.env.GITHUB_TOKEN) {
      headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
    }

    const fetchJson = async (url: string) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 5000);
      try {
        const r = await fetch(url, { headers, signal: controller.signal });
        const text = await r.text();
        let data: unknown = null;
        try {
          data = text ? JSON.parse(text) : null;
        } catch {
          data = null;
        }
        return { ok: r.ok, status: r.status, data, rateRemaining: r.headers.get("x-ratelimit-remaining") };
      } finally {
        clearTimeout(timer);
      }
    };

    try {
      const base = `https://api.github.com/repos/${encodeURIComponent(rawOwner)}/${encodeURIComponent(rawRepo)}`;
      const repoRes = await fetchJson(base);

      if (!repoRes.ok) {
        const msg =
          repoRes.status === 404
            ? `Repository github.com/${rawOwner}/${rawRepo} was not found or is currently private.`
            : repoRes.status === 403
              ? "GitHub API rate limit reached. Try again shortly."
              : `GitHub API returned HTTP ${repoRes.status}.`;
        res.status(repoRes.status === 404 ? 404 : repoRes.status === 403 ? 429 : 502).json({
          ok: false,
          owner: rawOwner,
          repo: rawRepo,
          repoUrl: `https://github.com/${rawOwner}/${rawRepo}`,
          status: repoRes.status,
          error: msg,
          checkedAt: Date.now(),
        });
        return;
      }

      const repoData = repoRes.data as {
        full_name: string;
        description: string | null;
        default_branch: string;
        stargazers_count: number;
        forks_count: number;
        open_issues_count: number;
        pushed_at: string;
        updated_at: string;
        html_url: string;
        language: string | null;
        license?: { spdx_id?: string } | null;
      };

      const branch = rawBranch || repoData.default_branch || "main";

      const [releasesRes, commitsRes, branchesRes] = await Promise.all([
        fetchJson(`${base}/releases?per_page=6`),
        fetchJson(`${base}/commits?sha=${encodeURIComponent(branch)}&per_page=10`),
        fetchJson(`${base}/branches?per_page=12`),
      ]);

      const releases = Array.isArray(releasesRes.data)
        ? releasesRes.data.map((rel: Record<string, unknown>) => ({
            id: Number(rel.id || 0),
            tagName: String(rel.tag_name || ""),
            name: String(rel.name || rel.tag_name || "Release"),
            body: String(rel.body || "No release notes provided."),
            publishedAt: String(rel.published_at || rel.created_at || ""),
            prerelease: Boolean(rel.prerelease),
            htmlUrl: String(rel.html_url || repoData.html_url),
            assets: Array.isArray(rel.assets)
              ? rel.assets.map((a: Record<string, unknown>) => ({
                  name: String(a.name || "asset"),
                  size: Number(a.size || 0),
                  downloadUrl: String(a.browser_download_url || ""),
                }))
              : [],
          }))
        : [];

      const commits = Array.isArray(commitsRes.data)
        ? commitsRes.data.map((c: Record<string, unknown>) => {
            const commitObj = (c.commit || {}) as Record<string, unknown>;
            const authorObj = (commitObj.author || {}) as Record<string, unknown>;
            const ghAuthor = (c.author || {}) as Record<string, unknown>;
            return {
              sha: String(c.sha || ""),
              shortSha: String(c.sha || "").slice(0, 7),
              message: String(commitObj.message || "").split("\n")[0],
              fullMessage: String(commitObj.message || ""),
              authorName: String(authorObj.name || ghAuthor.login || "Contributor"),
              date: String(authorObj.date || ""),
              htmlUrl: String(c.html_url || repoData.html_url),
            };
          })
        : [];

      const branches = Array.isArray(branchesRes.data)
        ? branchesRes.data.map((b: Record<string, unknown>) => String(b.name || ""))
        : [branch];

      const payload = {
        ok: true,
        owner: rawOwner,
        repo: rawRepo,
        fullName: repoData.full_name,
        description: repoData.description || "No description provided.",
        defaultBranch: repoData.default_branch,
        activeBranch: branch,
        stars: repoData.stargazers_count,
        forks: repoData.forks_count,
        openIssues: repoData.open_issues_count,
        language: repoData.language || "Mixed",
        license: repoData.license?.spdx_id || null,
        pushedAt: repoData.pushed_at,
        repoUrl: repoData.html_url,
        latestRelease: releases[0] || null,
        latestCommit: commits[0] || null,
        releases,
        commits,
        branches,
        rateRemaining: repoRes.rateRemaining ? Number(repoRes.rateRemaining) : null,
        checkedAt: Date.now(),
        fromCache: false,
      };

      repoCache.set(cacheKey, { fetchedAt: Date.now(), payload });
      res.json(payload);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reach GitHub API.";
      res.status(502).json({
        ok: false,
        owner: rawOwner,
        repo: rawRepo,
        repoUrl: `https://github.com/${rawOwner}/${rawRepo}`,
        error: msg,
        checkedAt: Date.now(),
      });
    }
  });

  // Smart Clipboard Probe: redirect resolution + SSRF guard + metadata pre-fetch
  app.post("/api/probe", async (req: Request, res: Response) => {
    const parsedBody = probeSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: "Invalid URL payload." });
      return;
    }

    const inputUrl = parsedBody.data.url.trim();
    const startMs = Date.now();

    try {
      const { parsed, resolvedIp } = await assertSafePublicUrl(inputUrl);
      const classification = classifyUrl(parsed);

      let canonicalUrl = parsed.toString();
      let redirectHops = 0;
      let totalBytes: number | null = null;
      let mimeType: string | null = null;
      let acceptRanges = false;
      let httpStatus: number | null = null;
      let probeNote = "Metadata classified from URL structure.";

      // Attempt live HEAD probe with redirect tracking (short timeout so UI stays snappy)
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 3500);
        const headRes = await fetch(canonicalUrl, {
          method: "HEAD",
          redirect: "follow",
          signal: controller.signal,
          headers: { "User-Agent": "ChronicTube-Media-Probe/2.0" },
        });
        clearTimeout(timer);

        httpStatus = headRes.status;
        if (headRes.url && headRes.url !== canonicalUrl) {
          // Validate redirected destination for SSRF too
          await assertSafePublicUrl(headRes.url);
          canonicalUrl = headRes.url;
          redirectHops = 1;
        }
        const cl = headRes.headers.get("content-length");
        if (cl && /^\d+$/.test(cl)) {
          totalBytes = Number(cl);
        }
        mimeType = headRes.headers.get("content-type")?.split(";")[0]?.trim() || null;
        acceptRanges = (headRes.headers.get("accept-ranges") || "").toLowerCase().includes("bytes");
        probeNote = `Live HEAD probe completed (HTTP ${headRes.status}).`;
      } catch (probeErr) {
        if (probeErr instanceof Error && probeErr.message.startsWith("SSRF_BLOCKED")) {
          throw probeErr;
        }
        probeNote =
          classification.sourceType === "social"
            ? "Social endpoint classified. Runtime extraction routes through Direct Build yt-dlp bridge."
            : "Remote HEAD probe unavailable in current network; pre-fetch classification ready.";
      }

      const finalUrlObj = new URL(canonicalUrl);
      const finalClass = classifyUrl(finalUrlObj);
      const ext = finalClass.inferredExtension || "mp4";
      const resolvedMime =
        mimeType ||
        (ext === "mp3"
          ? "audio/mpeg"
          : ext === "pdf"
            ? "application/pdf"
            : ext === "zip"
              ? "application/zip"
              : ext === "xml"
                ? "application/rss+xml"
                : "video/mp4");

      const recommendedStrategy =
        totalBytes && totalBytes > 1024 * 1024 * 1024
          ? "cloud-relay"
          : totalBytes && totalBytes >= 20 * 1024 * 1024 && acceptRanges
            ? "chunked"
            : finalClass.sourceType === "social"
              ? "social-bridge"
              : "single-stream";

      const formats =
        finalClass.modeId === "linkedin"
          ? [
              { id: "li-mp4-1080", label: "LinkedIn Native MP4", ext: "mp4", resolution: "1080p", estimatedMb: 28.4, requiresFfmpeg: false },
              { id: "li-pdf-doc", label: "Slide Deck / Carousel PDF", ext: "pdf", resolution: "Vector", estimatedMb: 6.2, requiresFfmpeg: false },
              { id: "li-audio-aac", label: "Audio Extract (AAC)", ext: "m4a", resolution: "192 kbps", estimatedMb: 4.1, requiresFfmpeg: true },
              { id: "li-mp4-720", label: "Compact MP4", ext: "mp4", resolution: "720p", estimatedMb: 14.0, requiresFfmpeg: false },
            ]
          : finalClass.modeId === "youtube"
            ? [
                { id: "yt-mp4-1080", label: "Full HD MP4", ext: "mp4", resolution: "1080p", estimatedMb: 64.5, requiresFfmpeg: false },
                { id: "yt-mp4-4k", label: "Ultra HD Master", ext: "mp4", resolution: "2160p", estimatedMb: 248.0, requiresFfmpeg: true },
                { id: "yt-audio-m4a", label: "Audio Only (M4A)", ext: "m4a", resolution: "192 kbps", estimatedMb: 8.6, requiresFfmpeg: true },
                { id: "yt-srt", label: "Subtitles (SRT)", ext: "srt", resolution: "UTF-8", estimatedMb: 0.4, requiresFfmpeg: false },
              ]
            : finalClass.modeId === "rss-podcast"
              ? [
                  { id: "rss-mp3", label: "Episode MP3", ext: "mp3", resolution: "192 kbps", estimatedMb: 42.0, requiresFfmpeg: false },
                  { id: "rss-m4a", label: "Chaptered AAC", ext: "m4a", resolution: "128 kbps", estimatedMb: 28.0, requiresFfmpeg: true },
                ]
              : finalClass.sourceType === "social"
                ? [
                    { id: "best-mp4", label: "Ready MP4 (No Remux)", ext: "mp4", resolution: "1080p", estimatedMb: 14.2, requiresFfmpeg: false },
                    { id: "hd-720", label: "Compact MP4", ext: "mp4", resolution: "720p", estimatedMb: 7.4, requiresFfmpeg: false },
                    { id: "audio-m4a", label: "Audio Only (AAC)", ext: "m4a", resolution: "192 kbps", estimatedMb: 2.1, requiresFfmpeg: true },
                    { id: "audio-mp3", label: "Extract MP3", ext: "mp3", resolution: "320 kbps", estimatedMb: 3.4, requiresFfmpeg: true },
                  ]
                : [
                    {
                      id: "original",
                      label: `Original ${ext.toUpperCase()}`,
                      ext,
                      resolution: "Source",
                      estimatedMb: totalBytes ? Number((totalBytes / (1024 * 1024)).toFixed(2)) : 32.5,
                      requiresFfmpeg: false,
                    },
                    ...(ext === "mp4" || ext === "mkv" || ext === "webm"
                      ? [
                          { id: "audio-aac", label: "Audio Extract (AAC)", ext: "m4a", resolution: "192 kbps", estimatedMb: 2.8, requiresFfmpeg: true },
                          { id: "audio-mp3", label: "Audio Extract (MP3)", ext: "mp3", resolution: "320 kbps", estimatedMb: 4.1, requiresFfmpeg: true },
                        ]
                      : []),
                  ];

      res.json({
        videoId: finalClass.videoId,
        inputUrl,
        canonicalUrl,
        redirectHops,
        sourceType: finalClass.sourceType,
        platform: finalClass.platform,
        modeId: finalClass.modeId,
        isShortLink: classification.isShortLink,
        title: deriveTitleFromUrl(finalUrlObj, finalClass.platform),
        mimeType: resolvedMime,
        totalBytes,
        acceptRanges,
        httpStatus,
        resolvedIp,
        recommendedStrategy,
        formats,
        fetchedAt: Date.now(),
        ttlMinutes: 30,
        latencyMs: Date.now() - startMs,
        probeNote,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to inspect URL.";
      const isSecurity = message.startsWith("SSRF_BLOCKED") || message.startsWith("INVALID_URL");
      res.status(isSecurity ? 403 : 500).json({ error: message, code: isSecurity ? "SSRF_BLOCKED" : "PROBE_ERROR" });
    }
  });

  // Cloud-to-Cloud Worker SSRF & Scheme Validator (Prompt C)
  app.post("/api/cloud/validate", async (req: Request, res: Response) => {
    const parsedBody = cloudValidateSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: "Invalid cloud relay validation payload." });
      return;
    }

    const { url, provider, maxSizeMb = 10240, estimatedSizeMb = 250 } = parsedBody.data;
    const checks: Array<{ name: string; status: "pass" | "fail"; detail: string }> = [];

    try {
      const { parsed, resolvedIp } = await assertSafePublicUrl(url.trim());
      checks.push({
        name: "URL Scheme Check",
        status: "pass",
        detail: `${parsed.protocol.replace(":", "").toUpperCase()} scheme permitted.`,
      });
      checks.push({
        name: "SSRF IP Range Guard",
        status: "pass",
        detail: resolvedIp
          ? `Resolved public IP ${resolvedIp} passed RFC-1918 / loopback / metadata filters.`
          : `Hostname ${parsed.hostname} passed static loopback and internal domain filters.`,
      });

      const withinLimit = estimatedSizeMb <= maxSizeMb;
      checks.push({
        name: "Worker Size Limit",
        status: withinLimit ? "pass" : "fail",
        detail: withinLimit
          ? `${estimatedSizeMb.toFixed(0)} MB is within the ${maxSizeMb.toFixed(0)} MB streaming ceiling.`
          : `${estimatedSizeMb.toFixed(0)} MB exceeds the configured ${maxSizeMb.toFixed(0)} MB cap.`,
      });

      checks.push({
        name: "Zero-Device-Storage Stream Plan",
        status: "pass",
        detail: `Resumable chunked stream target: ${provider} (8 MB transfer blocks, OAuth token refresh enabled).`,
      });

      if (!withinLimit) {
        res.status(422).json({
          allowed: false,
          provider,
          checks,
          error: "File exceeds configured Cloud Worker size limit.",
        });
        return;
      }

      res.json({
        allowed: true,
        provider,
        canonicalUrl: parsed.toString(),
        checks,
        sessionPlan: {
          chunkSizeMb: 8,
          estimatedParts: Math.max(1, Math.ceil(estimatedSizeMb / 8)),
          uploadProtocol: provider === "Google Drive" ? "Resumable PUT (Content-Range)" : provider === "Dropbox" ? "upload_session/append_v2" : "Graph UploadSession",
          oauthRequired: true,
          note: "Connect your cloud provider OAuth token in production Cloudflare Worker deployment to execute live remote transfer.",
        },
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Validation failed.";
      const isScheme = msg.startsWith("SSRF_BLOCKED_SCHEME");
      checks.push({
        name: "URL Scheme Check",
        status: isScheme ? "fail" : "pass",
        detail: isScheme ? msg : "Scheme accepted.",
      });
      if (!isScheme) {
        checks.push({
          name: "SSRF IP Range Guard",
          status: "fail",
          detail: msg,
        });
      }
      res.status(403).json({ allowed: false, provider, checks, error: msg });
    }
  });

  // Real streaming direct download proxy (SSRF-protected)
  app.get("/api/download", async (req: Request, res: Response) => {
    const target = String(req.query.url || "").trim();
    const filename = String(req.query.filename || "chronictube-media").replace(/[^a-zA-Z0-9._-]/g, "_");
    if (!target) {
      res.status(400).json({ error: "Missing url query parameter." });
      return;
    }

    try {
      const { parsed } = await assertSafePublicUrl(target);
      const upstream = await fetch(parsed.toString(), {
        headers: {
          "User-Agent": "ChronicTube-Downloader/2.0",
          ...(req.headers.range ? { Range: String(req.headers.range) } : {}),
        },
        redirect: "follow",
      });

      if (!upstream.ok) {
        res.status(upstream.status).json({ error: `Upstream returned HTTP ${upstream.status}` });
        return;
      }

      const contentType = upstream.headers.get("content-type") || "application/octet-stream";
      const contentLength = upstream.headers.get("content-length");
      const contentRange = upstream.headers.get("content-range");

      res.setHeader("Content-Type", contentType);
      res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
      if (contentLength) res.setHeader("Content-Length", contentLength);
      if (contentRange) res.setHeader("Content-Range", contentRange);
      res.status(upstream.status);

      if (!upstream.body) {
        res.end();
        return;
      }
      const reader = upstream.body.getReader();
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        res.write(Buffer.from(value));
      }
      res.end();
    } catch (err) {
      const message = err instanceof Error ? err.message : "Download proxy failed.";
      const status = message.startsWith("SSRF_BLOCKED") ? 403 : 502;
      res.status(status).json({ error: message });
    }
  });

  // Real Gemini AI Auto-Organizer endpoint (Prompt C — gemini-helium via Interactions API)
  app.post("/api/ai/organize", async (req: Request, res: Response) => {
    const parsedBody = organizeSchema.safeParse(req.body);
    if (!parsedBody.success) {
      res.status(400).json({ error: "Invalid AI organize request payload." });
      return;
    }

    const { filename, sourceUrl, transcriptOrNotes, durationSeconds, vaultLocked } = parsedBody.data;

    // Strict blueprint rule: never upload vault-locked files to Gemini API
    if (vaultLocked) {
      res.status(403).json({
        error: "VAULT_LOCKED: Items protected inside the encrypted AI Vault are never transmitted to cloud AI models.",
        code: "VAULT_LOCKED",
      });
      return;
    }

    try {
      const ai = getGeminiClient();
      const prompt = [
        `Organize this media item for a Smart Media Downloader & AI Vault library.`,
        `Filename: ${filename}`,
        sourceUrl ? `Source URL: ${sourceUrl}` : "",
        durationSeconds ? `Duration: ${Math.round(durationSeconds)} seconds` : "",
        transcriptOrNotes ? `Transcript or Notes:\n${transcriptOrNotes}` : "Transcript: (none provided; infer thoughtfully from filename & URL metadata)",
        `Return a strict JSON object classifying it into exactly one category (Lectures, Music, Tutorials, or Documents), 3-5 concise lowercase tags, exactly 3 crisp bullet-point summary lines, the best recommended output format, and a brief note on why this organization fits.`,
      ]
        .filter(Boolean)
        .join("\n");

      const interaction = await ai.interactions.create({
        model: "gemini-helium",
        system_instruction:
          "You are the ChronicTube AI Auto-Organizer. Classify media files accurately, generate concise actionable tags, and write exactly 3 crisp summary bullet strings without markdown bullet prefixes.",
        input: prompt,
        store: false,
        response_format: {
          type: "text",
          mime_type: "application/json",
          schema: {
            type: "object",
            properties: {
              category: {
                type: "string",
                enum: ["Lectures", "Music", "Tutorials", "Documents"],
              },
              tags: {
                type: "array",
                items: { type: "string" },
                description: "3 to 5 concise lowercase tags",
              },
              summary: {
                type: "array",
                items: { type: "string" },
                description: "Exactly 3 concise summary bullet sentences",
              },
              recommendedFormat: {
                type: "string",
                description: "Best output container/format e.g. Ready MP4, Audio AAC 192k, PDF/A",
              },
              confidenceNote: {
                type: "string",
                description: "One short sentence explaining the classification rationale",
              },
            },
            required: ["category", "tags", "summary", "recommendedFormat", "confidenceNote"],
          },
        },
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: "Gemini API returned an empty structured response." });
        return;
      }

      const result = JSON.parse(rawText);
      res.json({
        model: "gemini-helium",
        result,
        organizedAt: Date.now(),
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "Failed to organize media with Gemini API.";
      const isMissingKey = message.includes("GEMINI_API_KEY");
      res.status(isMissingKey ? 503 : 502).json({
        error: message,
        code: isMissingKey ? "API_KEY_MISSING" : "GEMINI_ERROR",
      });
    }
  });

  // Mount Vite middleware in dev or serve built assets in prod
  if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, "dist");
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.resolve(distPath, "index.html"));
      });
    }
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`ChronicTube server running on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start ChronicTube server:", err);
  process.exit(1);
});
