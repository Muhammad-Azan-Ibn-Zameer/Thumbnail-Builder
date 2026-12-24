import type {
  DashboardJob,
  DashboardThumbnail,
  StylePalette,
} from "@/types/dashboard";

export const DASHBOARD_PAGE_SIZE = 3;
export const DASHBOARD_MOCK_DELAY_MS = 600;
export const DASHBOARD_SEARCH_DELAY_MS = 350;
export const DASHBOARD_GENERATION_DURATION_MS = 14000;

export const MOCK_FAILURE_MESSAGES = [
  "Image model timed out. Retry to try again.",
  "Generation failed due to high demand. Please retry.",
  "Could not render subject likeness cleanly. Try again.",
] as const;

const STYLE_PALETTES: Record<string, StylePalette> = {
  bold_dramatic: {
    from: "#24110b",
    via: "#7a2614",
    to: "#f36b45",
    accent: "#ffd166",
    text: "#fff7f2",
    label: "Bold & Dramatic",
  },
  clean_minimal: {
    from: "#101c1f",
    via: "#1c3f45",
    to: "#61c6c2",
    accent: "#d9fffc",
    text: "#f4fbfb",
    label: "Clean & Minimal",
  },
  vibrant_energetic: {
    from: "#2b1606",
    via: "#b85c00",
    to: "#f2c94c",
    accent: "#fff3b0",
    text: "#fffdf5",
    label: "Vibrant & Energetic",
  },
  neon_gaming: {
    from: "#120726",
    via: "#3d1e6d",
    to: "#9b8cff",
    accent: "#ff4d94",
    text: "#f7f3ff",
    label: "Neon Gaming",
  },
  tech_review: {
    from: "#0c1424",
    via: "#1e3a5f",
    to: "#6b9cff",
    accent: "#72efdd",
    text: "#eef5ff",
    label: "Tech Review",
  },
  warm_lifestyle: {
    from: "#2b1a10",
    via: "#854b27",
    to: "#efaa63",
    accent: "#ffe5c2",
    text: "#fff9f2",
    label: "Warm Lifestyle",
  },
  educational_documentary: {
    from: "#111316",
    via: "#2f353d",
    to: "#6e7782",
    accent: "#f36b45",
    text: "#f5f7f8",
    label: "Educational Documentary",
  },
  finance_business: {
    from: "#0b1a13",
    via: "#1a4731",
    to: "#70c58a",
    accent: "#d7f9de",
    text: "#f2fff5",
    label: "Finance & Business",
  },
  fitness_sports: {
    from: "#240d0a",
    via: "#75251a",
    to: "#f0785d",
    accent: "#ffcf70",
    text: "#fff6f3",
    label: "Fitness & Sports",
  },
  comedy_reaction: {
    from: "#2b1f06",
    via: "#a86b00",
    to: "#ffce56",
    accent: "#ff5c5c",
    text: "#1a1305",
    label: "Comedy Reaction",
  },
  travel_adventure: {
    from: "#091b24",
    via: "#14516b",
    to: "#60c4e8",
    accent: "#ffe08a",
    text: "#f0fbff",
    label: "Travel & Adventure",
  },
  food_cooking: {
    from: "#261209",
    via: "#7d3518",
    to: "#e88758",
    accent: "#ffd580",
    text: "#fff7f0",
    label: "Food & Cooking",
  },
  music_concert: {
    from: "#1a0b24",
    via: "#5c1f75",
    to: "#d67cf2",
    accent: "#64dfdf",
    text: "#fdf4ff",
    label: "Music & Concert",
  },
  retro_vintage: {
    from: "#231710",
    via: "#694127",
    to: "#c58358",
    accent: "#f4d3a1",
    text: "#fff7eb",
    label: "Retro Vintage",
  },
  automotive_cars: {
    from: "#0e1217",
    via: "#343d48",
    to: "#8b97a6",
    accent: "#f36b45",
    text: "#f4f7fa",
    label: "Automotive",
  },
  scifi_fantasy: {
    from: "#0b1026",
    via: "#253175",
    to: "#7b9ef7",
    accent: "#a5f3fc",
    text: "#f0f5ff",
    label: "Sci-Fi & Fantasy",
  },
};

function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function toDataUri(svg: string): string {
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

function wrapHeadline(text: string, maxCharsPerLine: number): string[] {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let current = "";

  for (const word of words) {
    const next = current ? `${current} ${word}` : word;
    if (next.length > maxCharsPerLine && current) {
      lines.push(current);
      current = word;
    } else {
      current = next;
    }
    if (lines.length === 2) break;
  }

  if (current && lines.length < 3) {
    lines.push(current);
  }

  return lines.slice(0, 3);
}

function buildThumbnailSvg(
  styleName: string,
  headline: string,
  width: number,
  height: number,
  variantBadge: string,
): string {
  const palette = STYLE_PALETTES[styleName] ?? STYLE_PALETTES.bold_dramatic;
  const isVertical = height > width;
  const isSquare = height === width;
  const fontSize = isVertical
    ? Math.round(width * 0.11)
    : isSquare
      ? Math.round(width * 0.085)
      : Math.round(height * 0.14);
  const lines = wrapHeadline(headline, isVertical ? 10 : isSquare ? 12 : 14);
  const textX = Math.round(width * 0.08);
  const startY = isVertical
    ? Math.round(height * 0.28)
    : Math.round(height * 0.42 - ((lines.length - 1) * fontSize * 0.5));
  const lineHeight = Math.round(fontSize * 1.08);
  const portraitCx = isVertical ? width * 0.5 : width * 0.78;
  const portraitCy = isVertical ? height * 0.78 : height * 0.76;
  const portraitScale = isVertical ? width / 320 : height / 360;

  const textNodes = lines
    .map(
      (line, index) =>
        `<text x="${textX}" y="${startY + index * lineHeight}" fill="${palette.text}" font-family="Geist, Arial, sans-serif" font-weight="800" font-size="${fontSize}" letter-spacing="-1.5">${escapeXml(line)}</text>`,
    )
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.from}"/>
      <stop offset="58%" stop-color="${palette.via}"/>
      <stop offset="100%" stop-color="${palette.to}"/>
    </linearGradient>
    <radialGradient id="glow" cx="80%" cy="22%" r="55%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="0.38"/>
      <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="shade" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%" stop-color="#000000" stop-opacity="0.06"/>
      <stop offset="100%" stop-color="#000000" stop-opacity="0.45"/>
    </linearGradient>
  </defs>
  <rect width="${width}" height="${height}" fill="url(#bg)"/>
  <rect width="${width}" height="${height}" fill="url(#glow)"/>
  <circle cx="${Math.round(width * 0.85)}" cy="${Math.round(height * 0.14)}" r="${Math.round(Math.min(width, height) * 0.24)}" fill="${palette.accent}" opacity="0.16"/>
  <g transform="translate(${Math.round(portraitCx)}, ${Math.round(portraitCy)}) scale(${portraitScale.toFixed(2)})">
    <ellipse cx="0" cy="88" rx="92" ry="76" fill="#16141a" opacity="0.92"/>
    <ellipse cx="0" cy="88" rx="92" ry="76" fill="${palette.accent}" opacity="0.18"/>
    <circle cx="0" cy="-24" r="46" fill="#e8be9e"/>
    <path d="M -46 -32 Q -38 -82 0 -80 Q 42 -80 46 -32 Q 36 -52 0 -52 Q -32 -52 -46 -32 Z" fill="#231c18"/>
    <rect x="-15" y="14" width="30" height="24" rx="10" fill="#d9ab8a"/>
  </g>
  <rect width="${width}" height="${height}" fill="url(#shade)"/>
  <rect x="${textX}" y="${Math.round(height * 0.08)}" width="${Math.round(Math.min(width * 0.28, 175))}" height="${Math.round(Math.max(24, height * 0.075))}" rx="999" fill="rgba(0,0,0,0.48)" stroke="rgba(255,255,255,0.22)"/>
  <text x="${textX + 14}" y="${Math.round(height * 0.08 + Math.max(24, height * 0.075) * 0.66)}" fill="${palette.accent}" font-family="ui-monospace, monospace" font-weight="700" font-size="${Math.round(Math.max(12, height * 0.032))}" letter-spacing="1.2">${escapeXml(variantBadge)}</text>
  ${textNodes}
</svg>`;

  return toDataUri(svg);
}

function buildHeadshotSvg(bgFrom: string, bgTo: string, hair: string, skin: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="96" height="96" viewBox="0 0 96 96">
  <defs>
    <linearGradient id="av" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${bgFrom}"/>
      <stop offset="100%" stop-color="${bgTo}"/>
    </linearGradient>
  </defs>
  <rect width="96" height="96" fill="url(#av)"/>
  <ellipse cx="48" cy="92" rx="34" ry="26" fill="#181619"/>
  <rect x="40" y="54" width="16" height="14" rx="6" fill="${skin}"/>
  <circle cx="48" cy="40" r="19" fill="${skin}"/>
  <path d="M 29 38 Q 31 16 48 16 Q 66 16 67 38 Q 61 28 48 28 Q 35 28 29 38 Z" fill="${hair}"/>
</svg>`;
  return toDataUri(svg);
}

export function buildMockThumbnailMedia(styleName: string, headline: string) {
  const label = STYLE_PALETTES[styleName]?.label ?? formatStyleName(styleName);
  const youtubeUrl = buildThumbnailSvg(styleName, headline, 1280, 720, "YOUTUBE 16:9");
  const shortsUrl = buildThumbnailSvg(styleName, headline, 720, 1280, "SHORTS 9:16");
  const squareUrl = buildThumbnailSvg(styleName, headline, 960, 960, "SQUARE 1:1");

  return {
    imageKit_url: buildThumbnailSvg(styleName, headline, 960, 720, label.toUpperCase().slice(0, 14)),
    variants: {
      youtube: youtubeUrl,
      shorts: shortsUrl,
      square: squareUrl,
    },
  };
}

export function createMockThumbnailResult(
  thumbnail: DashboardThumbnail,
  prompt: string,
  forceSuccess = false,
): DashboardThumbnail {
  const shouldFail = !forceSuccess && Math.random() < 0.15;
  if (shouldFail) {
    const errorMessage =
      MOCK_FAILURE_MESSAGES[Math.floor(Math.random() * MOCK_FAILURE_MESSAGES.length)];
    return {
      ...thumbnail,
      status: "failed",
      imageKit_url: undefined,
      variants: undefined,
      error_message: errorMessage,
      started_at: undefined,
      duration_ms: undefined,
    };
  }

  const headline = thumbnail.mock_headline || truncatePrompt(prompt, 24);
  const media = buildMockThumbnailMedia(thumbnail.style_name || "bold_dramatic", headline);
  return {
    ...thumbnail,
    status: "ready",
    imageKit_url: media.imageKit_url,
    variants: media.variants,
    error_message: undefined,
    started_at: undefined,
    duration_ms: undefined,
  };
}

function makeReadyThumb(
  id: string,
  jobId: string,
  styleName: string,
  headline: string,
  createdAt: string,
): DashboardThumbnail {
  const media = buildMockThumbnailMedia(styleName, headline);
  return {
    id,
    job_id: jobId,
    style_name: styleName,
    status: "ready",
    imageKit_url: media.imageKit_url,
    variants: media.variants,
    created_at: createdAt,
    mock_headline: headline,
  };
}

function makeFailedThumb(
  id: string,
  jobId: string,
  styleName: string,
  headline: string,
  errorMessage: string,
  createdAt: string,
): DashboardThumbnail {
  return {
    id,
    job_id: jobId,
    style_name: styleName,
    status: "failed",
    error_message: errorMessage,
    created_at: createdAt,
    mock_headline: headline,
  };
}

function makeGeneratingThumb(
  id: string,
  jobId: string,
  styleName: string,
  headline: string,
  createdAt: string,
  startedAt: number,
  durationMs: number,
): DashboardThumbnail {
  return {
    id,
    job_id: jobId,
    style_name: styleName,
    status: "generating",
    created_at: createdAt,
    started_at: startedAt,
    duration_ms: durationMs,
    mock_headline: headline,
  };
}

export function createInitialDashboardJobs(): DashboardJob[] {
  const now = Date.now();
  const minsAgo = (minutes: number) => new Date(now - minutes * 60_000).toISOString();

  const avWarm = buildHeadshotSvg("#3c261b", "#8a4b2a", "#261b14", "#ecc1a1");
  const avCool = buildHeadshotSvg("#1b2b3d", "#3c5d7a", "#1e1b22", "#e2b291");
  const avPlum = buildHeadshotSvg("#2d1936", "#6b3175", "#241715", "#f0c7ab");
  const avSlate = buildHeadshotSvg("#202429", "#4f5966", "#1a1716", "#d9a782");
  const avSage = buildHeadshotSvg("#172e24", "#35664d", "#2c1d12", "#ecc4a5");

  return [
    {
      id: "job_8f21",
      user_prompt: "iPhone 17 Review — Is the titanium upgrade actually worth switching for after 30 days?",
      status: "processing",
      num_of_thumbnails: 3,
      headshot_url: avCool,
      created_at: minsAgo(2),
      thumbnails: [
        makeReadyThumb("t_8f21_1", "job_8f21", "tech_review", "iPhone 17 Review", minsAgo(2)),
        makeReadyThumb("t_8f21_2", "job_8f21", "bold_dramatic", "WORTH IT?", minsAgo(2)),
        makeGeneratingThumb(
          "t_8f21_3",
          "job_8f21",
          "clean_minimal",
          "30 DAYS LATER",
          minsAgo(2),
          now - 4_500,
          DASHBOARD_GENERATION_DURATION_MS,
        ),
      ],
    },
    {
      id: "job_5c09",
      user_prompt: "I quit my software engineering job to build SaaS apps: 30 days later honest revenue breakdown",
      status: "completed",
      num_of_thumbnails: 3,
      headshot_url: avWarm,
      created_at: minsAgo(41),
      thumbnails: [
        makeReadyThumb("t_5c09_1", "job_5c09", "warm_lifestyle", "30 DAYS LATER", minsAgo(41)),
        makeFailedThumb(
          "t_5c09_2",
          "job_5c09",
          "neon_gaming",
          "I QUIT!",
          MOCK_FAILURE_MESSAGES[0],
          minsAgo(41),
        ),
        makeFailedThumb(
          "t_5c09_3",
          "job_5c09",
          "comedy_reaction",
          "BIG MISTAKE?",
          MOCK_FAILURE_MESSAGES[1],
          minsAgo(41),
        ),
      ],
    },
    {
      id: "job_3a74",
      user_prompt: "Building a FastAPI + Next.js full-stack AI app from scratch with streaming SSE updates",
      status: "processing",
      num_of_thumbnails: 3,
      headshot_url: avPlum,
      created_at: minsAgo(11),
      thumbnails: [
        makeReadyThumb("t_3a74_1", "job_3a74", "scifi_fantasy", "FULL-STACK AI", minsAgo(11)),
        makeFailedThumb(
          "t_3a74_2",
          "job_3a74",
          "vibrant_energetic",
          "STREAMING SSE",
          MOCK_FAILURE_MESSAGES[2],
          minsAgo(11),
        ),
        makeGeneratingThumb(
          "t_3a74_3",
          "job_3a74",
          "educational_documentary",
          "NEXT.JS + API",
          minsAgo(11),
          now - 2_000,
          DASHBOARD_GENERATION_DURATION_MS + 4_000,
        ),
      ],
    },
    {
      id: "job_21de",
      user_prompt: "Learn Next.js App Router, Server Actions, and caching fundamentals in 1 hour",
      status: "completed",
      num_of_thumbnails: 3,
      headshot_url: avSage,
      created_at: minsAgo(190),
      thumbnails: [
        makeReadyThumb("t_21de_1", "job_21de", "clean_minimal", "NEXT.JS IN 1HR", minsAgo(190)),
        makeReadyThumb("t_21de_2", "job_21de", "bold_dramatic", "STOP GUESSING", minsAgo(190)),
        makeReadyThumb("t_21de_3", "job_21de", "tech_review", "APP ROUTER", minsAgo(190)),
      ],
    },
    {
      id: "job_9b42",
      user_prompt: "My minimalist desk setup makeover for deep focus and creative editing in 2026",
      status: "completed",
      num_of_thumbnails: 3,
      headshot_url: avSlate,
      created_at: minsAgo(320),
      thumbnails: [
        makeReadyThumb("t_9b42_1", "job_9b42", "warm_lifestyle", "DREAM DESK", minsAgo(320)),
        makeFailedThumb(
          "t_9b42_2",
          "job_9b42",
          "retro_vintage",
          "DEEP FOCUS",
          MOCK_FAILURE_MESSAGES[0],
          minsAgo(320),
        ),
        makeFailedThumb(
          "t_9b42_3",
          "job_9b42",
          "automotive_cars",
          "CLEAN SETUP",
          MOCK_FAILURE_MESSAGES[1],
          minsAgo(320),
        ),
      ],
    },
    {
      id: "job_7e16",
      user_prompt: "Index funds vs dividend stocks: how I actually invest $1,000 every single month",
      status: "completed",
      num_of_thumbnails: 3,
      headshot_url: avSage,
      created_at: minsAgo(640),
      thumbnails: [
        makeReadyThumb("t_7e16_1", "job_7e16", "finance_business", "$1K A MONTH", minsAgo(640)),
        makeReadyThumb("t_7e16_2", "job_7e16", "educational_documentary", "INDEX FUNDS", minsAgo(640)),
        makeFailedThumb(
          "t_7e16_3",
          "job_7e16",
          "bold_dramatic",
          "DON'T MISS",
          MOCK_FAILURE_MESSAGES[2],
          minsAgo(640),
        ),
      ],
    },
    {
      id: "job_6d55",
      user_prompt: "Solo 48-hour food challenge exploring Tokyo hidden ramen alleys and late-night izakayas",
      status: "completed",
      num_of_thumbnails: 3,
      headshot_url: avWarm,
      created_at: minsAgo(1440),
      thumbnails: [
        makeReadyThumb("t_6d55_1", "job_6d55", "food_cooking", "TOKYO RAMEN", minsAgo(1440)),
        makeReadyThumb("t_6d55_2", "job_6d55", "travel_adventure", "48 HOURS SOLO", minsAgo(1440)),
        makeReadyThumb("t_6d55_3", "job_6d55", "vibrant_energetic", "HIDDEN SPOTS", minsAgo(1440)),
      ],
    },
    {
      id: "job_4c88",
      user_prompt: "30-day kettlebell strength transformation: real results, workouts, and nutrition tips",
      status: "completed",
      num_of_thumbnails: 3,
      headshot_url: avCool,
      created_at: minsAgo(2880),
      thumbnails: [
        makeReadyThumb("t_4c88_1", "job_4c88", "fitness_sports", "30 DAY RESULTS", minsAgo(2880)),
        makeFailedThumb(
          "t_4c88_2",
          "job_4c88",
          "bold_dramatic",
          "KETTLEBELL",
          MOCK_FAILURE_MESSAGES[0],
          minsAgo(2880),
        ),
        makeFailedThumb(
          "t_4c88_3",
          "job_4c88",
          "neon_gaming",
          "STRONGER",
          MOCK_FAILURE_MESSAGES[1],
          minsAgo(2880),
        ),
      ],
    },
    {
      id: "job_1f03",
      user_prompt: "Behind the scenes filming a live stadium concert with only one mirrorless lens",
      status: "completed",
      num_of_thumbnails: 2,
      headshot_url: avPlum,
      created_at: minsAgo(4320),
      thumbnails: [
        makeReadyThumb("t_1f03_1", "job_1f03", "music_concert", "ONE LENS ONLY", minsAgo(4320)),
        makeReadyThumb("t_1f03_2", "job_1f03", "retro_vintage", "LIVE SHOW", minsAgo(4320)),
      ],
    },
  ];
}

export function formatStyleName(styleName?: string): string {
  if (!styleName) return "Thumbnail";
  return styleName.replace(/_/g, " ");
}

export function truncatePrompt(prompt: string, maxLength = 68): string {
  const trimmed = prompt.trim();
  if (trimmed.length <= maxLength) return trimmed;
  return `${trimmed.slice(0, maxLength - 1).trimEnd()}…`;
}

export function formatRelativeTime(isoString: string, now = Date.now()): string {
  const timestamp = Date.parse(isoString);
  if (Number.isNaN(timestamp)) return "just now";

  const diffSeconds = Math.max(0, Math.floor((now - timestamp) / 1000));
  if (diffSeconds < 60) return "just now";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} min ago`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} h ago`;

  const diffDays = Math.floor(diffHours / 24);
  return diffDays === 1 ? "1 day ago" : `${diffDays} days ago`;
}

export function getJobCounts(job: DashboardJob) {
  let ready = 0;
  let failed = 0;
  let generating = 0;

  for (const thumbnail of job.thumbnails) {
    if (thumbnail.status === "ready") ready += 1;
    else if (thumbnail.status === "failed") failed += 1;
    else generating += 1;
  }

  return { ready, failed, generating, total: job.thumbnails.length };
}

export function formatJobCountsSummary(counts: {
  ready: number;
  failed: number;
  generating: number;
}): string {
  const parts: string[] = [];
  if (counts.failed > 0) parts.push(`${counts.failed} failed`);
  if (counts.ready > 0) parts.push(`${counts.ready} ready`);
  if (counts.generating > 0) parts.push(`${counts.generating} generating`);
  return parts.join(", ");
}

export function isThumbnailSelectable(thumbnail: DashboardThumbnail): boolean {
  return thumbnail.status === "ready" || thumbnail.status === "failed";
}
