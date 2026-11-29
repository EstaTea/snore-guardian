import { Capacitor } from "@capacitor/core";
import { KeepAwake } from "@capacitor-community/keep-awake";
import { VoiceRecorder } from "capacitor-voice-recorder";

/** Native permission only; samples still go directly to the Web Audio analyser. */
export async function acquireMonitoringResources(signal: AbortSignal) {
  const checkCancelled = () => {
    if (signal.aborted) throw new DOMException("Monitoring cancelled", "AbortError");
  };
  checkCancelled();
  const native = Capacitor.isNativePlatform();
  if (native) {
    const permission = await VoiceRecorder.hasAudioRecordingPermission();
    checkCancelled();
    if (!permission.value) {
      const requested = await VoiceRecorder.requestAudioRecordingPermission();
      checkCancelled();
      if (!requested.value) throw new DOMException("Microphone permission denied", "NotAllowedError");
    }
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  let awake = false;
  let released = false;
  const release = () => {
    if (released) return;
    released = true;
    stream.getTracks().forEach((track) => track.stop());
    if (awake) void KeepAwake.allowSleep().catch(() => undefined);
  };
  let screenAwake = false;
  try {
    checkCancelled();
    if (native) {
      try {
        const supported = await KeepAwake.isSupported();
        checkCancelled();
        if (supported.isSupported) {
          await KeepAwake.keepAwake();
          awake = true;
          screenAwake = true;
        }
      } catch (error) {
        if (signal.aborted) throw error;
        // A wake-lock failure must not prevent microphone monitoring.
      }
    }
    checkCancelled();
    return { stream, release, screenAwake, native };
  } catch (error) {
    release();
    throw error;
  }
}