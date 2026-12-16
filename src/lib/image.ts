/**
 * Compress an image File to a JPEG data URL small enough for JSON API payloads
 * (safely under Express's default 100 KB body limit).
 */
export async function compressImageToDataUrl(file: File): Promise<string> {
  const imageUrl = URL.createObjectURL(file);

  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Gagal membaca file gambar."));
      el.src = imageUrl;
    });

    const render = (maxWidth: number, quality: number): string => {
      const scale = img.width > maxWidth ? maxWidth / img.width : 1;
      const width = Math.max(1, Math.round(img.width * scale));
      const height = Math.max(1, Math.round(img.height * scale));

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        throw new Error("Canvas context tidak tersedia.");
      }
      ctx.drawImage(img, 0, 0, width, height);
      return canvas.toDataURL("image/jpeg", quality);
    };

    let dataUrl = render(600, 0.55);
    if (dataUrl.length > 75000) {
      dataUrl = render(420, 0.45);
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(imageUrl);
  }
}
