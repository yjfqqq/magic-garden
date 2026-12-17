import { Color, Graphics, Mask, Node, Sprite, SpriteFrame, UITransform } from 'cc';

// 图集的每格为 192 × 192，以下铰点和轮廓沿用原画左上角坐标。
type Point = readonly [number, number];
const root: Point = [96, 186];
const foot: Point = [96, 173];
const edges: Record<number, number[]> = {
    1: [0,120, 32,126, 36,143, 43,150, 49,153, 56,142, 66,134, 77,130, 82,147,
        88,153, 104,142, 115,132, 127,140, 135,147, 140,164, 149,163, 157,154, 163,139, 166,118, 192,114],
    2: [0,136, 24,139, 35,147, 48,150, 61,139, 73,145, 82,139, 88,121, 96,116, 111,147,
        125,146, 133,161, 146,159, 152,152, 164,157, 175,145, 192,139],
    3: [0,144, 20,139, 26,159, 36,163, 50,157, 67,147, 80,147, 95,160, 109,163,
        119,154, 123,138, 133,126, 137,108, 153,118, 167,119, 177,111, 192,109],
    4: [0,116, 32,122, 43,123, 56,135, 72,140, 96,139, 112,133, 130,123, 138,113, 143,99, 149,89, 192,87],
    5: [0,123, 20,122, 30,130, 43,132, 50,135, 61,130, 72,120, 80,103, 93,112,
        100,120, 120,102, 127,119, 141,126, 156,130, 167,123, 176,109, 192,106],
    6: [0,78, 58,86, 80,99, 96,114, 110,104, 135,85, 192,84],
    7: [0,122, 25,121, 51,131, 68,123, 79,107, 96,101, 111,106, 122,127, 150,122, 192,121],
};

function joint(parent: Node, name: string, pivot: Point, origin: Point) {
    const node = new Node(name);
    node.layer = parent.layer;
    node.parent = parent;
    node.setPosition(pivot[0] - origin[0], origin[1] - pivot[1]);
    return node;
}

// 使用同一张花卉原画，遮罩只在创建关节时绘制。各部分围绕实际连接点转动。
function part(parent: Node, origin: Point, pivot: Point, frame: SpriteFrame, outline: number[], name: string) {
    const node = joint(parent, name, pivot, origin);
    node.addComponent(UITransform).setContentSize(192, 192);
    const mask = node.addComponent(Mask);
    mask.type = Mask.Type.GRAPHICS_STENCIL;
    const g = node.getComponent(Graphics)!;
    g.clear();
    for (let i = 0; i < outline.length; i += 2) {
        const x = outline[i] - pivot[0], y = pivot[1] - outline[i + 1];
        if (i) g.lineTo(x, y); else g.moveTo(x, y);
    }
    g.close(); g.fill();
    const art = joint(node, 'Petals', [96, 96], pivot);
    art.addComponent(UITransform).setContentSize(192, 192);
    const sprite = art.addComponent(Sprite);
    sprite.sizeMode = Sprite.SizeMode.CUSTOM;
    sprite.spriteFrame = frame;
    return node;
}

// 花冠下方补齐被花瓣挡住的茎。微光铃有两条弧形花梗，末端各悬一朵花。
function drawStem(stalk: Node, bell: boolean, tip: Point) {
    const g = stalk.addComponent(Graphics);
    g.lineCap = Graphics.LineCap.ROUND;
    for (const [width, color] of [[13, '#486619'], [10, '#769519'], [5, '#a5bf2f']] as const) {
        g.lineWidth = width;
        g.strokeColor = new Color().fromHEX(color);
        g.moveTo(-3, 0);
        if (bell) {
            g.bezierCurveTo(-19, 44, 29, 98, 30, 118);
            g.bezierCurveTo(23, 168, -21, 164, -28, 129);
            g.moveTo(30, 118); g.quadraticCurveTo(30, 141, 44, 146);
            g.moveTo(-9, 13); g.bezierCurveTo(-11, 97, 41, 139, 48, 90);
        } else {
            g.quadraticCurveTo(-3, 31, tip[0] - foot[0], foot[1] - tip[1] + 14);
        }
        g.stroke();
    }
}

/** 风经过花圃时先带动茎叶，花头跟随。相位只由位置和时间决定，重画时不会回到起点。 */
export class FlowerMotion {
    private readonly stem: Node;
    private readonly leaves: Node;
    private readonly crown: Node;
    private readonly bell?: Node;
    private readonly phase: number;
    private readonly delay: number;
    private readonly bend: number;

    constructor(parent: Node, frame: SpriteFrame, private readonly f: number, x: number, y: number) {
        this.phase = x * .127 + y * .053;
        this.delay = x * .0034 + y * .0016;
        const species = Math.floor(f / 2);
        this.bend = [10, 8, 9, 7, 6, 8, 6, 8][species];
        this.stem = joint(parent, 'Stem', foot, root);
        if (f === 12) {
            // 两片子叶独立展动。茎的底端始终留在土里。
            part(parent, root, root, frame, [68,143, 123,143, 123,192, 68,192], 'SeedlingStem');
            this.crown = part(this.stem, foot, [96,139], frame,
                [0,48, 96,48, 96,151, 0,151], 'LeftLeaf');
            this.leaves = part(this.stem, foot, [96,139], frame,
                [94,48, 192,48, 192,151, 94,151], 'RightLeaf');
        } else if (species === 0) {
            drawStem(this.stem, true, foot);
            this.leaves = part(parent, root, foot, frame, [
                0,124, 47,129, 64,132, 79,128, 95,139, 107,153, 122,157, 133,165, 146,165, 192,168, 192,192, 0,192,
            ], 'Leaves');
            part(this.stem, foot, [141,26], frame, [131,4, 169,4, 169,41, 133,40], 'Tip');
            this.crown = part(this.stem, foot, [68,44], frame, [
                0,39, 52,39, 70,37, 82,43, 95,66, 93,94, 104,104, 101,112, 86,115,
                82,124, 76,126, 65,124, 58,130, 45,129, 38,121, 0,118,
            ], 'UpperBell');
            this.bell = part(this.stem, foot, [144,83], frame, [
                91,128, 103,121, 115,99, 128,87, 138,78, 192,78, 192,165,
                136,165, 123,157, 108,154, 102,140, 91,138,
            ], 'LowerBell');
        } else {
            const tip: Point = [96, [0, 114, 123, 125, 116, 103, 91, 102][species]];
            drawStem(this.stem, false, tip);
            const edge = edges[species];
            this.leaves = part(parent, root, foot, frame, [...edge,192,192,0,192], 'Leaves');
            this.crown = part(this.stem, foot, tip, frame, [...edge,192,0,0,0], 'FlowerHead');
        }
    }

    update(t: number, impulse = 0, growth = 1) {
        const time = t - this.delay, phase = this.phase;
        const wind = time * 2.15 + .44 * Math.sin(time * .95);
        const gust = .82 + .21 * Math.sin(time * 1.36);
        const sway = gust * (.84 * Math.sin(wind) + .32 * Math.sin(3.1 * t + phase));
        const lag = gust * (.84 * Math.sin(wind - .54) + .32 * Math.sin(3.1 * t + phase - .8));
        const flutter = Math.sin(t * 4.7 + phase);
        const lean = this.bend * sway + impulse * 9;
        this.stem.angle = lean;
        if (this.f === 12) {
            this.crown.angle = 4 * flutter + 3 * lag - 8 * impulse - 27 * (1 - growth);
            this.leaves.angle = -4 * Math.sin(t * 4.7 + phase + .8) - 4 * lag + 9 * impulse + 27 * (1 - growth);
        } else {
            this.leaves.angle = lean * .31 + 1.65 * flutter;
            if (this.bell) {
                // 吊钟在重力下回正，长短两枝的回摆有时间差。
                this.crown.angle = -lean + 12 * lag + 2 * flutter;
                this.bell.angle = -lean + 10 * Math.sin(wind - 1) + 3 * Math.sin(3.6 * t + phase) - 6 * impulse;
            } else {
                this.crown.angle = (lag - sway) * this.bend * .82 + 1.5 * flutter - 4 * impulse;
            }
        }
        if (growth !== this.crown.scale.x) {
            this.crown.setScale(growth, growth, 1);
            this.bell?.setScale(growth, growth, 1);
        }
    }
}
