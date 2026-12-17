import { Scenery } from './Scenery';
import { Color, Graphics, Mask, Node, Sprite, Texture2D, UITransform, Vec3, tween, view } from 'cc';
import { GardenZoom } from './GardenZoom';
import type { Point } from './GardenZoom';
import { INK, MOSS, HONEY, W, H } from './Art';
import { CareArt, careIndex, dropX, dropY, fertilizer, toolNames, toolX, toolY } from './CareArt';
import { FlowerMotion } from './FlowerMotion';
import type { Act } from './Art';
import { Garden, FLOWERS, RECIPES, RULES, flowerName } from './Garden';
import type { Crop, Result } from './Garden';
import { detail, journal, showcase } from './Collection';
import { friends, settings, chooseFriend } from './Social';

const phases = ['播种', '发芽', '花苗', '花蕾', '盛开'];
type Growth = { stage: number; opened: number; touched: number };
const hue = ['#fffbea','#66a9ff','#ff88ac','#be81f9','#fff9da','#ffc32b','#eae5f7','#66aeed','#ff6861','#ffcc36','#679aff','#b887ef'];
// 第一块扩建地在靠近小路的一侧，与木牌的位置相同。
const column = (i: number) => i < RULES.startPlots ? i % 4 : 3 - i % 4;
const cropPos = (i: number) => ({
    x: 559 + column(i) * 78 - Math.floor(i / 4) * 76,
    y: 631 + (column(i) + Math.floor(i / 4)) * 40,
});
// 反投影回菱形网格。划过时只按地块命中，避免旁边伸过来的花瓣抢走落点。
function plotAt(x: number, y: number) {
    const b = (y - 631) / 40;
    const u = Math.round((x - 559 + 76 * b) / 154);
    const v = Math.round((78 * b - x + 559) / 154);
    return u >= 0 && u < 4 && v >= 0 && v < 6 ? v * 4 + column(v * 4 + u) : -1;
}

// 根部相对单格中心或两格公共边的中点定位。沿几条接缝聚成片，留出低矮的空隙。
type Tuft = [atlas: 'weeds' | 'wildflowers', frame: number, dx: number, dy: number, size: number, flip?: boolean];
const groundCover: [anchor: number | [number, number], tufts: Tuft[]][] = [
    [12, [['weeds', 2, -32, 5, 48], ['weeds', 3, -18, 17, 50], ['wildflowers', 6, 17, 15, 90]]],
    [13, [['weeds', 1, -33, -2, 43], ['wildflowers', 9, -21, 10, 82], ['weeds', 7, 20, 15, 47]]],
    [14, [['weeds', 3, 27, -5, 43], ['weeds', 0, -34, 8, 60, true], ['weeds', 5, -11, 15, 46]]],
    [15, [['wildflowers', 10, -27, -5, 78], ['weeds', 4, -31, 5, 57], ['wildflowers', 8, 7, 17, 86]]],

    [16, [['weeds', 7, 24, -11, 54], ['weeds', 5, 31, 4, 54, true], ['weeds', 6, -32, 7, 49]]],
    [17, [['weeds', 4, -20, -11, 60], ['weeds', 2, -32, 3, 63, true], ['wildflowers', 4, -15, 14, 93]]],
    [18, [['weeds', 1, 19, -12, 55], ['weeds', 6, 31, -1, 57], ['wildflowers', 7, 4, 10, 107], ['weeds', 3, -24, 17, 45]]],
    [19, [['weeds', 7, 23, -10, 72], ['weeds', 3, 38, 1, 45, true], ['weeds', 5, -32, 3, 56]]],

    [20, [['weeds', 0, 17, -10, 66, true], ['wildflowers', 5, 24, 7, 96], ['weeds', 3, -26, 15, 42], ['weeds', 7, 1, 23, 48]]],
    [21, [['weeds', 3, -30, 1, 68], ['weeds', 1, 27, 9, 51, true], ['wildflowers', 1, 19, 17, 78, true]]],
    [22, [['wildflowers', 4, -22, -8, 89], ['weeds', 2, -32, 7, 78], ['weeds', 5, 29, 12, 52], ['weeds', 7, -20, 19, 55]]],
    [23, [['weeds', 0, -17, -13, 59], ['weeds', 4, 28, -5, 76, true], ['wildflowers', 0, 13, 10, 110], ['weeds', 6, -26, 15, 57]]],

    [[15, 19], [['weeds', 6, 1, 0, 50, true], ['weeds', 5, -17, 7, 50], ['weeds', 7, 1, 11, 43]]],
    [[19, 23], [['weeds', 2, 2, -4, 58, true], ['weeds', 0, 18, 5, 66], ['weeds', 3, 31, 11, 46]]],
    [[22, 23], [['weeds', 5, -10, -2, 55], ['weeds', 6, 9, 7, 66, true]]],
    [[18, 22], [['weeds', 0, -6, 6, 56], ['weeds', 7, 18, 8, 49]]],
    [[14, 18], [['weeds', 4, -12, 1, 59], ['weeds', 3, 10, 4, 61]]],
    [[17, 18], [['weeds', 5, -8, -6, 52, true], ['weeds', 6, 5, 4, 55]]],
    [[13, 17], [['weeds', 0, -10, 4, 46], ['weeds', 7, 8, 8, 52]]],
    [[17, 21], [['weeds', 6, 12, -5, 61], ['weeds', 3, -2, 6, 56]]],
    [[21, 22], [['weeds', 6, -11, 1, 54], ['weeds', 1, 6, 8, 47, true]]],
    [[20, 21], [['weeds', 5, 8, 5, 51], ['weeds', 7, 22, 10, 41]]],
    [[16, 20], [['weeds', 2, 3, -4, 69, true], ['weeds', 4, -9, 3, 60], ['weeds', 3, 17, 6, 55]]],
];

// 共用草丛在任意一侧开垦时消失。所有根部统一排序，前排矮草可以遮住后排高草的根。
const coverLayers: { plot: number, atlas: Tuft[0], frame: number, x: number, y: number, size: number, flip?: boolean }[] = [];
for (const [anchor, tufts] of groundCover) {
    const [a, b] = typeof anchor === 'number' ? [anchor, anchor] : anchor;
    const from = cropPos(a), to = cropPos(b);
    for (const [atlas, frame, dx, dy, size, flip] of tufts) {
        coverLayers.push({
            plot: Math.min(a, b), atlas, frame, size, flip,
            x: (from.x + to.x) / 2 + dx, y: (from.y + to.y) / 2 + dy,
        });
    }
}
coverLayers.sort((a, b) => a.y - b.y);

function duration(s: number) {
    const min = FLOWERS[s].duration / 60000;
    return min < 60 ? min + ' 分钟' : min / 60 + ' 小时';
}

function clock(ms: number) {
    const n = Math.ceil(ms / 1000);
    const pair = (v: number) => (v < 10 ? '0' : '') + v;
    return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60].map(pair).join(':');
}

export class UI extends CareArt {
    private visiting = 0;
    private scenery: Scenery;
    private wing?: Node;
    private elapsed = 0;
    private stars: Node[] = [];
    private plants: { motion: FlowerMotion; growth?: Growth }[] = [];
    private featured?: FlowerMotion;
    private growth = new WeakMap<Crop, Growth>();
    private pollen: { node: Node; phase: number; x: number; y: number }[] = [];
    private stages = '';
    private selected = -1;
    private zoom = new GardenZoom(W, H);
    private pan?: { start: Point; last: Point; active: boolean; fixed: boolean };
    private stroke?: { tool: number; fromBar: boolean; start: Point; last: Point; moving: boolean; seen: Set<number> };

    constructor(root: Node, textures: Record<string, Texture2D>, backdrop: Sprite,
        readonly g: Garden, public night: boolean, private save: Act) {
        super(root, textures);
        this.scenery = new Scenery(backdrop, this.frame('night'), this.frame('meadow'),
            this.frame('clear-day'), this.frame('clear-night'), this.landscape, this.fixedArt);
        this.zoom.resize(view.getVisibleSize().height);
        this.scenery.update(night);
        this.render();
    }

    dispose() {
        this.scenery.dispose();
        super.dispose();
    }

    resize() {
        this.cancelStroke();
        this.zoom.resize(view.getVisibleSize().height);
        this.scenery.update(this.night);
        this.render();
    }

    private get owner() { return this.g.player(this.visiting) || this.g.me; }

    home() {
        this.selected = -1;
        this.visiting = 0;
        this.closePanel();
        this.render();
    }

    visit(id: number) {
        if (this.g.me.friends.indexOf(id) < 0) return;
        this.selected = -1;
        this.visiting = id;
        this.closePanel();
        this.render();
    }

    toggleNight() {
        this.night = !this.night;
        this.scenery.update(this.night);
        this.save();
        this.closePanel();
        this.render();
    }

    panel(title: string, height: number, icon: number, back?: Act) {
        if (this.selected >= 0) this.selectTool(-1);
        return this.openPanel(title, height, icon, () => this.closePanel(), back);
    }

    protected closePanel() {
        this.featured = undefined;
        super.closePanel();
    }

    run(result: Result, next?: Act) {
        if (result.ok) {
            this.render();
            if (next) next();
            else this.closePanel();
        }
        this.toast(result.msg);
        if (result.ok) this.save();
    }

    animate(dt: number) {
        if (this.zoom.tick(dt)) this.syncZoom();
        this.elapsed += Math.min(dt, .1);
        const t = this.elapsed;
        this.featured?.update(t);
        for (const { motion, growth } of this.plants) {
            const age = growth ? t - growth.opened : Infinity;
            const touch = growth ? t - growth.touched : Infinity;
            const impulse = touch < 1.2 ? Math.sin(touch * 15) * Math.exp(-touch * 3.2) : 0;
            const open = age < 1 ? 1 - .79 * Math.exp(-age * 5.6) * Math.cos(age * 6.2) : 1;
            motion.update(t, impulse, open);
        }
        for (const dust of this.pollen) {
            const life = (t / 3.6 + dust.phase) % 1;
            const a = Math.sin(life * Math.PI);
            dust.node.setPosition(dust.x + 15 * life + 6 * Math.sin(t * 2.3 + dust.phase * 33), dust.y + 54 * life);
            dust.node.setScale(a, a, 1);
        }
        if (this.wing) {
            this.wing.setPosition(-144 + 63 * Math.sin(t * .8), 836 - this.scenery.screenY(1156) + 32 * Math.sin(1.5 * t), 0);
            this.wing.setScale(.77 + Math.cos(t * 13) * .23, 1);
            this.wing.angle = Math.sin(t * 2) * 15;
        }
        this.stars.forEach((n, i) => {
            const pulse = .5 + .5 * Math.sin(t * 2.85 + i * 2.4);
            const v = .18 + pulse * pulse * .9;
            n.setScale(v, v);
            n.angle = 23 * pulse - 11;
        });
    }

    tick() {
        if (this.stateKey() !== this.stages) this.render();
        this.onTick?.();
    }

    private stateKey() {
        return this.owner.plots.map(c => c ? this.g.stage(c) : '-').join('');
    }

    private render() {
        this.beginField();
        this.notices.setPosition(0, 1438 - this.scenery.screenY(1438));
        this.stars = [];
        this.plants = [];
        this.pollen = [];
        this.stages = this.stateKey();
        const me = this.g.me, p = this.owner;
        if (p.id !== 1001) {
            const g = this.paint('Town', 244, 80, 151, 48);
            this.round(g, 151, 48, 7, '#fff0c8');
            this.text(p.name + '花园', 244, 79, 34, '#446020', 150);
        }
        this.text('Lv.' + (1 + Math.floor(p.xp / 100)), 368, 72, 22, '#ffffed', 58);
        const progress = p.xp % 100 * 2.06;
        if (progress) {
            const bar = this.paint('Experience', 173 + progress / 2, 117, progress, 14);
            this.round(bar, progress, 14, 7, '#86ae2c');
            this.round(bar, progress, 6, 3, '#bedd50', 3);
        }
        if (this.g.count(p) === 12) this.item(15, 94, 30, 94);
        this.text(String(me.coins), 857, 198, 33, INK, 98);
        this.item(2, 779, 270, 62);
        this.text(this.g.count(p) + '/12', 855, 270, 30, INK, 103);
        this.hit(224, 86, 412, 140, () => this.profile());
        this.hit(93, 218, 114, 122, () => this.toggleNight());
        this.hit(93, 340, 115, 117, () => this.shareCard());
        this.hit(833, 195, 185, 72, () => this.shop());
        this.hit(833, 268, 185, 69, () => this.visiting ? friends(this) : journal(this));
        this.hit(875, 350, 102, 90, () => this.shop());
        this.hit(875, 444, 104, 96, () => settings(this));
        for (const [label, y] of [['昼夜',259], ['分享',373]] as const) {
            const title = this.text(label, 93, y, 28, '#fffce2', 100);
            title.enableOutline = true;
            title.outlineColor = new Color(96, 53, 24);
            title.outlineWidth = 4;
        }

        this.drawPlots(true);
        if (this.night) {
            for (const [x,y] of [[545,86],[674,190],[208,272],[94,463],[820,992],[635,1146],[445,1240],[198,1068],[393,554]]) {
                this.star(x, y, 11);
            }
        }
        for (const { plot, atlas, frame, x, y, size, flip } of coverLayers) {
            if (plot < p.plots.length) continue;
            const tuft = this.image(this.frame(atlas, frame), x, y, size, size, 'GroundCover');
            tuft.node.getComponent(UITransform)!.setAnchorPoint(.5, atlas === 'weeds' ? 14 / 192 : .36);
            if (flip) tuft.node.setScale(-1, 1, 1);
            if (this.night) tuft.color = new Color(146, 195, 244);
        }
        // 同一对角线上的花圃深度相同，按画面从远到近绘制。
        const targets = this.targets(this.selected);
        if (!targets.size) {
            this.selected = -1;
            this.hideCursor();
        }
        const ids = Array.from({length: RULES.maxPlots}, (_, i) => i).sort((a,b) => cropPos(a).y - cropPos(b).y);
        for (const i of ids) {
            if (i >= p.plots.length) continue;
            const { x, y } = cropPos(i);
            if (i >= RULES.startPlots) this.soil(x,y);
            const c = p.plots[i];
            if (c) {
                this.plotState(c, this.g, x, y, targets.has(i));
                this.plantArt(c, x, y);
                this.symptoms(c, this.g, x, y);
            }
        }
        if (p.plots.length < RULES.maxPlots) {
            const {x,y} = cropPos(p.plots.length);
            this.item(0, x, y - 28, 78);
        }

        // 菱形网格采用一次逆投影命中，花朵高出地块的部分也可点击。
        this.fieldTap = (x,y) => {
            if (p.plots.length < RULES.maxPlots) {
                const lock=cropPos(p.plots.length);
                if (Math.abs(x-lock.x)<33 && Math.abs(y-lock.y+28)<38) {
                    this.expand();
                    return true;
                }
            }
            for (let i = ids.length - 1; i >= 0; i--) {
                const k = ids[i], pos = cropPos(k), plant = p.plots[k];
                if (plant && this.g.stage(plant) >= 3 && Math.hypot((x - pos.x) * 1.15, y - pos.y + 31) < 41) {
                    this.plot(k);
                    return true;
                }
            }
            const i = plotAt(x, y);
            if (i >= 0) {
                this.plot(i);
                return true;
            }
            return false;
        };

        this.wing = this.flower(15, 326, 1160, 83);
        p.display.forEach((f, i) => {
            if (f === -1) return;
            const x = 449 + i * 127;
            const shadow=this.paint('PotShadow',x+7,1160,97,23);
            shadow.fillColor=new Color(52,55,7,84);
            shadow.ellipse(0,0,48,11); shadow.fill();
            const pot=this.item(14, x, 1124, 94);
            const blossom = this.element('PottedFlower', 470, 836, 192, 192);
            blossom.parent = pot;
            blossom.setPosition(0, 19);
            blossom.setScale(112 / 192, 112 / 192, 1);
            this.plants.push({ motion: new FlowerMotion(blossom, this.frame('flora', f), f, x, 1105) });
        });
        this.drawPlots(false);
        if (this.visiting) {
            this.item(13, 109, 1377, 83);
            this.text('返回花园', 249, 1375, 34, INK, 192);
            this.button('拜访中  ·  ' + p.name + '    回家', 469, 395, 405, () => this.home(), 'cream', 75);
            this.hit(227,1377,390,110, () => this.home());
        } else {
            const s = me.track;
            if (s >= 0) this.flower(s * 2, 114, 1374, 76);
            else this.item(8, 114, 1374, 73);
            const title = s < 0 ? '追踪配方' : FLOWERS[s].name + '   ' + this.g.progress(s) + '/8';
            this.text(title,251,1376,32,INK,196);
            this.hit(227,1376,398,110, () => this.recipe());
        }
        this.item(3, 845, 1360, 100);
        const bagLabel = this.text('背包', 845, 1422, 30, '#fff9df', 112);
        bagLabel.enableOutline = true;
        bagLabel.outlineWidth = 4;
        bagLabel.outlineColor = new Color(103, 58, 20);
        this.hit(845,1376,131,158, () => this.bag());
        if (this.g.speed > 1) {
            this.round(this.paint('Quick', 261, 165, 159, 43),159,43,22,'#445822cf');
            this.text('生长 ×60',261,165,26,'#fff8bd',145);
            this.hit(261,165,174,60, () => settings(this));
        }
        this.hit(131,1592,263,160, () => this.visiting ? this.home() : this.profile());
        this.hit(366,1592,202,160, () => journal(this));
        this.hit(573,1585,205,174, () => this.recipe());
        this.hit(807,1592,259,160, () => friends(this));
        this.careBar(this.selected, me.fertilizer, !!this.visiting, targets.size, () => this.selectTool(-1));
        for (const layer of [this.plots, this.field]) {
            for (const child of layer.children) {
                const {x,y}=child.position;
                child.setPosition(x,836-this.scenery.screenY(836-y));
            }
        }
        this.syncZoom();
        this.endField();
    }

    private syncZoom() {
        const z = this.zoom;
        this.world.setScale(z.scale, z.scale, 1);
        this.world.setPosition(z.x, -z.y);
    }

    wheel(point: Point, dy: number) {
        if (this.dialog.children.length || !dy || this.overToolbar(point.x, point.y)) return;
        this.cancelStroke();
        this.zoom.adjust(Math.max(-.25, Math.min(.25, dy / 2400)), point);
    }

    pinch(before: Point, after: Point, ratio: number) {
        if (this.dialog.children.length) return;
        this.zoom.gesture(before, after, ratio);
        this.syncZoom();
    }

    private gardenPoint(x: number, screenY: number) {
        const pos = this.zoom.toWorld(x, screenY);
        return {x: pos.x, y: this.scenery.designY(pos.y)};
    }

    private fieldTap: (x:number,y:number)=>boolean = () => false;
    tap(x: number, y: number) {
        if (this.dialog.children.length) return super.tap(x, y);
        const fixedY = this.scenery.designY(y);
        if (this.overControl(x, fixedY)) return super.tap(x, fixedY);
        if (this.selected >= 0) this.selectTool(-1);
        const p = this.gardenPoint(x, y);
        if (p.y > 545 && p.y < 1002 && this.fieldTap(p.x,p.y)) return;
        if (Math.abs(p.x-318) <= 107 && Math.abs(p.y-467) <= 120) return this.shop();
        if (Math.abs(p.x-753) <= 110 && Math.abs(p.y-477) <= 129) return this.recipe();
        if (Math.abs(p.y-1094) <= 84 && this.owner.display.some((f,i) => f >= 0 && Math.abs(p.x-449-i*127) <= 60)) {
            this.visiting ? friends(this) : showcase(this);
        }
    }

    private star(x: number, y: number, size: number) {
        const g = this.paint('Starlight', x,y,size*2,size*2);
        for (const [r, color] of [[1,'#ffe067'],[.7,'#ffffeb']] as [number,string][]) {
            g.fillColor = new Color().fromHEX(color);
            for (let i = 0; i < 8; i++) {
                const a = i * Math.PI / 4, rad = size * r * (i % 2 ? .28 : 1);
                const px = Math.sin(a) * rad, py = Math.cos(a) * rad;
                if (i) g.lineTo(px,py); else g.moveTo(px,py);
            }
            g.close();
            g.fill();
        }
        this.stars.push(g.node);
    }

    // 用原画的一块空土做菱形遮罩，使扩建地块和日夜背景保留相同的纹理。
    private soil(x: number, y: number) {
        const tile=this.element('Soil',x,y,140,80);
        const mask=tile.addComponent(Mask);
        mask.type=Mask.Type.GRAPHICS_STENCIL;
        const g=tile.getComponent(Graphics)!;
        g.clear();
        g.moveTo(-60,7);
        g.lineTo(-13,32); g.quadraticCurveTo(0,40,13,32);
        g.lineTo(60,7); g.quadraticCurveTo(76,0,60,-7);
        g.lineTo(13,-32); g.quadraticCurveTo(0,-40,-13,-32);
        g.lineTo(-60,-7); g.quadraticCurveTo(-76,0,-60,7); g.close(); g.fill();
        const art=this.image(this.scenery.soil(this.night),470,836,140,80);
        art.node.parent=tile;
    }

    // 大图与花圃使用同一套关节。只让当前展示的花活动，图标与列表保持静止。
    showFlower(f: number, x: number, y: number, size: number, reveal = false) {
        const base = this.element('FeaturedFlower', x, y + size * 90 / 192, 192, 192);
        const scale = size / 192;
        base.setScale(scale, scale, 1);
        if (reveal) {
            base.setScale(scale * .42, scale * .42, 1);
            tween(base).to(.4, {scale: new Vec3(scale, scale, 1)}, {easing: 'backOut'}).start();
        }
        this.featured = new FlowerMotion(base, this.frame('flora', f), f, x, y);
        this.featured.update(this.elapsed);
    }

    private plantArt(c: Crop, x: number, y: number) {
        const stage = this.g.stage(c);
        let growth = this.growth.get(c);
        if (!growth) {
            growth = { stage, opened: -Infinity, touched: -Infinity };
            this.growth.set(c, growth);
        }
        if (stage > growth.stage) growth.opened = this.elapsed;
        growth.stage = stage;
        const g = this.paint('Roots',x,y+6,74,25);
        g.fillColor = new Color(74,28,9,105);
        g.ellipse(1,0,stage<2 ? 20:34,stage<2?6:11); g.fill();
        if (!stage) {
            g.fillColor = new Color(255,204,87);
            g.ellipse(0,6,9,6); g.fill();
            return;
        }
        const size = [0,60,69,71,95][stage];
        const f = stage < 4 ? 11 + stage : c.f;
        const base = this.element('GrowingFlower', x, y + 8, 192, 192);
        base.setScale(size / 192, size / 192, 1);
        const motion = new FlowerMotion(base, this.frame('flora', f), f, x, y);
        this.plants.push({ motion, growth });
        if (stage === 3) {
            const dot = this.paint('BudColor',x+27,y-33,20,20);
            this.round(dot,20,20,10,'#fff5cd');
            this.round(dot,15,15,8,hue[c.f]);
        }
        if (stage === 4) {
            this.star(x-37,y-49,13);
            this.star(x+32,y-20,10);
            for (let j = 0; j < 3; j++) {
                const dust = this.paint('Pollen', 470, 836, 12, 12);
                this.round(dust, 10, 10, 5, this.night ? '#7dceff55' : '#ffd75855');
                this.round(dust, 5, 5, 3, this.night ? '#d6ffff' : '#fffcca');
                dust.node.parent = base;
                const phase = ((x * 3 + y * 7) % 109) / 109 + j / 3;
                this.pollen.push({ node: dust.node, phase, x: (j - 1) * 73, y: 78 + j * 23 });
            }
        }
    }

    private expand() {
        if (this.visiting) return this.toast('只能在自己的花园开垦');
        const p = this.g.me;
        const y = this.panel('开垦花圃', 694, 6);
        this.item(0, 470, y + 308, 164);
        this.text('已开垦 ' + p.plots.length + ' / 24 块    ·    金币 ' + p.coins, 470,y+425,34,MOSS);
        this.button('开垦下一块  ·  ' + RULES.plotPrice + ' 金币',470,y+534,502,() => this.run(this.g.expand()));
    }

    private plot(i: number) {
        const p = this.owner;
        if (i >= p.plots.length) return this.expand();
        const c = p.plots[i];
        if (!c) {
            if (this.visiting) return this.toast('好友的空地，等主人来播种');
            return this.pickSeed(i);
        }
        const stage = this.g.stage(c), ripe = stage === 4, bud = stage === 3;
        const mine = !this.visiting, boost = mine && this.g.canBoost(i);
        const y = this.panel('第 ' + (i+1) + ' 块花圃', ripe ? 785 : 1000, ripe ? 10 : 5);
        if (!stage) this.item(4,263,y+350,224);
        else this.showFlower(stage >= 3 ? c.f : 11 + stage,263,y+350,228);
        const refresh = () => this.plot(i);
        this.text(stage >= 3 ? flowerName(c.f) : FLOWERS[c.s].name,598,y+256,40,INK,406);
        this.text(phases[stage] + '期  ·  ' + (ripe ? '可收获 ' : '预计收获 ') + this.g.yieldOf(c) + ' 朵',
            598,y+326,31,MOSS,400);
        const status = () => ripe ? (c.picked ? '本轮已被采走 1 朵' : '已盛开，不会枯萎')
            : clock(this.g.remaining(c)/this.g.speed) + (this.g.speed > 1 ? '  ×60' : '') + ' 后盛开';
        const timer = this.text(status(),598,y+393,31,HONEY,405);
        this.onTick = () => {
            if (stage !== this.g.stage(c)) refresh();
            else timer.string = status();
        };
        if (ripe) {
            const check = mine ? null : this.g.canPick(p.id,i);
            this.text(mine ? (p.lit[c.f] ? '收获后进入背包，可用于合成或赠送' : '首次收获会永久点亮这条花谱')
                : (check!.ok ? '本次采花后，主人少收 1 朵' : check!.msg),470,y+507,31,HONEY);
            this.button(mine ? '收获  ×' + this.g.yieldOf(c) : check!.ok ? '采一朵' : '暂不可采',470,y+614,414,() => {
                if (!mine) this.run(this.g.pick(p.id,i));
                else this.harvest(i);
            }, mine || check!.ok ? 'green' : 'off',92);
            return;
        }
        const minutes = FLOWERS[c.s].duration / 600000;
        this.text(mine ? '施肥可省 ' + minutes + ' 分钟，每阶段一次，剩余 ' + p.fertilizer + ' 袋'
            : '帮好友浇水、除草或除虫，每项多收 1 朵',470,y+486,29,HONEY);
        toolNames.forEach((action, tool) => {
            const x = 209 + tool * 174;
            this.careIcon(tool, x, y+577, 103);
            if (tool === fertilizer) {
                const can = mine && this.g.canFertilize(c);
                const title = !mine ? '仅主人' : !can ? '已施肥' : p.fertilizer ? '施肥' : '买肥料';
                this.button(title, x, y+681, 160, () => p.fertilizer ?
                    this.run(this.g.fertilize(i, p.id), refresh) : this.shop(), can ? 'gold' : 'off', 74);
                return;
            }
            const k = careIndex[tool], can = this.g.needsCare(c, k);
            const title = can ? action + ' +1' : c.care[k] ? '已' + action : k === 1 ? '无草' : '无虫';
            this.button(title, x, y+681, 160, () => this.run(this.g.care(i,k,p.id), refresh), can ? 'green' : 'off', 74);
        });
        if (boost) {
            this.button('新手成长法术  ·  立即盛开',470,y+828,524,() => this.run(this.g.boost(i),refresh),'gold');
        } else if (mine && bud && !c.dyed) {
            const free = p.free[c.s], can = free || p.dye;
            this.text(free ? '将优先使用本品种的免费染色机会' : '染色剂剩余 ' + p.dye + ' 瓶  ·  每株限染一次',
                470,y+779,29,HONEY);
            this.button(can ? '染成' + FLOWERS[c.s].colors[(c.f ^ 1) % 2] + (free ? '  ·  免费' : '  ·  用 1 瓶') : '去买染色剂',
                470,y+861,478,() => can ? this.run(this.g.dye(i),refresh) : this.shop(),'gold',79);
        } else {
            this.text(!mine ? '你完成的照料会记在好友的花园动态里' :
                c.dyed ? '染色完成，本轮花色已确定' : '花蕾期才会揭晓花色，届时可以染色',470,y+820,31,MOSS);
        }
    }

    private harvest(i: number) {
        const r = this.g.harvest(i);
        if (!r.ok || !r.isNew) return this.run(r);
        const f = r.f!, s = Math.floor(f/2), next = s === 3 || s === 4 ? 5 : s === 2 ? 4 : 3;
        this.render();
        this.save();
        const full = this.g.count() === 12;
        const y = this.panel(full ? '花海守护者' : '点亮花谱', 1018, full ? 15 : 2);
        this.showFlower(f,470,y+356,277,true);
        this.text(flowerName(f) + '  ×' + r.n,470,y+535,44,MOSS);
        this.text('「' + FLOWERS[s].meanings[f%2] + '」',470,y+598,32,HONEY);
        if (full) {
            this.text('集齐 12 种花色，获得星光花冠和纪念称号！',470,y+700,30,INK);
        } else {
            const recipe = RECIPES[next - 3];
            this.text('下一朵  ·  ' + FLOWERS[next].name,470,y+686,34,INK);
            this.text(recipe.materials.map(flowerName).join('、') + '各 4 朵',470,y+738,30,HONEY);
        }
        this.button('放入观赏位',301,y+852,293,() => showcase(this,f),'cream');
        this.button(full ? '欣赏花谱' : '查看配方',638,y+852,291,() => full ? journal(this) : this.recipe(next));
    }

    private targets(tool: number) {
        const result = new Set<number>();
        if (tool < 0 || (tool === fertilizer && (this.visiting || !this.g.me.fertilizer))) return result;
        this.owner.plots.forEach((c, i) => {
            if (c && (tool === fertilizer ? this.g.canFertilize(c) : this.g.needsCare(c, careIndex[tool]))) {
                result.add(i);
            }
        });
        return result;
    }

    private selectTool(tool: number) {
        this.hideCursor();
        if (tool === fertilizer && !this.visiting && !this.g.me.fertilizer) return this.shop();
        if (tool >= 0 && !this.targets(tool).size) {
            this.toast(tool === fertilizer && this.visiting ? '施肥由花园主人操作' :
                ['花圃暂时都不缺水', '这个阶段没有可施肥的花', '花圃里暂时没有杂草', '花圃里暂时没有害虫'][tool]);
            tool = -1;
        }
        this.selected = tool;
        this.render();
    }

    private toolPlotAt(tool: number, x: number, y: number) {
        // 贴近边角的水滴有时会超出菱形，点到水滴本身也能浇到正确的地块。
        if (tool === 0) {
            const i = plotAt(x - dropX, y - dropY);
            const c = this.owner.plots[i];
            if (c && this.g.needsCare(c, 0)) {
                const pos = cropPos(i);
                if (Math.abs(x - pos.x - dropX) <= 16 && Math.abs(y - pos.y - dropY + 2) <= 21) return i;
            }
        }
        return plotAt(x, y);
    }

    private toolSlot(x: number, y: number) {
        return Math.abs(y - toolY) < 76 ? toolX.findIndex(tx => Math.abs(x - tx) < 80) : -1;
    }

    private overToolbar(x: number, screenY: number) {
        const y = this.scenery.designY(screenY);
        return this.toolSlot(x, y) >= 0 || this.overControl(x, y);
    }

    beginStroke(x: number, screenY: number) {
        this.cancelStroke();
        const start = {x, y: screenY};
        const fixedY = this.scenery.designY(screenY);
        if (this.dialog.children.length || this.overControl(x, fixedY)) {
            this.pan = {start, last: start, active: false, fixed: true};
            return;
        }
        this.zoom.stop();
        const slot = this.toolSlot(x, fixedY);
        const fromBar = slot >= 0;
        const p = this.gardenPoint(x, screenY);
        if (!fromBar && (this.selected < 0 || this.toolPlotAt(this.selected, p.x, p.y) < 0)) {
            this.pan = {start, last: start, active: false, fixed: false};
            return;
        }
        this.stroke = { tool: fromBar ? slot : this.selected, fromBar, start, last: start, moving: false, seen: new Set() };
    }

    hover(x: number, screenY: number) {
        const p = this.gardenPoint(x, screenY);
        if (this.selected >= 0 && !this.dialog.children.length && !this.overToolbar(x, screenY)
            && this.toolPlotAt(this.selected, p.x, p.y) >= 0) {
            this.showCursor(this.selected, x, screenY);
        } else this.hideCursor();
    }

    moveStroke(screenX: number, screenY: number) {
        if (this.pan) {
            const pan = this.pan;
            if (!pan.active && Math.hypot(screenX-pan.start.x,screenY-pan.start.y) < 16) return;
            pan.active = true;
            if (pan.fixed) return;
            const point = {x: screenX, y: screenY};
            this.zoom.gesture(pan.last, point);
            this.syncZoom();
            pan.last = point;
            return;
        }
        const s = this.stroke;
        if (!s) return;
        if (!s.moving) {
            if (Math.hypot(screenX - s.start.x, screenY - s.start.y) < 14) return;
            s.moving = true;
            if (s.fromBar) this.selectTool(s.tool);
        }
        if (this.selected !== s.tool) return;
        this.showCursor(s.tool, screenX, screenY);
        // 工具栏起拖时只处理落点。肥料有库存，始终在松手时只使用一袋。
        if (s.fromBar || s.tool === fertilizer) return;
        const dx = screenX - s.last.x, dy = screenY - s.last.y;
        const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 18));
        let changed = false;
        for (let j = 0; j <= steps; j++) {
            const px = s.last.x + dx * j / steps, py = s.last.y + dy * j / steps;
            if (this.overToolbar(px, py)) continue;
            const p = this.gardenPoint(px, py);
            const i = this.toolPlotAt(s.tool, p.x, p.y);
            if (i < 0 || s.seen.has(i)) continue;
            s.seen.add(i);
            if (this.applyTool(s.tool, i, true)) changed = true;
        }
        if (changed) this.finishCare();
        s.last = {x: screenX, y: screenY};
    }

    endStroke(x: number, screenY: number) {
        const s = this.stroke;
        this.moveStroke(x, screenY);
        const pan = this.pan;
        this.cancelStroke();
        if (pan?.active) return;
        if (pan) return this.tap(pan.start.x, pan.start.y);
        if (!s) return;
        if (s.fromBar && !s.moving) return this.selectTool(this.selected === s.tool ? -1 : s.tool);
        if (s.tool !== this.selected || (s.moving && !s.fromBar && s.tool !== fertilizer)) return;
        if (this.overToolbar(x, screenY)) return;
        const p = this.gardenPoint(x, screenY);
        const i = this.toolPlotAt(s.tool, p.x, p.y);
        if (i >= 0 && this.applyTool(s.tool, i, false)) this.finishCare();
    }

    cancelStroke() {
        this.hideCursor();
        this.stroke = undefined;
        this.pan = undefined;
    }

    private finishCare() {
        this.save();
        this.render();
    }

    private applyTool(tool: number, i: number, quiet: boolean): boolean {
        const p = this.owner;
        if (!p.plots[i]) {
            if (!quiet) this.toast(i >= p.plots.length ? '这里还没开垦' : '这里还没有种花');
            return false;
        }
        const result = tool === fertilizer ? this.g.fertilize(i, p.id) : this.g.care(i, careIndex[tool], p.id);
        if (!result.ok) {
            if (!quiet) this.toast(result.msg);
            return false;
        }
        const {x, y} = cropPos(i);
        const growth = this.growth.get(p.plots[i]!);
        if (growth) growth.touched = this.elapsed;
        const feedback = tool === fertilizer ? (this.g.stage(p.plots[i]!) === 4 ? '盛开了' : '−' + Math.round(result.n! / 60000) + '分钟') : '产量 +1';
        this.playCare(tool, x, this.scenery.screenY(y), feedback);
        return true;
    }

    private pickSeed(i: number) {
        const p = this.g.me;
        const y = this.panel('选择花种',1126,4);
        this.text('第 ' + (i+1) + ' 块花圃  ·  点花种播种一粒',470,y+242,32,MOSS);
        p.seeds.forEach((count,s) => {
            const x = 238 + (s%3)*232, cy = y+459+Math.floor(s/3)*278;
            this.box(x,cy,213,257);
            this.flower(2*s,x,cy-54,134,!p.seen[s*2]);
            this.text(FLOWERS[s].name,x,cy+26,32,INK,204);
            this.text(count ? '×' + count + '  ·  ' + duration(s) : s<3 ? '去商店' : '去合成',x,cy+84,29,count ? MOSS : HONEY,193);
            this.hit(x,cy,214,258,() => {
                if (!count) return s < 3 ? this.shop() : this.recipe(s);
                this.sow(i,s);
            });
        });
        this.text(!p.firstBellPlanted ? '第一次播种微光铃，可以免费施法让它盛开' :
            '同一品种有两种花色，各有一半机会种出',470,y+948,30,HONEY);
    }

    private sow(i: number,s: number) {
        this.run(this.g.plant(i,s),() => {
            this.home();
            if (this.g.canBoost(i)) this.plot(i);
        });
    }

    seed(s: number) {
        const i = this.g.me.plots.indexOf(null);
        if (i < 0) return this.toast('花圃已满，花种会保留在背包里');
        if (!this.g.me.seeds[s]) return s < 3 ? this.shop() : this.recipe(s);
        const y = this.panel('播种花种',805,4);
        this.flower(2*s,356,y+346,219);
        this.flower(2*s+1,584,y+346,219);
        this.text(FLOWERS[s].name + '   ·   第 ' + (i+1) + ' 块空地',470,y+507,36,MOSS);
        this.text('生长 ' + duration(s) + '，花蕾期揭晓花色',470,y+563,29,HONEY);
        this.button('播种 1 粒',470,y+665,365,() => this.sow(i,s));
    }

    shop() {
        const p = this.g.me;
        const y = this.panel('花种商店',1302,4);
        this.text('金币 ' + p.coins + '    ·    基础花生长 30 分钟',470,y+241,32,MOSS);
        for (let s=0;s<5;s++) {
            const cy=y+368+s*157, dye=s===3, feed=s===4;
            this.box(470,cy,694,146);
            if (feed) this.careIcon(fertilizer,205,cy,116);
            else if (dye) this.item(9,205,cy,121);
            else this.flower(2*s+1,205,cy,122);
            this.text(feed ? '花肥' : dye ? '染色剂' : FLOWERS[s].name,404,cy-24,36,INK,232);
            this.text(feed ? '省时 10% · 已有 ' + p.fertilizer + ' 袋' : '已拥有 ' + (dye ? p.dye + ' 瓶' : p.seeds[s] + ' 粒'),404,cy+30,28,HONEY,255);
            this.button((feed ? RULES.fertilizerPrice : dye ? RULES.dyePrice : RULES.seedPrice) + ' 金币',667,cy,214,
                () => this.run(feed ? this.g.buyFertilizer() : dye ? this.g.buyDye() : this.g.buy(s),() => this.shop()),'gold');
        }
        if (this.g.canHelp()) {
            this.button('领取应急花种',470,y+1155,412,() => this.run(this.g.help(),() => this.shop()));
        } else {
            this.button('背包与出售',301,y+1155,293,() => this.bag(),'cream');
            this.button('去种花',635,y+1155,285,() => {
                const i=this.g.me.plots.indexOf(null);
                if (i < 0) return this.toast('没有空花圃，花种已保存在背包里');
                this.pickSeed(i);
            });
        }
    }

    recipe(s = this.g.me.track) {
        if (s < 3) s = 3;
        const r = RECIPES[s - 3], p = this.g.me, track = p.track === s;
        const y = this.panel('魔法屋',1252,8);
        RECIPES.forEach(({target},j) => {
            const x=235+j*235;
            this.button(FLOWERS[target].name,x,y+264,211,() => this.recipe(target),s===target?'green':'cream',81);
        });
        this.flower(2*s,269,y+432,214);
        this.text(FLOWERS[s].name + '种子  ×1',590,y+378,37,INK,391);
        this.text(FLOWERS[s].tier + '花  ·  生长 ' + duration(s),590,y+437,30,HONEY,387);
        this.text('背包中有 ' + p.seeds[s] + ' 粒',590,y+492,30,MOSS,380);
        r.materials.forEach((f,k) => {
            const cy=y+640+k*164, n=this.g.total(f), species=Math.floor(f/2);
            const known=this.g.known(species);
            this.box(470,cy,694,145);
            this.flower(f,199,cy,117);
            this.text(flowerName(f),424,cy-26,33,INK,310);
            this.text(known ? '已亲手培育' : '还需亲手培育该品种',424,cy+27,27,known?MOSS:HONEY,303);
            this.text(n + ' / 4',680,cy-26,34,n>=4?MOSS:HONEY,194);
            this.text(n>=4?'已备齐':'还差 '+(4-n)+' 朵  ›',680,cy+26,26,HONEY,200);
            this.hit(470,cy,694,145,() => detail(this,f));
        });
        this.item(1,297,y+947,66);
        this.text('所需 ' + r.cost + '    ·    拥有 ' + p.coins,516,y+947,33,p.coins>=r.cost?MOSS:HONEY,383);
        const missing = this.g.need(s);
        this.text(missing.length ? '点击原料可查看花种来源' : '材料已集齐，可以合成一粒花种了',470,y+1007,28,HONEY);
        this.button(track?'取消追踪':'追踪配方',298,y+1090,289,() => this.run(this.g.track(track?-1:s),()=>this.recipe(s)),'cream');
        this.button(missing.length?'查看缺口':'合成花种',639,y+1090,294,() => {
            if (missing.length) return this.shortage(s);
            this.run(this.g.craft(s),() => this.seed(s));
        },missing.length?'gold':'green');
    }

    private shortage(s: number) {
        const need=this.g.need(s);
        const h=633+need.length*78, y=this.panel('合成条件',h,8,()=>this.recipe(s));
        this.text('合成' + FLOWERS[s].name + '还需要',470,y+252,35,MOSS);
        need.forEach((note,i)=>this.text(note,470,y+348+i*78,32,INK));
        this.text('亲手培育不限颜色，合成时按指定花色扣除',470,y+h-262,29,HONEY);
        this.button('查看花谱',305,y+h-158,285,()=>journal(this),'cream');
        this.button('回到配方',634,y+h-158,285,()=>this.recipe(s));
    }

    private bag(seeds = false) {
        const p=this.g.me;
        const y=this.panel('我的背包',seeds?1102:1330,3);
        this.button('鲜花',301,y+252,300,()=>this.bag(),seeds?'cream':'green');
        this.button('花种与道具',637,y+252,300,()=>this.bag(true),seeds?'green':'cream');
        if (seeds) {
            p.seeds.forEach((n,s) => {
                const x=235+s%3*235, cy=y+448+Math.floor(s/3)*248;
                this.box(x,cy,214,229);
                this.flower(2*s,x,cy-47,123,!p.seen[s*2]);
                this.text(FLOWERS[s].name+' ×'+n,x,cy+31,28,INK,201);
                this.text(n?'去播种':s<3?'去购买':'去合成',x,cy+78,27,MOSS,204);
                this.hit(x,cy,214,229,()=>this.seed(s));
            });
            this.item(9,159,y+919,86);
            this.text('染色剂 ×' + p.dye,278,y+916,28,HONEY,158);
            this.careIcon(fertilizer,410,y+919,86);
            this.text('花肥 ×' + p.fertilizer,527,y+916,28,HONEY,149);
            this.button('去商店',715,y+919,195,()=>this.shop(),'gold');
            return;
        }
        this.text('点击鲜花出售或赠送    ·    金币 ' + p.coins,470,y+356,30,MOSS);
        p.bag.forEach((b,f) => {
            const x=235+f%3*235, cy=y+500+Math.floor(f/3)*191;
            this.box(x,cy,216,179);
            this.flower(f,x,cy-37,98,!p.seen[f]);
            this.text(flowerName(f),x,cy+25,28,INK,201);
            this.text('共 '+this.g.total(f)+'   自种 '+b.own,x,cy+61,25,HONEY,202);
            this.hit(x,cy,216,179,()=>this.trade(f));
        });
        this.text('受赠和采得的花仅可用于合成',470,y+1204,28,HONEY);
    }

    trade(f: number, friendId?: number, n = 1) {
        const p=this.g.me, b=p.bag[f], target=this.g.player(friendId || 0), selling=!target && f<6;
        const y=this.panel(target?'赠送鲜花':'花朵详情',959, target?10:3,()=>target?friends(this):this.bag());
        this.flower(f,276,y+328,208);
        this.text(flowerName(f),591,y+270,39,INK,390);
        this.text('自种 '+b.own+'   受赠 '+b.gift+'   采得 '+b.picked,591,y+344,28,MOSS,413);
        this.text(target?'送给 '+target.name : selling?'每朵可售 '+RULES.salePrice+' 金币':'进阶和珍稀花仅可赠送',591,y+406,29,HONEY,405);
        if (!b.own) {
            this.text('亲手种出的鲜花才能出售或赠送',470,y+562,34,HONEY);
            this.button('查看花谱',470,y+756,403,()=>detail(this,f));
            return;
        }
        const max = target ? Math.min(b.own, RULES.dailyGifts-p.daily.sent,RULES.dailyGifts-target.daily.received) : b.own;
        const select=(q:number)=>this.trade(f,friendId,q);
        this.button('−',227,y+534,100,()=>select(n-1),n>1?'cream':'off');
        this.text(String(n),394,y+533,42,INK,177);
        this.button('+',557,y+534,100,()=>select(n+1),n<max?'cream':'off');
        this.button('最多',708,y+534,155,()=>select(max),max?'cream':'off');
        this.text(target ? '今天还能赠给对方 '+max+' 朵' : selling ? '出售可获得 '+n*RULES.salePrice+' 金币' : '可赠送给好友',470,y+650,32,MOSS);
        const action=(confirmed=false) => {
            const r=target?this.g.gift(target.id,f,n,confirmed):this.g.sell(f,n,confirmed);
            if (!r.confirm) return this.run(r,()=>target?friends(this):this.bag());
            const cancel=()=>select(n), yy=this.panel('保留配方材料',681,8,cancel);
            this.flower(f,470,yy+304,159);
            this.text(r.msg,470,yy+431,31,HONEY,687);
            this.button('取消',309,yy+533,269,cancel,'cream');
            this.button('仍要继续',635,yy+533,269,()=>action(true),'gold');
        };
        if (target) {
            this.button('赠送 '+n+' 朵',470,y+778,370,()=>action(),max?'green':'off');
        } else {
            this.button('赠给好友',selling?300:470,y+778,292,()=>chooseFriend(this,f),'cream');
            if (selling) this.button('出售 '+n+' 朵',640,y+778,290,()=>action(),'gold');
        }
    }

    private profile() {
        const p=this.owner, y=this.panel('魔法花园',1050,12);
        this.text(p.name + '   ·   园丁编号 ' + p.id,470,y+249,38,MOSS);
        this.text('园艺经验 '+p.xp+'    ·    已点亮 '+this.g.count(p)+' / 12 种花色',470,y+317,31,HONEY);
        this.box(470,y+526,686,318);
        const tips = ['点击盛开的花收获，点击空地播种。','选水壶、锄头或喷壶，划过亮起的花圃。','每项照料多收一朵，花肥能缩短生长时间。','花蕾期能染色，收获新花色会点亮花谱。'];
        tips.forEach((t,i) => this.text(t,470,y+426+i*67,30,INK,650));
        this.button('管理观赏位',302,y+777,300,()=>showcase(this),'cream');
        this.button('打开背包',639,y+777,287,()=>this.bag());
        this.button('设置与试玩加速',470,y+896,413,()=>settings(this),'gold',77);
    }

    private shareCard() {
        const p=this.owner, y=this.panel('花园名片',997,11);
        this.item(12,470,y+335,212);
        this.text(p.name+'   #'+p.id,470,y+507,41,MOSS);
        this.text('已点亮 '+this.g.count(p)+' / 12 种花色',470,y+577,33,INK);
        const message = '来《魔法花园》看看我的花吧！我是'+p.name+'，本机园丁编号 '+p.id+'，已点亮 '+this.g.count(p)+' 种花色。';
        this.text('可复制名片，好友互访仅限本机园丁',470,y+685,29,HONEY);
        this.button('复制分享文字',470,y+816,389,()=> {
            if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
                navigator.clipboard.writeText(message).then(()=>this.toast('已复制花园名片'),()=>this.toast('浏览器未允许复制，可截屏分享名片'));
            } else this.toast('当前环境不支持复制，可截屏分享名片');
        });
    }
}

