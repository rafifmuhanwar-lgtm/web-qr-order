import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import {
    X,
    RotateCcw,
    RotateCw,
    FlipHorizontal2,
    FlipVertical2,
    Check,
    RefreshCw,
    Crop,
} from 'lucide-react';
import Button from './Button';

const ASPECT_MAP = {
    free: { label: 'Bebas', ratio: null },
    '1:1': { label: '1:1', ratio: 1 },
    '4:3': { label: '4:3', ratio: 4 / 3 },
    '16:9': { label: '16:9', ratio: 16 / 9 },
    '3:1': { label: '3:1', ratio: 3 },
};

function clamp(val, min, max) {
    return Math.min(Math.max(val, min), max);
}

function getInitialCrop(imgW, imgH, aspectKey) {
    if (!imgW || !imgH) {
        return { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };
    }
    const targetRatio = ASPECT_MAP[aspectKey]?.ratio;
    if (!targetRatio) {
        return { x: 0.05, y: 0.05, width: 0.9, height: 0.9 };
    }

    let cropW;
    let cropH;
    if (imgW / imgH > targetRatio) {
        cropH = imgH * 0.9;
        cropW = cropH * targetRatio;
    } else {
        cropW = imgW * 0.9;
        cropH = cropW / targetRatio;
    }

    const w = clamp(cropW / imgW, 0.1, 1);
    const h = clamp(cropH / imgH, 0.1, 1);
    return {
        x: (1 - w) / 2,
        y: (1 - h) / 2,
        width: w,
        height: h,
    };
}

export default function ImageEditorModal({
    isOpen,
    file,
    onClose,
    onConfirm,
    title = 'Edit Foto',
    defaultAspect = '1:1',
    aspectOptions = ['free', '1:1', '4:3', '16:9'],
}) {
    const [sourceImage, setSourceImage] = useState(null);
    const [rotation, setRotation] = useState(0);
    const [flipH, setFlipH] = useState(false);
    const [flipV, setFlipV] = useState(false);
    const [aspectKey, setAspectKey] = useState(defaultAspect);
    const [crop, setCrop] = useState({ x: 0.05, y: 0.05, width: 0.9, height: 0.9 });
    const [processing, setProcessing] = useState(false);

    const previewCanvasRef = useRef(null);
    const stageRef = useRef(null);
    const dragStateRef = useRef(null);

    // Load file into HTMLImageElement when opened
    useEffect(() => {
        if (!isOpen || !file) {
            return undefined;
        }

        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        let active = true;

        img.onload = () => {
            if (!active) return;
            const w = img.naturalWidth || img.width;
            const h = img.naturalHeight || img.height;
            setSourceImage({ img, width: w, height: h });
            setRotation(0);
            setFlipH(false);
            setFlipV(false);
            setAspectKey(defaultAspect);
            setCrop(getInitialCrop(w, h, defaultAspect));
        };

        img.src = objectUrl;

        return () => {
            active = false;
            URL.revokeObjectURL(objectUrl);
            setSourceImage(null);
        };
    }, [isOpen, file, defaultAspect]);

    // Lock body scroll while open
    useEffect(() => {
        if (isOpen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isOpen]);

    const transformedDims = useMemo(() => {
        if (!sourceImage) return null;
        const swap = rotation === 90 || rotation === 270;
        return {
            width: swap ? sourceImage.height : sourceImage.width,
            height: swap ? sourceImage.width : sourceImage.height,
        };
    }, [sourceImage, rotation]);

    // Draw rotated & mirrored image onto preview canvas
    useEffect(() => {
        const canvas = previewCanvasRef.current;
        if (!canvas || !sourceImage || !transformedDims) return;

        canvas.width = transformedDims.width;
        canvas.height = transformedDims.height;

        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.save();
        ctx.translate(canvas.width / 2, canvas.height / 2);
        ctx.rotate((rotation * Math.PI) / 180);
        ctx.scale(flipH ? -1 : 1, flipV ? -1 : 1);
        ctx.drawImage(
            sourceImage.img,
            -sourceImage.width / 2,
            -sourceImage.height / 2,
            sourceImage.width,
            sourceImage.height
        );
        ctx.restore();
    }, [sourceImage, transformedDims, rotation, flipH, flipV]);

    const handleRotate = (delta) => {
        const nextRot = (rotation + delta + 360) % 360;
        setRotation(nextRot);
        if (sourceImage) {
            const swap = nextRot === 90 || nextRot === 270;
            const nextW = swap ? sourceImage.height : sourceImage.width;
            const nextH = swap ? sourceImage.width : sourceImage.height;
            setCrop(getInitialCrop(nextW, nextH, aspectKey));
        }
    };

    const handleAspectChange = (nextKey) => {
        setAspectKey(nextKey);
        if (transformedDims) {
            setCrop(getInitialCrop(transformedDims.width, transformedDims.height, nextKey));
        }
    };

    const handleReset = () => {
        setRotation(0);
        setFlipH(false);
        setFlipV(false);
        setAspectKey(defaultAspect);
        if (sourceImage) {
            setCrop(getInitialCrop(sourceImage.width, sourceImage.height, defaultAspect));
        }
    };

    // Pointer drag / resize logic
    const startDrag = useCallback((e, mode) => {
        e.preventDefault();
        e.stopPropagation();
        if (!stageRef.current) return;
        const rect = stageRef.current.getBoundingClientRect();
        if (!rect.width || !rect.height) return;

        dragStateRef.current = {
            mode,
            startX: e.clientX,
            startY: e.clientY,
            startCrop: { ...crop },
            rect,
        };
    }, [crop]);

    useEffect(() => {
        const handlePointerMove = (e) => {
            const drag = dragStateRef.current;
            if (!drag) return;

            const { mode, startX, startY, startCrop, rect } = drag;
            const targetRatio = ASPECT_MAP[aspectKey]?.ratio;

            if (mode === 'move') {
                const dx = (e.clientX - startX) / rect.width;
                const dy = (e.clientY - startY) / rect.height;
                setCrop({
                    x: clamp(startCrop.x + dx, 0, 1 - startCrop.width),
                    y: clamp(startCrop.y + dy, 0, 1 - startCrop.height),
                    width: startCrop.width,
                    height: startCrop.height,
                });
                return;
            }

            // Work in display pixels for exact aspect-ratio clamping
            const minPx = 36;
            const dxPx = e.clientX - startX;
            const dyPx = e.clientY - startY;

            let left = startCrop.x * rect.width;
            let top = startCrop.y * rect.height;
            let right = (startCrop.x + startCrop.width) * rect.width;
            let bottom = (startCrop.y + startCrop.height) * rect.height;

            if (!targetRatio) {
                if (mode.includes('w')) left = clamp(left + dxPx, 0, right - minPx);
                if (mode.includes('e')) right = clamp(right + dxPx, left + minPx, rect.width);
                if (mode.includes('n')) top = clamp(top + dyPx, 0, bottom - minPx);
                if (mode.includes('s')) bottom = clamp(bottom + dyPx, top + minPx, rect.height);
            } else {
                const anchorX = mode.includes('w') ? right : left;
                const anchorY = mode.includes('n') ? bottom : top;

                let rawW = mode.includes('w')
                    ? anchorX - clamp(left + dxPx, 0, anchorX - minPx)
                    : clamp(right + dxPx, anchorX + minPx, rect.width) - anchorX;
                let rawH = mode.includes('n')
                    ? anchorY - clamp(top + dyPx, 0, anchorY - minPx)
                    : clamp(bottom + dyPx, anchorY + minPx, rect.height) - anchorY;

                // Use dominant delta axis to compute locked dimensions
                if (Math.abs(dxPx) >= Math.abs(dyPx)) {
                    rawH = rawW / targetRatio;
                } else {
                    rawW = rawH * targetRatio;
                }

                // Clamp within available bounds from anchor
                const maxW = mode.includes('w') ? anchorX : rect.width - anchorX;
                const maxH = mode.includes('n') ? anchorY : rect.height - anchorY;

                if (rawW > maxW) {
                    rawW = maxW;
                    rawH = rawW / targetRatio;
                }
                if (rawH > maxH) {
                    rawH = maxH;
                    rawW = rawH * targetRatio;
                }

                const minW = Math.max(minPx, minPx * targetRatio);
                if (rawW < minW) {
                    rawW = minW;
                    rawH = rawW / targetRatio;
                }

                left = mode.includes('w') ? anchorX - rawW : anchorX;
                right = mode.includes('w') ? anchorX : anchorX + rawW;
                top = mode.includes('n') ? anchorY - rawH : anchorY;
                bottom = mode.includes('n') ? anchorY : anchorY + rawH;
            }

            setCrop({
                x: clamp(left / rect.width, 0, 1),
                y: clamp(top / rect.height, 0, 1),
                width: clamp((right - left) / rect.width, 0.05, 1),
                height: clamp((bottom - top) / rect.height, 0.05, 1),
            });
        };

        const handlePointerUp = () => {
            dragStateRef.current = null;
        };

        window.addEventListener('pointermove', handlePointerMove);
        window.addEventListener('pointerup', handlePointerUp);
        return () => {
            window.removeEventListener('pointermove', handlePointerMove);
            window.removeEventListener('pointerup', handlePointerUp);
        };
    }, [aspectKey]);

    const handleConfirm = async () => {
        const srcCanvas = previewCanvasRef.current;
        if (!srcCanvas || processing) return;

        setProcessing(true);
        try {
            const sx = Math.max(0, Math.round(crop.x * srcCanvas.width));
            const sy = Math.max(0, Math.round(crop.y * srcCanvas.height));
            const sw = Math.max(1, Math.min(srcCanvas.width - sx, Math.round(crop.width * srcCanvas.width)));
            const sh = Math.max(1, Math.min(srcCanvas.height - sy, Math.round(crop.height * srcCanvas.height)));

            const outCanvas = document.createElement('canvas');
            outCanvas.width = sw;
            outCanvas.height = sh;
            const ctx = outCanvas.getContext('2d');
            if (!ctx) throw new Error('Canvas context unavailable');

            ctx.imageSmoothingEnabled = true;
            ctx.imageSmoothingQuality = 'high';
            ctx.drawImage(srcCanvas, sx, sy, sw, sh, 0, 0, sw, sh);

            const originalName = file?.name || 'image.png';
            const dotIdx = originalName.lastIndexOf('.');
            const baseName = dotIdx !== -1 ? originalName.substring(0, dotIdx) : originalName;

            const blob = await new Promise((resolve) => {
                outCanvas.toBlob(
                    (b) => {
                        if (b) resolve(b);
                        else outCanvas.toBlob((png) => resolve(png), 'image/png');
                    },
                    'image/webp',
                    0.92
                );
            });

            if (!blob) throw new Error('Gagal memproses gambar');

            const ext = blob.type === 'image/png' ? 'png' : 'webp';
            const editedFile = new File([blob], `${baseName}_edited.${ext}`, {
                type: blob.type,
                lastModified: Date.now(),
            });

            await onConfirm(editedFile);
        } finally {
            setProcessing(false);
        }
    };

    if (!isOpen || !file) return null;

    return (
        <div className="fixed inset-0 z-[70] flex items-center justify-center p-3 sm:p-4">
            <div className="absolute inset-0 bg-slate-950/75 backdrop-blur-sm" onClick={onClose} />

            <div className="relative bg-white rounded-2xl shadow-2xl w-full max-w-2xl max-h-[94vh] flex flex-col overflow-hidden animate-fade-in">
                {/* Header */}
                <div className="flex items-center justify-between px-5 py-3.5 border-b border-border shrink-0">
                    <div className="flex items-center gap-2">
                        <Crop className="w-4 h-4 text-primary" />
                        <h3 className="text-base font-bold text-secondary">{title}</h3>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        disabled={processing}
                        className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-500 cursor-pointer"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Canvas Stage */}
                <div className="flex-1 min-h-0 bg-slate-900 p-4 flex items-center justify-center overflow-hidden select-none">
                    {transformedDims ? (
                        <div
                            ref={stageRef}
                            className="relative inline-block overflow-hidden rounded-lg shadow-lg touch-none"
                        >
                            <canvas
                                ref={previewCanvasRef}
                                className="max-w-full max-h-[46vh] w-auto h-auto block pointer-events-none"
                            />

                            {/* Dark overlay around crop box */}
                            <div
                                onPointerDown={(e) => startDrag(e, 'move')}
                                style={{
                                    left: `${crop.x * 100}%`,
                                    top: `${crop.y * 100}%`,
                                    width: `${crop.width * 100}%`,
                                    height: `${crop.height * 100}%`,
                                    boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.58)',
                                }}
                                className="absolute border-2 border-white cursor-move"
                            >
                                {/* Rule-of-thirds grid */}
                                <div className="absolute inset-0 pointer-events-none grid grid-cols-3 grid-rows-3">
                                    <div className="border-r border-b border-white/30" />
                                    <div className="border-r border-b border-white/30" />
                                    <div className="border-b border-white/30" />
                                    <div className="border-r border-b border-white/30" />
                                    <div className="border-r border-b border-white/30" />
                                    <div className="border-b border-white/30" />
                                    <div className="border-r border-white/30" />
                                    <div className="border-r border-white/30" />
                                    <div />
                                </div>

                                {/* Corner handles */}
                                <div
                                    onPointerDown={(e) => startDrag(e, 'nw')}
                                    className="absolute -top-2 -left-2 w-4 h-4 bg-white border-2 border-primary rounded-full cursor-nwse-resize shadow"
                                />
                                <div
                                    onPointerDown={(e) => startDrag(e, 'ne')}
                                    className="absolute -top-2 -right-2 w-4 h-4 bg-white border-2 border-primary rounded-full cursor-nesw-resize shadow"
                                />
                                <div
                                    onPointerDown={(e) => startDrag(e, 'sw')}
                                    className="absolute -bottom-2 -left-2 w-4 h-4 bg-white border-2 border-primary rounded-full cursor-nesw-resize shadow"
                                />
                                <div
                                    onPointerDown={(e) => startDrag(e, 'se')}
                                    className="absolute -bottom-2 -right-2 w-4 h-4 bg-white border-2 border-primary rounded-full cursor-nwse-resize shadow"
                                />
                            </div>
                        </div>
                    ) : (
                        <div className="py-16 text-slate-400 text-sm">Memuat gambar...</div>
                    )}
                </div>

                {/* Controls Toolbar */}
                <div className="p-4 border-t border-border bg-white space-y-3 shrink-0">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        {/* Transform Buttons: Rotate & Mirror */}
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                onClick={() => handleRotate(-90)}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                                title="Putar Kiri 90°"
                            >
                                <RotateCcw className="w-3.5 h-3.5" />
                                <span>Putar Kiri</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => handleRotate(90)}
                                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-border bg-slate-50 hover:bg-slate-100 text-xs font-medium text-slate-700 cursor-pointer"
                                title="Putar Kanan 90°"
                            >
                                <RotateCw className="w-3.5 h-3.5" />
                                <span>Putar Kanan</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setFlipH((prev) => !prev)}
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                                    flipH
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-border bg-slate-50 hover:bg-slate-100 text-slate-700'
                                }`}
                                title="Balik Horizontal (Mirror)"
                            >
                                <FlipHorizontal2 className="w-3.5 h-3.5" />
                                <span>Mirror H</span>
                            </button>
                            <button
                                type="button"
                                onClick={() => setFlipV((prev) => !prev)}
                                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                                    flipV
                                        ? 'border-primary bg-primary/10 text-primary'
                                        : 'border-border bg-slate-50 hover:bg-slate-100 text-slate-700'
                                }`}
                                title="Balik Vertikal (Mirror)"
                            >
                                <FlipVertical2 className="w-3.5 h-3.5" />
                                <span>Mirror V</span>
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleReset}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:bg-slate-100 cursor-pointer"
                        >
                            <RefreshCw className="w-3.5 h-3.5" />
                            <span>Reset</span>
                        </button>
                    </div>

                    {/* Aspect Ratio Presets */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-slate-100">
                        <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-xs font-medium text-slate-500 mr-1">Rasio Crop:</span>
                            {aspectOptions.map((key) => {
                                const opt = ASPECT_MAP[key];
                                if (!opt) return null;
                                const active = aspectKey === key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => handleAspectChange(key)}
                                        className={`px-2.5 py-1 rounded-lg text-xs font-semibold transition-colors cursor-pointer ${
                                            active
                                                ? 'bg-slate-900 text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        }`}
                                    >
                                        {opt.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center gap-2 ml-auto">
                            <Button variant="ghost" onClick={onClose} disabled={processing}>
                                Batal
                            </Button>
                            <Button onClick={handleConfirm} loading={processing}>
                                <Check className="w-4 h-4" />
                                Simpan & Upload
                            </Button>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
