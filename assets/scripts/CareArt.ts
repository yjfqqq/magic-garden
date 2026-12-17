import { Color, Graphics, Node, UIOpacity, Vec3, tween } from 'cc';
import { Art } from './Art';
import type { Act } from './Art';
import type { Crop, Garden } from './Garden';

// 编号对应 care.png 的第一排。所有工具均保持屏幕坐标。
export const toolNames = ['浇水', '施肥', '除草', '除虫'];
export const toolX = [695, 532, 208, 370];
export const toolY = 1252;
export const fertilizer = 1;
export const careIndex = [0, -1, 1, 2];
// 水滴会轻轻浮动，点击范围包含完整的上下摆幅。
export const dropX = -32, dropY = -14;

export class CareArt extends Art {
    private cursor?: Node;

    protected careIcon(frame: number, x: number, y: number, size: number) {
        return this.image(this.frame('care', frame), x, y, size, size, 'Care-' + frame).node;
    }

    protected careBar(selected: number, stock: number, visiting: boolean, remaining: number, cancel: Act) {
        toolX.forEach((x, tool) => {
            const active = selected === tool;
            if (active) {
                const halo = this.paint('SelectedTool', x, toolY, 166, 148);
                halo.fillColor = new Color(255, 237, 110, tool === 0 ? 26 : 91);
                halo.ellipse(0, 0, 82, 68); halo.fill();
                halo.lineWidth = 4;
                halo.strokeColor = new Color(255, 251, 184);
                halo.ellipse(0, 0, 79, 65); halo.stroke();
            }
            const shadow = this.paint('ToolShadow', x, toolY + 43, 127, 29);
            for (const r of [59, 51, 40]) {
                shadow.fillColor = new Color(40, 45, 8, 46);
                shadow.ellipse(0, 0, r, r / 5); shadow.fill();
            }
            const icon = this.careIcon(tool, x, toolY - (active ? 14 : 6), (active ? 136 : 119) + (tool === 0 ? 24 : 0));
            if (visiting && tool === fertilizer) icon.addComponent(UIOpacity).opacity = 134;
            if (tool === fertilizer && !visiting) {
                const badge = this.paint('FertilizerStock', x + 48, toolY - 46, 53, 42);
                this.round(badge, 53, 42, 21, '#8e4b15');
                this.round(badge, 49, 38, 19, '#ffed9a', 1);
                this.round(badge, 44, 33, 17, stock ? '#689022' : '#cc5b29', 1);
                this.text(stock ? String(stock) : '+', x + 48, toolY - 47, 25, '#fffceb', 38);
            }
            if (active) {
                const tag = this.paint('ToolTag', x, toolY + 58, 120, 47);
                this.round(tag, 120, 47, 23, '#ffe691');
                this.round(tag, 115, 42, 21, '#50831e', 1);
            }
            const label = this.text(toolNames[tool], x, toolY + 57, 31, active ? '#fff696' : '#fffcdf', 111);
            label.enableOutline = true;
            label.outlineWidth = 4;
            label.outlineColor = active ? new Color(49, 103, 24) : new Color(98, 54, 17);
        });
        if (selected < 0) return;
        const tip = selected === fertilizer ? '点一块亮起的地，每次用 1 袋' : '点按或划过亮起的 ' + remaining + ' 块地';
        const bar = this.paint('ToolHint', 603, 1038, 500, 64);
        this.round(bar, 500, 64, 32, '#3e330ee8');
        this.careIcon(selected, 392, 1036, 53);
        this.text(tip, 600, 1037, 28, '#fff4c6', 356);
        // 花田可移到提示条下方，避免点穿文字误用工具。
        this.hit(603, 1038, 500, 64, () => {});
        this.button('×', 819, 1040, 58, cancel, 'cream', 56);
    }

    protected plotState(c: Crop, garden: Garden, x: number, y: number, target: boolean) {
        if (garden.stage(c) === 4) return;
        const dry = garden.needsCare(c, 0);
        const soil = this.paint('Moisture', x, y, 144, 79);
        soil.fillColor = dry ? new Color(255, 210, 120, 86) : new Color(62, 27, 15, 72);
        this.diamond(soil); soil.fill();
        if (target) {
            for (const [width, color] of [[9, '#ffb82989'], [4, '#ffff9e']] as const) {
                soil.lineWidth = width;
                soil.strokeColor = new Color().fromHEX(color);
                this.diamond(soil); soil.stroke();
            }
        }
    }

    private diamond(g: Graphics) {
        g.moveTo(-60, 7);
        g.lineTo(-12, 31); g.quadraticCurveTo(0, 38, 12, 31);
        g.lineTo(60, 7); g.quadraticCurveTo(73, 0, 60, -7);
        g.lineTo(12, -31); g.quadraticCurveTo(0, -38, -12, -31);
        g.lineTo(-60, -7); g.quadraticCurveTo(-73, 0, -60, 7);
        g.close();
    }

    protected symptoms(c: Crop, garden: Garden, x: number, y: number) {
        if (garden.needsCare(c, 0)) {
            const drop = this.careIcon(4, x + dropX, y + dropY, 33);
            tween(drop).by(.76, {position: new Vec3(0, 5)}, {easing:'sineInOut'})
                .by(.76, {position: new Vec3(0, -5)}, {easing:'sineInOut'}).union().repeatForever().start();
        }
        if (garden.needsCare(c, 1)) {
            this.careIcon(6, x + 31, y - 6, 43);
            this.image(this.frame('weeds', 7), x + 16, y + 7, 36, 18, 'Sprigs');
        }
        if (garden.needsCare(c, 2)) {
            const bug = this.careIcon(5, x - 16, y + 5, 42);
            tween(bug).by(.44, {angle: 7, position: new Vec3(2, 0)})
                .by(.44, {angle: -7, position: new Vec3(-2, 0)}).delay(.9).union().repeatForever().start();
        }
    }

    protected showCursor(tool: number, x: number, y: number) {
        if (!this.cursor) this.drawEffect(() => { this.cursor = this.careIcon(tool, x, y, 84); });
        this.cursor!.setPosition(x - 470 + 38, 836 - y + 62);
    }

    protected hideCursor() {
        this.cursor?.destroy();
        this.cursor = undefined;
    }

    protected playCare(tool: number, x: number, y: number, feedback: string) {
        this.drawEffect(() => {
            const icon = this.careIcon(tool, x + 42, y - 81, 80);
            const hoe = tool === 2;
            tween(icon).to(.16, {angle: hoe ? 12 : 37, position: new Vec3(x - 447, 836 - y + (hoe ? 34 : 67))})
                .delay(.22).to(.21, {angle: 0, scale: new Vec3(.05, .05, 1)}).call(() => icon.destroy()).start();
            if (hoe || tool === 3) {
                const removed = this.careIcon(hoe ? 6 : 5, x + (hoe ? 30 : -16), y, 42);
                tween(removed).delay(.12).by(.31, {angle: 88, position: new Vec3(-28, 57)}, {easing:'quadOut'})
                    .to(.12, {scale: new Vec3(.01, .01, 1)}).call(() => removed.destroy()).start();
            }
            if (!hoe) {
                for (let j = 0; j < 6; j++) {
                    const dx = (j * 17 % 49) - 24;
                    const mote = this.careIcon(tool === fertilizer ? 7 : 4, x - 5, y - 47, tool === 3 ? 9 : 15);
                    const opacity = mote.addComponent(UIOpacity);
                    opacity.opacity = 0;
                    tween(mote).delay(.1 + .041 * j).call(() => {opacity.opacity = 255;})
                        .by(.23, {position: new Vec3(dx, -56 + j % 3 * 6)}, {easing:'quadIn'})
                        .call(() => mote.destroy()).start();
                }
            }
            const label = this.text(feedback, x, y - 35, 32, '#fff9a4', 184);
            label.enableOutline = true;
            label.outlineColor = new Color(109, 54, 15);
            label.outlineWidth = 4;
            const fade = label.node.addComponent(UIOpacity);
            fade.opacity = 0;
            tween(fade).delay(.34).to(.1, {opacity:255}).delay(.48).to(.3, {opacity:0}).start();
            tween(label.node).delay(.34).by(.9, {position:new Vec3(0, 60)}, {easing:'quadOut'})
                .call(() => label.node.destroy()).start();
        }, true);
    }
}
