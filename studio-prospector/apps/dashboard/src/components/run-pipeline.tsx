"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Play } from "lucide-react";
import { toast } from "sonner";
import { startPipeline } from "@/app/actions";
import { Button } from "@/components/ui/button";
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function RunPipelineButton({
  defaults, defaultCap, warnings,
}: { defaults: { icp: string; location: string }; defaultCap: number; warnings: string[] }) {
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const router = useRouter();

  function submit(form: FormData) {
    setError(null);
    start(async () => {
      const r = await startPipeline({
        icp: String(form.get("icp")),
        location: String(form.get("location")),
        limit: String(form.get("limit")),
        cap: String(form.get("cap")),
      });
      if (!r.ok) return setError(r.error);
      toast.success(r.message);
      setOpen(false);
      router.push("/runs");
    });
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="bg-signal font-semibold text-[#18181b] hover:bg-signal/90">
          <Play aria-hidden /> Run pipeline
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-lg">
        <form action={submit}>
          <DialogHeader>
            <DialogTitle>Run the pipeline</DialogTitle>
            <DialogDescription>
              Finds new businesses, researches and scores them, and drafts emails for the qualified ones.
              Drafts wait in the approval queue; nothing is sent.
            </DialogDescription>
          </DialogHeader>
          <div className="my-4 grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="icp">Who to look for</Label>
              <Input id="icp" name="icp" required minLength={3} defaultValue={defaults.icp} placeholder="e.g. B2B SaaS companies, 11–200 staff" />
            </div>
            <div className="grid gap-1.5">
              <Label htmlFor="location">Where</Label>
              <Input id="location" name="location" required minLength={2} defaultValue={defaults.location} placeholder="e.g. Austin, TX" />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="grid gap-1.5">
                <Label htmlFor="limit">New leads</Label>
                <Input id="limit" name="limit" type="number" min={1} max={100} defaultValue={25} required />
              </div>
              <div className="grid gap-1.5">
                <Label htmlFor="cap">Cost cap (USD)</Label>
                <Input id="cap" name="cap" type="number" min={0.1} max={50} step={0.1} defaultValue={defaultCap} required />
              </div>
            </div>
            <p className="text-xs text-muted-foreground">
              The cap is checked before each agent call, so a run can go slightly over it.
            </p>
            {warnings.map((w) => (
              <p key={w} className="rounded-md border border-warning/50 bg-warning/10 px-3 py-2 text-xs">{w}</p>
            ))}
            {error && <p role="alert" className="rounded-md border border-critical/40 bg-critical/10 px-3 py-2 text-sm">{error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
            <Button type="submit" disabled={pending}>{pending ? "Starting…" : "Start run"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
