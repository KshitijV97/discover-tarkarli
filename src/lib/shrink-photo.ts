/** Browser only. Makes a phone photo small enough to send: at most 2400 px wide and about 3.5 MB. */
const MAX_WIDTH = 2400;
const MAX_BYTES = 3_500_000; // hosts commonly refuse requests over about 4.5 MB

export async function shrinkPhoto(file: File): Promise<Blob | null> {
  let picture: ImageBitmap;
  try {
    picture = await createImageBitmap(file); // applies the photo's own rotation
  } catch {
    return null; // not a picture this browser can open
  }
  try {
    const scale = Math.min(1, MAX_WIDTH / picture.width);
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(picture.width * scale);
    canvas.height = Math.round(picture.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.fillStyle = "white"; // JPEG has no transparency; without this a clear background turns black
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(picture, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.88, 0.7, 0.5]) {
      const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (blob && blob.size <= MAX_BYTES) return blob;
    }
    return null;
  } finally {
    picture.close();
  }
}
