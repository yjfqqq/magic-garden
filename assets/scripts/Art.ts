import {
    Color, Graphics, Label, Layers, Node, Rect, Size, Sprite, SpriteFrame,
    Texture2D, UITransform, UIOpacity, Vec3, tween,
} from 'cc';

export type Tone = 'green' | 'gold' | 'cream' | 'red' | 'off';
export type Act = () => void;
type Hit = { x: number; y: number; w: number; h: number; go: Act };
export const W = 940, H = 1672;
export const INK = '#673716', MOSS = '#507825', HONEY = '#975226';
const buttonColors: Record<Tone, string[]> = {
    green: ['#50601a', '#679722', '#90bd35', '#cce869', '#ffffff'],
    gold: ['#9c591c', '#da841e', '#ffba38', '#ffe781', '#69360d'],
    cream: ['#ba823a', '#e9bd6c', '#ffedbf', '#fffbee', '#79411b'],
    red:   ['#8d391b', '#c45123', '#ed753f', '#ffb781', '#ffffff'],
    off:   ['#b59b74', '#c4ab83', '#e1d2b3', '#f6ecd1', '#826846'],
};

export function layer(parent: Node, name: string) {
    const n = new Node(name);
    n.layer = Layers.Enum.UI_2D;
    n.addComponent(UITransform).setContentSize(W, H);
    parent.addChild(n);
    return n;
}

function clear(parent: Node) {
    for (const child of parent.children.slice()) {
        child.removeFromParent();
        child.destroy();
    }
}

/** 坐标按美术稿左上角计算，只有这里负责转 Cocos 坐标。 */
export class Art {
    protected readonly world: Node;
    protected readonly landscape: Node;
    protected readonly plots: Node;
    protected readonly fixedArt: Node;
    readonly field: Node;
    private readonly effects: Node;
    private readonly worldEffects: Node;
    readonly dialog: Node;
    readonly notices: Node;
    private target: Node;
    private fieldHits: Hit[] = [];
    private dialogHits: Hit[] = [];
    private frames = new Map<string, SpriteFrame>();
    private atlases: Record<string, Texture2D>;
    private dismiss: Act | null = null;
    private bounds = 0;
    private lastNotice = 0;
    onTick: Act | null = null;

    constructor(readonly root: Node, textures: Record<string, Texture2D>) {
        this.atlases = textures;
        this.world = layer(root, 'Garden');
        this.landscape = layer(this.world, 'Landscape');
        this.plots = layer(this.world, 'Plots');
        // 连续照料时花圃会重绘，上一块地的动画应当继续播放。
        this.worldEffects = layer(this.world, 'PlotEffects');
        this.fixedArt = layer(root, 'FixedArt');
        this.field = layer(root, 'Controls');
        this.effects = layer(root, 'Effects');
        this.dialog = layer(root, 'Dialog');
        this.notices = layer(root, 'Notice');
        this.target = this.field;
    }

    dispose() {
        this.frames.forEach(f => f.destroy());
        this.frames.clear();
    }

    protected beginField() {
        this.target = this.field;
        this.fieldHits = [];
        clear(this.plots);
        clear(this.field);
    }
    protected drawPlots(active: boolean) { this.target = active ? this.plots : this.field; }
    protected endField() { this.target = this.dismiss ? this.dialog : this.field; }

    protected drawEffect(draw: Act, onPlot = false) {
        const previous = this.target;
        this.target = onPlot ? this.worldEffects : this.effects;
        try { draw(); } finally { this.target = previous; }
    }

    protected closePanel() {
        this.onTick = null;
        this.dismiss = null;
        clear(this.dialog);
        this.dialogHits = [];
        this.target = this.field;
    }

    // 交互只查询最上层窗口的按钮。换页时丢弃旧回调，避免一次触摸穿透到花圃。
    hit(x: number, y: number, w: number, h: number, go: Act) {
        const hits = this.target === this.field ? this.fieldHits : this.dialogHits;
        hits.push({ x, y, w, h, go });
    }

    protected overControl(x: number, y: number) {
        return this.fieldHits.some(t => Math.abs(x - t.x) <= t.w / 2 && Math.abs(y - t.y) <= t.h / 2);
    }

    tap(x: number, y: number) {
        if (x < 0 || y < 0 || x > W || y > H) {
            this.dismiss?.();
            return;
        }
        const hits = this.dismiss ? this.dialogHits : this.fieldHits;
        for (let i = hits.length - 1; i >= 0; i--) {
            const t = hits[i];
            if (Math.abs(t.x - x) <= t.w / 2 && Math.abs(t.y - y) <= t.h / 2) {
                t.go();
                return;
            }
        }
        if (this.dismiss && (x < 34 || x > W - 34 || Math.abs(y - H / 2) > this.bounds)) this.dismiss();
    }

    protected element(name: string, x: number, y: number, w: number, h: number) {
        const n = new Node(name);
        n.layer = Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w, h);
        n.setPosition(x - W / 2, H / 2 - y);
        this.target.addChild(n);
        return n;
    }

    text(str: string, x: number, y: number, size = 32, color = INK, width = 690, bold = true) {
        const n = this.element(str, x, y, width, Math.ceil(size * 1.58));
        const label = n.addComponent(Label);
        label.fontFamily = 'Microsoft YaHei, PingFang SC, sans-serif';
        label.fontSize = size;
        label.lineHeight = Math.ceil(size * 1.2);
        label.isBold = bold;
        label.horizontalAlign = Label.HorizontalAlign.CENTER;
        label.verticalAlign = Label.VerticalAlign.CENTER;
        label.overflow = Label.Overflow.SHRINK;
        label.enableWrapText = false;
        label.color = new Color().fromHEX(color);
        label.string = str;
        return label;
    }

    protected frame(key: string, frame = -1) {
        const name = key + frame;
        if (!this.frames.has(name)) {
            const tex = this.atlases[key], sf = new SpriteFrame();
            const rect = frame < 0 ? new Rect(0, 0, tex.width, tex.height)
                : new Rect(frame % 4 * 192, Math.floor(frame / 4) * 192, 192, 192);
            sf.reset({ texture: tex, rect, originalSize: new Size(rect.width, rect.height) });
            sf.packable = false;
            this.frames.set(name, sf);
        }
        return this.frames.get(name)!;
    }
    protected image(sf: SpriteFrame, x: number, y: number, w: number, h: number, name = 'Illustration') {
        const n = this.element(name, x, y, w, h);
        const sp = n.addComponent(Sprite);
        sp.sizeMode = Sprite.SizeMode.CUSTOM;
        sp.spriteFrame = sf;
        return sp;
    }
    item(id: number, x: number, y: number, size: number) {
        return this.image(this.frame('items', id), x, y, size, size, 'Item-' + id).node;
    }
    flower(f: number, x: number, y: number, size: number, silhouette = false) {
        const sp = this.image(this.frame('flora', f), x, y, size, size, 'Flower-' + f);
        if (silhouette) sp.color = new Color(79, 72, 46, 130);
        return sp.node;
    }

    protected paint(name: string, x: number, y: number, w: number, h: number) {
        return this.element(name, x, y, w, h).addComponent(Graphics);
    }

    protected round(g: Graphics, w: number, h: number, r: number, fill: string, dy = 0) {
        g.fillColor = new Color().fromHEX(fill);
        if (r) g.roundRect(-w / 2, -h / 2 + dy, w, h, Math.min(w / 2, h / 2, r));
        else g.rect(-w / 2, -h / 2 + dy, w, h);
        g.fill();
    }

    box(x: number, y: number, w: number, h: number) {
        const g = this.paint('Inset', x, y, w, h);
        this.round(g, w, h, 28, '#e9c790');
        this.round(g, w - 5, h - 5, 26, '#fff8df', -1);
    }

    button(str: string, x: number, y: number, w: number, go: Act, tone: Tone = 'green', h = 84) {
        const [rim, base, face, top, ink] = buttonColors[tone];
        const g = this.paint('Button-' + str, x, y, w, h);
        this.round(g, w, h, h / 2, rim, -2);
        this.round(g, w - 6, h - 6, h / 2, base, -1);
        this.round(g, w - 8, h - 13, h / 2, top, 4);
        this.round(g, w - 12, h - 18, h / 2, face, 2);
        const t = this.text(str, x, y - 2, Math.min(35, Math.round(h * .46)), ink, w - 24);
        if (ink === '#ffffff') {
            t.enableOutline = true;
            t.outlineWidth = 2;
            t.outlineColor = new Color().fromHEX(base);
        }
        if (tone !== 'off') this.hit(x, y, w, h + 8, go);
    }

    protected openPanel(title: string, height: number, icon: number, close: Act, back?: Act) {
        const opening = !this.dismiss;
        this.closePanel();
        this.target = this.dialog;
        this.dismiss = close;
        this.bounds = height / 2;
        const y = (H - height) / 2;
        this.round(this.paint('Shade', 470, 836, 8192, 4096), 8192, 4096, 0, '#1d231b9e');
        const paper = this.frame('panel');
        paper.insetTop = paper.insetBottom = paper.insetLeft = paper.insetRight = 286;
        const sp = this.image(paper, 470, 836, 1254, height / (900 / 1254), 'Parchment');
        sp.type = Sprite.Type.SLICED;
        sp.node.setScale(900 / 1254, 900 / 1254);
        const offset = Math.min(178, title.length * 25);
        this.item(icon, 423 - offset, y + 134, 112);
        this.text(title, 520, y + 134, 50, INK, Math.min(426, 2 * offset + 26));
        if (back) this.button('‹', 159, y + 142, 78, back, 'cream', 74);
        this.button('×', 782, y + 142, 78, close, 'red', 74);
        if (opening) {
            this.dialog.setScale(.97, .97);
            tween(this.dialog).to(.14, { scale: new Vec3(1, 1, 1) }, { easing: 'quadOut' }).start();
        }
        return y;
    }

    toast(msg: string) {
        const prior = this.target;
        clear(this.notices);
        this.target = this.notices;
        const w = Math.min(860, Math.max(310, 90 + msg.length * 34));
        this.round(this.paint('Toast', 470, 1438, w, 92), w, 92, 44, '#40260bea');
        this.text(msg, 470, 1437, 32, '#fff9d8', w - 46);
        this.target = prior;
        const opacity = this.notices.getComponent(UIOpacity) || this.notices.addComponent(UIOpacity);
        opacity.opacity = 255;
        const stamp = ++this.lastNotice;
        tween(this.notices).delay(1.55).call(() => {
            if (this.lastNotice === stamp) tween(opacity).to(.3, { opacity: 0 }).start();
        }).start();
    }
}
