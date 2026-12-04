import { readFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/auth";
import { UPLOAD_DIR } from "@/lib/storage";

const TYPES: Record<string, string> = { jpeg: "image/jpeg", png: "image/png", webp: "image/webp" };

export async function GET(_: Request, { params }: { params: Promise<{ name: string }> }) {
  const u = (await auth())?.user as any;
  if (!u || !["ADMIN", "AGENCY", "DRIVER"].includes(u.role)) return new Response("Forbidden", { status: 403 });
  const { name } = await params;
  if (!/^[0-9a-f-]{36}\.(jpeg|png|webp)$/.test(name)) return new Response("Not found", { status: 404 }); // blocks path traversal
  try {
    const buf = await readFile(path.join(UPLOAD_DIR, name));
    return new Response(buf, { headers: { "Content-Type": TYPES[name.split(".")[1]], "Cache-Control": "private, max-age=3600" } });
  } catch { return new Response("Not found", { status: 404 }); }
}
