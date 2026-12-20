import React, { useEffect, useRef, useState } from 'react';
import { X, RotateCw, ZoomIn, ZoomOut, Check, Sparkles, Sliders } from 'lucide-react';

interface ImageCropModalProps {
  imageUrl: string;
  onClose: () => void;
  onSaveCropped: (croppedCloudinaryUrl: string) => void;
  getAuthHeaders: () => Promise<Record<string, string>>;
}

type AspectPreset = '1:1' | '4:3' | '4:5' | '16:9';

const ASPECT_RATIOS: Record<AspectPreset, number> = {
  '1:1': 1,
  '4:3': 4 / 3,
  '4:5': 4 / 5,
  '16:9': 16 / 9,
};

/** Interactive canvas image cropper & polish editor saving back into Cloudinary storage. */
const ImageCropModal: React.FC<ImageCropModalProps> = ({
  imageUrl,
  onClose,
  onSaveCropped,
  getAuthHeaders,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [loadedSrc, setLoadedSrc] = useState<string>('');
  const [loadingSrc, setLoadingSrc] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [saving, setSaving] = useState(false);

  const [aspect, setAspect] = useState<AspectPreset>('1:1');
  const [zoom, setZoom] = useState(1);
  const [offsetX, setOffsetX] = useState(0);
  const [offsetY, setOffsetY] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const [removeBgOnSave, setRemoveBgOnSave] = useState(false);

  // Ensure CORS-safe loading via Cloudinary first if the image is still external
  useEffect(() => {
    let cancelled = false;
    setLoadingSrc(true);
    setLoadError('');

    const prepareCorsImage = async () => {
      try {
        if (imageUrl.includes('res.cloudinary.com/') || imageUrl.startsWith('data:') || imageUrl.startsWith('blob:')) {
          if (!cancelled) {
            setLoadedSrc(imageUrl);
            setLoadingSrc(false);
          }
          return;
        }
        const headers = await getAuthHeaders();
        const res = await fetch('/api/importer/upload-image', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', ...headers },
          body: JSON.stringify({ imageUrl }),
        });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          throw new Error(data.error || 'Could not import external image into editable storage.');
        }
        if (!cancelled) {
          setLoadedSrc(data.url);
          setLoadingSrc(false);
        }
      } catch (err) {
        if (!cancelled) {
          setLoadError(err instanceof Error ? err.message : 'Unable to load image for cropping.');
          setLoadingSrc(false);
        }
      }
    };

    prepareCorsImage();
    return () => {
      cancelled = true;
    };
  }, [imageUrl, getAuthHeaders]);

  // Draw live preview whenever transform sliders change
  useEffect(() => {
    if (!loadedSrc) return;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      imgRef.current = img;
      drawCanvas();
    };
    img.onerror = () => {
      setLoadError('Browser could not decode this image for cropping.');
    };
    img.src = loadedSrc;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loadedSrc]);

  const drawCanvas = () => {
    const canvas = canvasRef.current;
    const img = imgRef.current;
    if (!canvas || !img) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const ratio = ASPECT_RATIOS[aspect];
    const targetW = 600;
    const targetH = Math.round(targetW / ratio);
    canvas.width = targetW;
    canvas.height = targetH;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetW, targetH);

    ctx.save();
    ctx.filter = `brightness(${brightness}%) contrast(${contrast}%)`;
    ctx.translate(targetW / 2 + offsetX * 2, targetH / 2 + offsetY * 2);
    ctx.rotate((rotation * Math.PI) / 180);

    const baseScale = Math.max(targetW / img.width, targetH / img.height);
    const drawW = img.width * baseScale * zoom;
    const drawH = img.height * baseScale * zoom;
    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  };

  useEffect(() => {
    drawCanvas();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aspect, zoom, offsetX, offsetY, rotation, brightness, contrast]);

  const handleApplyCrop = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    setSaving(true);
    setLoadError('');
    try {
      const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
      const headers = await getAuthHeaders();
      const res = await fetch('/api/importer/upload-image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          dataUrl,
          removeBackground: removeBgOnSave,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(data.error || 'Failed to save cropped image.');
      }
      onSaveCropped(data.url);
    } catch (err) {
      setLoadError(err instanceof Error ? err.message : 'Unable to save cropped image.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-md flex items-start sm:items-center justify-center p-2 sm:p-4 overflow-y-auto">
      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-white/15 rounded-2xl sm:rounded-3xl w-full max-w-2xl max-h-[94dvh] flex flex-col shadow-2xl overflow-hidden my-auto">
        <div className="shrink-0 p-4 sm:p-5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-3">
          <div>
            <h3 className="text-base sm:text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sliders size={18} className="text-violet-500 shrink-0" /> Crop &amp; Edit Product Photo
            </h3>
            <p className="text-xs text-slate-500 dark:text-gray-400">
              Frame, zoom, rotate, and save directly into your Cloudinary CDN storage.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close crop modal"
            className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 text-slate-500 dark:text-gray-300 shrink-0"
          >
            <X size={20} />
          </button>
        </div>

        <div className="p-4 sm:p-5 grid md:grid-cols-2 gap-4 sm:gap-6 items-start overflow-y-auto flex-1">
          <div className="bg-slate-100 dark:bg-black/40 rounded-2xl p-3 border border-slate-200 dark:border-white/10 flex items-center justify-center min-h-[210px] sm:min-h-[280px]">
            {loadingSrc ? (
              <p className="text-xs text-slate-500 dark:text-gray-400">Importing image into studio canvas...</p>
            ) : loadError ? (
              <p className="text-xs text-red-500 text-center px-3">{loadError}</p>
            ) : (
              <canvas
                ref={canvasRef}
                className="max-w-full max-h-[220px] sm:max-h-[300px] rounded-xl shadow-md object-contain"
              />
            )}
          </div>

          <div className="space-y-4">
            <div>
              <label className="block text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-gray-400 mb-1.5">
                Aspect Ratio
              </label>
              <div className="grid grid-cols-4 gap-1.5">
                {(['1:1', '4:3', '4:5', '16:9'] as AspectPreset[]).map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAspect(preset)}
                    className={`py-1.5 rounded-lg text-xs font-bold border transition-all ${
                      aspect === preset
                        ? 'bg-violet-600 text-white border-violet-600'
                        : 'border-slate-200 dark:border-white/15 text-slate-700 dark:text-gray-300'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="flex justify-between text-xs font-semibold text-slate-600 dark:text-gray-300 mb-1">
                <span className="inline-flex items-center gap-1"><ZoomIn size={13} /> Zoom</span>
                <span>{zoom.toFixed(2)}x</span>
              </div>
              <input
                type="range"
                min="0.6"
                max="2.5"
                step="0.05"
                value={zoom}
                onChange={(e) => setZoom(Number(e.target.value))}
                className="w-full accent-violet-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-gray-300 mb-1">
                  <span>Pan X</span>
                  <span>{offsetX}px</span>
                </div>
                <input
                  type="range"
                  min="-120"
                  max="120"
                  value={offsetX}
                  onChange={(e) => setOffsetX(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-gray-300 mb-1">
                  <span>Pan Y</span>
                  <span>{offsetY}px</span>
                </div>
                <input
                  type="range"
                  min="-120"
                  max="120"
                  value={offsetY}
                  onChange={(e) => setOffsetY(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-gray-300 mb-1">
                  <span>Brightness</span>
                  <span>{brightness}%</span>
                </div>
                <input
                  type="range"
                  min="70"
                  max="140"
                  value={brightness}
                  onChange={(e) => setBrightness(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
              <div>
                <div className="flex justify-between text-[11px] font-semibold text-slate-600 dark:text-gray-300 mb-1">
                  <span>Contrast</span>
                  <span>{contrast}%</span>
                </div>
                <input
                  type="range"
                  min="70"
                  max="140"
                  value={contrast}
                  onChange={(e) => setContrast(Number(e.target.value))}
                  className="w-full accent-violet-600"
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-700 dark:text-gray-200 hover:bg-slate-100 dark:hover:bg-white/10"
              >
                <RotateCw size={13} /> Rotate 90° ({rotation}°)
              </button>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffsetX(0);
                  setOffsetY(0);
                  setRotation(0);
                  setBrightness(100);
                  setContrast(100);
                }}
                className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500 hover:text-slate-900 dark:text-gray-400 dark:hover:text-white"
              >
                <ZoomOut size={13} /> Reset
              </button>
            </div>

            <label className="flex items-center gap-2 p-2.5 rounded-xl bg-violet-500/10 border border-violet-500/20 text-xs text-slate-700 dark:text-gray-200 cursor-pointer">
              <input
                type="checkbox"
                checked={removeBgOnSave}
                onChange={(e) => setRemoveBgOnSave(e.target.checked)}
                className="accent-violet-600 rounded"
              />
              <span className="inline-flex items-center gap-1 font-semibold">
                <Sparkles size={13} className="text-violet-500" /> Apply Cloudinary AI Background Removal (if enabled on plan)
              </span>
            </label>
          </div>
        </div>

        <div className="shrink-0 px-4 sm:px-5 py-3.5 sm:py-4 bg-slate-50 dark:bg-white/5 border-t border-slate-200/70 dark:border-white/10 flex flex-wrap justify-end gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 text-xs font-bold text-slate-600 dark:text-gray-300"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={loadingSrc || saving || Boolean(loadError)}
            onClick={handleApplyCrop}
            className="px-5 py-2 rounded-xl bg-gradient-to-r from-violet-600 to-cyan-500 text-white text-xs font-bold inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            <Check size={14} /> {saving ? 'Saving to CDN...' : 'Save Cropped Image'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ImageCropModal;
