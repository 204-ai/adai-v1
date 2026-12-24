// Lightness of images, read away from the page: a large picture takes 10 ms
// or more to decode. Message in: an address. Message out: { src, tone }, from
// 0 (black) to 1 (white), or null when the image cannot be read.
const SIDE = 12;
const canvas = new OffscreenCanvas(SIDE, SIDE);
const ctx = canvas.getContext('2d', { willReadFrequently: true });

async function read(src) {
  const response = await fetch(src);
  if (!response.ok) return null;
  const image = await createImageBitmap(await response.blob());
  ctx.fillStyle = '#0c0c0e';
  ctx.fillRect(0, 0, SIDE, SIDE);
  ctx.drawImage(image, 0, 0, SIDE, SIDE);
  image.close();
  const { data } = ctx.getImageData(0, 0, SIDE, SIDE);
  let sum = 0;
  for (let i = 0; i < data.length; i += 4) sum += data[i] * 0.2126 + data[i + 1] * 0.7152 + data[i + 2] * 0.0722;
  return sum / (SIDE * SIDE * 255);
}

// A few at a time: decoded, one picture can take 30 MB.
const waiting = [];
let busy = 0;
async function work() {
  if (busy >= 3 || !waiting.length) return;
  busy++;
  const src = waiting.shift();
  let tone = null;
  try {
    tone = await read(src);
  } catch {}
  postMessage({ src, tone });
  busy--;
  work();
}
onmessage = ({ data }) => {
  waiting.push(data);
  work();
};
