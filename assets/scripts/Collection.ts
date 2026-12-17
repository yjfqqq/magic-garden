import { FLOWERS, RECIPES, RULES, flowerName } from './Garden';
import type { UI } from './UI';

const GREEN = '#4c7726';
const INK = '#663b22';
const FADED = '#865c38';

// 花谱和摆放选择共用一套花卡。未发现的花色只显示剪影和品种。
function cards(ui: UI, top: number, ids: number[], choose: (f: number) => void, slot = -1) {
    const p = ui.g.me;
    ids.forEach((f, i) => {
        const x = 236 + 234 * (i % 3), y = top + Math.floor(i / 3) * 204;
        const seen = p.seen[f], lit = !!p.lit[f];
        const status = slot >= 0 ? (p.display[slot] === f ? '当前展示' : '点击摆放')
            : lit ? '已点亮' : seen ? '已发现' : '未发现';
        ui.box(x, y, 218, 192);
        ui.flower(f, x, y - 34, 114, !seen);
        ui.text(seen ? flowerName(f) : FLOWERS[Math.floor(f / 2)].name, x, y + 38, 29, INK, 203);
        ui.text(status, x, y + 73, 25, lit ? GREEN : FADED, 200);
        ui.hit(x, y, 218, 192, () => choose(f));
    });
}

export function journal(ui: UI): void {
    const g = ui.g, p = g.me;
    const total = p.lit.length, lit = g.count(), shown = p.display.filter(f => f >= 0).length;
    const y = ui.panel('花谱', 1370, 2);
    ui.text('已点亮  ' + lit + ' / ' + total, 298, y + 226, 36, GREEN, 342);
    ui.text('点花朵查看培育线索', 298, y + 274, 27, FADED, 342);
    ui.button('观赏位  ' + shown + '/3', 659, y + 246, 284, () => showcase(ui), 'gold');
    cards(ui, y + 414, p.lit.map((_, f) => f), f => detail(ui, f));
    ui.item(15, 201, y + 1189, 114);
    ui.text(lit === total ? '已获得「花海守护者」称号' : '集齐奖励 · 花海守护者',
        533, y + 1167, 33, GREEN, 538);
    ui.text(lit === total ? '十二种花色已集齐，获得星光花冠' : '再点亮 ' + (total - lit) + ' 种花色，获得称号和星光花冠',
        533, y + 1215, 27, FADED, 538);
}

function firstBloom(time: number): string {
    const d = new Date(time);
    const pad = (n: number) => (n < 10 ? '0' : '') + n;
    return d.getFullYear() + '.' + pad(d.getMonth() + 1) + '.' + pad(d.getDate()) +
        ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
}

export function detail(ui: UI, f: number): void {
    const g = ui.g, p = g.me, s = Math.floor(f / 2), flower = FLOWERS[s];
    const seen = p.seen[f], lit = p.lit[f], b = p.bag[f];
    const source = RECIPES.find(r => r.target === s);
    const use = seen && RECIPES.find(r => r.materials.indexOf(f) !== -1);
    const minutes = flower.duration / 60000;
    const y = ui.panel(seen ? flowerName(f) : flower.name, use ? 1190 : 1030, 2, () => journal(ui));
    if (seen) ui.showFlower(f, 265, y + 332, 238);
    else ui.flower(f, 265, y + 332, 238, true);
    ui.text(flower.tier + '  ·  ' + (minutes < 60 ? minutes + ' 分钟' : minutes / 60 + ' 小时') + '盛开',
        602, y + 243, 30, FADED, 390);
    ui.text(lit ? '已点亮' : seen ? '已发现' : '未发现', 602, y + 304, 39, GREEN, 390);
    ui.text(lit ? '「' + flower.meanings[f % 2] + '」' : seen ? '亲手收获即可点亮' : '合成花种，揭晓两种花色',
        602, y + 364, 31, INK, 390);
    ui.text(lit ? '首获  ' + firstBloom(lit) : seen ? '花蕾期可改变花色' : '点开配方查看材料来源',
        602, y + 421, 27, FADED, 390);
    const clue = source ? '需要' + source.materials.map(id => flowerName(id)).join('和') + '各 ' + RULES.perMaterial + ' 朵' : '';
    ui.text(seen ? '自种 ' + b.own + ' 朵    受赠 ' + b.gift + ' 朵    采得 ' + b.picked + ' 朵' : clue,
        470, y + 497, 30, FADED, 684);

    ui.box(470, y + 613, 692, 144);
    ui.item(source ? 8 : 4, 198, y + 613, 100);
    ui.text(source ? '魔法屋合成' : '花种商店', 402, y + 586, 34, INK, 298);
    ui.text(source ? '材料 ' + g.progress(s) + '/8  ·  ' + source.cost + ' 金币' : RULES.seedPrice + ' 金币 / 粒',
        402, y + 640, 28, FADED, 298);
    ui.button(source ? '查看配方' : '购买花种', 680, y + 613, 222,
        () => source ? ui.recipe(s) : ui.shop(), 'gold');

    if (use) {
        const target = use.target, shortage = Math.max(0, RULES.perMaterial - g.total(f));
        ui.box(470, y + 773, 692, 144);
        ui.flower(target * 2, 198, y + 773, 106, !p.seen[target * 2]);
        ui.text('用于合成' + FLOWERS[target].name, 402, y + 746, 31, INK, 298);
        ui.text(shortage ? '这份材料还缺 ' + shortage + ' 朵' : '这份材料已备齐', 402, y + 800, 28, GREEN, 298);
        ui.button(p.track === target ? '查看进度' : '查看配方', 680, y + 773, 222, () => ui.recipe(target), 'cream');
    }

    const foot = y + (use ? 1006 : 846);
    const note = p.lit[2 * s] && p.lit[2 * s + 1] ? '两种花色均已点亮，出售或赠花后仍能展示'
        : '重复花色 ' + p.repeats[s] + '/3    免费染色 ' + p.free[s] + ' 次    染色剂 ' + p.dye + ' 瓶';
    ui.text(seen ? note : '合成后还需播种并收获，才能点亮花谱', 470, foot - 94, 28, FADED);
    ui.button(p.seeds[s] ? '去播种  ×' + p.seeds[s] : '暂无花种', 301, foot, 296, () => ui.seed(s),
        p.seeds[s] ? 'green' : 'off');
    ui.button(lit ? '放入观赏位' : '点亮后展示', 639, foot, 296, () => showcase(ui, f), lit ? 'gold' : 'off');
}

function place(ui: UI, slot: number, f: number) {
    ui.run(ui.g.setDisplay(slot, f), () => showcase(ui));
}

function chooseForSlot(ui: UI, slot: number) {
    const ids = ui.g.me.lit.map((_, f) => f).filter(f => ui.g.me.lit[f]);
    const y = ui.panel('选择花朵', Math.max(650, 420 + Math.ceil(ids.length / 3) * 204), 10, () => showcase(ui));
    ui.text('第 ' + (slot + 1) + ' 个观赏位  ·  选择已点亮的花色', 470, y + 239, 31, GREEN);
    cards(ui, y + 394, ids, f => place(ui, slot, f), slot);
}

export function showcase(ui: UI, f = -1): void {
    const g = ui.g, p = g.me, placing = f >= 0;
    const y = ui.panel('观赏位', 1080, 14, () => placing ? detail(ui, f) : journal(ui));
    ui.text(placing ? '为' + flowerName(f) + '选择一个位置' : '展示不消耗花朵，也不占用花圃',
        470, y + 243, 32, GREEN);
    p.display.forEach((id, i) => {
        const cy = y + 383 + 185 * i, empty = id < 0;
        ui.box(470, cy, 692, 166);
        if (empty) ui.item(14, 202, cy, 97);
        else ui.flower(id, 202, cy, 126);
        ui.text('观赏位 ' + (i + 1), 375, cy - 29, 28, FADED, 220);
        ui.text(empty ? '空位' : flowerName(id), 375, cy + 26, 31, INK, 220);
        if (placing) {
            ui.button(id === f ? '正在展示' : empty ? '放在这里' : '替换这朵', 650, cy, 242,
                () => place(ui, i, f), id === f ? 'off' : 'green');
        } else {
            ui.button(empty ? '摆放' : '更换', empty ? 650 : 569, cy, empty ? 242 : 139,
                () => chooseForSlot(ui, i), g.count() ? 'green' : 'off');
            if (!empty) ui.button('移除', 723, cy, 139, () => place(ui, i, -1), 'cream');
        }
    });
    ui.button(g.count() ? '回花园欣赏' : '去花园收获第一朵花', 470, y + 910, 406, () => ui.home(), 'gold');
}
