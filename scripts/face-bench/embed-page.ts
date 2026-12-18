/** Embeds a slice of the photo list with the production pipeline. */
import { detectAndAlignFace, loadModels } from "@/lib/ai/face-api-service";
import { evaluateIdentificationFrame } from "@/lib/ai/face-quality";
import { embedAlignedFace, loadArcFaceModel } from "@/lib/ai/arcface-service";

async function run(): Promise<unknown> {
  await loadModels();
  await loadArcFaceModel();
  const files = (await (await fetch(`/list${location.search}`)).json()) as string[];
  const out: unknown[] = [];
  for (const file of files) {
    const image = new Image();
    image.src = `/photo/${file}`;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 720;
    const context = canvas.getContext("2d");
    if (!context) throw new Error("no 2d context");
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, 720, 720);
    const face = await detectAndAlignFace(canvas);
    const usable =
      !!face.alignedCanvas &&
      !!face.fivePoints &&
      !face.crowded &&
      evaluateIdentificationFrame(face.alignedCanvas, face.fivePoints).ok;
    const vector = usable && face.alignedCanvas ? await embedAlignedFace(face.alignedCanvas) : null;
    out.push({ file, vector: vector?.map((value) => Number(value.toFixed(5))) ?? null });
  }
  return out;
}

run()
  .catch((error: unknown) => ({ error: String(error instanceof Error ? error.stack : error) }))
  .then((body) => fetch(`/result${location.search}`, { method: "POST", body: JSON.stringify(body) }));
