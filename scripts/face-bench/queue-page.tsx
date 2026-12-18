/**
 * Runs the real attendance screen against a simulated camera and a queue of
 * people. The next person steps in as soon as the previous one leaves, which is
 * the hardest case for mixing identities.
 */
import { createRoot } from "react-dom/client";
import Screen from "@/app/(dashboard)/facial-registration/facial-registration-content";
import { decideFaceMatch } from "@/lib/face-match-threshold";

interface Visit {
  person: string;
  photo: string;
  enrolled: boolean;
  condition: string;
  neighbour?: string;
}
interface Scenario {
  gallery: Array<{ person: string; vector: number[] }>;
  visits: Visit[];
}

const GIVE_UP_MS = 8000;
const LINGER_MS = 4000;
const realFetch = window.fetch.bind(window);

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

async function loadPhoto(file: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.src = `/photo/${file}`;
  await image.decode();
  return image;
}

async function run(): Promise<unknown> {
  const scenario = (await (await realFetch("/scenario")).json()) as Scenario;
  const photos = new Map<string, HTMLImageElement>();
  for (const visit of scenario.visits) {
    photos.set(visit.photo, await loadPhoto(visit.photo));
    if (visit.neighbour) photos.set(visit.neighbour, await loadPhoto(visit.neighbour));
  }

  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 480;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("no 2d context");
  let current: Visit | null = null;

  window.setInterval(() => {
    context.filter = "none";
    context.fillStyle = "#777";
    context.fillRect(0, 0, 640, 480);
    if (!current) return;
    const photo = photos.get(current.photo);
    if (!photo) return;
    const time = performance.now();
    let size = 440;
    let angle = 0;
    let x = 320;
    if (current.condition === "dark") context.filter = "brightness(0.35)";
    if (current.condition === "backlight") context.filter = "brightness(1.5) contrast(0.6)";
    if (current.condition === "blurry") context.filter = "blur(2px)";
    if (current.condition === "far") size = 260;
    if (current.condition === "tilted") angle = 0.35;
    if (current.condition === "moving") {
      x += Math.sin(time / 180) * 70;
      angle = Math.sin(time / 300) * 0.15;
    }
    if (current.neighbour) {
      x = 250;
      const neighbour = photos.get(current.neighbour);
      if (neighbour) context.drawImage(neighbour, 80, 30, 90, 110, 470, 140, 110, 134);
    }
    context.save();
    context.translate(x + Math.random() * 2, 240 + Math.random() * 2);
    context.rotate(angle);
    if (current.neighbour) context.drawImage(photo, 60, 40, 130, 170, -150, -196, 300, 392);
    else context.drawImage(photo, -size / 2, -size / 2, size, size);
    context.restore();
  }, 33);

  Object.defineProperty(navigator, "mediaDevices", {
    value: { getUserMedia: async () => canvas.captureStream(30) },
  });

  const records = new Map<string, { type: string; recordedAt: string }>();
  let onMark: ((employeeId: string) => void) | null = null;
  window.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/face/search")) {
      const { descriptor } = JSON.parse(String(init?.body)) as { descriptor: number[] };
      const ranked = scenario.gallery
        .map(({ person, vector }) => ({
          person,
          distance: 1 - vector.reduce((sum, value, i) => sum + value * descriptor[i], 0),
        }))
        .sort((a, b) => a.distance - b.distance);
      const decision = decideFaceMatch({
        bestDistance: ranked[0].distance,
        secondDistance: ranked[1].distance,
        companyThreshold: 0.5,
      });
      if (!decision.ok) return json({ match: null, reason: decision.reason, distance: ranked[0].distance });
      const { person, distance } = ranked[0];
      return json({
        reason: "match",
        match: { employeeId: person, fullName: person, position: null, photo: null, branchId: "1", distance },
      });
    }
    if (url.startsWith("/api/attendance") && init?.method === "POST") {
      const body = JSON.parse(String(init.body)) as { employeeId: string; type: string };
      records.set(body.employeeId, { type: body.type, recordedAt: new Date().toISOString() });
      onMark?.(body.employeeId);
      return json({ type: body.type }, 201);
    }
    if (url.startsWith("/api/attendance")) {
      const id = new URL(url, location.origin).searchParams.get("employeeId") ?? "";
      const record = records.get(id);
      return json({ data: record ? [record] : [] });
    }
    if (url.startsWith("/api/branches")) {
      return json({ data: [{ id: "1", name: "Bench", duplicateWindowMinutes: 10 }] });
    }
    if (url.startsWith("/api/face/embed")) return json({}, 500);
    if (url.startsWith("/api/")) return json({ data: [], faceMatchThreshold: 0.5 });
    return realFetch(input, init);
  }) as typeof fetch;

  const root = document.getElementById("root");
  if (!root) throw new Error("no root");
  createRoot(root).render(<Screen />);
  await new Promise((resolve) => window.setTimeout(resolve, 5000));

  const results: unknown[] = [];
  for (const visit of scenario.visits) {
    current = visit;
    const arrived = performance.now();
    const marked: string[] = [];
    const first = await new Promise<number | null>((resolve) => {
      const giveUp = window.setTimeout(() => resolve(null), GIVE_UP_MS);
      onMark = (employeeId) => {
        marked.push(employeeId);
        window.clearTimeout(giveUp);
        resolve(performance.now() - arrived);
      };
    });
    // Real people do not vanish the instant the screen confirms them.
    if (first !== null) await new Promise((resolve) => window.setTimeout(resolve, LINGER_MS));
    results.push({ person: visit.person, enrolled: visit.enrolled, condition: visit.condition, marked, ms: first });
  }
  return results;
}

run()
  .catch((error: unknown) => ({ error: String(error instanceof Error ? error.stack : error) }))
  .then((body) => realFetch("/result?queue", { method: "POST", body: JSON.stringify(body) }));
