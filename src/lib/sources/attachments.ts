import "server-only";
// Solicitation attachments from SAM.gov: download, then pull out the text page by page.
// Attachment downloads are public (no API key, no daily quota): sam.gov answers with a short-lived
// redirect to its S3 bucket. Only that host and path are fetched, never a URL taken from document text.
import { unzipSync, strFromU8 } from "fflate";

const MAX_BYTES = 20 * 1024 * 1024;
const FILE_URL = /^https:\/\/sam\.gov\/api\/prod\/opps\/v3\/opportunities\/resources\/files\/[0-9a-f]{32}\/download(\?.*)?$/i;

export type AttachmentKind = "pdf" | "docx" | "other";
export interface AttachmentText {
  name: string;
  url: string;
  kind: AttachmentKind;
  /** Text of each page (PDF) or one entry for the whole document (Word). */
  pages: string[];
  /** A PDF with pages but no text layer: scanned image, so it must be read by eye. */
  scanned?: boolean;
  error?: string;
}

export function isSamFileUrl(u: string) {
  return FILE_URL.test(u);
}

function fileName(cd: string | null, fallback: string) {
  const m = cd?.match(/filename\*?=(?:UTF-8'')?"?([^";]+)"?/i);
  if (!m) return fallback;
  try {
    return decodeURIComponent(m[1].replace(/\+/g, " ")).trim();
  } catch {
    return m[1].trim();
  }
}

function kindOf(bytes: Uint8Array, name: string): AttachmentKind {
  if (bytes[0] === 0x25 && bytes[1] === 0x50 && bytes[2] === 0x44 && bytes[3] === 0x46) return "pdf"; // %PDF
  if (bytes[0] === 0x50 && bytes[1] === 0x4b && /\.docx$/i.test(name)) return "docx"; // zip
  return "other";
}

async function pdfPages(bytes: Uint8Array): Promise<string[]> {
  const { extractText, getDocumentProxy } = await import("unpdf");
  const pdf = await getDocumentProxy(bytes);
  const { text } = await extractText(pdf, { mergePages: false });
  return text.map((t) => t.replace(/[ \t]+/g, " "));
}

function docxText(bytes: Uint8Array): string[] {
  const files = unzipSync(bytes, { filter: (f) => f.name === "word/document.xml" });
  const xml = files["word/document.xml"];
  if (!xml) return [];
  const text = strFromU8(xml)
    .replace(/<w:tab\/>/g, " ")
    .replace(/<\/w:p>/g, "\n")
    .replace(/<\/w:tc>/g, " ")
    .replace(/<[^>]+>/g, "")
    .replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/[ \t]+/g, " ");
  return [text];
}

/** Download one SAM.gov attachment and extract its text. Never throws: failures come back in `error`. */
export async function readAttachment(url: string, index: number): Promise<AttachmentText> {
  const fallback = `Attachment ${index + 1}`;
  if (!isSamFileUrl(url)) return { name: fallback, url, kind: "other", pages: [], error: "Not a SAM.gov attachment link" };
  try {
    const res = await fetch(url, { redirect: "follow", cache: "no-store", signal: AbortSignal.timeout(30_000) });
    const host = new URL(res.url).hostname;
    if (!res.ok) return { name: fallback, url, kind: "other", pages: [], error: `SAM.gov returned HTTP ${res.status}` };
    if (host !== "sam.gov" && !host.endsWith(".amazonaws.com")) return { name: fallback, url, kind: "other", pages: [], error: "Unexpected download host" };
    const len = Number(res.headers.get("content-length") ?? 0);
    if (len > MAX_BYTES) return { name: fileName(res.headers.get("content-disposition"), fallback), url, kind: "other", pages: [], error: "File is over 20 MB; open it on SAM.gov" };
    const bytes = new Uint8Array(await res.arrayBuffer());
    if (bytes.length > MAX_BYTES) return { name: fallback, url, kind: "other", pages: [], error: "File is over 20 MB; open it on SAM.gov" };
    const name = fileName(res.headers.get("content-disposition"), fallback);
    const kind = kindOf(bytes, name);
    if (kind === "pdf") {
      const pages = await pdfPages(bytes);
      const scanned = pages.length > 0 && pages.join("").trim().length < 40 * pages.length;
      return { name, url, kind, pages, scanned: scanned || undefined };
    }
    if (kind === "docx") return { name, url, kind, pages: docxText(bytes) };
    return { name, url, kind, pages: [], error: /\.xlsx?$/i.test(name) ? "Spreadsheet (usually the price schedule): open it on SAM.gov" : "Not a PDF or Word file: open it on SAM.gov" };
  } catch (e) {
    return { name: fallback, url, kind: "other", pages: [], error: e instanceof Error ? e.message : String(e) };
  }
}
