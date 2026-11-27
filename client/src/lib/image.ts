/** 拍照 → 可存储的图片数据 */

export interface CompressedImage {
  dataUrl: string;
  name: string;
  size: number;
  /** 稳定指纹：同一张照片每次诊断结果一致 */
  fingerprint: string;
  width: number;
  height: number;
}

async function loadBitmap(file: File): Promise<{ width: number; height: number; draw: CanvasImageSource }> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bmp = await createImageBitmap(file);
      return { width: bmp.width, height: bmp.height, draw: bmp };
    } catch {
      /* 继续走下面的兜底 */
    }
  }
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('图片读取失败'));
      el.src = url;
    });
    return { width: img.naturalWidth, height: img.naturalHeight, draw: img };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * 压缩成最长边 maxSize 的 JPEG
 *
 * 两个目的：1) sessionStorage 放得下，刷新不丢；2) 上传更快。
 * 车间里拍的照片动辄 5–8MB，直接塞进去会超配额。
 */
export async function compressImage(
  file: File,
  maxSize = 1280,
  quality = 0.82,
): Promise<CompressedImage> {
  const bitmap = await loadBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('当前浏览器不支持图片处理');
  ctx.drawImage(bitmap.draw, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', quality);

  return {
    dataUrl,
    name: file.name || 'photo.jpg',
    size: file.size,
    fingerprint: `${file.name}|${file.size}|${file.lastModified}`,
    width,
    height,
  };
}
