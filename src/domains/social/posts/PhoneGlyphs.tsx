/** The small outline glyphs a phone's apps show around a post (like, comment, send, save...), drawn for the preview only. */
const PATHS = {
    heart: '<path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z"/>',
    comment: '<path d="M20.5 11.6a8.4 8.4 0 0 1-12.3 7.4L3.6 20.4l1.4-4.4a8.4 8.4 0 1 1 15.5-4.4z"/>',
    send: '<path d="M21 3.5 10.4 13.9"/><path d="M21 3.5 14.4 20.5 10.4 13.9 3.5 10.3z"/>',
    save: '<path d="M6 3.8h12v16.7l-6-4.8-6 4.8z"/>',
    like: '<path d="M7.4 10.4v9.4H4.2v-9.4zM7.4 10.4l3.6-6.6c1.5 0 2.4 1.1 2.1 2.6l-.6 3h5.2a2 2 0 0 1 2 2.4l-1.3 6.2a2.2 2.2 0 0 1-2.2 1.8H7.4"/>',
    share: '<path d="M13.6 5.2 20.4 11.6l-6.8 6.4v-3.8c-4.6 0-7.6 1.4-10 4.8.8-5 3.6-9.4 10-10.2z"/>',
    reels: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.4"/><path d="M3.6 8.6h16.8M9 3.6l2.6 5M14.6 3.6l2.6 5"/><path d="m10.4 11.6 4.4 2.6-4.4 2.6z"/>',
    globe: '<circle cx="12" cy="12" r="8.4"/><path d="M3.6 12h16.8M12 3.6c2.4 2.6 3.4 5.4 3.4 8.4s-1 5.8-3.4 8.4c-2.4-2.6-3.4-5.4-3.4-8.4s1-5.8 3.4-8.4z"/>',
    back: '<path d="M15 4.6 7.6 12l7.4 7.4"/>',
    newPost: '<rect x="3.6" y="3.6" width="16.8" height="16.8" rx="4.4"/><path d="M12 8v8M8 12h8"/>',
    people: '<circle cx="9" cy="8.6" r="3.4"/><path d="M2.8 19.4c.7-3.2 3.2-5 6.2-5s5.5 1.8 6.2 5"/><path d="M15.4 5.4a3.2 3.2 0 0 1 0 6.4M17.6 14.6c1.8.6 3.1 2.2 3.6 4.8"/>',
    store: '<path d="M4.4 9.2 5.6 4.4h12.8l1.2 4.8a2.6 2.6 0 0 1-5.1.6 2.6 2.6 0 0 1-4.9 0 2.6 2.6 0 0 1-5.2-.6z"/><path d="M5.6 11.6v8h12.8v-8"/>',
} as const;

export type GlyphName = keyof typeof PATHS;

export function Glyph({ name, size = 22 }: { name: GlyphName; size?: number }) {
    return (
        <svg className="phone-glyph" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false"
            fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round"
            dangerouslySetInnerHTML={{ __html: PATHS[name] }} />
    );
}

/** The phone's status bar: the time on the left, signal, wi-fi and battery on the right. */
export function StatusBar() {
    return (
        <div className="phone-status" aria-hidden="true">
            <span>9:41</span>
            <span className="phone-status-icons">
                <svg width="17" height="11" viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx="1" /><rect x="4.5" y="5" width="3" height="6" rx="1" /><rect x="9" y="2.5" width="3" height="8.5" rx="1" /><rect x="13.5" y="0" width="3" height="11" rx="1" /></svg>
                <svg width="15" height="11" viewBox="0 0 15 11"><path d="M7.5 2.6c2.1 0 4 .8 5.4 2.1l1.2-1.2A9.3 9.3 0 0 0 7.5.9 9.3 9.3 0 0 0 .9 3.5l1.2 1.2a7.6 7.6 0 0 1 5.4-2.1zm0 3.3c1.2 0 2.3.4 3.1 1.2L11.8 6a6 6 0 0 0-8.6 0l1.2 1.1c.8-.8 1.9-1.2 3.1-1.2zm0 3.3L9.2 7.5a2.5 2.5 0 0 0-3.4 0z" /></svg>
                <svg width="25" height="12" viewBox="0 0 25 12"><rect x="0.5" y="0.5" width="21" height="11" rx="3.2" fill="none" stroke="currentColor" opacity=".4" /><rect x="2" y="2" width="18" height="8" rx="2" /><rect x="22.5" y="4" width="1.6" height="4" rx=".8" opacity=".4" /></svg>
            </span>
        </div>
    );
}
