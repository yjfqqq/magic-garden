import { flowerName, RECIPES, RULES } from './Garden';
import type { UI } from './UI';

const GREEN = '#4c7726';
const INK = '#663b22';
const FADED = '#865c38';

export function friends(ui: UI): void {
    const g = ui.g, me = g.me, wish = me.wish;
    const foot = 480 + Math.max(1, me.friends.length) * 294;
    const y = ui.panel('花园好友', foot + 296, 13);
    ui.text(me.name + '   ·   编号 ' + me.id, 330, y + 246, 34, INK, 405);
    ui.button('添加好友', 705, y + 246, 212, () => addFriend(ui), 'gold');
    ui.box(470, y + 380, 692, 136);
    if (wish) ui.flower(wish.f, 193, y + 380, 94);
    else ui.item(11, 193, y + 380, 90);
    ui.text('我的愿望', 410, y + 355, 32, GREEN, 310);
    ui.text(wish ? flowerName(wish.f) + ' ×' + wish.n : '告诉好友你需要的花', 410, y + 404, 29, FADED, 325);
    ui.button(wish ? '修改愿望' : '许愿', 702, y + 380, 184, () => editWish(ui));

    if (!me.friends.length) {
        ui.item(13, 470, y + 579, 168);
        ui.text('添加一位本机园丁，就能互相照料和赠花', 470, y + 711, 31, GREEN);
    }
    me.friends.forEach((id, j) => {
        const p = g.player(id)!, w = p.wish, cy = y + 615 + 294 * j;
        ui.box(470, cy, 692, 275);
        ui.item(12, 194, cy - 67, 96);
        ui.text(p.name + '  #' + p.id, 374, cy - 89, 33, INK, 244);
        ui.text('花谱 ' + g.count(p) + '/12  ·  ' + (p.classic ? '经典' : '互助'), 374, cy - 44, 27, GREEN, 244);
        p.display.forEach((f, i) => {
            if (f < 0) ui.item(14, 551 + 98 * i, cy - 60, 62);
            else ui.flower(f, 551 + 98 * i, cy - 66, 94);
        });
        ui.text(w ? '想要 ' + flowerName(w.f) + ' ×' + w.n : '还没有许愿', 470, cy + 7, 29, FADED);
        ui.button('拜访', 247, cy + 82, 194, () => ui.visit(id), 'green', 78);
        ui.button('赠花', 470, cy + 82, 194, () => giftPicker(ui, id), 'cream', 78);
        ui.button('满足愿望', 693, cy + 82, 194, () => {
            if (w && me.bag[w.f].own) ui.trade(w.f, id);
            else if (w) ui.toast('请先亲手种出' + flowerName(w.f));
        }, w ? 'gold' : 'off', 78);
    });
    const d = me.daily;
    ui.text('今日已送 ' + d.sent + '/10    已收 ' + d.received + '/10    已采 ' + d.picked + '/5', 470, y + foot + 31, 28, FADED);
    ui.button('花园动态', 470, y + foot + 120, 400, () => activity(ui), 'cream');
}

function addFriend(ui: UI) {
    const g = ui.g, me = g.me;
    const y = ui.panel('添加好友', 755, 13, () => friends(ui));
    ui.text('选择本机园丁的编号，互相添加为好友', 470, y + 246, 30, GREEN);
    g.players.filter(p => p !== me).forEach((p, i) => {
        const cy = y + 369 + i * 169, added = me.friends.indexOf(p.id) >= 0;
        ui.box(470, cy, 682, 145);
        ui.item(12, 204, cy, 104);
        ui.text(p.name + '   #' + p.id, 415, cy, 34, INK, 295);
        ui.button(added ? '已添加' : '添加', 684, cy, 192, () =>
            ui.run(g.addFriend(p.id), () => friends(ui)), added ? 'off' : 'green');
    });
}

function activity(ui: UI, page = 0) {
    const logs = ui.g.me.logs, size = 7, pages = Math.max(1, Math.ceil(logs.length / size));
    const y = ui.panel('花园动态', 1060, 11, () => friends(ui));
    if (!logs.length) {
        ui.item(11, 470, y + 440, 213);
        ui.text('还没有新动态', 470, y + 598, 38, GREEN);
        ui.text('首次培育、好友照料和赠花都会记在这里', 470, y + 663, 29, FADED);
    }
    logs.slice(page * size, (page + 1) * size).forEach((msg, j) => {
        const cy = y + 261 + j * 88;
        if (j % 2 === 0) ui.box(470, cy, 690, 80);
        ui.text(msg, 470, cy, 31, INK, 652);
    });
    if (pages > 1) {
        ui.button('上一页', 254, y + 895, 211, () => activity(ui, page - 1), page ? 'cream' : 'off');
        ui.text((page + 1) + ' / ' + pages, 470, y + 895, 31, GREEN, 168);
        ui.button('下一页', 686, y + 895, 211, () => activity(ui, page + 1), page + 1 < pages ? 'cream' : 'off');
    }
}

// 许愿时可指定尚未拥有的花色，赠花时只开放自己种出的库存。
function colors(ui: UI, y: number, selected: number, choose: (f: number) => void) {
    const p = ui.g.me, giving = selected < 0;
    p.bag.forEach((b, f) => {
        const x = 170 + 353 * (f % 2), cy = y + 321 + Math.floor(f / 2) * 100;
        if (p.seen[f]) ui.flower(f, x, cy, 90);
        else ui.item(10, x, cy, 74);
        const title = flowerName(f) + (giving ? ' ×' + b.own : '');
        ui.button(title, x + 166, cy, 242, () => choose(f),
            giving && !b.own ? 'off' : selected === f ? 'green' : 'cream', 80);
    });
}

function editWish(ui: UI, f?: number, n?: number) {
    const g = ui.g, p = g.me;
    const r = RECIPES.find(it => it.target === p.track);
    const missing = r?.materials.find(id => g.total(id) < RULES.perMaterial);
    const color = f ?? p.wish?.f ?? missing ?? 1;
    const amount = n ?? p.wish?.n ?? Math.max(1, RULES.perMaterial - g.total(color));
    const y = ui.panel('我的愿望', 1260, 11, () => friends(ui));
    ui.text('选择一种花色，收到赠花后愿望朵数会相应减少', 470, y + 227, 29, GREEN);
    colors(ui, y, color, id => editWish(ui, id, amount));
    ui.text(flowerName(color), 290, y + 936, 34, GREEN, 323);
    ui.button('－', 525, y + 936, 95, () => editWish(ui, color, amount - 1), amount > 1 ? 'cream' : 'off');
    ui.text(amount + ' 朵', 641, y + 936, 34, INK, 126);
    ui.button('＋', 757, y + 936, 95, () => editWish(ui, color, amount + 1), amount < RULES.dailyGifts ? 'cream' : 'off');
    const apply = (id: number, count: number) => ui.run(g.setWish(id, count), () => friends(ui));
    if (p.wish) ui.button('收起愿望', 301, y + 1068, 282, () => apply(-1, 0), 'cream');
    ui.button('许下愿望', p.wish ? 639 : 470, y + 1068, 282, () => apply(color, amount));
}

function giftPicker(ui: UI, id: number) {
    const y = ui.panel('赠送鲜花', 1040, 10, () => friends(ui));
    ui.text('送给' + ui.g.player(id)!.name + '   ·   只能赠送自种的花', 470, y + 227, 31, GREEN);
    colors(ui, y, -1, f => ui.trade(f, id));
}

export function chooseFriend(ui: UI, f: number): void {
    const g = ui.g, ids = g.me.friends;
    const y = ui.panel('送给好友', 795, 10, () => friends(ui));
    ui.flower(f, 204, y + 265, 114);
    ui.text(flowerName(f) + '   ·   自种 ' + g.me.bag[f].own + ' 朵', 531, y + 265, 34, GREEN, 490);
    if (!ids.length) ui.button('添加好友', 470, y + 501, 398, () => addFriend(ui));
    ids.forEach((id, i) => {
        const p = g.player(id)!, cy = y + 412 + i * 151;
        ui.box(470, cy, 682, 129);
        ui.text(p.name + (p.wish?.f === f ? '   ·   许愿中' : ''), 341, cy - 22, 33, INK, 375);
        const left = RULES.dailyGifts - p.daily.received;
        ui.text('今天还能收 ' + left + ' 朵', 341, cy + 26, 27, FADED, 375);
        ui.button('赠送', 674, cy, 202, () => ui.trade(f, id), left > 0 ? 'green' : 'off');
    });
}

export function settings(ui: UI): void {
    const g = ui.g, p = g.me, fast = g.speed !== 1;
    const y = ui.panel('花园设置', 1230, 12);
    const refresh = () => settings(ui);
    const row = (cy: number, label: string, note: string, action: string, callback: () => void) => {
        ui.box(470, cy, 692, 147);
        ui.text(label, 331, cy - 25, 34, INK, 377);
        ui.text(note, 331, cy + 28, 27, FADED, 377);
        ui.button(action, 664, cy, 252, callback, 'cream');
    };
    row(y + 282, fast ? '60 倍试玩' : '正常生长', '所有花园离线时同样生效',
        fast ? '恢复正常' : '开启 60 倍', () => ui.run(g.setSpeed(fast ? 1 : RULES.fast), refresh));
    row(y + 450, ui.night ? '夜晚' : '白天', '天色不影响花朵生长',
        ui.night ? '切到白天' : '切到夜晚', () => ui.toggleNight());
    row(y + 618, p.classic ? '经典模式' : '互助模式', p.classic ? '每株最多被采一朵' : '可以照料、赠花，不能采花',
        p.classic ? '改为互助' : '开启经典', () => ui.run(g.setClassic(!p.classic), refresh));
    ui.text('双方开启经典模式后，可采对方已点亮的成熟基础花。', 470, y + 748, 28, FADED);
    ui.text('只有在经典模式下播种的花才可被采。', 470, y + 792, 28, FADED);
    ui.text('切换本机园丁', 470, y + 878, 37, GREEN);
    ui.text('进度保存在本机，三个花园可以互访。', 470, y + 931, 28, FADED);
    g.players.forEach((other, i) => {
        const x = 241 + i * 229;
        ui.button(other.name, x, y + 1015, 210, () => ui.run(g.switchPlayer(other.id), () => ui.home()),
            p === other ? 'off' : 'green');
        ui.text((p === other ? '当前 ' : '') + '#' + other.id, x, y + 1090, 26, FADED, 206);
    });
}
