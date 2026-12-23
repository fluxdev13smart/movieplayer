import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { bufferedAhead, useVideoBuffer, validBufferSeconds } from "./use-video-buffer";

function fixture() {
  const video = document.createElement("video");
  Object.defineProperty(video, "readyState", { configurable: true, value: 4 });
  Object.defineProperty(video, "buffered", { value: { length: 1, start: () => 0, end: () => 20 } });
  video.pause = vi.fn(); video.load = vi.fn(); video.play = vi.fn().mockResolvedValue(undefined);
  return { video, ref: { current: video } };
}
beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());
describe("timed preloading", () => {
  it.each([30, 60, 300, 75])("waits %s seconds while loading before playing", async seconds => {
    const { video, ref } = fixture();
    const request = { id: 1, seconds };
    const { result, unmount } = renderHook(() => useVideoBuffer(ref, "video.mp4", request));
    expect(video.pause).toHaveBeenCalled(); expect(video.preload).toBe("auto");
    expect(result.current.ahead).toBe(20);
    await act(async () => vi.advanceTimersByTime((seconds - 1) * 1000));
    expect(video.play).not.toHaveBeenCalled();
    await act(async () => vi.advanceTimersByTime(1000));
    expect(video.play).toHaveBeenCalledTimes(1);
    expect(result.current.active).toBe(false); unmount();
  });
  it("cancels without starting playback", async () => {
    const { video, ref } = fixture(); const request = { id: 1, seconds: 30 };
    const { result } = renderHook(() => useVideoBuffer(ref, "video.mp4", request));
    act(() => result.current.cancel());
    await act(async () => vi.advanceTimersByTime(60000));
    expect(video.play).not.toHaveBeenCalled(); expect(result.current.active).toBe(false);
  });
  it("waits for playable data if the timer expires first", async () => {
    const { video, ref } = fixture(); const request = { id: 1, seconds: 30 };
    Object.defineProperty(video, "readyState", { configurable: true, value: 1 });
    const { result } = renderHook(() => useVideoBuffer(ref, "video.mp4", request));
    await act(async () => vi.advanceTimersByTime(30000));
    expect(video.play).not.toHaveBeenCalled(); expect(result.current.active).toBe(true);
    Object.defineProperty(video, "readyState", { value: 4 });
    await act(async () => video.dispatchEvent(new Event("canplay")));
    expect(video.play).toHaveBeenCalledTimes(1);
  });
  it("clears the old countdown on a source change", async () => {
    const { video, ref } = fixture();
    const { rerender } = renderHook(({ url, request }) => useVideoBuffer(ref, url, request), { initialProps: { url: "one.mp4", request: { id: 1, seconds: 30 } } });
    rerender({ url: "two.mp4", request: null });
    await act(async () => vi.advanceTimersByTime(30000)); expect(video.play).not.toHaveBeenCalled();
  });
  it("rejects invalid custom durations", () => {
    for (const value of [0, -1, NaN, Infinity]) expect(validBufferSeconds(value)).toBe(false);
    expect(validBufferSeconds(75)).toBe(true);
  });
  it("reports only contiguous footage ahead of the current position", () => {
    const video = { currentTime: 12, buffered: { length: 2, start: (i: number) => [0, 10][i], end: (i: number) => [5, 25][i] } };
    expect(bufferedAhead(video)).toBe(13); video.currentTime = 7; expect(bufferedAhead(video)).toBe(0);
  });
});
