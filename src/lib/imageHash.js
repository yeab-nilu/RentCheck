// 64-bit difference hash. This is a lightweight screening signal, not proof of fraud.
export async function calculateDifferenceHash(imageBlob) {
  try {
    const bitmap = await createImageBitmap(imageBlob);
    const canvas = document.createElement("canvas");
    canvas.width = 9;
    canvas.height = 8;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) {
      bitmap.close();
      return null;
    }

    context.drawImage(bitmap, 0, 0, 9, 8);
    bitmap.close();

    const pixels = context.getImageData(0, 0, 9, 8).data;
    const gray = [];
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 9; x++) {
        const index = (y * 9 + x) * 4;
        gray.push(
          0.299 * pixels[index] +
          0.587 * pixels[index + 1] +
          0.114 * pixels[index + 2]
        );
      }
    }

    let bits = "";
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const index = y * 9 + x;
        bits += gray[index] > gray[index + 1] ? "1" : "0";
      }
    }

    return BigInt(`0b${bits}`).toString(16).padStart(16, "0");
  } catch {
    return null;
  }
}
