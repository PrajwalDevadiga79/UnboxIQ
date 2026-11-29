export interface VideoValidationResult {
  valid: boolean;
  durationSeconds: number;
  sizeMB: number;
  durationValid: boolean;
  sizeValid: boolean;
  error?: string;
  keyframes: string[];
}

export const MAX_VIDEO_DURATION_SECONDS = 90;
export const MAX_VIDEO_SIZE_MB = 250;

export async function processVideoFile(file: File): Promise<VideoValidationResult> {
  const sizeMB = file.size / (1024 * 1024);
  const sizeValid = sizeMB <= MAX_VIDEO_SIZE_MB;

  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;

    const fileUrl = URL.createObjectURL(file);
    video.src = fileUrl;

    video.onloadedmetadata = async () => {
      const durationSeconds = Math.round(video.duration);
      const durationValid = durationSeconds <= MAX_VIDEO_DURATION_SECONDS;

      try {
        const keyframeTimestamps = [
          Math.max(0.5, durationSeconds * 0.1),
          durationSeconds * 0.35,
          durationSeconds * 0.65,
          Math.min(durationSeconds - 0.5, durationSeconds * 0.9),
        ];

        const keyframes: string[] = [];

        for (const time of keyframeTimestamps) {
          const frame = await captureVideoFrame(video, time);
          keyframes.push(frame);
        }

        URL.revokeObjectURL(fileUrl);
        resolve({
          valid: durationValid && sizeValid,
          durationSeconds,
          sizeMB: Math.round(sizeMB * 10) / 10,
          durationValid,
          sizeValid,
          keyframes,
        });
      } catch (err) {
        URL.revokeObjectURL(fileUrl);
        resolve({
          valid: false,
          durationSeconds,
          sizeMB: Math.round(sizeMB * 10) / 10,
          durationValid,
          sizeValid,
          error: err instanceof Error ? err.message : 'Failed to extract keyframes',
          keyframes: [],
        });
      }
    };

    video.onerror = () => {
      URL.revokeObjectURL(fileUrl);
      resolve({
        valid: false,
        durationSeconds: 0,
        sizeMB: Math.round(sizeMB * 10) / 10,
        durationValid: false,
        sizeValid,
        error: 'Unsupported video format or corrupted file',
        keyframes: [],
      });
    };
  });
}

function captureVideoFrame(video: HTMLVideoElement, timeSeconds: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const seekHandler = () => {
      video.removeEventListener('seeked', seekHandler);
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(video.videoWidth || 640, 640);
        const aspect = (video.videoHeight || 480) / (video.videoWidth || 640);
        canvas.height = Math.round(canvas.width * aspect);

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          reject(new Error('Canvas context not available'));
          return;
        }

        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
        ctx.fillRect(0, canvas.height - 24, canvas.width, 24);
        ctx.font = '11px sans-serif';
        ctx.fillStyle = '#ffffff';
        ctx.fillText(`UnboxIQ Keyframe @ ${timeSeconds.toFixed(1)}s`, 8, canvas.height - 8);

        resolve(canvas.toDataURL('image/jpeg', 0.85));
      } catch (e) {
        reject(e);
      }
    };

    video.addEventListener('seeked', seekHandler);
    video.currentTime = Math.min(timeSeconds, video.duration || 1);
  });
}
