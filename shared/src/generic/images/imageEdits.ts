import sharp from 'sharp';

export interface CropInsets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface ImageEdit {
  /** Trim a plain backdrop away, keeping a small margin around the item. */
  auto?: boolean | undefined;
  /** Quarter turns clockwise, in degrees. */
  rotate?: number | undefined;
  /** Percent of the width or height to cut from each edge, after rotation and auto crop. */
  crop?: CropInsets | undefined;
}

export interface EditedImage {
  data: Buffer;
  width: number;
  height: number;
}

const TRIM_THRESHOLD = 25;
const MARGIN_RATIO = 0.03;
const EDITED_JPEG_QUALITY = 90;
const PERCENT = 100;

async function dimensions(buf: Buffer): Promise<{ width: number; height: number }> {
  const { width, height } = await sharp(buf).metadata();
  return { width, height };
}

async function autoCrop(buf: Buffer): Promise<Buffer> {
  const { width, height } = await dimensions(buf);
  const { info } = await sharp(buf)
    .trim({ threshold: TRIM_THRESHOLD })
    .toBuffer({ resolveWithObject: true });
  const pad = Math.round(Math.max(width, height) * MARGIN_RATIO);
  const left = Math.max(0, -(info.trimOffsetLeft ?? 0) - pad);
  const top = Math.max(0, -(info.trimOffsetTop ?? 0) - pad);
  return sharp(buf)
    .extract({
      left,
      top,
      width: Math.min(width - left, info.width + pad * 2),
      height: Math.min(height - top, info.height + pad * 2),
    })
    .png()
    .toBuffer();
}

async function cutEdges(buf: Buffer, crop: CropInsets): Promise<Buffer> {
  const { width, height } = await dimensions(buf);
  const left = Math.round((width * crop.left) / PERCENT);
  const top = Math.round((height * crop.top) / PERCENT);
  return sharp(buf)
    .extract({
      left,
      top,
      width: Math.max(1, width - left - Math.round((width * crop.right) / PERCENT)),
      height: Math.max(1, height - top - Math.round((height * crop.bottom) / PERCENT)),
    })
    .png()
    .toBuffer();
}

/** Applies rotation, then auto crop, then manual crop, and returns a new JPEG. */
export async function editImage(buf: Buffer, edit: ImageEdit): Promise<EditedImage> {
  // WHY: PNG between steps keeps the pixels lossless until the single JPEG encode at the end.
  let work: Buffer = await sharp(buf)
    .rotate(edit.rotate ?? 0)
    .png()
    .toBuffer();
  if (edit.auto) work = await autoCrop(work);
  if (edit.crop) work = await cutEdges(work, edit.crop);
  const { data, info } = await sharp(work)
    .jpeg({ quality: EDITED_JPEG_QUALITY })
    .toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
