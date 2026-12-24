import type { VoiceFxMode } from "../types/studio";

export type SoundboardId =
  | "airhorn"
  | "scav"
  | "boom"
  | "extract"
  | "trombone"
  | "cash"
  | "flash"
  | "hype";

export interface SoundboardPad {
  id: SoundboardId;
  label: string;
  hotkey: string;
}

export interface MicDeviceOption {
  deviceId: string;
  label: string;
}

export const SOUNDBOARD_PADS: SoundboardPad[] = [
  { id: "airhorn", label: "Airhorn", hotkey: "Q" },
  { id: "boom", label: "Vine Boom", hotkey: "W" },
  { id: "scav", label: "Comms Ping", hotkey: "E" },
  { id: "extract", label: "Extract Beep", hotkey: "R" },
  { id: "cash", label: "Loot Ding", hotkey: "A" },
  { id: "trombone", label: "Fail Horn", hotkey: "S" },
  { id: "flash", label: "Flash Ring", hotkey: "D" },
  { id: "hype", label: "Clutch Chord", hotkey: "F" },
];

export class StudioAudioEngine {
  private ctx: AudioContext | null = null;
  private analyser: AnalyserNode | null = null;
  private micStream: MediaStream | null = null;
  private micSource: MediaStreamAudioSourceNode | null = null;
  private inputGainNode: GainNode | null = null;
  private monitorGain: GainNode | null = null;
  private recordGain: GainNode | null = null;
  private recordingDest: MediaStreamAudioDestinationNode | null = null;
  private fxFilter: BiquadFilterNode | null = null;
  private dataArray: Uint8Array<ArrayBuffer> | null = null;

  private monitorEnabled = false;
  private fxMode: VoiceFxMode = "off";
  private micGain = 1.0;
  private micMuted = false;
  private activeDeviceId = "";

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === "suspended") {
      void this.ctx.resume();
    }
    if (!this.recordingDest) {
      this.recordingDest = this.ctx.createMediaStreamDestination();
    }
    return this.ctx;
  }

  async listAudioInputs(): Promise<MicDeviceOption[]> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.enumerateDevices
    ) {
      return [];
    }
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      return devices
        .filter((d) => d.kind === "audioinput")
        .map((d, idx) => ({
          deviceId: d.deviceId,
          label: d.label || `Microphone ${idx + 1}`,
        }));
    } catch {
      return [];
    }
  }

  private formatMicError(err: unknown): Error {
    if (err instanceof DOMException) {
      if (err.name === "NotAllowedError" || err.name === "PermissionDeniedError") {
        return new Error(
          "Microphone permission denied. Allow microphone access in your browser site settings."
        );
      }
      if (err.name === "NotFoundError" || err.name === "DevicesNotFoundError") {
        return new Error("No microphone detected. Connect a microphone and try again.");
      }
      if (err.name === "NotReadableError" || err.name === "TrackStartError") {
        return new Error("Microphone is busy or used by another application.");
      }
      if (err.name === "OverconstrainedError") {
        return new Error("Selected microphone is unavailable. Switching back to default.");
      }
    }
    return err instanceof Error ? err : new Error("Could not access microphone.");
  }

  async startMic(deviceId?: string): Promise<void> {
    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      throw new Error("Microphone API is unavailable in this browser context.");
    }

    const ctx = this.ensureContext();
    if (ctx.state === "suspended") {
      await ctx.resume();
    }

    const targetDevice = deviceId ?? this.activeDeviceId;
    if (this.micStream) {
      if (!deviceId || deviceId === this.activeDeviceId) return;
      this.stopMic();
    }

    const audioConstraints: MediaTrackConstraints = {
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
      ...(targetDevice ? { deviceId: { exact: targetDevice } } : {}),
    };

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: audioConstraints });
    } catch (err) {
      // Fallback to default audio input if exact deviceId failed
      if (targetDevice) {
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            audio: {
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          });
        } catch (fallbackErr) {
          throw this.formatMicError(fallbackErr);
        }
      } else {
        throw this.formatMicError(err);
      }
    }

    const track = stream.getAudioTracks()[0];
    this.activeDeviceId = track?.getSettings().deviceId || targetDevice || "";

    this.micStream = stream;
    this.micSource = ctx.createMediaStreamSource(stream);

    this.inputGainNode = ctx.createGain();
    this.inputGainNode.gain.value = this.micMuted ? 0 : this.micGain;

    this.analyser = ctx.createAnalyser();
    this.analyser.fftSize = 256;
    this.analyser.smoothingTimeConstant = 0.65;

    this.fxFilter = ctx.createBiquadFilter();
    this.monitorGain = ctx.createGain();
    this.monitorGain.gain.value = this.monitorEnabled ? 0.85 : 0;

    this.recordGain = ctx.createGain();
    this.recordGain.gain.value = 1.0;

    this.micSource.connect(this.inputGainNode);
    this.inputGainNode.connect(this.analyser);
    this.inputGainNode.connect(this.fxFilter);
    this.fxFilter.connect(this.monitorGain);
    this.monitorGain.connect(ctx.destination);

    if (this.recordingDest) {
      this.fxFilter.connect(this.recordGain);
      this.recordGain.connect(this.recordingDest);
    }

    this.dataArray = new Uint8Array(new ArrayBuffer(this.analyser.frequencyBinCount));
    this.applyFxMode();
  }

  stopMic(): void {
    this.micStream?.getTracks().forEach((t) => t.stop());
    this.micStream = null;
    this.micSource?.disconnect();
    this.micSource = null;
    this.inputGainNode?.disconnect();
    this.inputGainNode = null;
    this.analyser?.disconnect();
    this.analyser = null;
    this.fxFilter?.disconnect();
    this.fxFilter = null;
    this.monitorGain?.disconnect();
    this.monitorGain = null;
    this.recordGain?.disconnect();
    this.recordGain = null;
    this.dataArray = null;
  }

  getActiveDeviceId(): string {
    return this.activeDeviceId;
  }

  getRecordingAudioTrack(): MediaStreamTrack | null {
    if (!this.micStream && !this.ctx) return null;
    const ctx = this.ensureContext();
    if (!this.recordingDest) {
      this.recordingDest = ctx.createMediaStreamDestination();
    }
    return this.recordingDest.stream.getAudioTracks()[0] ?? null;
  }

  setMicMuted(muted: boolean): void {
    this.micMuted = muted;
    if (this.inputGainNode && this.ctx) {
      this.inputGainNode.gain.setTargetAtTime(
        muted ? 0 : this.micGain,
        this.ctx.currentTime,
        0.02
      );
    }
  }

  setMicGain(gain: number): void {
    this.micGain = Math.max(0.2, Math.min(3.0, gain));
    if (this.inputGainNode && this.ctx && !this.micMuted) {
      this.inputGainNode.gain.setTargetAtTime(this.micGain, this.ctx.currentTime, 0.02);
    }
  }

  setMonitor(enabled: boolean): void {
    this.monitorEnabled = enabled;
    if (this.monitorGain && this.ctx) {
      this.monitorGain.gain.setTargetAtTime(enabled ? 0.85 : 0, this.ctx.currentTime, 0.03);
    }
  }

  setVoiceFx(mode: VoiceFxMode): void {
    this.fxMode = mode;
    this.applyFxMode();
  }

  private applyFxMode(): void {
    if (!this.fxFilter || !this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.fxMode === "radio") {
      this.fxFilter.type = "bandpass";
      this.fxFilter.frequency.setTargetAtTime(1450, now, 0.02);
      this.fxFilter.Q.setTargetAtTime(3.2, now, 0.02);
    } else if (this.fxMode === "peanut") {
      this.fxFilter.type = "highpass";
      this.fxFilter.frequency.setTargetAtTime(680, now, 0.02);
      this.fxFilter.Q.setTargetAtTime(2.5, now, 0.02);
    } else if (this.fxMode === "bass") {
      this.fxFilter.type = "lowpass";
      this.fxFilter.frequency.setTargetAtTime(340, now, 0.02);
      this.fxFilter.Q.setTargetAtTime(2.2, now, 0.02);
    } else {
      this.fxFilter.type = "allpass";
      this.fxFilter.frequency.setTargetAtTime(1000, now, 0.02);
      this.fxFilter.Q.setTargetAtTime(1, now, 0.02);
    }
  }

  sampleLevel(): { level: number; db: number } {
    if (!this.analyser || !this.dataArray || this.micMuted) {
      return { level: 0, db: -60 };
    }
    this.analyser.getByteTimeDomainData(this.dataArray);
    let sumSq = 0;
    for (let i = 0; i < this.dataArray.length; i++) {
      const v = (this.dataArray[i] - 128) / 128;
      sumSq += v * v;
    }
    const rms = Math.sqrt(sumSq / this.dataArray.length);
    const level = Math.min(1, rms * 4.5);
    const db = Math.max(-60, Math.round(20 * Math.log10(Math.max(1e-4, rms))));
    return { level, db };
  }

  private connectPadOutput(gain: GainNode): void {
    const ctx = this.ensureContext();
    gain.connect(ctx.destination);
    if (this.recordingDest) {
      gain.connect(this.recordingDest);
    }
  }

  playSound(id: SoundboardId): void {
    const ctx = this.ensureContext();
    const now = ctx.currentTime;

    if (id === "airhorn") {
      [440, 554.37, 659.25].forEach((freq) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(freq, now);
        osc.frequency.exponentialRampToValueAtTime(freq * 0.96, now + 0.55);
        gain.gain.setValueAtTime(0.14, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.58);
        osc.connect(gain);
        this.connectPadOutput(gain);
        osc.start(now);
        osc.stop(now + 0.6);
      });
    } else if (id === "boom") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(145, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.75);
      gain.gain.setValueAtTime(0.55, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.85);
      osc.connect(gain);
      this.connectPadOutput(gain);
      osc.start(now);
      osc.stop(now + 0.86);
    } else if (id === "scav") {
      [980, 1320].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        const t = now + idx * 0.08;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
        osc.connect(gain);
        this.connectPadOutput(gain);
        osc.start(t);
        osc.stop(t + 0.15);
      });
    } else if (id === "extract") {
      [0, 0.16, 0.32].forEach((offset, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        osc.frequency.setValueAtTime(idx === 2 ? 1760 : 880, now + offset);
        gain.gain.setValueAtTime(0.2, now + offset);
        gain.gain.exponentialRampToValueAtTime(0.001, now + offset + 0.12);
        osc.connect(gain);
        this.connectPadOutput(gain);
        osc.start(now + offset);
        osc.stop(now + offset + 0.13);
      });
    } else if (id === "cash") {
      [1318.5, 1975.5].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sine";
        const t = now + idx * 0.07;
        osc.frequency.setValueAtTime(f, t);
        gain.gain.setValueAtTime(0.22, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
        osc.connect(gain);
        this.connectPadOutput(gain);
        osc.start(t);
        osc.stop(t + 0.36);
      });
    } else if (id === "trombone") {
      [311.13, 293.66, 277.18, 261.63].forEach((f, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "sawtooth";
        const t = now + idx * 0.24;
        const dur = idx === 3 ? 0.55 : 0.2;
        osc.frequency.setValueAtTime(f, t);
        if (idx === 3) osc.frequency.linearRampToValueAtTime(f * 0.91, t + dur);
        gain.gain.setValueAtTime(0.14, t);
        gain.gain.exponentialRampToValueAtTime(0.001, t + dur);
        osc.connect(gain);
        this.connectPadOutput(gain);
        osc.start(t);
        osc.stop(t + dur + 0.02);
      });
    } else if (id === "flash") {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.setValueAtTime(3600, now);
      gain.gain.setValueAtTime(0.16, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);
      osc.connect(gain);
      this.connectPadOutput(gain);
      osc.start(now);
      osc.stop(now + 0.92);
    } else if (id === "hype") {
      [261.63, 329.63, 392.0, 523.25].forEach((f) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = "triangle";
        osc.frequency.setValueAtTime(f, now);
        gain.gain.setValueAtTime(0.15, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
        osc.connect(gain);
        this.connectPadOutput(gain);
        osc.start(now);
        osc.stop(now + 0.68);
      });
    }
  }

  dispose(): void {
    this.stopMic();
    this.recordingDest = null;
    void this.ctx?.close();
    this.ctx = null;
  }
}
