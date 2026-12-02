import { writeFileSync, mkdirSync } from "node:fs";

const capturedAt = "2026-12-02T12:00:00.000Z";

// Median impressions and impression-weighted engagement from public posts
// read on Dec 2, 2026. Replies are left out when the sample included them.
// mentions24h is null: the recent-search counts endpoint was not available
// on this token. `npm run refresh-creators` fills it when X_BEARER_TOKEN is set.
const creators = [
  row({
    handle: "inno_sol", name: "inno", ticker: "INNO-PERP", bias: "long",
    followers: 15713, following: 1183,
    description: "your solana quant.",
    image: "https://pbs.twimg.com/profile_images/1886490902677344256/j-Bm32EK_normal.jpg",
    posts: [[2407,126],[9955,132],[5809,166],[21514,207],[46891,253],[49288,236]],
    newest: "2026-12-01T19:57:54.000Z",
    quality: "full",
    note: "Hero market. Median of original posts from Dec 1.",
  }),
  row({
    handle: "toly", name: "toly", ticker: "TOLY-PERP", bias: "established",
    followers: 2673237, following: 7429,
    description: "Co-founder of Solana Labs.",
    image: "https://pbs.twimg.com/profile_images/2120273337930915840/Vew9h7W3_normal.jpg",
    posts: [[22517,67],[16962,18],[20168,85],[23287,83],[19369,16]],
    newest: "2026-12-02T06:08:17.000Z", quality: "full",
    note: "Posts from the morning of Dec 2.",
  }),
  row({
    handle: "rajgokal", name: "raj", ticker: "RAJ-PERP", bias: "established",
    followers: 2313556, following: 2651,
    description: "Solana co-founder.",
    image: "https://pbs.twimg.com/profile_images/1984256809427955712/H9T9bSeV_normal.jpg",
    posts: [[70488,827],[44711,235],[20487,159],[20987,98],[29328,305]],
    newest: "2026-11-30T20:06:27.000Z", quality: "partial",
    note: "Newest post in the sample is Nov 30, about two days before the snapshot.",
  }),
  row({
    handle: "mert", name: "mert", ticker: "MERT-PERP", bias: "established",
    followers: 2276869, following: 2538,
    description: "CEO of Helius.",
    image: "https://pbs.twimg.com/profile_images/1975912876243095552/YlVLO4Oz_normal.jpg",
    posts: [[239923,9731],[93411,3695],[78718,1832]],
    newest: "2026-12-02T00:28:22.000Z", quality: "full",
    note: "Original posts, replies excluded.",
  }),
  row({
    handle: "blknoiz06", name: "Ansem", ticker: "ANSEM-PERP", bias: "established",
    followers: 1439997, following: 9428,
    description: "Ansem.",
    image: "https://pbs.twimg.com/profile_images/2120295476029194240/GxsF3s-A_normal.jpg",
    posts: [[435899,1396],[309800,1428],[926137,3879],[2310977,15576],[359400,1266],[325585,1988],[201507,406],[125795,500],[106827,660],[235920,3176]],
    newest: "2026-11-27T01:32:09.000Z", quality: "stale",
    note: "Stale sample. Newest original post is Nov 27, so this is not a 24h attention print.",
  }),
  row({
    handle: "weremeow", name: "meow", ticker: "MEOW-PERP", bias: "established",
    followers: 708290, following: 1497,
    description: "Jupiter. harness the chaos.",
    image: "https://pbs.twimg.com/profile_images/1914034055273742336/NvaIDKua_normal.jpg",
    posts: [],
    newest: null, quality: "stale",
    note: "No recent original posts returned on Dec 2. Impressions use a follower prior (4% of followers) until a live refresh.",
    prior: true,
  }),
  row({
    handle: "solbigbrain", name: "S◎L Big Brain", ticker: "BIGBRAIN-PERP", bias: "neutral",
    followers: 308029, following: 11285,
    description: "Solana community account.",
    image: "https://pbs.twimg.com/profile_images/1873772860566638592/cTfnGR67_normal.jpg",
    posts: [[15652,370],[14920,234],[30241,531],[78113,689],[46490,203]],
    newest: "2026-11-18T11:48:50.000Z", quality: "stale",
    note: "Stale sample. Newest post is Nov 18. Handle on X is @SOLBigBrain.",
  }),
  row({
    handle: "frankdegods", name: "Frank", ticker: "FRANK-PERP", bias: "long",
    followers: 540346, following: 9029,
    description: "Frank.",
    image: "https://pbs.twimg.com/profile_images/2060043584204689410/Sh83nkwV_normal.jpg",
    posts: [[77909,824],[77793,906],[69363,1166],[56056,816],[32675,141]],
    newest: "2026-12-01T12:52:07.000Z", quality: "full",
    note: "",
  }),
  row({
    handle: "jussy_world", name: "jussy", ticker: "JUSSY-PERP", bias: "long",
    followers: 77441, following: 1822,
    description: "Wrote the creator-perps tweet this market is built from.",
    image: "https://pbs.twimg.com/profile_images/2120953481062391808/Y8Z8owgM_normal.jpg",
    posts: [[2637,34],[9281,100],[4719,49],[11728,84],[15337,103]],
    newest: "2026-12-02T10:45:13.000Z", quality: "full",
    note: "Posted the creator-perps idea on Dec 2.",
  }),
  row({
    handle: "timiondegen", name: "Timi", ticker: "TIMI-PERP", bias: "long",
    followers: 2282, following: 1970,
    description: "DeFi content. The person this demo was built for.",
    image: "https://pbs.twimg.com/profile_images/2090933408822079488/ln03rVKT_normal.jpg",
    posts: [[226,9],[534,29],[565,25]],
    newest: "2026-12-02T08:48:57.000Z", quality: "full",
    note: "",
  }),
  row({
    handle: "vibhu", name: "vibhu", ticker: "VIBHU-PERP", bias: "neutral",
    followers: 69550, following: 2669,
    description: "Products at the Solana Foundation.",
    image: "https://pbs.twimg.com/profile_images/2061115398854995970/NlohW-pV_normal.jpg",
    posts: [[22846,379],[4295,93]],
    newest: "2026-12-01T15:32:10.000Z", quality: "full",
    note: "Replies excluded.",
  }),
  row({
    handle: "armaniferrante", name: "Armani Ferrante", ticker: "ARMANI-PERP", bias: "neutral",
    followers: 171425, following: 4527,
    description: "Founder of Backpack and Anchor.",
    image: "https://pbs.twimg.com/profile_images/2063909240755159040/tDvFMTN-_normal.jpg",
    posts: [[1923,58],[1810,47],[1962,59],[6649,166],[7706,153]],
    newest: "2026-12-02T10:53:22.000Z", quality: "full",
    note: "",
  }),
  row({
    handle: "calilyliu", name: "Lily Liu", ticker: "LILY-PERP", bias: "established",
    followers: 60883, following: 2826,
    description: "President of the Solana Foundation.",
    image: "https://pbs.twimg.com/profile_images/2048092601803497472/EzkXmSlu_normal.jpg",
    posts: [[3912,27],[42413,278],[15812,153],[4347,39],[5378,74]],
    newest: "2026-11-30T10:26:18.000Z", quality: "partial",
    note: "Newest post in the sample is Nov 30.",
  }),
  row({
    handle: "austin_federa", name: "Austin Federa", ticker: "AUSTIN-PERP", bias: "neutral",
    followers: 187890, following: 2550,
    description: "Cofounder of DoubleZero. Formerly Solana Foundation.",
    image: "https://pbs.twimg.com/profile_images/2118520495238725632/YYxHHhJb_normal.jpg",
    posts: [[4069,36],[2503,53],[5255,47],[4252,62]],
    newest: "2026-12-01T21:01:56.000Z", quality: "full",
    note: "Handle on X is @Austin_Federa. Stored lowercase for the on-chain seed.",
  }),
  row({
    handle: "a1lon9", name: "alon", ticker: "ALON-PERP", bias: "long",
    followers: 434470, following: 4146,
    description: "Co-founder of Pump.fun.",
    image: "https://pbs.twimg.com/profile_images/1875434258426187776/XUJTdd67_normal.jpg",
    posts: [[57862,698],[113431,1441]],
    newest: "2026-12-01T15:54:54.000Z", quality: "partial",
    note: "Only two original posts in the latest page.",
  }),
  row({
    handle: "soljakey", name: "Jakey", ticker: "JAKEY-PERP", bias: "long",
    followers: 215480, following: 6880,
    description: "Jakey.",
    image: "https://pbs.twimg.com/profile_images/2054466150948622336/EP1yjB-6_normal.jpg",
    posts: [[8689,96],[6793,119],[8400,149],[1526016,10093]],
    newest: "2026-12-02T06:05:18.000Z", quality: "full",
    note: "Median, not mean, so one 1.5M-view post does not dominate the oracle.",
  }),
  row({
    handle: "hsakatrades", name: "Hsaka", ticker: "HSAKA-PERP", bias: "short",
    followers: 598254, following: 3230,
    description: "Trader.",
    image: "https://pbs.twimg.com/profile_images/1690929913270792192/6n-PzBnB_normal.jpg",
    posts: [[190742,2838],[319340,2145],[226309,1939],[142641,1502],[435190,3072]],
    newest: "2025-12-25T18:05:40.000Z", quality: "stale",
    note: "Stale. Newest original post in the sample is Dec 25, 2025. Demo drift is negative because posting has gone quiet, not as a judgment of the person.",
  }),
  row({
    handle: "muststopmurad", name: "Murad", ticker: "MURAD-PERP", bias: "long",
    followers: 722656, following: 8358,
    description: "Murad.",
    image: "https://pbs.twimg.com/profile_images/2084373240508510208/BCXFWGNA_normal.jpg",
    posts: [[12651,127],[28404,455],[41874,1000],[48905,1346],[33940,636]],
    newest: "2026-12-02T11:32:03.000Z", quality: "full",
    note: "",
  }),
  row({
    handle: "cobie", name: "Cobie", ticker: "COBIE-PERP", bias: "short",
    followers: 1244663, following: 1286,
    description: "Cobie.",
    image: "https://pbs.twimg.com/profile_images/1955773696565719040/zVpm_8at_normal.jpg",
    posts: [[805418,11495],[792814,7917],[567565,4604]],
    newest: "2026-11-13T04:02:26.000Z", quality: "stale",
    note: "Stale cadence. Newest non-reply in the sample is Nov 13. When Cobie posts, reach is still huge. Demo drift is slightly negative.",
  }),
  row({
    handle: "0xsoju", name: "Soju", ticker: "SOJU-PERP", bias: "neutral",
    followers: 39935, following: 2092,
    description: "Previously Meteora, Jupiter.",
    image: "https://pbs.twimg.com/profile_images/1994948400140173312/T_1Y1y7S_normal.jpg",
    posts: [[4419,58],[1610,13],[3594,34],[1688,4],[1836,17]],
    newest: "2026-12-01T06:29:30.000Z", quality: "full",
    note: "Handle on X is @0xSoju.",
  }),
];

function median(nums) {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

function row(c) {
  let impressions = null;
  let engagement = null;
  let prior = false;
  if (c.posts.length) {
    impressions = Math.round(median(c.posts.map((p) => p[0])));
    const imp = c.posts.reduce((s, p) => s + p[0], 0);
    const eng = c.posts.reduce((s, p) => s + p[1], 0);
    engagement = imp ? eng / imp : 0;
  } else if (c.prior) {
    impressions = Math.round(c.followers * 0.04);
    engagement = 0.01;
    prior = true;
  }
  return {
    handle: c.handle,
    name: c.name,
    ticker: c.ticker,
    bias: c.bias,
    followers: c.followers,
    following: c.following,
    engagementRate: engagement == null ? null : Number(engagement.toFixed(6)),
    mentions24h: null,
    impressionsPerPost: impressions,
    impressionsArePrior: prior,
    profileImageUrl: c.image,
    description: c.description,
    dataQuality: c.quality,
    qualityNote: c.note,
    newestPostAt: c.newest,
    capturedAt,
    sampleSize: c.posts.length,
  };
}

mkdirSync("packages/core/src", { recursive: true });
writeFileSync("packages/core/src/creators.json", JSON.stringify({ capturedAt, creators }, null, 2));
console.log(creators.map((c) => `${c.ticker}\t${c.dataQuality}\timp=${c.impressionsPerPost}\ter=${c.engagementRate}`).join("\n"));
