import {
    _decorator, Component, EventTouch, input, Input, Label, ResolutionPolicy, resources, screen,
    Sprite, sys, Texture2D, UITransform, Vec3, view,
} from 'cc';
import { UI } from './UI';
import { Garden } from './Garden';
import { layer, W, H } from './Art';

const SAVE_KEY = 'magic-garden.v1';

@_decorator.ccclass('MagicGarden')
export class MagicGarden extends Component {
    private ui?: UI;
    private sinceTick = 0;
    private lastSave: string | null = null;

    onLoad() {
        this.resize();
        view.on('canvas-resize', this.resize, this);
        const loading = layer(this.node, 'Loading').addComponent(Label);
        loading.fontSize = 32;
        loading.string = '正在唤醒花园…';
        const textures: Record<string, Texture2D> = {};
        const paths = ['flora', 'items', 'panel', 'night', 'meadow', 'wildflowers', 'weeds'];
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
        input.on(Input.EventType.TOUCH_END, this.touch, this);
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

    private touch(e: EventTouch) {
        if (!this.ui) return;
        try {
            if (sys.localStorage.getItem(SAVE_KEY) !== this.lastSave) {
                this.ui.toast('其他窗口已更新进度，请刷新后再玩');
                return;
            }
        } catch { /* 无法访问存储时仍可在内存中游玩。 */ }
        const p = e.getUILocation();
        const local = this.node.getComponent(UITransform)!.convertToNodeSpaceAR(new Vec3(p.x, p.y, 0));
        this.ui.tap(local.x + W / 2, H / 2 - local.y);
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
        input.off(Input.EventType.TOUCH_END, this.touch, this);
        this.ui?.dispose();
    }
}
