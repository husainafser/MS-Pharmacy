"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, useTransition, type DragEvent } from "react";
import { AlertCircle, ArrowLeft, ArrowRight, CheckCircle2, ImagePlus, Loader2, Star, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { deleteMedicineImage, moveMedicineImage, uploadMedicineImage } from "@/features/catalogue/image-actions";
import { FULL_MAX_EDGE, MAX_FULL_BYTES, MAX_IMAGES_PER_MEDICINE, MAX_SOURCE_BYTES, MAX_THUMB_BYTES, productImagePath, THUMB_MAX_EDGE } from "@/features/catalogue/image-files";
import { cn } from "@/lib/utils";

export type AdminPhoto = { id: string; width: number; height: number; byteSize: number; originalName: string | null };

type QueueItem = { key: string; name: string; status: "waiting" | "processing" | "uploading" | "done" | "error"; message?: string };

const ACCEPT = ["image/jpeg", "image/png", "image/webp"];

function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/** Resize in the browser so uploads stay small and fast (and under Vercel's 4.5 MB request limit). */
async function resize(file: File, maxEdge: number, maxBytes: number): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxEdge / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(bitmap.width * scale));
  canvas.height = Math.max(1, Math.round(bitmap.height * scale));
  const context = canvas.getContext("2d");
  if (!context) throw new Error("canvas");
  context.imageSmoothingQuality = "high";
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  for (const quality of [0.86, 0.78, 0.68, 0.55]) {
    let blob = await canvasToBlob(canvas, "image/webp", quality);
    if (!blob || blob.type !== "image/webp") {
      // Browsers without WebP encoding: JPEG on a white background (JPEG has no transparency).
      context.globalCompositeOperation = "destination-over";
      context.fillStyle = "#ffffff";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.globalCompositeOperation = "source-over";
      blob = await canvasToBlob(canvas, "image/jpeg", quality);
    }
    if (blob && blob.size <= maxBytes) return blob;
  }
  throw new Error("too-large");
}

const formatBytes = (bytes: number) => (bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`);

export function MedicinePhotos({ medicineId, productName, photos, canManage }: { medicineId: string; productName: string; photos: AdminPhoto[]; canManage: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [queue, setQueue] = useState<QueueItem[]>([]);
  const [dragging, setDragging] = useState(false);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<AdminPhoto | null>(null);
  const [, startTransition] = useTransition();
  const uploading = queue.some((item) => item.status === "waiting" || item.status === "processing" || item.status === "uploading");
  const remaining = MAX_IMAGES_PER_MEDICINE - photos.length;

  const update = (key: string, patch: Partial<QueueItem>) => setQueue((items) => items.map((item) => (item.key === key ? { ...item, ...patch } : item)));

  async function addFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (!files.length || uploading) return;
    const accepted = files.slice(0, Math.max(0, remaining));
    if (files.length > accepted.length) toast.error(`Only ${MAX_IMAGES_PER_MEDICINE} photos per product. ${files.length - accepted.length} not added.`);
    if (!accepted.length) return;
    const items = accepted.map((file, index) => ({ key: `${Date.now()}-${index}`, name: file.name, status: "waiting" as const }));
    setQueue(items);

    let uploaded = 0;
    for (const [index, file] of accepted.entries()) {
      const { key } = items[index];
      if (!ACCEPT.includes(file.type)) { update(key, { status: "error", message: "Not a JPEG, PNG or WebP image." }); continue; }
      if (file.size > MAX_SOURCE_BYTES) { update(key, { status: "error", message: `Larger than ${formatBytes(MAX_SOURCE_BYTES)}.` }); continue; }
      try {
        update(key, { status: "processing" });
        const [full, thumb] = await Promise.all([resize(file, FULL_MAX_EDGE, MAX_FULL_BYTES), resize(file, THUMB_MAX_EDGE, MAX_THUMB_BYTES)]);
        update(key, { status: "uploading" });
        const data = new FormData();
        data.set("medicineId", medicineId);
        data.set("originalName", file.name);
        data.set("file", full, "photo");
        data.set("thumb", thumb, "thumb");
        const result = await uploadMedicineImage(data);
        if (result.ok) { uploaded++; update(key, { status: "done" }); }
        else update(key, { status: "error", message: result.error });
      } catch {
        update(key, { status: "error", message: "This file could not be read as an image." });
      }
    }
    if (uploaded) {
      toast.success(uploaded === 1 ? "Photo uploaded." : `${uploaded} photos uploaded.`);
      router.refresh();
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  function run(photoId: string, action: (data: FormData) => Promise<{ ok: boolean; message?: string; error?: string }>, fields: Record<string, string>) {
    setBusyId(photoId);
    startTransition(async () => {
      const data = new FormData();
      for (const [name, value] of Object.entries(fields)) data.set(name, value);
      const result = await action(data);
      if (result.ok) toast.success(result.message ?? "Saved.");
      else toast.error(result.error ?? "Something went wrong.");
      router.refresh();
      setBusyId(null);
    });
  }

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    if (canManage) void addFiles(event.dataTransfer.files);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Photos</CardTitle>
        <CardDescription>
          The first photo is the main picture on the website. Up to {MAX_IMAGES_PER_MEDICINE} photos; JPEG, PNG or WebP. Large photos are resized automatically.
          {photos.length ? null : " Until you add a photo, the placeholder picture chosen below is shown."}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {photos.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Product photos">
            {photos.map((photo, index) => (
              <li key={photo.id} className={cn("overflow-hidden rounded-lg border bg-card", index === 0 && "ring-2 ring-primary")}>
                <div className="relative aspect-[4/3] bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- served pre-sized from our own route */}
                  <img src={productImagePath(photo.id, "thumb")} alt={`${productName} — photo ${index + 1}`} className="absolute inset-0 size-full object-contain" loading="lazy" />
                  {busyId === photo.id ? <span className="absolute inset-0 grid place-items-center bg-background/60"><Loader2 className="size-5 animate-spin" aria-label="Saving" /></span> : null}
                </div>
                <div className="grid gap-2 p-2">
                  <p className="truncate text-xs text-muted-foreground" title={photo.originalName ?? undefined}>{photo.width}×{photo.height} · {formatBytes(photo.byteSize)}</p>
                  {canManage ? (
                    index > 0 ? (
                      <Button type="button" size="sm" variant="outline" className="h-7 w-full px-2 text-xs" disabled={Boolean(busyId)} onClick={() => run(photo.id, moveMedicineImage, { imageId: photo.id, direction: "first" })}>
                        <Star className="size-3.5" aria-hidden="true" />Make main
                      </Button>
                    ) : (
                      <p className="flex h-7 items-center justify-center gap-1 text-xs font-medium text-primary"><Star className="size-3.5 fill-current" aria-hidden="true" />Main photo</p>
                    )
                  ) : null}
                  {canManage ? (
                    <div className="flex items-center gap-1">
                      <Button type="button" size="icon" variant="ghost" className="size-7" disabled={Boolean(busyId) || index === 0} aria-label={`Move photo ${index + 1} left`} onClick={() => run(photo.id, moveMedicineImage, { imageId: photo.id, direction: "left" })}>
                        <ArrowLeft className="size-4" aria-hidden="true" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="size-7" disabled={Boolean(busyId) || index === photos.length - 1} aria-label={`Move photo ${index + 1} right`} onClick={() => run(photo.id, moveMedicineImage, { imageId: photo.id, direction: "right" })}>
                        <ArrowRight className="size-4" aria-hidden="true" />
                      </Button>
                      <Button type="button" size="icon" variant="ghost" className="ml-auto size-7 text-destructive" disabled={Boolean(busyId)} aria-label={`Delete photo ${index + 1}`} onClick={() => setConfirmDelete(photo)}>
                        <Trash2 className="size-4" aria-hidden="true" />
                      </Button>
                    </div>
                  ) : null}
                </div>
              </li>
            ))}
          </ul>
        ) : null}

        {canManage ? (
          <div
            onDragOver={(event) => { event.preventDefault(); setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={onDrop}
            className={cn("flex flex-col items-center gap-2 rounded-lg border-2 border-dashed p-6 text-center transition-colors", dragging ? "border-primary bg-secondary/60" : "border-border", remaining <= 0 && "opacity-60")}
          >
            <ImagePlus className="size-8 text-primary" aria-hidden="true" />
            <p className="text-sm font-medium">{remaining > 0 ? "Drag photos here or" : `Maximum of ${MAX_IMAGES_PER_MEDICINE} photos reached`}</p>
            {remaining > 0 ? (
              <>
                <Button type="button" variant="outline" size="sm" disabled={uploading} onClick={() => inputRef.current?.click()}>
                  {uploading ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                  {uploading ? "Uploading…" : "Choose photos"}
                </Button>
                <p className="text-xs text-muted-foreground">{remaining} of {MAX_IMAGES_PER_MEDICINE} remaining · up to {formatBytes(MAX_SOURCE_BYTES)} each</p>
              </>
            ) : null}
            <input ref={inputRef} type="file" accept={ACCEPT.join(",")} multiple className="hidden" data-testid="photo-file-input" onChange={(event) => event.target.files && void addFiles(event.target.files)} />
          </div>
        ) : null}

        {queue.length ? (
          <ul className="grid gap-1 text-sm" aria-live="polite" aria-label="Upload progress">
            {queue.map((item) => (
              <li key={item.key} className="flex items-center gap-2">
                {item.status === "done" ? <CheckCircle2 className="size-4 shrink-0 text-primary" aria-hidden="true" /> : item.status === "error" ? <AlertCircle className="size-4 shrink-0 text-destructive" aria-hidden="true" /> : <Loader2 className="size-4 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />}
                <span className="min-w-0 truncate">{item.name}</span>
                <span className={cn("ml-auto shrink-0 text-xs", item.status === "error" ? "text-destructive" : "text-muted-foreground")}>
                  {{ waiting: "Waiting", processing: "Resizing…", uploading: "Uploading…", done: "Uploaded", error: item.message ?? "Failed" }[item.status]}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </CardContent>

      <Dialog open={Boolean(confirmDelete)} onOpenChange={(open) => !open && setConfirmDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete this photo?</DialogTitle>
            <DialogDescription>It will be removed from the website straight away. This cannot be undone.</DialogDescription>
          </DialogHeader>
          {confirmDelete ? (
            // eslint-disable-next-line @next/next/no-img-element -- small preview from our own route
            <img src={productImagePath(confirmDelete.id, "thumb")} alt="" className="mx-auto max-h-40 rounded-md border object-contain" />
          ) : null}
          <DialogFooter className="gap-2">
            <DialogClose asChild><Button variant="outline">Cancel</Button></DialogClose>
            <Button variant="destructive" onClick={() => { if (confirmDelete) run(confirmDelete.id, deleteMedicineImage, { imageId: confirmDelete.id }); setConfirmDelete(null); }}>Delete photo</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
