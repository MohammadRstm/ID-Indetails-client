import { JPEG_QUALITY, MAX_EDGE, dataUrlToBlob, fitWithin } from "./editorRules";

/** Loads a picture the way the editor will, readable by a canvas (the content store has to allow the app's origin). It fails when the picture can't be reached or read. */
export function loadImage(url: string): Promise<HTMLImageElement> {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = "anonymous";
        image.onload = () => resolve(image);
        image.onerror = () => reject(new Error("The picture could not be loaded."));
        image.src = url;
    });
}

/**
 * The company logo as an address of the page's own (a `blob:`), so the editor can put it on a picture without
 * marking its canvas as one the browser may not read back. It fails when the logo can't be loaded.
 */
export async function logoAddress(url: string): Promise<string> {
    const image = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = image.naturalWidth;
    canvas.height = image.naturalHeight;
    canvas.getContext("2d")?.drawImage(image, 0, 0);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/png"));
    if (!blob) throw new Error("The logo could not be read.");
    return URL.createObjectURL(blob);
}

/** The editor's picture as a JPEG file of at most 4096 pixels on its longest side. One that is that already is sent as it is. */
export async function toJpegFile(dataUrl: string, width: number, height: number): Promise<Blob> {
    const fits = width > 0 && height > 0 && Math.max(width, height) <= MAX_EDGE;
    if (fits && dataUrl.startsWith("data:image/jpeg")) return dataUrlToBlob(dataUrl);
    const image = await loadImage(dataUrl);
    const size = fitWithin(image.naturalWidth, image.naturalHeight);
    const canvas = document.createElement("canvas");
    canvas.width = size.width;
    canvas.height = size.height;
    canvas.getContext("2d")?.drawImage(image, 0, 0, size.width, size.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", JPEG_QUALITY));
    if (!blob) throw new Error("The picture could not be prepared.");
    return blob;
}
