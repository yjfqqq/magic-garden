import { Color, Layers, Node, Rect, Size, Sprite, SpriteFrame, UITransform, view } from 'cc';
import { H, W } from './Art';

// 竖屏变长时主要延展天空、栅栏前的草地和底部纸边，保留图标原有的比例。
const breaks = [0, 13, 991, 1198, 1488, 1660, H];
const offsets = [-.5, -.34, -.16, .24, .36, .36, .5];

export class Scenery {
    private extra = 0;
    private crops = new Map<string, SpriteFrame>();
    private nodes: Node[] = [];
    private day: SpriteFrame;

    constructor(private original: Sprite, private night: SpriteFrame, private meadow: SpriteFrame) {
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

    private crop(night: boolean, x: number, y: number, width: number, height: number) {
        const id = [night,x,y,width,height].join('/');
        if (!this.crops.has(id)) {
            const sf = new SpriteFrame();
            const texture = (night ? this.night : this.day).texture;
            sf.reset({ texture, rect:new Rect(x,y,width,height), originalSize:new Size(width,height) });
            sf.packable = false;
            this.crops.set(id,sf);
        }
        return this.crops.get(id)!;
    }

    soil(night: boolean) { return this.crop(night,489,591,140,80); }

    private slice(frame: SpriteFrame, y: number, w: number, h: number) {
        const n=new Node('Landscape');
        n.layer=Layers.Enum.UI_2D;
        n.addComponent(UITransform).setContentSize(w,h);
        const sprite=n.addComponent(Sprite);
        sprite.sizeMode=Sprite.SizeMode.CUSTOM;
        sprite.spriteFrame=frame;
        n.setPosition(0, H/2-y);
        this.original.node.addChild(n);
        this.nodes.push(n);
        return sprite;
    }

    update(night: boolean) {
        const {width,height}=view.getVisibleSize();
        for (const node of this.nodes) node.destroy();
        this.nodes=[];
        this.extra=Math.max(0,height-H);
        if (width > W+.5) {
            const w=Math.max(width,H*this.meadow.width/this.meadow.height);
            const sides=this.slice(this.meadow,H/2,w,w*this.meadow.height/this.meadow.width);
            sides.color = night ? new Color(82,100,146) : new Color(165,178,174);
        }
        if (this.extra < 1) {
            this.slice(night ? this.night : this.day, H/2, W, H);
        } else {
            for (let i=1; i<breaks.length; i++) {
                const y0 = this.edge(i-1), y1 = this.edge(i);
                this.slice(this.crop(night,0,breaks[i-1],W,breaks[i]-breaks[i-1]),(y0+y1)/2,W,y1-y0+.2);
            }
        }
    }

    dispose() {
        this.crops.forEach(sf=>sf.destroy());
        this.crops.clear();
    }
}
