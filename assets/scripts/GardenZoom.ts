export type Point = { x: number; y: number };

export const MIN_ZOOM = 1, MAX_ZOOM = 2.5;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

// 坐标均为经过竖屏适配后的画布单位，向右、向下为正。手势与渲染共享同一套变换。
export class GardenZoom {
    scale = 1;
    x = 0;
    y = 0;
    private readonly width: number;
    private readonly height: number;
    private viewportHeight: number;
    private step?: { from: number; to: number; focus: Point; elapsed: number };

    constructor(width: number, height: number) {
        this.width = width;
        this.height = height;
        this.viewportHeight = height;
    }

    resize(visibleHeight: number) {
        this.stop();
        this.viewportHeight = Math.max(this.height, visibleHeight);
        this.limit();
    }

    private limit() {
        const maxX = this.width * (this.scale - 1) / 2;
        const maxY = this.viewportHeight * (this.scale - 1) / 2;
        this.x = clamp(this.x, -maxX, maxX);
        this.y = clamp(this.y, -maxY, maxY);
    }

    toWorld(x: number, y: number): Point {
        return {
            x: (x - this.x - this.width / 2) / this.scale + this.width / 2,
            y: (y - this.y - this.height / 2) / this.scale + this.height / 2,
        };
    }

    // 让旧双指中点下的景物跟到新中点，兼容等距双指拖动。
    private transform(scale: number, before: Point, after: Point) {
        const next = clamp(scale, MIN_ZOOM, MAX_ZOOM);
        const ratio = next / this.scale;
        this.x = after.x - this.width / 2 - (before.x - this.width / 2 - this.x) * ratio;
        this.y = after.y - this.height / 2 - (before.y - this.height / 2 - this.y) * ratio;
        this.scale = next;
        this.limit();
    }

    gesture(before: Point, after: Point, ratio = 1) {
        this.stop();
        this.transform(this.scale * ratio, before, after);
    }

    stop() { this.step = undefined; }

    // 连续滚轮输入累加到目标倍率，中途改用手势可立即接管。
    adjust(delta: number, focus: Point) {
        const to = delta === 0 ? MIN_ZOOM : clamp((this.step?.to ?? this.scale) + delta, MIN_ZOOM, MAX_ZOOM);
        this.step = { from: this.scale, to, focus, elapsed: 0 };
    }

    tick(dt: number) {
        const s = this.step;
        if (!s) return false;
        s.elapsed += dt;
        const u = Math.min(1, s.elapsed / .18);
        this.transform(s.to + (s.from - s.to) * (1 - u) ** 3, s.focus, s.focus);
        if (u === 1) this.stop();
        return true;
    }
}
