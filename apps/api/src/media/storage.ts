import { randomBytes } from "node:crypto";
import { mkdir, writeFile, unlink } from "node:fs/promises";
import path from "node:path";
import sharp, { type OutputInfo } from "sharp";

export const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
export const MAX_IMAGE_PIXELS = 25_000_000;
export const MAX_IMAGE_DIMENSION = 8192;
export interface ImageUpload {
  bytes: Buffer;
  mediaType: string;
}
export interface StoredImage {
  id: string;
  width: number;
  height: number;
}
export class MediaError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
  ) {
    super(message);
  }
}
function invalid(): never {
  throw new MediaError(
    400,
    "INVALID_IMAGE",
    "Chỉ nhận ảnh JPEG, PNG hoặc WebP hợp lệ, tối đa 5 MB, mỗi chiều tối đa 8192 pixel và 25 triệu pixel.",
  );
}
function signature(bytes: Buffer): string | undefined {
  if (
    bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "jpeg";
  if (
    bytes.toString("ascii", 0, 4) === "RIFF" &&
    bytes.toString("ascii", 8, 12) === "WEBP"
  )
    return "webp";
}
/** Reusable for Product galleries and the later shop logo. Never use client filenames. */
export function mediaStorage(directory: string) {
  if (
    !path.isAbsolute(directory) ||
    directory
      .split(/[\\/]/)
      .some((part) =>
        [".worktrees", ".next", "dist", "public", "node_modules"].includes(
          part.toLowerCase(),
        ),
      )
  ) {
    throw new Error(
      "UPLOAD_DIR must be persistent storage outside worktrees, build output and webroot",
    );
  }
  function filePath(id: string) {
    if (!/^[a-f0-9]{32}$/.test(id))
      throw new MediaError(404, "MEDIA_NOT_FOUND", "Không tìm thấy ảnh.");
    return path.join(directory, id + ".webp");
  }
  async function remove(id: string) {
    try {
      await unlink(filePath(id));
    } catch (error) {
      if (!(
        error &&
        typeof error === "object" &&
        "code" in error &&
        error.code === "ENOENT"
      ))
        throw error;
    }
  }
  return {
    filePath,
    remove,
    async stage(bytes: Buffer, mimetype: string): Promise<StoredImage> {
      const format = signature(bytes);
      if (
        !format ||
        bytes.length > MAX_IMAGE_BYTES ||
        mimetype !== "image/" + format
      )
        invalid();
      let output: { data: Buffer; info: OutputInfo };
      try {
        const image = sharp(bytes, {
          failOn: "warning",
          limitInputPixels: MAX_IMAGE_PIXELS,
        });
        const metadata = await image.metadata();
        if (
          metadata.format !== format ||
          !metadata.width ||
          !metadata.height ||
          metadata.width > MAX_IMAGE_DIMENSION ||
          metadata.height > MAX_IMAGE_DIMENSION ||
          (metadata.pages ?? 1) !== 1
        )
          invalid();
        // toBuffer performs the actual pixel decode; metadata alone does not validate image data.
        // No keepMetadata/withMetadata: output strips EXIF, XMP, ICC and user filenames.
        output = await image
          .rotate()
          .webp({ quality: 85 })
          .toBuffer({ resolveWithObject: true });
        if (
          output.info.width > MAX_IMAGE_DIMENSION ||
          output.info.height > MAX_IMAGE_DIMENSION ||
          output.info.width * output.info.height > MAX_IMAGE_PIXELS
        )
          invalid();
      } catch {
        invalid();
      }
      const id = randomBytes(16).toString("hex");
      await mkdir(directory, { recursive: true });
      try {
        await writeFile(filePath(id), output.data, { flag: "wx" });
      } catch (error) {
        // An existing generated ID is never ours to remove.
        if (
          error &&
          typeof error === "object" &&
          "code" in error &&
          error.code === "EEXIST"
        )
          throw error;
        await remove(id);
        throw error;
      }
      return { id, width: output.info.width, height: output.info.height };
    },
  };
}
