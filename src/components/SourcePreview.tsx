import { useEffect, useRef } from "react";
import type { FaceTrackingFrame, SourceMode } from "../types/studio";

interface SourcePreviewProps {
  sourceMode: SourceMode;
  webcamVideoRef: React.RefObject<HTMLVideoElement | null>;
  demoActorCanvas: HTMLCanvasElement | null;
  frame: FaceTrackingFrame;
  mirrorWebcam: boolean;
}

export function SourcePreview({
  sourceMode,
  webcamVideoRef,
  demoActorCanvas,
  frame,
  mirrorWebcam,
}: SourcePreviewProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const latestRef = useRef({ sourceMode, demoActorCanvas, frame, mirrorWebcam });
  latestRef.current = { sourceMode, demoActorCanvas, frame, mirrorWebcam };

  useEffect(() => {
    let rafId = 0;

    const renderPreview = () => {
      const canvas = canvasRef.current;
      const ctx = canvas?.getContext("2d");
      if (canvas && ctx) {
        const {
          sourceMode: mode,
          demoActorCanvas: actor,
          frame: f,
          mirrorWebcam: mirrorCam,
        } = latestRef.current;
        const w = canvas.width;
        const h = canvas.height;
        ctx.clearRect(0, 0, w, h);

        if (mode === "webcam") {
          const video = webcamVideoRef.current;
          if (video && video.readyState >= 2 && video.videoWidth > 0) {
            ctx.save();
            if (mirrorCam) {
              ctx.translate(w, 0);
              ctx.scale(-1, 1);
            }
            ctx.drawImage(video, 0, 0, w, h);
            ctx.restore();
          }
        } else if (actor) {
          ctx.drawImage(actor, 0, 0, w, h);
        }

        const mirror = mode === "webcam" && mirrorCam;
        const drawBox = (
          box: { cx: number; cy: number; w: number; h: number },
          color: string,
          label: string
        ) => {
          const cx = mirror ? (1 - box.cx) * w : box.cx * w;
          const cy = box.cy * h;
          const bw = box.w * w;
          const bh = box.h * h;

          ctx.strokeStyle = color;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.ellipse(cx, cy, bw * 0.5, bh * 0.5, 0, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = color;
          ctx.font = '600 9px "JetBrains Mono", monospace';
          ctx.fillText(label, cx - bw * 0.5, cy - bh * 0.5 - 3);
        };

        if (f.detected) {
          drawBox(f.leftEye, "#F59E0B", "L-EYE");
          drawBox(f.rightEye, "#F59E0B", "R-EYE");
          drawBox(f.mouth, "#22C55E", "MOUTH");
        }
      }

      rafId = requestAnimationFrame(renderPreview);
    };

    rafId = requestAnimationFrame(renderPreview);
    return () => cancelAnimationFrame(rafId);
  }, [webcamVideoRef]);

  return (
    <div className="relative w-full aspect-[4/3] rounded-lg overflow-hidden bg-[#07090D] border border-white/10">
      <canvas ref={canvasRef} width={320} height={240} className="w-full h-full block" />
    </div>
  );
}
