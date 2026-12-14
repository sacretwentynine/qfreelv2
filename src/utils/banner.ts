import fs from "node:fs";
import path from "node:path";
import { InputFile } from "grammy";
import type { RichBlockPhoto, RichMessage } from "grammy/types";

const bytesCache = new Map<string, Uint8Array>();
const fileIdCache = new Map<string, string>();

export function getBannerMedia(banner: string): string | InputFile {
  if (banner.startsWith("http")) {
    return banner;
  }

  const cachedFileId = fileIdCache.get(banner);
  if (cachedFileId) {
    return cachedFileId;
  }

  let bytes = bytesCache.get(banner);
  if (!bytes) {
    bytes = fs.readFileSync(path.resolve(process.cwd(), banner));
    bytesCache.set(banner, bytes);
  }
  return new InputFile(bytes, path.basename(banner));
}

export function cacheBannerFileId(
  banner: string,
  sent: { rich_message?: RichMessage } | undefined,
) {
  if (banner.startsWith("http") || fileIdCache.has(banner)) {
    return;
  }
  const photoBlock = sent?.rich_message?.blocks.find(
    (b): b is RichBlockPhoto => b.type === "photo",
  );
  const fileId = photoBlock?.photo.at(-1)?.file_id;
  if (fileId) {
    fileIdCache.set(banner, fileId);
  }
}

export function hasCachedBannerFileId(banner: string): boolean {
  return fileIdCache.has(banner);
}

export function invalidateBannerFileId(banner: string) {
  fileIdCache.delete(banner);
}
