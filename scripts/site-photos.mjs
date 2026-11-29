// Turns the owner's original photos (photos/, gitignored) into web-ready WebP
// files and uploads them to object storage for the marketing site.
//
//   npm run photos:upload              # resize + upload everything in MANIFEST
//   npm run photos:upload -- --out dir # resize only, write files to dir (no upload)
//   npm run photos:upload -- --only a,b # just these slugs
//
// Each photo becomes <slug>.webp (1600px) plus <slug>-<w>.webp for every width
// in WIDTHS. Metadata (EXIF, GPS) is stripped. src/lib/images.ts picks a width.
//
// Upload uses the Supabase Storage REST API with plain fetch (no supabase-js,
// see docs/architecture.md). Needs SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY
// in .env.local. The bucket is created as public if it does not exist.
import fs from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { loadEnv } from "./env.mjs";

const SOURCE_DIR = "photos";
const BUCKET = "site-photos";
const PREFIX = "site";
export const WIDTHS = [800, 1200, 1800, 2400];
const DEFAULT_WIDTH = 1600;
const QUALITY = 78;

// slug -> source file, with an optional crop (fractions of the oriented image).
const MANIFEST = {
  "golden-hour-1": { file: "GoldenHour1.jpg" },
  "golden-hour-2": { file: "GoldenHour2.jpg" },
  "golden-hour-3": { file: "GoldenHour3.jpg" },
  "golden-hour-4": { file: "GoldenHour4.jpg" },
  "sindhudurg-fort": { file: "SindhudurgFort.jpg" },
  "sea-from-plot": { file: "SeaFromPlot.jpg" },
  "beach-1": { file: "Beach1.jpg" },
  "path-to-beach": { file: "PathToBeach.jpg" },
  "sea-view-from-window": { file: "SeaViewFromWindow.jpg" },
  "view-of-sea-through-trees": { file: "ViewOfSeaThroughTrees.jpg" },
  "shell-in-hand": { file: "ShellinHand.jpg" },
  "log-on-beach": { file: "LogOnBeach.jpg" },
  "sitting-in-boat-on-beach": { file: "SittingInBoatOnBeach.jpg" },
  "kids-on-golden-hour": { file: "KidsOnGoldenHour.jpg" },
  "main-entrance-of-house": { file: "MainEntranceOfHouse.jpg" },
  "daisy-dog": { file: "DaisyDog1.jpg" },
  // Cropped to the left so the parked car and its number plate are out of frame.
  "snacks-during-sunset": { file: "SnacksDuringSunsetAtBeach.jpg", crop: { left: 0, top: 0, width: 0.6, height: 1 } },
  "pink-hour": { file: "PinkHour.jpg" },
  "sitting-on-boat": { file: "SittingOnBoat.jpg" },
  "fish-on-chul": { file: "FishBeingCookedOnTraditionalChul.jpg" },
  "veg-thali": { file: "SimpleVegFood.jpg" },
  "mutton-with-pav": { file: "food_Mutton.jpg" },
  "akash-kandil": { file: "AkashKandil.jpg" },
  "mango-in-hand": { file: "MangoInHand.jpg" },
  "sand-with-shell": { file: "SandWithShell.JPG" },
  "beach-reflection": { file: "BeachReflection.jpg" },
  // Room photos (used by rooms.photos via db/migrations/0006_real_room_photos.sql).
  "room-photo": { file: "rooms/RoomPhoto.jpeg" },
  "room-interior": { file: "rooms/RoomInterior.jpeg" },
  "window-of-room": { file: "rooms/WindowOfRoomjpeg.jpeg" },
};

async function render(slug, entry) {
  const src = path.join(SOURCE_DIR, entry.file);
  if (!fs.existsSync(src)) throw new Error(`missing ${src}`);
  // rotate() applies EXIF orientation; sharp drops all metadata on output by default.
  let base = sharp(src).rotate();
  if (entry.crop) {
    const oriented = await sharp(await base.toBuffer()).metadata();
    const c = entry.crop;
    base = sharp(await base.toBuffer()).extract({
      left: Math.round(c.left * oriented.width),
      top: Math.round(c.top * oriented.height),
      width: Math.round(c.width * oriented.width),
      height: Math.round(c.height * oriented.height),
    });
  }
  const buf = await base.toBuffer();
  const out = [];
  for (const w of [DEFAULT_WIDTH, ...WIDTHS]) {
    const name = w === DEFAULT_WIDTH ? `${slug}.webp` : `${slug}-${w}.webp`;
    const data = await sharp(buf).resize({ width: w, withoutEnlargement: true }).webp({ quality: QUALITY }).toBuffer();
    out.push({ name, data });
  }
  return out;
}

// Accept the project URL with or without a trailing /rest/v1/ copied from the dashboard.
const projectUrl = () => process.env.SUPABASE_URL.replace(/\/(rest\/v1\/?)?$/, "");

async function storage(method, urlPath, body, headers = {}) {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const res = await fetch(`${projectUrl()}/storage/v1/${urlPath}`, {
    method,
    headers: {
      apikey: key,
      // Legacy service_role keys are JWTs and also go in Authorization;
      // new sb_secret_ keys are sent in apikey only.
      ...(key.startsWith("eyJ") ? { authorization: `Bearer ${key}` } : {}),
      ...headers,
    },
    body,
  });
  return res;
}

async function ensureBucket() {
  const res = await storage("GET", `bucket/${BUCKET}`);
  if (res.ok) return;
  const created = await storage("POST", "bucket", JSON.stringify({ id: BUCKET, name: BUCKET, public: true }), {
    "content-type": "application/json",
  });
  if (!created.ok) throw new Error(`could not create bucket ${BUCKET}: ${created.status} ${await created.text()}`);
  console.log(`created public bucket ${BUCKET}`);
}

async function main() {
  const outIdx = process.argv.indexOf("--out");
  const outDir = outIdx > -1 ? process.argv[outIdx + 1] : null;
  if (!outDir) {
    loadEnv();
    for (const k of ["SUPABASE_URL", "SUPABASE_SERVICE_ROLE_KEY"]) {
      if (!process.env[k]) throw new Error(`${k} is not set (add it to .env.local)`);
    }
    await ensureBucket();
  } else {
    fs.mkdirSync(outDir, { recursive: true });
  }

  const onlyIdx = process.argv.indexOf("--only");
  const only = onlyIdx > -1 ? process.argv[onlyIdx + 1].split(",") : null;
  const entries = Object.entries(MANIFEST).filter(([slug]) => !only || only.includes(slug));
  if (only && entries.length !== only.length) throw new Error(`unknown slug in --only ${only.join(",")}`);

  let bytes = 0;
  for (const [slug, entry] of entries) {
    for (const { name, data } of await render(slug, entry)) {
      bytes += data.length;
      if (outDir) {
        fs.writeFileSync(path.join(outDir, name), data);
        continue;
      }
      const res = await storage("POST", `object/${BUCKET}/${PREFIX}/${name}`, data, {
        "content-type": "image/webp",
        "cache-control": "max-age=86400",
        "x-upsert": "true",
      });
      if (!res.ok) throw new Error(`upload ${name} failed: ${res.status} ${await res.text()}`);
    }
    console.log(`${outDir ? "wrote" : "uploaded"} ${slug}`);
  }
  console.log(`done: ${entries.length} photos, ${(bytes / 1e6).toFixed(1)} MB total`);
  if (!outDir) {
    console.log(`public base URL: ${projectUrl()}/storage/v1/object/public/${BUCKET}/${PREFIX}`);
  }
}

main().catch((e) => {
  console.error(e.message);
  process.exit(1);
});
