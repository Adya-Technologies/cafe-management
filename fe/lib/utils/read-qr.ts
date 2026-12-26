import jsQR from 'jsqr';

// Phone photos are large; a QR is often easier to find once the photo is scaled down.
const SIZES = [1000, 600, 1600];

/** Reads the text inside a photo or screenshot of a QR code, or null when none is found. */
async function readQrImage(file: File): Promise<string | null> {
    const bitmap = await createImageBitmap(file);
    try {
        for (const size of SIZES) {
            const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height));
            const canvas = document.createElement('canvas');
            canvas.width = Math.max(1, Math.round(bitmap.width * scale));
            canvas.height = Math.max(1, Math.round(bitmap.height * scale));
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) return null;
            // Transparent PNGs would otherwise turn black.
            context.fillStyle = '#fff';
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
            const { data, width, height } = context.getImageData(0, 0, canvas.width, canvas.height);
            const found = jsQR(data, width, height);
            if (found?.data) return found.data;
        }
        return null;
    } finally {
        bitmap.close();
    }
}

/** As above, for the cafe's own payment QR. Throws a message the owner can act on. */
export async function readMerchantQrImage(file: File): Promise<string> {
    const text = await readQrImage(file).catch(() => null);
    if (!text) throw new Error('No QR code found in that picture. Try a clear, straight photo of the QR only.');
    return text;
}
