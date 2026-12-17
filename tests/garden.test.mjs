// node --experimental-strip-types --test tests/garden.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { Garden, FLOWERS, RECIPES } from '../assets/scripts/Garden.ts';

const MINUTE = 60_000;
const OWNER = 1001, FRIEND = 1002, OTHER = 1003;

// 可控的本机时钟和随机源。读档时只传序列化结果，不复用角色或花圃对象。
function setup() {
    let time = new Date(2026, 11, 17, 8).getTime();
    let roll = 0.25;
    const load = saved => new Garden(saved, () => time, () => roll);
    return {
        g: load(),
        load,
        advance: minutes => { time += minutes * MINUTE; },
        color: index => { roll = index % 2 === 0 ? 0.4999 : 0.5001; },
    };
}

function ok(result) {
    assert.equal(result.ok, true, result.msg);
    return result;
}

// 校验拒绝操作时双方都没有被扣款、扣库存或改变额度。
function blocked(g, action) {
    const before = structuredClone(g.players);
    const result = action();
    assert.equal(result.ok, false, result.msg);
    assert.deepEqual(g.players, before);
    return result;
}

function grow(ctx, f, tend = false) {
    const { g } = ctx;
    const s = Math.floor(f / 2);
    ctx.color(f);
    ok(g.plant(0, s));
    const half = FLOWERS[s].duration / MINUTE / 2;
    ctx.advance(half);
    if (tend) for (let i = 0; i < 3; i++) ok(g.care(0, i));
    ctx.advance(half);
    const result = ok(g.harvest(0));
    assert.equal(result.f, f);
    assert.equal(result.n, tend ? 9 : 6);
    return result;
}

test('单人从初始资源出发，收齐 6 个品种、12 条花谱', () => {
    const ctx = setup();
    const { g } = ctx;
    assert.equal(g.me.coins, 200);
    assert.deepEqual(g.me.seeds, [2, 2, 2, 0, 0, 0]);
    assert.equal(g.count(), 0);
    assert.deepEqual(FLOWERS.map(s => s.duration / MINUTE), [30, 30, 30, 120, 120, 360]);
    assert.deepEqual(RECIPES.map(r => [r.target, r.materials, r.cost]), [
        [3, [1, 2], 30], [4, [5, 0], 30], [5, [6, 8], 60],
    ]);
    for (let f = 0; f < 6; f++) grow(ctx, f, true);
    ok(g.sell(3, 8)); // 紫色晨露百合售得 40 金币，补齐全部配方所需的 240 金币。
    for (let f = 6; f < 12; f++) {
        const s = Math.floor(f / 2);
        ok(g.track(s));
        assert.equal(g.progress(s), 8);
        assert.deepEqual(g.need(s), []);
        ok(g.craft(s));
        assert.equal(g.me.seeds[s], 1);
        assert.ok(g.me.seen[f]);
        assert.equal(g.count(), f);
        grow(ctx, f, true);
    }
    assert.equal(g.count(), 12);
    assert.equal(ctx.load(g.save()).count(), 12);
    assert.ok(g.me.lit.every(t => t > 0));
});

test('播种仅扣一粒，重进不重抽花色，离线成熟后不枯萎且仅结算一次', () => {
    const ctx = setup();
    let g = ctx.g;
    ctx.color(1);
    ok(g.plant(0, 0));
    assert.equal(g.me.seeds[0], 1);
    const first = structuredClone(g.me.plots[0]);
    assert.equal(first.f, 1);
    assert.equal(g.stage(first), 0);
    blocked(g, () => g.plant(0, 1));
    blocked(g, () => g.plant(1, 3));
    blocked(g, () => g.harvest(0));
    ctx.color(0);
    const saved = g.save();
    ctx.advance(29);
    g = ctx.load(saved);
    assert.deepEqual(g.me.plots[0], first);
    assert.equal(g.remaining(g.me.plots[0]), MINUTE);
    const beforeBloom = g.save();
    ctx.advance(60 * 24 * 7);
    g = ctx.load(beforeBloom);
    assert.equal(g.stage(g.me.plots[0]), 4);
    blocked(g, () => g.care(0, 0));
    blocked(g, () => g.dye(0));
    ok(g.harvest(0));
    blocked(g, () => g.harvest(0));
    assert.equal(g.total(1), 6);
    assert.equal(g.me.plots[0], null);
    ok(g.plant(0, 0));
    blocked(g, () => g.plant(1, 0));
});

test('新手成长法术仅限第一株微光铃，保留原花色', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.plant(0, 2));
    blocked(g, () => g.boost(0));
    ctx.color(1);
    ok(g.plant(1, 0));
    ok(g.plant(2, 0));
    assert.equal(g.canBoost(1), true);
    blocked(g, () => g.boost(2));
    ok(g.boost(1));
    assert.equal(ok(g.harvest(1)).f, 1);
    const restored = ctx.load(g.save());
    blocked(restored, () => restored.boost(2));
});

test('迎新花园只初始化一次，成熟、花蕾和空地共存，保留亲手播种的成长法术', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.welcomeGarden());
    blocked(g, () => g.welcomeGarden());
    const { plots } = g.me;
    assert.equal(plots.filter(Boolean).length, 8);
    assert.equal(plots.filter(c => c && g.stage(c) === 4).length, 3);
    assert.equal(plots.filter(c => c && g.stage(c) === 3).length, 2);
    for (const [k, expected] of [[0, [4, 7, 8]], [1, [4, 6]], [2, [5, 7]]]) {
        assert.deepEqual(plots.flatMap((c,i) => c && g.needsCare(c,k) ? [i] : []), expected);
    }
    assert.deepEqual(g.me.seeds, [2, 2, 2, 0, 0, 0]);
    assert.equal(g.count(), 0);
    assert.equal(ok(g.harvest(0)).f, 1);
    assert.equal(g.progress(3), 4);
    const restored = ctx.load(g.save());
    blocked(restored, () => restored.welcomeGarden());
    assert.equal(restored.me.plots[0], null);
    ok(restored.plant(0, 0));
    ok(restored.boost(0));
});

test('异常存档被识别且可回到可操作的初始状态', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.plant(0, 0));
    const save = JSON.parse(g.save());
    save.players[0].plots[0].f = 0.25;
    for (const raw of ['{', '{}', JSON.stringify(save)]) {
        const restored = ctx.load(raw);
        assert.equal(restored.invalidSave, true);
        ok(restored.plant(0, 0));
        assert.equal(ctx.load(restored.save()).invalidSave, false);
    }
});

test('切换试玩速度和读档都不会重复计算已过去的时间', () => {
    const ctx = setup();
    let g = ctx.g;
    ok(g.plant(0, 0));
    ctx.advance(2);
    ok(g.setSpeed(60));
    ctx.advance(0.25);
    g = ctx.load(g.save());
    assert.equal(g.speed, 60);
    assert.equal(g.remaining(g.me.plots[0]), 13 * MINUTE);
    ok(g.setSpeed(1));
    ctx.advance(12);
    blocked(g, () => g.harvest(0));
    ctx.advance(1);
    ok(g.harvest(0));
});

test('主人和好友共享三次照料，花园动态有记录，收成归主人', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.plant(0, 0));
    ok(g.care(0, 0));
    ctx.advance(8);
    const logs = [...g.me.logs];
    ok(g.switchPlayer(OTHER));
    blocked(g, () => g.care(0, 1, OWNER));
    ok(g.addFriend(OWNER));
    blocked(g, () => g.care(0, 0, OWNER));
    ok(g.care(0, 1, OWNER));
    assert.notDeepEqual(g.player(OWNER).logs, logs);
    ok(g.switchPlayer(OWNER));
    blocked(g, () => g.care(0, 1));
    assert.equal(g.yieldOf(g.me.plots[0]), 8);
    ctx.advance(7);
    ok(g.care(0, 2));
    blocked(g, () => g.care(0, 2));
    ctx.advance(15);
    assert.equal(ok(g.harvest(0)).n, 9);
    assert.equal(g.total(0, g.player(OTHER)), 0);
});

test('播种后先缺水，发芽长草、花苗生虫，未处理的需求跨阶段保留到盛开', () => {
    const ctx = setup();
    let g = ctx.g;
    ok(g.plant(0, 0));
    const needs = () => [0, 1, 2].map(k => g.needsCare(g.me.plots[0], k));
    assert.deepEqual(needs(), [true, false, false]);
    blocked(g, () => g.care(0, 1));
    blocked(g, () => g.care(0, 2));
    blocked(g, () => g.care(0, 3));
    ctx.advance(7.5);
    assert.deepEqual(needs(), [true, true, false]);
    blocked(g, () => g.care(0, 2));
    ctx.advance(7.5);
    g = ctx.load(g.save());
    assert.deepEqual(needs(), [true, true, true]);
    ok(g.care(0, 1));
    ctx.advance(7.5);
    assert.deepEqual(needs(), [true, false, true]);
    ctx.advance(7.5);
    assert.deepEqual(needs(), [false, false, false]);
    blocked(g, () => g.care(0, 2));
    assert.equal(ok(g.harvest(0)).n, 7);
});

test('施肥按原时长推进生长，每阶段一次，读档保留进度和限制，成熟前按剩余时间结算', () => {
    const ctx = setup();
    let g = ctx.g;
    ok(g.plant(0, 1));
    const start = g.me.plots[0].start;
    assert.equal(g.me.fertilizer, 5);
    assert.equal(ok(g.fertilize(0)).n, 3 * MINUTE);
    g = ctx.load(g.save());
    const c = g.me.plots[0];
    assert.equal(c.start, start);
    assert.equal(g.remaining(c), 27 * MINUTE);
    assert.equal(g.canFertilize(c), false);
    blocked(g, () => g.fertilize(0));
    ctx.advance(4.5);
    assert.equal(g.stage(c), 1);
    assert.equal(g.canFertilize(c), true);
    ctx.advance(5);
    ok(g.fertilize(0));
    assert.equal(g.stage(c), 2);
    assert.equal(g.needsCare(c, 2), true);
    ok(g.fertilize(0));
    blocked(g, () => g.fertilize(0));
    ctx.advance(10);
    assert.equal(g.stage(c), 3);
    ok(g.dye(0));
    assert.equal(ok(g.fertilize(0)).n, 1.5 * MINUTE);
    assert.equal(g.remaining(c), 0);
    assert.equal(c.end, g.now());
    assert.equal(g.stage(c), 4);
    assert.equal(g.canFertilize(c), false);
    blocked(g, () => g.fertilize(0));
    assert.equal(g.me.fertilizer, 1);
    assert.equal(ok(g.harvest(0)).n, 6);
    ok(g.plant(0, 0));
    ok(g.fertilize(0));
    ok(g.boost(0));
    assert.equal(g.stage(g.me.plots[0]), 4);
});

test('施肥仅限主人，空地和无库存不能用，购买按袋扣款，失败不扣除', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.plant(0, 1));
    blocked(g, () => g.fertilize(0, FRIEND));
    blocked(g, () => g.fertilize(1));
    blocked(g, () => g.fertilize(12));
    g.me.fertilizer = 0;
    assert.equal(g.canFertilize(g.me.plots[0]), true);
    assert.equal(ctx.load(g.save()).me.fertilizer, 0);
    blocked(g, () => g.fertilize(0));
    for (const n of [0, -1, 0.5, NaN, 41]) blocked(g, () => g.buyFertilizer(n));
    ok(g.buyFertilizer(2));
    assert.equal(g.me.coins, 190);
    assert.equal(g.me.fertilizer, 2);
    ok(g.fertilize(0));
    assert.equal(g.me.fertilizer, 1);
});

test('进阶和珍稀花按品种时长施肥，60 倍试玩与离线读档不重复加速', () => {
    const ctx = setup();
    let g = ctx.g;
    ok(g.setSpeed(60));
    for (const s of [3, 5]) {
        g.me.seeds[s] = 1;
        ok(g.plant(s, s));
        assert.equal(ok(g.fertilize(s)).n, FLOWERS[s].duration / 10);
    }
    const saved = g.save();
    ctx.advance(1.8);
    g = ctx.load(saved);
    assert.equal(g.stage(g.me.plots[3]), 4);
    assert.equal(g.remaining(g.me.plots[5]), 216 * MINUTE);
    assert.equal(g.stage(g.me.plots[5]), 1);
    assert.equal(g.me.fertilizer, 3);
});

test('旧存档补发起始肥料，保留已完成的照料，拒绝无效库存和阶段', () => {
    const ctx = setup();
    ok(ctx.g.plant(0, 0));
    const old = JSON.parse(ctx.g.save());
    for (const p of old.players) delete p.fertilizer;
    old.players[0].plots[0].care = [true, true, true];
    const restored = ctx.load(JSON.stringify(old));
    assert.equal(restored.invalidSave, false);
    assert.ok(restored.players.every(p => p.fertilizer === 5));
    assert.equal(restored.yieldOf(restored.me.plots[0]), 9);
    blocked(restored, () => restored.care(0, 1));
    ok(restored.fertilize(0));
    assert.equal(ctx.load(restored.save()).me.fertilizer, 4);
    old.players[0].fertilizer = -1;
    assert.equal(ctx.load(JSON.stringify(old)).invalidSave, true);
    old.players[0].fertilizer = 5;
    old.players[0].plots[0].fertilizedStage = 4;
    assert.equal(ctx.load(JSON.stringify(old)).invalidSave, true);
});

test('同品种连续重复三次获免费染色，不影响其他品种，按最终颜色结算', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.buy(0, 3));
    grow(ctx, 0);
    const firstTime = g.me.lit[0];
    grow(ctx, 0);
    grow(ctx, 2);
    grow(ctx, 0);
    grow(ctx, 2);
    assert.equal(g.me.repeats[0], 2);
    assert.equal(g.me.free[0], 0);
    grow(ctx, 0);
    assert.equal(g.me.repeats[0], 0);
    assert.equal(g.me.free[0], 1);
    assert.equal(g.me.repeats[1], 1);
    assert.equal(g.me.lit[0], firstTime);
    ok(g.plant(0, 0));
    blocked(g, () => g.dye(0));
    ctx.advance(23);
    assert.equal(g.stage(g.me.plots[0]), 3);
    const dye = g.me.dye;
    ok(g.dye(0));
    assert.equal(g.me.free[0], 0);
    assert.equal(g.me.dye, dye);
    blocked(g, () => g.dye(0));
    ctx.advance(7);
    assert.equal(ok(g.harvest(0)).f, 1);
    assert.equal(g.total(1), 6);
    assert.equal(g.count(), 3);
    assert.equal(g.me.repeats[0], 0);
});

test('已点亮花色可在零库存时展示、更换和移除，观赏位不参与生产', () => {
    const ctx = setup();
    const { g } = ctx;
    blocked(g, () => g.setDisplay(0, 0));
    grow(ctx, 0);
    grow(ctx, 1);
    const lit = [...g.me.lit];
    ok(g.sell(0, 6, true));
    ok(g.gift(FRIEND, 1, 6, true));
    assert.equal(g.total(0) + g.total(1), 0);
    assert.deepEqual(g.me.lit, lit);
    assert.equal(g.me.display.length, 3);
    const before = structuredClone(g.me.bag);
    ok(g.setDisplay(2, 0));
    ok(g.setDisplay(2, 1));
    ctx.advance(30);
    assert.equal(ctx.load(g.save()).me.display[2], 1);
    assert.ok(g.me.plots.every(c => !c));
    blocked(g, () => g.setDisplay(3, 0));
    ok(g.setDisplay(2, -1));
    assert.equal(g.me.display[2], -1);
    assert.deepEqual(g.me.bag, before);
});

test('普通染色剂只能在花蕾期消耗一次，染色后重进保留最终花色', () => {
    const ctx = setup();
    const { g } = ctx;
    assert.equal(g.me.dye, 2);
    ok(g.buyDye());
    assert.equal(g.me.coins, 190);
    ok(g.plant(0, 1));
    ctx.advance(23);
    ok(g.dye(0));
    assert.equal(g.me.dye, 2);
    const restored = ctx.load(g.save());
    blocked(restored, () => restored.dye(0));
    ctx.advance(7);
    assert.equal(ok(restored.harvest(0)).f, 3);
    assert.equal(restored.total(2), 0);
    assert.equal(restored.total(3), 6);
});

test('配方按品种检查亲手收获条件，按花色消耗受赠材料（文档 5.3）', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.addFriend(OTHER));
    ok(g.switchPlayer(OTHER));
    for (const f of [1, 2]) {
        grow(ctx, f);
        ok(g.gift(OWNER, f, 4, true));
    }
    ok(g.switchPlayer(OWNER));
    assert.equal(g.progress(3), 8);
    assert.equal(g.count(), 0);
    blocked(g, () => g.craft(3));
    grow(ctx, 0);
    blocked(g, () => g.craft(3));
    grow(ctx, 3);
    ok(g.buy(2, 6));
    assert.equal(g.me.coins, 80);
    ok(g.craft(3));
    assert.equal(g.me.coins, 50);
    assert.equal(g.me.seeds[3], 1);
    assert.equal(g.total(1) + g.total(2), 0);
    assert.equal(g.count(), 2);
    assert.equal(g.me.lit[1] + g.me.lit[2], 0);
    grow(ctx, 6);
    assert.equal(g.count(), 3);
    blocked(g, () => g.sell(6, 1));
});

test('满地时仍可合成，按受赠、采得、自种的次序扣除，材料或金币不足则不扣', () => {
    const ctx = setup();
    const { g } = ctx;
    for (const f of [1, 2]) grow(ctx, f);
    const p = g.me;
    const lit = [...p.lit];
    ok(g.buy(0, 10));
    for (let i = 0; i < p.plots.length; i++) ok(g.plant(i, i === 11 ? 1 : 0));
    p.bag[1] = { own: 1, gift: 1, picked: 2 };
    p.bag[2] = { own: 1, gift: 3, picked: 2 };
    p.coins = 29;
    blocked(g, () => g.craft(3));
    p.coins = 30;
    p.bag[1].own = 0;
    blocked(g, () => g.craft(3));
    p.bag[1].own = 1;
    ok(g.craft(3));
    assert.deepEqual(p.bag[1], { own: 0, gift: 0, picked: 0 });
    assert.deepEqual(p.bag[2], { own: 1, gift: 0, picked: 1 });
    assert.equal(p.coins, 0);
    assert.equal(p.seeds[3], 1);
    assert.deepEqual(p.lit, lit);
    assert.ok(p.plots.every(Boolean));
});

test('追踪配方时仅在动用所需材料前提醒，取消不扣，确认后可继续', () => {
    const ctx = setup();
    const { g } = ctx;
    grow(ctx, 1);
    ok(g.track(3));
    ok(g.sell(1, 2));
    assert.equal(g.progress(3), 4);
    assert.equal(blocked(g, () => g.sell(1, 1)).confirm, true);
    assert.equal(blocked(g, () => g.gift(FRIEND, 1, 1)).confirm, true);
    ok(g.sell(1, 1, true));
    ok(g.gift(FRIEND, 1, 1, true));
    assert.equal(g.progress(3), 2);
    assert.equal(g.me.coins, 215);
});

test('无效数量、非基础花种、库存不足均无法交易', () => {
    const ctx = setup();
    const { g } = ctx;
    grow(ctx, 0);
    for (const n of [0, -1, 1.5, NaN, Infinity, 11]) {
        blocked(g, () => g.buy(0, n));
        blocked(g, () => g.sell(0, n, true));
        blocked(g, () => g.gift(FRIEND, 0, n, true));
    }
    blocked(g, () => g.buy(3));
    blocked(g, () => g.gift(OWNER, 0, 1));
});

test('按朵数限制双方每日收送额度，受赠花无法出售或转赠，次日重置', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.addFriend(OTHER));
    grow(ctx, 0);
    grow(ctx, 0);
    ok(g.gift(OTHER, 0, 9, true));
    blocked(g, () => g.gift(OTHER, 0, 2, true));
    ok(g.gift(OTHER, 0, 1, true));
    blocked(g, () => g.gift(FRIEND, 0, 1, true));
    ok(g.switchPlayer(OTHER));
    assert.equal(g.me.daily.received, 10);
    assert.equal(g.me.bag[0].gift, 10);
    blocked(g, () => g.sell(0, 1, true));
    blocked(g, () => g.gift(OWNER, 0, 1, true));
    ok(g.addFriend(FRIEND));
    ok(g.switchPlayer(FRIEND));
    g.me.bag[0].own = 1;
    blocked(g, () => g.gift(OTHER, 0, 1, true));
    ok(g.switchPlayer(OWNER));
    const saved = g.save();
    ctx.advance(24 * 60);
    const next = ctx.load(saved);
    ok(next.gift(OTHER, 0, 1, true));
    assert.equal(next.me.daily.sent, 1);
    assert.equal(next.player(OTHER).daily.received, 1);
    assert.equal(next.player(OTHER).bag[0].gift, 11);
});

test('可按编号添加好友，切换角色只保留该玩家当前的一个愿望', () => {
    const ctx = setup();
    const { g } = ctx;
    blocked(g, () => g.addFriend(OWNER));
    blocked(g, () => g.addFriend(9999));
    ok(g.addFriend(OTHER));
    ok(g.setWish(1, 2));
    ok(g.setWish(6, 4));
    const restored = ctx.load(g.save());
    ok(restored.switchPlayer(OTHER));
    assert.ok(restored.me.friends.includes(OWNER));
    assert.deepEqual(restored.player(OWNER).wish, { f: 6, n: 4 });
    assert.equal(restored.me.wish, null);
    ok(restored.switchPlayer(OWNER));
    ok(restored.setWish(-1, 0));
    assert.equal(restored.me.wish, null);
});

test('经典互动保护未成熟、主人未点亮、进阶、珍稀及非经典模式下播种的花', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.addFriend(OTHER));
    grow(ctx, 0);
    ok(g.plant(0, 0)); // 开启经典模式前已播种
    ok(g.setClassic(true));
    ctx.color(1);
    ok(g.buy(0, 2));
    ok(g.plant(1, 0)); // 主人尚未点亮蓝色
    ctx.color(0);
    for (const s of [3, 5]) {
        g.me.seeds[s] = 1;
        g.me.lit[s * 2] = g.now();
        ok(g.plant(s, s));
    }
    ok(g.plant(2, 0)); // 已点亮，成熟后可采
    ok(g.switchPlayer(OTHER));
    ok(g.setClassic(true));
    blocked(g, () => g.pick(OWNER, 2));
    ctx.advance(360);
    g.me.lit[1] = g.now(); // 访客已点亮也不能采走主人的第一朵蓝色花
    for (const i of [0, 1, 3, 5]) blocked(g, () => g.pick(OWNER, i));
    ok(g.setClassic(false));
    blocked(g, () => g.pick(OWNER, 2));
    ok(g.setClassic(true));
    ok(g.switchPlayer(OWNER));
    ok(g.setClassic(false));
    ok(g.switchPlayer(OTHER));
    blocked(g, () => g.pick(OWNER, 2));
});

test('同一轮多访客只能采一朵，每人每日最多五朵，采得花不可卖或转赠', () => {
    const ctx = setup();
    const { g } = ctx;
    ok(g.addFriend(OTHER));
    ok(g.setClassic(true));
    ok(g.buy(0, 5));
    grow(ctx, 0);
    for (let i = 0; i < 6; i++) ok(g.plant(i, 0));
    ctx.advance(30);
    ok(g.switchPlayer(OTHER));
    ok(g.setClassic(true));
    ok(g.pick(OWNER, 0));
    blocked(g, () => g.pick(OWNER, 0));
    assert.equal(g.count(), 0);
    assert.equal(g.me.bag[0].picked, 1);
    blocked(g, () => g.sell(0, 1, true));
    blocked(g, () => g.gift(OWNER, 0, 1, true));
    for (let i = 1; i < 5; i++) ok(g.pick(OWNER, i));
    blocked(g, () => g.pick(OWNER, 5));
    ok(g.switchPlayer(FRIEND));
    blocked(g, () => g.pick(OWNER, 0));
    ok(g.pick(OWNER, 5));
    ok(g.switchPlayer(OWNER));
    assert.equal(ok(g.harvest(0)).n, 5);
});

test('花圃从 12 块逐块扩建至 24 块，无法重复领取救济', () => {
    const { g } = setup();
    assert.equal(g.me.plots.length, 12);
    blocked(g, () => g.plant(12, 0));
    g.me.coins = 650;
    for (let i = 0; i < 12; i++) ok(g.expand());
    assert.equal(g.me.plots.length, 24);
    assert.equal(g.me.coins, 50);
    blocked(g, () => g.expand());
    blocked(g, () => g.help());
    g.me.coins = 0;
    g.me.seeds.fill(0);
    ok(g.help());
    assert.equal(g.me.seeds[0], 1);
    blocked(g, () => g.help());
    ok(g.plant(0, 0));
    blocked(g, () => g.help());
});
