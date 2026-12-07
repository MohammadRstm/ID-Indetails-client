/** A length of time in seconds as people read a video's: 0:07, 2:05, 15:00. Rounded to the whole second; never negative. */
export function fmtClock(seconds: number): string {
    const whole = Number.isFinite(seconds) ? Math.max(0, Math.round(seconds)) : 0;
    return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}
