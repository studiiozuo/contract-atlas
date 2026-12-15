"use client";
import { useState } from "react";
import { RecordForm, Upload } from "./client";

/** Portfolio project form with media upload (Supabase Storage or local disk) or external links. */
export function PortfolioForm({ categories, industries }: { categories: string[]; industries: string[] }) {
  const [video, setVideo] = useState("");
  const [thumb, setThumb] = useState("");
  const [key, setKey] = useState(0);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3 text-[12.5px]">
        <Upload label="Upload video" accept="video/mp4,video/webm,video/quicktime" onUrl={setVideo} />
        <Upload label="Upload thumbnail" accept="image/*" onUrl={setThumb} />
        {video && <span className="text-emerald-700">Video uploaded</span>}
        {thumb && <span className="text-emerald-700">Thumbnail uploaded</span>}
        <span className="text-muted">or paste links below (YouTube/Vimeo links work too). Max upload 50 MB.</span>
      </div>
      <RecordForm
        key={key}
        url="/api/records/portfolio_projects"
        submit="Add to library"
        extra={{ videoUrl: video || undefined, thumbnailUrl: thumb || undefined }}
        onDone={() => { setVideo(""); setThumb(""); setKey((k) => k + 1); }}
        fields={[
          { name: "title", label: "Title", required: true },
          { name: "category", label: "Category", type: "select", required: true, options: categories.map((c) => ({ value: c, label: c })) },
          { name: "kind", label: "Type", type: "select", required: true, options: [{ value: "demonstration", label: "Demonstration / spec piece" }, { value: "commissioned", label: "Commissioned client work" }] },
          { name: "clientName", label: "Client name (commissioned only, with permission)" },
          { name: "videoUrl", label: "Video URL", type: "url", help: video ? "Using the uploaded video unless you paste a link" : undefined },
          { name: "thumbnailUrl", label: "Thumbnail URL", type: "url", help: thumb ? "Using the uploaded image unless you paste a link" : undefined },
          { name: "externalUrl", label: "External link", type: "url" },
          { name: "styles", label: "Styles (comma separated)", type: "tags", placeholder: "2D anime, cel-shaded" },
          { name: "industries", label: "Best-fit industries (comma separated)", type: "tags", placeholder: industries.slice(0, 3).join(", "), wide: true },
          { name: "tags", label: "Tags (comma separated)", type: "tags", wide: true },
          { name: "description", label: "Description", type: "textarea" },
        ]}
      />
    </div>
  );
}
