"use client";

import { useEffect, useRef, useState, type DragEvent } from "react";
import { ArrowLeft, ArrowRight, ImagePlus, Loader2, Star, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { MAX_IMAGES_PER_MEDICINE, MAX_SOURCE_BYTES } from "@/features/catalogue/image-files";
import { ACCEPTED_PHOTO_TYPES, formatBytes, PhotoError, preparePhoto, type PreparedPhoto } from "@/components/admin/photo-files";
import { cn } from "@/lib/utils";

export type PendingPhoto = PreparedPhoto & { key: string; previewUrl: string };

/**
 * Photos chosen while creating a medicine. They are resized straight away and kept in the
 * browser; the form uploads them (in this order) once the medicine has been created.
 */
export function PendingPhotos({ photos, onChange, disabled }: { photos: PendingPhoto[]; onChange: (photos: PendingPhoto[]) => void; disabled?: boolean }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [processing, setProcessing] = useState(0);
  const [dragging, setDragging] = useState(false);
  // Latest list for appending while several files are being prepared one after another.
  const latest = useRef(photos);
  useEffect(() => {
    latest.current = photos;
  }, [photos]);
  const remaining = MAX_IMAGES_PER_MEDICINE - photos.length - processing;

  // Release preview URLs when the form goes away.
  useEffect(() => () => latest.current.forEach((photo) => URL.revokeObjectURL(photo.previewUrl)), []);

  async function addFiles(list: FileList | File[]) {
    const files = Array.from(list);
    if (!files.length || disabled) return;
    const accepted = files.slice(0, Math.max(0, remaining));
    if (files.length > accepted.length) toast.error(`Only ${MAX_IMAGES_PER_MEDICINE} photos per product. ${files.length - accepted.length} not added.`);
    setProcessing((count) => count + accepted.length);
    for (const file of accepted) {
      try {
        const photo = await preparePhoto(file);
        latest.current = [...latest.current, { ...photo, key: `${Date.now()}-${Math.random().toString(36).slice(2)}`, previewUrl: URL.createObjectURL(photo.thumb) }];
        onChange(latest.current);
      } catch (error) {
        toast.error(`${file.name}: ${error instanceof PhotoError ? error.message : "could not be added."}`);
      } finally {
        setProcessing((count) => count - 1);
      }
    }
    if (inputRef.current) inputRef.current.value = "";
  }

  const move = (index: number, to: number) => {
    const next = [...photos];
    const [item] = next.splice(index, 1);
    next.splice(to, 0, item);
    onChange(next);
  };
  const remove = (index: number) => {
    URL.revokeObjectURL(photos[index].previewUrl);
    onChange(photos.filter((_, i) => i !== index));
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    void addFiles(event.dataTransfer.files);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Photos</CardTitle>
        <CardDescription>Optional. They are uploaded when you create the medicine. The first photo is the main picture on the website. Up to {MAX_IMAGES_PER_MEDICINE}; JPEG, PNG or WebP.</CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        {photos.length ? (
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4" aria-label="Photos to upload">
            {photos.map((photo, index) => (
              <li key={photo.key} className={cn("overflow-hidden rounded-lg border bg-card", index === 0 && "ring-2 ring-primary")}>
                <div className="relative aspect-[4/3] bg-muted">
                  {/* eslint-disable-next-line @next/next/no-img-element -- local preview of a picked file */}
                  <img src={photo.previewUrl} alt={`Photo ${index + 1}: ${photo.name}`} className="absolute inset-0 size-full object-contain" />
                </div>
                <div className="grid gap-2 p-2">
                  <p className="truncate text-xs text-muted-foreground" title={photo.name}>{photo.name}</p>
                  {index > 0 ? (
                    <Button type="button" size="sm" variant="outline" className="h-7 w-full px-2 text-xs" disabled={disabled} onClick={() => move(index, 0)}>
                      <Star className="size-3.5" aria-hidden="true" />Make main
                    </Button>
                  ) : (
                    <p className="flex h-7 items-center justify-center gap-1 text-xs font-medium text-primary"><Star className="size-3.5 fill-current" aria-hidden="true" />Main photo</p>
                  )}
                  <div className="flex items-center gap-1">
                    <Button type="button" size="icon" variant="ghost" className="size-7" disabled={disabled || index === 0} aria-label={`Move photo ${index + 1} left`} onClick={() => move(index, index - 1)}><ArrowLeft className="size-4" aria-hidden="true" /></Button>
                    <Button type="button" size="icon" variant="ghost" className="size-7" disabled={disabled || index === photos.length - 1} aria-label={`Move photo ${index + 1} right`} onClick={() => move(index, index + 1)}><ArrowRight className="size-4" aria-hidden="true" /></Button>
                    <Button type="button" size="icon" variant="ghost" className="ml-auto size-7 text-destructive" disabled={disabled} aria-label={`Remove photo ${index + 1}`} onClick={() => remove(index)}><X className="size-4" aria-hidden="true" /></Button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        ) : null}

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
              <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => inputRef.current?.click()}>
                {processing ? <Loader2 className="size-4 animate-spin" aria-hidden="true" /> : null}
                {processing ? "Preparing…" : "Choose photos"}
              </Button>
              <p className="text-xs text-muted-foreground">{remaining} of {MAX_IMAGES_PER_MEDICINE} remaining · up to {formatBytes(MAX_SOURCE_BYTES)} each</p>
            </>
          ) : null}
          <input ref={inputRef} type="file" accept={ACCEPTED_PHOTO_TYPES.join(",")} multiple className="hidden" data-testid="new-photo-file-input" onChange={(event) => event.target.files && void addFiles(event.target.files)} />
        </div>
      </CardContent>
    </Card>
  );
}
