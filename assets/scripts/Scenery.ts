import { Color, Layers, Mask, Graphics, Node, Rect, Size, Sprite, SpriteFrame, UITransform, view } from 'cc';
import { H, W, layer } from './Art';

// 竖屏变长时主要延展天空、栅栏前的草地和底部纸边，保留图标原有的比例。
const breaks = [0, 13, 991, 1198, 1488, 1660, H];
const offsets = [-.5, -.34, -.16, .24, .36, .36, .5];

export class Scenery {
    private extra = 0;
    private crops = new Map<string, SpriteFrame>();
    private nodes: Node[] = [];
    private day: SpriteFrame;

    constructor(private original: Sprite, private night: SpriteFrame, private meadow: SpriteFrame,
        private clearDay: SpriteFrame, private clearNight: SpriteFrame, private landscape: Node, private fixed: Node) {
        this.day = original.spriteFrame!;
        this.original.enabled = false;
    }

    private edge(i: number) { return breaks[i] + offsets[i] * this.extra; }

    designY(y: number) {
        for (let i=1; i<breaks.length; i++) {
            const lo=this.edge(i-1), hi=this.edge(i);
            if (y<=hi) return breaks[i-1]+(y-lo)*(breaks[i]-breaks[i-1])/(hi-lo);
        }
        return H+1;
    }

    screenY(y: number) {
        for (let i=1; i<breaks.length; i++) {
            const lo=breaks[i-1], hi=breaks[i];
            if (y<=hi) return this.edge(i-1)+(y-lo)*(this.edge(i)-this.edge(i-1))/(hi-lo);
        }
        return this.edge(breaks.length-1);
    }

    private crop(frame: SpriteFrame, x: number, y: number, width: number, height: number) {
        const id = [frame.texture.getId(),x,y,width,height].join('/');
        if (!this.crops.has(id)) {
            const sf = new SpriteFrame();
            const texture = frame.texture;
            sf.reset({ texture, rect:new Rect(x,y,width,height), originalSize:new Size(width,height) });
            sf.packable = false;
            this.crops.set(id,sf);
        }
        return this.crops.get(id)!;
    }

    soil(night: boolean) { return this.crop(night ? this.clearNight : this.clearDay,489,591,140,80); }

    private slice(parent: Node, frame: SpriteFrame, y: number, w: number, h: number) {
        const n=new Node('Landscape');
        n.layer=Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w,h);
        const sprite=n.addComponent(Sprite);
        sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame=frame;
        n.setPosition(0, H/2-y);
        parent.addChild(n);
        if (parent !== this.fixedMask) this.nodes.push(n);
        return sprite;
    }

    private fixedMask?: Node;

    // 从原画保留头像横幅、货币、侧边按钮、配方卷轴和底栏的轮廓。
    // 这些像素不再出现在可移动的风景中，放大后也只会显示一份。
    private controls() {
        const frame = layer(this.fixed, 'ControlSilhouettes');
        this.fixedMask = frame;
        this.nodes.push(frame);
        frame.addComponent(Mask).type = Mask.Type.GRAPHICS_STENCIL;
        const g = frame.getComponent(Graphics)!;
        g.clear();
        const path = (...points: number[]) => {
            for (let i = 0; i < points.length; i += 2) {
                const x = points[i] - W / 2, y = H / 2 - this.screenY(points[i + 1]);
                if (i) g.lineTo(x,y); else g.moveTo(x,y);
            }
            g.close(); g.fill();
        };
        const circle = (x: number, y: number, r: number) => {
            g.ellipse(x - W / 2, H / 2 - this.screenY(y), r, this.screenY(y + r) - this.screenY(y));
            g.fill();
        };
        circle(94, 92, 64);
        path(128,53, 182,51, 214,54, 269,51, 320,55, 362,54, 394,80, 426,77, 407,104,
            426,125, 398,127, 381,135, 325,135, 261,138, 190,135, 128,137);
        path(112,31, 114,23, 121,20, 125,22, 121,32, 132,38, 141,40, 148,51, 134,48);
        path(34,93, 24,86, 16,85, 17,96, 31,106, 39,128, 48,136);
        path(131,143, 139,137, 152,138, 141,147, 135,149);
        circle(57,142,16);
        path(329,72, 340,57, 360,51, 389,53, 394,42, 407,38, 399,55, 404,71, 395,87, 349,91, 338,83);
        circle(94,208,40); circle(92,322,39);
        for (const y of [198, 271]) {
            circle(772, y, 28);
            path(770,y-26, 897,y-26, 916,y-19, 912,y-3, 924,y, 923,y+2,
                913,y+2, 910,y+20, 899,y+27, 770,y+27);
        }
        for (const y of [350,440]) {
            circle(878, y, 32);
            for (let i = 0; i < 6; i++) {
                circle(878 + 27 * Math.sin(i * Math.PI / 3), y + 25 * Math.cos(i * Math.PI / 3), 15.5);
            }
        }
        path(52,1337, 142,1336, 210,1341, 253,1339, 331,1342, 415,1336, 396,1371, 416,1400,
            384,1401, 360,1410, 252,1409, 143,1414, 64,1408, 61,1417, 48,1417, 45,1373);
        circle(54,1341,20);
        path(38,1347, 24,1354, 19,1385, 48,1371, 47,1350);
        path(0,1520, 86,1519, 151,1518, 241,1517, 315,1519, 513,1518, 608,1517, 737,1518,
            899,1519, 940,1521, 940,1672, 0,1672);
        path(8,1547, 13,1534, 32,1525, 36,1512, 50,1507, 66,1515, 79,1519, 105,1522, 53,1542);
        path(118,1525, 118,1510, 134,1507, 157,1515, 179,1504, 200,1506, 192,1528);
        path(547,1524, 553,1510, 552,1496, 570,1492, 586,1496, 589,1525);
        path(710,1528, 728,1511, 746,1506, 768,1507, 785,1518, 808,1512, 832,1516, 853,1529);
        circle(893,1526,18);
        return frame;
    }

    private slices(parent: Node, frame: SpriteFrame) {
        if (this.extra < 1) {
            this.slice(parent, frame, H/2, W, H);
            return;
        }
        for (let i=1; i<breaks.length; i++) {
            const y0 = this.edge(i-1), y1 = this.edge(i);
            this.slice(parent,this.crop(frame,0,breaks[i-1],W,breaks[i]-breaks[i-1]),(y0+y1)/2,W,y1-y0+.2);
        }
    }

    update(night: boolean) {
        const {width,height}=view.getVisibleSize();
        for (const node of this.nodes) node.destroy();
        this.nodes=[];
        this.extra=Math.max(0,height-H);
        if (width > W+.5) {
            const w=Math.max(width,H*this.meadow.width/this.meadow.height);
            const sides=this.slice(this.original.node,this.meadow,H/2,w,w*this.meadow.height/this.meadow.width);
            sides.color = night ? new Color(82,100,146) : new Color(165,178,174);
        }
        this.slices(this.landscape, night ? this.clearNight : this.clearDay);
        this.slices(this.controls(), night ? this.night : this.day);
    }

    dispose() {
        this.crops.forEach(sf=>sf.destroy());
        this.crops.clear();
    }
}
