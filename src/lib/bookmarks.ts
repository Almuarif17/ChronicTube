import type { BookmarkSite } from "../types";

export const DEFAULT_BOOKMARKS: BookmarkSite[] = [
  {
    id: "bm-youtube",
    name: "YouTube",
    url: "https://www.youtube.com",
    category: "Video",
    description: "Videos, Shorts, playlists, and music",
    accentHex: "#dc2626",
  },
  {
    id: "bm-linkedin",
    name: "LinkedIn",
    url: "https://www.linkedin.com",
    category: "Social",
    description: "Video posts, talks, and slide PDFs",
    accentHex: "#0a66c2",
  },
  {
    id: "bm-vimeo",
    name: "Vimeo",
    url: "https://vimeo.com",
    category: "Video",
    description: "High-bitrate creator films and showcases",
    accentHex: "#0284c7",
  },
  {
    id: "bm-tiktok",
    name: "TikTok",
    url: "https://www.tiktok.com",
    category: "Social",
    description: "Short-form clips and audio trends",
    accentHex: "#059669",
  },
  {
    id: "bm-github",
    name: "GitHub",
    url: "https://github.com",
    category: "Docs",
    description: "Releases, binaries, and open-source media",
    accentHex: "#64748b",
  },
  {
    id: "bm-soundcloud",
    name: "SoundCloud",
    url: "https://soundcloud.com",
    category: "Audio",
    description: "Independent tracks, mixes, and podcasts",
    accentHex: "#ea580c",
  },
  {
    id: "bm-instagram",
    name: "Instagram",
    url: "https://www.instagram.com",
    category: "Social",
    description: "Reels and public creator video posts",
    accentHex: "#db2777",
  },
  {
    id: "bm-x",
    name: "X",
    url: "https://x.com",
    category: "Social",
    description: "Public clips, broadcasts, and threads",
    accentHex: "#475569",
  },
  {
    id: "bm-reddit",
    name: "Reddit",
    url: "https://www.reddit.com",
    category: "Social",
    description: "Community videos and discussions",
    accentHex: "#f97316",
  },
  {
    id: "bm-twitch",
    name: "Twitch",
    url: "https://www.twitch.tv",
    category: "Video",
    description: "VODs, clips, and live channels",
    accentHex: "#7c3aed",
  },
  {
    id: "bm-archive",
    name: "Internet Archive",
    url: "https://archive.org",
    category: "Open Web",
    description: "Public domain films, audio, and books",
    accentHex: "#4b5563",
  },
  {
    id: "bm-wikimedia",
    name: "Wikimedia Commons",
    url: "https://commons.wikimedia.org",
    category: "Open Web",
    description: "Open-license video, audio, and documents",
    accentHex: "#0f766e",
  },
];

export const SEARCH_ENGINES: Array<{
  id: "youtube" | "vimeo" | "dailymotion" | "soundcloud" | "archive";
  label: string;
  placeholder: string;
  searchUrl: (q: string) => string;
}> = [
  {
    id: "youtube",
    label: "YouTube",
    placeholder: "Search YouTube or paste any video / file link...",
    searchUrl: (q) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`,
  },
  {
    id: "vimeo",
    label: "Vimeo",
    placeholder: "Search Vimeo or paste any link...",
    searchUrl: (q) => `https://vimeo.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: "dailymotion",
    label: "Dailymotion",
    placeholder: "Search Dailymotion or paste any link...",
    searchUrl: (q) => `https://www.dailymotion.com/search/${encodeURIComponent(q)}`,
  },
  {
    id: "soundcloud",
    label: "SoundCloud",
    placeholder: "Search SoundCloud audio or paste any link...",
    searchUrl: (q) => `https://soundcloud.com/search?q=${encodeURIComponent(q)}`,
  },
  {
    id: "archive",
    label: "Archive.org",
    placeholder: "Search Internet Archive or paste any link...",
    searchUrl: (q) => `https://archive.org/search?query=${encodeURIComponent(q)}`,
  },
];
