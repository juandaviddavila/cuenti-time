/**
 * Face recognition acceptance test. Usage:
 *   tsx scripts/face-bench/run.ts [lookalikes|queue|all]
 *
 * Needs Google Chrome and the public LFW photos (lfw/<person>/<photo>.jpg) in
 * FACE_BENCH_DATA, by default ~/.cache/cuenti-face-bench. Photos and vectors
 * never enter the repository. Exits 1 if anybody is identified as someone else.
 */
import { spawn, type ChildProcess } from "node:child_process";
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { decideFaceMatch } from "../../src/lib/face-match-threshold";

const ROOT = path.resolve(__dirname, "../..");
const DATA = process.env.FACE_BENCH_DATA ?? path.join(os.homedir(), ".cache/cuenti-face-bench");
const CHROME = process.env.CHROME_PATH ?? "google-chrome";
const WORKERS = Math.max(1, Math.min(6, Math.floor(os.cpus().length / 2)));
const MIME: Record<string, string> = {
  ".js": "text/javascript", ".mjs": "text/javascript", ".wasm": "application/wasm",
  ".jpg": "image/jpeg", ".json": "application/json",
};

/**
 * LFW labels that are wrong or repeated, so a match there is not a confusion.
 * From the official errata, plus the same name spelled twice and photos whose
 * main face is the other person (distance to their own label above 0.9).
 */
const DATASET_ERRORS = new Set([
  "Janica_Kostelic", "Anja_Paerson", "Nora_Bendijo", "Flor_Montulo", "Martha_Bowen", "Gabrielle_Rose",
  "John_Gruden", "Wang_Yingfan", "Wang_Nan", "Sung_Hong_Choi", "Carlos_Ruckauf", "Claire_Hentzen",
  "Hasan_Wirayuda", "Joseph_Blatter", "Mireya_Elisa_Moscoso_Rodriguez", "Cristina_Kirchner",
  "Michael_Clarke_Duncan", "Tom_Cruise", "Shavon_Earp",
  "Lane_Bryant", // a clothing brand, not a person
]);
/** Identical twins cannot be told apart by face; they are reported, not hidden. */
const TWINS: ReadonlyArray<readonly [string, string]> = [
  ["Carolina_Moraes", "Isabela_Moraes"], ["Mary-Kate_Olsen", "Ashley_Olsen"],
];

interface Embedded { file: string; vector: number[] | null }
interface Visit { person: string; photo: string; enrolled: boolean; condition: string; neighbour?: string }
interface VisitResult { person: string; enrolled: boolean; condition: string; marked: string[]; ms: number | null }

const work = fs.mkdtempSync(path.join(os.tmpdir(), "face-bench-run-"));
const people = fs.readdirSync(path.join(DATA, "lfw")).filter((person) => !DATASET_ERRORS.has(person)).sort();
const photosOf = (person: string) =>
  fs.readdirSync(path.join(DATA, "lfw", person)).sort().map((file) => `${person}/${file}`);
const personOf = (file: string) => file.split("/")[0];
const distance = (a: ArrayLike<number>, b: ArrayLike<number>) => {
  let sum = 0;
  for (let i = 0; i < a.length; i++) sum += a[i] * b[i];
  return 1 - sum;
};
const percentile = (values: number[], p: number) =>
  [...values].sort((a, b) => a - b)[Math.floor((p / 100) * (values.length - 1))];

function bundle(entry: string): void {
  const requireFromTsx = createRequire(require.resolve("tsx"));
  const esbuild = requireFromTsx("esbuild") as { buildSync: (options: object) => void };
  esbuild.buildSync({
    entryPoints: [path.join(__dirname, entry)], bundle: true, format: "esm", platform: "browser",
    outfile: path.join(work, entry.replace(/\.tsx?$/, ".js")), jsx: "automatic", logLevel: "error",
    external: ["/ort/*", "/mediapipe/*"],
    alias: { "next/navigation": path.join(__dirname, "navigation-stub.ts"), "@": path.join(ROOT, "src") },
    define: { "process.env.NODE_ENV": '"production"', "process.env": "{}" },
  });
}

async function serve(
  routes: (url: URL) => unknown,
  pages: string[],
  timeoutMs: number
): Promise<unknown[]> {
  const results: unknown[] = [];
  const browsers: ChildProcess[] = [];
  let finish: () => void = () => undefined;
  let fail: (error: Error) => void = () => undefined;
  const done = new Promise<void>((resolve, reject) => { finish = resolve; fail = reject; });
  const server = http.createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://localhost");
    if (request.method === "POST") {
      const chunks: Buffer[] = [];
      request.on("data", (chunk: Buffer) => chunks.push(chunk)).on("end", () => {
        response.end("ok");
        const body: unknown = JSON.parse(Buffer.concat(chunks).toString());
        if (!Array.isArray(body)) return fail(new Error(JSON.stringify(body)));
        results.push(...body);
        if (--pending === 0) finish();
      });
      return;
    }
    if (url.pathname.startsWith("/page/")) {
      response.setHeader("content-type", "text/html");
      response.end(`<div id="root"></div><script type="module" src="/bundle/${url.pathname.slice(6)}.js"></script>`);
      return;
    }
    const data = routes(url);
    if (data !== undefined) return void response.end(JSON.stringify(data));
    const name = decodeURIComponent(url.pathname);
    const base = name.startsWith("/photo/") ? path.join(DATA, "lfw") : name.startsWith("/bundle/") ? work : path.join(ROOT, "public");
    const file = path.join(base, name.replace(/^\/(photo|bundle)\//, "/"));
    if (!file.startsWith(base) || !fs.statSync(file, { throwIfNoEntry: false })?.isFile()) { response.statusCode = 404; return void response.end(); }
    response.setHeader("content-type", MIME[path.extname(file)] ?? "application/octet-stream");
    fs.createReadStream(file).pipe(response);
  });
  let pending = pages.length;
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  const timer = setTimeout(() => fail(new Error("browser timed out")), timeoutMs);
  try {
    pages.forEach((page, index) => browsers.push(spawn(CHROME, [
      "--headless=new", "--no-first-run", "--enable-unsafe-swiftshader",
      `--user-data-dir=${path.join(work, `chrome-${page.replace(/\W/g, "")}-${index}`)}`,
      `http://127.0.0.1:${port}/page/${page}`,
    ], { stdio: "ignore" })));
    await done;
  } finally {
    clearTimeout(timer);
    await Promise.all(browsers.map((browser) => new Promise<void>((resolve) => {
      if (browser.exitCode !== null) return resolve();
      browser.once("exit", () => resolve());
      browser.kill();
    })));
    server.closeAllConnections();
    server.close();
  }
  return results;
}

/** Vectors only change with the pipeline, so decision rules can be tuned in seconds. */
function cachePath(): string {
  const hash = createHash("sha256");
  const pipeline = ["face-api-service", "face-align", "face-quality", "mediapipe-face", "primary-face", "arcface-service"];
  for (const name of pipeline) hash.update(fs.readFileSync(path.join(ROOT, `src/lib/ai/${name}.ts`)));
  return path.join(DATA, `vectors-${hash.digest("hex").slice(0, 16)}.json`);
}

async function embed(files: string[]): Promise<Map<string, Float32Array | null>> {
  const cache = cachePath();
  const known = fs.existsSync(cache) ? (JSON.parse(fs.readFileSync(cache, "utf8")) as Embedded[]) : [];
  const seen = new Set(known.map(({ file }) => file));
  const missing = files.filter((file) => !seen.has(file));
  if (missing.length === 0) return toVectors(known);
  bundle("embed-page.ts");
  const workers = Math.min(WORKERS, missing.length);
  const embedded = (await serve(
    (url) => url.pathname === "/list"
      ? missing.filter((_, index) => index % workers === Number(url.searchParams.get("worker")))
      : undefined,
    Array.from({ length: workers }, (_, worker) => `embed-page?worker=${worker}`),
    45 * 60_000
  )) as Embedded[];
  const all = [...known, ...embedded];
  fs.writeFileSync(cache, JSON.stringify(all));
  return toVectors(all);
}

function toVectors(embedded: Embedded[]): Map<string, Float32Array | null> {
  return new Map(embedded.map(({ file, vector }) => [file, vector && Float32Array.from(vector)]));
}

const twinOf = (person: string) =>
  TWINS.flatMap(([a, b]) => (a === person ? [b] : b === person ? [a] : []))[0];

/** Everyone in LFW at once: the closest of thousands of strangers is a lookalike. */
async function lookalikes(): Promise<boolean> {
  const enrolledPhotos = people.map((person) => photosOf(person)[0]);
  const probes = people.flatMap((person) => photosOf(person).slice(1, 3));
  const vectors = await embed([...enrolledPhotos, ...probes]);
  const gallery = enrolledPhotos.flatMap((file) => {
    const vector = vectors.get(file);
    return vector ? [{ person: personOf(file), vector }] : [];
  });
  const indexOf = new Map(gallery.map(({ person }, index) => [person, index]));
  const usable = probes.flatMap((file) => {
    const vector = vectors.get(file);
    const own = indexOf.get(personOf(file));
    return vector && own !== undefined ? [{ person: personOf(file), own, vector }] : [];
  });
  const distances = usable.map((probe) =>
    Float32Array.from(gallery, ({ vector }) => distance(probe.vector, vector)));
  console.log(`\nLOOKALIKES: ${gallery.length} people, ${usable.length} usable of ${probes.length} attempts`);

  /** Returns who would be marked, exactly as the server decides. */
  const identify = (row: Float32Array, candidates: Iterable<number>): number | null => {
    let best = -1; let second = -1;
    for (const index of candidates) {
      if (best < 0 || row[index] < row[best]) { second = best; best = index; }
      else if (second < 0 || row[index] < row[second]) second = index;
    }
    const { ok } = decideFaceMatch({
      bestDistance: row[best], secondDistance: second < 0 ? null : row[second], companyThreshold: 0.5,
    });
    return ok ? best : null;
  };

  let confusions = 0;
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const report = (label: string, rounds: number, companyFor: (probe: number) => number[]) => {
    let right = 0; let wrong = 0; let strangers = 0; let total = 0;
    for (let round = 0; round < rounds; round++) {
      usable.forEach((probe, p) => {
        const twin = indexOf.get(twinOf(probe.person) ?? "");
        const others = companyFor(p).filter((index) => index !== probe.own && index !== twin);
        total++;
        const who = identify(distances[p], [...others, probe.own]);
        if (who === probe.own) right++; else if (who !== null) wrong++;
        if (identify(distances[p], others) !== null) strangers++;
      });
    }
    confusions += wrong + strangers;
    const percent = (value: number) => `${((100 * value) / total).toFixed(2)}%`;
    console.log(`  ${label.padEnd(22)} recognized from ONE photo ${percent(right)} | another person ${wrong}/${total} | stranger accepted ${strangers}/${total}`);
  };
  for (const size of [5, 20, 100, 500]) {
    report(`company of ${size}`, size <= 100 ? 10 : 2, () => {
      const company = new Set<number>();
      while (company.size < size) company.add(Math.floor(random() * gallery.length));
      return Array.from(company);
    });
  }
  const everyone = gallery.map((_, index) => index);
  report(`all ${gallery.length} together`, 1, () => everyone);

  const nearest = usable.map((probe, p) => {
    const twin = indexOf.get(twinOf(probe.person) ?? "");
    return everyone.reduce((best, index) =>
      index === probe.own || index === twin ? best : Math.min(best, distances[p][index]), Infinity);
  });
  console.log(`  closest lookalike: ${percentile(nearest, 0).toFixed(3)}, 1% closer than ${percentile(nearest, 1).toFixed(3)}, half closer than ${percentile(nearest, 50).toFixed(3)}`);
  for (const [a, b] of TWINS) {
    const outcomes = usable.flatMap((probe, p) => {
      const twin = indexOf.get(twinOf(probe.person) ?? "");
      if ((probe.person !== a && probe.person !== b) || twin === undefined) return [];
      const who = identify(distances[p], everyone);
      return [who === probe.own ? "right" : who === null ? "refused" : "WRONG TWIN"];
    });
    console.log(`  twins ${a} / ${b}: ${outcomes.join(", ") || "no usable photos"}`);
  }
  return confusions === 0;
}

async function queue(): Promise<boolean> {
  const conditions = ["normal", "moving", "dark", "far", "tilted", "neighbour", "backlight", "blurry"];
  const candidates = people.filter((person) => photosOf(person).length >= 3);
  const step = Math.floor(candidates.length / 44);
  const chosen = Array.from({ length: 44 }, (_, index) => candidates[index * step]);
  const enrolled = chosen.slice(0, 32);
  const strangers = chosen.slice(32);
  const vectors = await embed(enrolled.map((person) => photosOf(person)[0]));
  const gallery = enrolled.flatMap((person) => {
    const vector = vectors.get(photosOf(person)[0]);
    return vector ? [{ person, vector: Array.from(vector) }] : [];
  });
  const visits: Visit[] = [];
  for (let i = 0; i < 40; i++) {
    const isStranger = i % 5 === 4;
    const person = isStranger ? strangers[Math.floor(i / 5)] : enrolled[i - Math.floor(i / 5)];
    const condition = conditions[i % conditions.length];
    visits.push({
      person, photo: photosOf(person)[1], enrolled: !isStranger, condition,
      ...(condition === "neighbour" ? { neighbour: photosOf(enrolled[(i + 7) % enrolled.length])[1] } : {}),
    });
  }
  bundle("queue-page.tsx");
  const results = (await serve(
    (url) => (url.pathname === "/scenario" ? { gallery, visits } : undefined), ["queue-page"], 15 * 60_000
  )) as VisitResult[];
  const wrong = results.filter((visit) => visit.marked.some((id) => !visit.enrolled || id !== visit.person));
  const known = results.filter((visit) => visit.enrolled);
  const right = known.filter((visit) => visit.marked.length > 0 && !wrong.includes(visit));
  const times = right.flatMap((visit) => (visit.ms === null ? [] : [visit.ms]));
  console.log(`\nQUEUE on the real screen: ${known.length} employees, ${results.length - known.length} strangers, no gap between people`);
  for (const visit of results) {
    const outcome = wrong.includes(visit) ? "WRONG PERSON" : visit.marked.length ? "ok" : visit.enrolled ? "not recognized" : "ok (stranger ignored)";
    console.log(`  ${visit.condition.padEnd(10)} ${visit.enrolled ? "employee" : "stranger"} ${outcome}${visit.ms === null ? "" : ` ${(visit.ms / 1000).toFixed(1)}s`}`);
  }
  console.log(`  recognized ${right.length}/${known.length}, wrong person ${wrong.length}`);
  if (times.length) console.log(`  seconds from arrival to mark: median ${(percentile(times, 50) / 1000).toFixed(1)}, p90 ${(percentile(times, 90) / 1000).toFixed(1)}, max ${(percentile(times, 100) / 1000).toFixed(1)}`);
  return wrong.length === 0;
}

async function main(): Promise<void> {
  const mode = process.argv[2] ?? "all";
  try {
    // The queue measures time, so it never runs next to the heavy test.
    const queueOk = mode === "lookalikes" || (await queue());
    const lookalikesOk = mode === "queue" || (await lookalikes());
    console.log(queueOk && lookalikesOk ? "\nPASS: nobody was identified as someone else" : "\nFAIL: somebody was identified as someone else");
    if (!queueOk || !lookalikesOk) process.exitCode = 1;
  } finally {
    fs.rmSync(work, { recursive: true, force: true, maxRetries: 5 });
  }
}

void main();
