import { beforeEach, describe, expect, it, vi } from "vitest";
import { acquireMonitoringResources } from "./monitoringResources";

const mocks = vi.hoisted(() => ({
  native: vi.fn(), hasPermission: vi.fn(), requestPermission: vi.fn(),
  supported: vi.fn(), keepAwake: vi.fn(), allowSleep: vi.fn(),
}));
vi.mock("@capacitor/core", () => ({ Capacitor: { isNativePlatform: mocks.native } }));
vi.mock("capacitor-voice-recorder", () => ({ VoiceRecorder: {
  hasAudioRecordingPermission: mocks.hasPermission,
  requestAudioRecordingPermission: mocks.requestPermission,
} }));
vi.mock("@capacitor-community/keep-awake", () => ({ KeepAwake: {
  isSupported: mocks.supported, keepAwake: mocks.keepAwake, allowSleep: mocks.allowSleep,
} }));
const stop = vi.fn();
const getUserMedia = vi.fn();
beforeEach(() => {
  vi.resetAllMocks();
  mocks.native.mockReturnValue(true);
  mocks.hasPermission.mockResolvedValue({ value: true });
  mocks.requestPermission.mockResolvedValue({ value: true });
  mocks.supported.mockResolvedValue({ isSupported: true });
  mocks.keepAwake.mockResolvedValue(undefined);
  mocks.allowSleep.mockResolvedValue(undefined);
  getUserMedia.mockResolvedValue({ getTracks: () => [{ stop }] });
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia } });
});
describe("monitoring native resources", () => {
  it("requests denied microphone permission before capturing audio", async () => {
    mocks.hasPermission.mockResolvedValue({ value: false });
    mocks.requestPermission.mockResolvedValue({ value: false });
    await expect(acquireMonitoringResources(new AbortController().signal)).rejects.toMatchObject({ name: "NotAllowedError" });
    expect(getUserMedia).not.toHaveBeenCalled();
    expect(mocks.keepAwake).not.toHaveBeenCalled();
  });
  it("keeps the screen awake during monitoring and releases it exactly once on stop", async () => {
    const resources = await acquireMonitoringResources(new AbortController().signal);
    expect(mocks.keepAwake).toHaveBeenCalledTimes(1);
    expect(resources.screenAwake).toBe(true);
    resources.release();
    resources.release();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(mocks.allowSleep).toHaveBeenCalledTimes(1);
  });
  it("does not call native permission or screen plugins in a browser", async () => {
    mocks.native.mockReturnValue(false);
    const resources = await acquireMonitoringResources(new AbortController().signal);
    expect(getUserMedia).toHaveBeenCalledWith({ audio: true });
    expect(mocks.hasPermission).not.toHaveBeenCalled();
    expect(mocks.keepAwake).not.toHaveBeenCalled();
    resources.release();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("releases the microphone and wake lock when navigation cancels pending startup", async () => {
    const controller = new AbortController();
    mocks.keepAwake.mockImplementation(async () => { controller.abort(); });
    await expect(acquireMonitoringResources(controller.signal)).rejects.toMatchObject({ name: "AbortError" });
    expect(stop).toHaveBeenCalledTimes(1);
    expect(mocks.allowSleep).toHaveBeenCalledTimes(1);
  });
  it("continues microphone monitoring if screen-awake support fails", async () => {
    mocks.keepAwake.mockRejectedValue(new Error("Unavailable"));
    const resources = await acquireMonitoringResources(new AbortController().signal);
    expect(resources.screenAwake).toBe(false);
    resources.release();
    expect(stop).toHaveBeenCalledTimes(1);
  });
});