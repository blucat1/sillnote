import { limits, type Photo } from './model.ts';

type Dimensions = { width: number; height: number };
type ImageFormat = 'image/jpeg' | 'image/png' | 'image/webp';
type ImageHeader = Dimensions & { type: ImageFormat };

function bounded(header: ImageHeader): ImageHeader {
  if (
    header.width < 1 ||
    header.height < 1 ||
    header.width * header.height > 64_000_000 ||
    Math.max(header.width, header.height) > 32768
  ) {
    throw new Error('This image is too large to process. Resize it before attaching it.');
  }
  return header;
}

/** Read pixel dimensions before handing compressed bytes to a browser decoder. */
export function inspectImage(bytes: Uint8Array): ImageHeader {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const tag = (at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));
  if (
    bytes.length >= 33 &&
    bytes[0] === 0x89 &&
    tag(1) === 'PNG\r' &&
    bytes[5] === 10 &&
    bytes[6] === 26 &&
    bytes[7] === 10 &&
    view.getUint32(8) === 13 &&
    tag(12) === 'IHDR'
  ) {
    return bounded({ type: 'image/png', width: view.getUint32(16), height: view.getUint32(20) });
  }
  if (
    bytes.length >= 25 &&
    tag(0) === 'RIFF' &&
    tag(8) === 'WEBP' &&
    view.getUint32(4, true) + 8 === bytes.length
  ) {
    const chunk = tag(12);
    if (chunk === 'VP8X' && bytes.length >= 30) {
      if (bytes[20] & 2) throw new Error('Choose a still photo instead of an animated image.');
      const u24 = (n: number) => bytes[n] | (bytes[n + 1] << 8) | (bytes[n + 2] << 16);
      return bounded({ type: 'image/webp', width: u24(24) + 1, height: u24(27) + 1 });
    }
    if (chunk === 'VP8L' && bytes[20] === 0x2f) {
      const packed = view.getUint32(21, true);
      return bounded({
        type: 'image/webp',
        width: (packed & 0x3fff) + 1,
        height: ((packed >>> 14) & 0x3fff) + 1,
      });
    }
    if (
      chunk === 'VP8 ' &&
      bytes.length >= 30 &&
      bytes[23] === 0x9d &&
      bytes[24] === 1 &&
      bytes[25] === 0x2a
    ) {
      return bounded({
        type: 'image/webp',
        width: view.getUint16(26, true) & 0x3fff,
        height: view.getUint16(28, true) & 0x3fff,
      });
    }
  }
  if (bytes.length >= 16 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    for (let offset = 2; offset + 4 <= bytes.length;) {
      if (bytes[offset++] !== 0xff) break;
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xda || marker === 0xd9 || offset + 2 > bytes.length) break;
      const length = view.getUint16(offset);
      if (length < 2 || offset + length > bytes.length) break;
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker) && length >= 8) {
        return bounded({
          type: 'image/jpeg',
          height: view.getUint16(offset + 3),
          width: view.getUint16(offset + 5),
        });
      }
      offset += length;
    }
  }
  throw new Error('Choose a valid JPEG, PNG or WebP photo. Other file types cannot be attached.');
}

async function openImage(blob: Blob): Promise<{ image: HTMLImageElement; release: () => void }> {
  const url = URL.createObjectURL(blob);
  try {
    const image = new Image();
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () =>
        reject(new Error('This photo could not be decoded. Try exporting it as a JPEG.'));
      image.src = url;
    });
    return { image, release: () => URL.revokeObjectURL(url) };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

const jpegPrefix = 'data:image/jpeg;base64,';
const maxEncoded = Math.ceil(limits.storedPhotoBytes / 3) * 4;

export function checkPhotoData(value: unknown): asserts value is string {
  if (
    typeof value !== 'string' ||
    !value.startsWith(jpegPrefix) ||
    value.length > jpegPrefix.length + maxEncoded
  ) {
    throw new Error('The backup contains an unsupported or oversized photo.');
  }
}

/** Stored backups can only reference bounded, decodable JPEGs embedded locally. */
export async function validateEmbeddedPhoto(dataUrl: string): Promise<void> {
  checkPhotoData(dataUrl);
  const encoded = dataUrl.slice(jpegPrefix.length);
  if (!encoded.length || encoded.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(encoded))
    throw new Error('The backup contains an invalid photo.');
  const binary = atob(encoded);
  if (binary.length > limits.storedPhotoBytes)
    throw new Error('The backup contains an oversized photo.');
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
  const header = inspectImage(bytes);
  if (
    header.type !== 'image/jpeg' ||
    Math.max(header.width, header.height) > limits.photoEdge ||
    bytes[bytes.length - 2] !== 0xff ||
    bytes[bytes.length - 1] !== 0xd9
  )
    throw new Error('The backup contains an invalid photo.');
  const { image, release } = await openImage(new Blob([bytes], { type: header.type }));
  try {
    if (
      Math.max(image.naturalWidth, image.naturalHeight) > limits.photoEdge ||
      Math.min(image.naturalWidth, image.naturalHeight) < 1
    ) {
      throw new Error('The backup contains invalid image dimensions.');
    }
  } finally {
    release();
  }
}

function canvasBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) =>
    canvas.toBlob(
      (blob) =>
        blob?.type === 'image/jpeg'
          ? resolve(blob)
          : reject(new Error('Your browser could not save this photo as a JPEG.')),
      'image/jpeg',
      0.82,
    ),
  );
}

function dataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('The processed photo could not be read.'));
    reader.onload = () => resolve(String(reader.result));
    reader.readAsDataURL(blob);
  });
}

export async function preparePhoto(file: File): Promise<Photo> {
  if (file.size > limits.inputPhotoBytes || file.size === 0)
    throw new Error('Choose a photo up to 16 MiB.');
  const buffer = await file.arrayBuffer();
  const { type } = inspectImage(new Uint8Array(buffer));
  const { image, release } = await openImage(new Blob([buffer], { type }));
  try {
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Photo processing is unavailable in this browser.');
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    for (
      let edge = Math.min(limits.photoEdge, longest);
      edge >= 1;
      edge = Math.floor(edge * 0.75)
    ) {
      canvas.width = Math.max(1, Math.round((image.naturalWidth * edge) / longest));
      canvas.height = Math.max(1, Math.round((image.naturalHeight * edge) / longest));
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await canvasBlob(canvas);
      if (blob.size <= limits.storedPhotoBytes) {
        const stem = file.name
          .split(/[\\/]/)
          .pop()
          ?.replace(/\.[^.]*$/, '')
          .replaceAll(/\p{Cc}/gu, '')
          .trim()
          .slice(0, 110);
        return {
          id: crypto.randomUUID(),
          name: (stem || 'Room photo') + '.jpg',
          dataUrl: await dataUrl(blob),
        };
      }
    }
    throw new Error('The processed photo is still too large. Select a smaller image.');
  } finally {
    release();
  }
}
