import { PHOTO_RULES } from "./propertyOptions";

// Shrinks a phone photo (often 4000+ pixels, 5-10 MB) to a web-sized JPEG before upload.
// Redrawing the picture also removes hidden data stored inside photos, such as the GPS location.
// If the browser cannot do it, the original file is uploaded instead.
export async function prepareImageForUpload(file) {
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, PHOTO_RULES.maxSidePixels / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? blob : file;
  } catch {
    return file;
  }
}
