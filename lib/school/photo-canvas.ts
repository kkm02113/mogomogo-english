import type { Rotation } from './photo-ocr';

const maxDecodedPixels = 32_000_000;
const maxWorkingEdge = 2400;

export async function openPhotoCanvas(file: File) {
  const image = await createImageBitmap(file, { imageOrientation: 'from-image' });
  if (!image.width || !image.height || image.width * image.height > maxDecodedPixels) {
    image.close();
    throw new Error('사진의 해상도가 너무 큽니다. 크기를 줄여 다시 올려 주세요.');
  }
  const scale = Math.min(1, maxWorkingEdge / Math.max(image.width, image.height));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) {
    image.close();
    throw new Error('이 브라우저에서 사진을 처리할 수 없습니다.');
  }
  return {
    rotate(rotation: Rotation) {
      const sideways = rotation === 90 || rotation === 270;
      canvas.width = sideways ? height : width;
      canvas.height = sideways ? width : height;
      context.fillStyle = '#fff';
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.translate(canvas.width / 2, canvas.height / 2);
      context.rotate((rotation * Math.PI) / 180);
      context.drawImage(image, -width / 2, -height / 2, width, height);
      return canvas;
    },
    close() {
      image.close();
      canvas.width = 0;
      canvas.height = 0;
    },
  };
}
