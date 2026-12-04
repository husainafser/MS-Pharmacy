import { describe, expect, it } from "vitest";
import { inspectImage } from "@/features/catalogue/image-files";

const pad = (bytes: number[], length = 64) => new Uint8Array([...bytes, ...new Array(Math.max(0, length - bytes.length)).fill(0)]);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));
const u32be = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const u24le = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255];

const png = (width: number, height: number) => pad([0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, ...ascii("IHDR"), ...u32be(width), ...u32be(height)]);
// SOI, an APP0 segment, then a baseline SOF0 frame header with height/width.
const jpeg = (width: number, height: number) => pad([0xff, 0xd8, 0xff, 0xe0, 0, 16, ...new Array(14).fill(0), 0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255]);
const webpVp8x = (width: number, height: number) => pad([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii("VP8X"), 10, 0, 0, 0, 0, 0, 0, 0, ...u24le(width - 1), ...u24le(height - 1)]);

describe("inspectImage", () => {
  it("reads PNG, JPEG and WebP types and sizes from the bytes", () => {
    expect(inspectImage(png(800, 600))).toEqual({ contentType: "image/png", width: 800, height: 600 });
    expect(inspectImage(jpeg(1600, 1200))).toEqual({ contentType: "image/jpeg", width: 1600, height: 1200 });
    expect(inspectImage(webpVp8x(2000, 1500))).toEqual({ contentType: "image/webp", width: 2000, height: 1500 });
  });

  it("rejects files that are not one of the allowed formats, whatever their name says", () => {
    expect(inspectImage(pad(ascii('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>')))).toBeNull();
    expect(inspectImage(pad(ascii("<!DOCTYPE html><html>")))).toBeNull();
    expect(inspectImage(pad(ascii("GIF89a")))).toBeNull();
    expect(inspectImage(new Uint8Array([0xff, 0xd8, 0xff]))).toBeNull();
  });

  it("rejects absurd dimensions", () => {
    expect(inspectImage(png(0, 600))).toBeNull();
    expect(inspectImage(png(60000, 600))).toBeNull();
  });
});
