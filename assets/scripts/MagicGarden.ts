import {
    _decorator, Component, EventMouse, EventTouch, input, Input, Label, ResolutionPolicy, resources, screen,
    Sprite, sys, Texture2D, UITransform, Vec3, view,
} from 'cc';
import { UI } from './UI';
import { Garden } from './Garden';
import { layer, W, H } from './Art';
import type { Point } from './GardenZoom';

const SAVE_KEY = 'magic-garden.v1';

@_decorator.ccclass('MagicGarden')
export class MagicGarden extends Component {
    private ui?: UI;
    private sinceTick = 0;
    private lastSave: string | null = null;
    private fingers = new Map<number, Point>();
    private multiTouch = false;

    onLoad() {
        this.resize();
        view.on('canvas-resize', this.resize, this);
        const loading = layer(this.node, 'Loading').addComponent(Label);
        loading.fontSize = 32;
        loading.string = '正在唤醒花园…';
        const textures: Record<string, Texture2D> = {};
        const paths = ['flora', 'items', 'panel', 'night', 'meadow', 'wildflowers', 'weeds', 'care', 'clear-day', 'clear-night'];
        let remaining = paths.length;
        for (const name of paths) {
            resources.load('art/' + name + '/texture', Texture2D, (err, tex) => {
                if (!this.isValid) return;
                if (err || !tex) {
                    loading.string = '花园加载失败，请重新进入';
                    console.error(name, err);
                    return;
                }
                textures[name] = tex;
                if (--remaining === 0) {
                    loading.node.destroy();
                    this.startGarden(textures);
                }
            });
        }
    }

    private resize() {
        const {width, height} = screen.windowSize;
        const fitWidth = width / height < W / H;
        view.setDesignResolutionSize(W, H, fitWidth ? ResolutionPolicy.FIXED_WIDTH : ResolutionPolicy.FIXED_HEIGHT);
        this.ui?.resize();
    }

    private startGarden(textures: Record<string, Texture2D>) {
        let night = false;
        try {
            this.lastSave = sys.localStorage.getItem(SAVE_KEY);
            night = sys.localStorage.getItem(SAVE_KEY + '.night') === '1';
        } catch { /* 部分隐私浏览模式不提供持久存储。 */ }
        const garden = new Garden(this.lastSave);
        if (!this.lastSave) garden.welcomeGarden();
        const backdrop = this.node.getChildByName('GardenArt')!.getComponent(Sprite)!;
        this.ui = new UI(this.node, textures, backdrop, garden, night, () => this.save());
        if (garden.invalidSave) {
            try {
                sys.localStorage.setItem(SAVE_KEY + '.backup.' + Date.now(), this.lastSave!);
                this.ui.toast('旧存档异常，已备份并新建花园');
            } catch {
                this.ui.toast('无法备份旧存档，本次仅临时游玩');
                this.lastSave = null;
            }
        }
        this.save();
        input.on(Input.EventType.TOUCH_START, this.touch, this);
        input.on(Input.EventType.TOUCH_MOVE, this.touch, this);
        input.on(Input.EventType.TOUCH_END, this.touch, this);
        input.on(Input.EventType.TOUCH_CANCEL, this.touch, this);
        input.on(Input.EventType.MOUSE_MOVE, this.mouseMove, this);
        input.on(Input.EventType.MOUSE_WHEEL, this.wheel, this);
    }

    private save() {
        if (!this.ui) return;
        try {
            const latest = sys.localStorage.getItem(SAVE_KEY);
            if (latest !== this.lastSave) {
                this.ui.toast('其他窗口已更新进度，请刷新后再玩');
                return;
            }
            const current = this.ui.g.save();
            sys.localStorage.setItem(SAVE_KEY, current);
            this.lastSave = current;
            sys.localStorage.setItem(SAVE_KEY + '.night', this.ui.night ? '1' : '0');
        } catch {
            this.ui.toast('本机存储不可用，退出后进度将丢失');
        }
    }

    private localPoint(e: EventTouch | EventMouse) {
        const p = e.getUILocation();
        const local = this.node.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x, p.y, 0));
        return {x: local.x + W / 2, y: H / 2 - local.y};
    }

    private mouseMove(e: EventMouse) {
        if (!this.ui || this.fingers.size) return;
        const { x, y } = this.localPoint(e);
        this.ui.hover(x, y);
    }

    private wheel(e: EventMouse) {
        if (!this.fingers.size) this.ui?.wheel(this.localPoint(e), e.getScrollY());
    }

    private pinchPose() {
        const [a, b] = Array.from(this.fingers.values());
        return { midpoint: { x: (a.x+b.x)/2, y: (a.y+b.y)/2 }, distance: Math.max(24, Math.hypot(a.x-b.x, a.y-b.y)) };
    }

    private touch(e: EventTouch) {
        if (!this.ui) return;
        const id = e.getID() ?? 0;
        const point = this.localPoint(e);
        if (e.type === Input.EventType.TOUCH_START) {
            this.fingers.set(id, point);
            if (this.fingers.size > 1) {
                this.multiTouch = true;
                this.ui.cancelStroke();
            }
        } else if (!this.fingers.has(id)) return;
        else if (e.type === Input.EventType.TOUCH_MOVE) {
            const before = this.fingers.size === 2 ? this.pinchPose() : null;
            this.fingers.set(id, point);
            if (before) {
                const after = this.pinchPose();
                this.ui.pinch(before.midpoint, after.midpoint, after.distance / before.distance);
            }
        } else this.fingers.delete(id);
        // 捏合后依次抬起的手指不再参与本轮点击、照料或对话框操作。
        if (this.multiTouch) {
            if (!this.fingers.size) this.multiTouch = false;
            return;
        }
        if (e.type === Input.EventType.TOUCH_CANCEL) return this.ui.cancelStroke();
        try {
            if (sys.localStorage.getItem(SAVE_KEY) !== this.lastSave) {
                this.ui.cancelStroke();
                this.ui.toast('其他窗口已更新进度，请刷新后再玩');
                return;
            }
        } catch { /* 无法访问存储时仍可在内存中游玩。 */ }
        const { x, y } = point;
        if (e.type === Input.EventType.TOUCH_START) this.ui.beginStroke(x, y);
        else if (e.type === Input.EventType.TOUCH_MOVE) this.ui.moveStroke(x, y);
        else this.ui.endStroke(x, y);
    }

    update(dt: number) {
        if (!this.ui) return;
        this.ui.animate(dt);
        this.sinceTick += dt;
        if (this.sinceTick > .3) {
            this.sinceTick = 0;
            this.ui.tick();
        }
    }

    onDestroy() {
        view.off('canvas-resize', this.resize, this);
        input.off(Input.EventType.TOUCH_START, this.touch, this);
        input.off(Input.EventType.TOUCH_MOVE, this.touch, this);
        input.off(Input.EventType.TOUCH_END, this.touch, this);
        input.off(Input.EventType.TOUCH_CANCEL, this.touch, this);
        input.off(Input.EventType.MOUSE_MOVE, this.mouseMove, this);
        input.off(Input.EventType.MOUSE_WHEEL, this.wheel, this);
        this.ui?.dispose();
    }
}
