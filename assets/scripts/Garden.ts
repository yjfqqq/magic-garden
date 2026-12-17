/** 魔法花园本地玩法。s 是品种序号，f = 2 * s + 花色序号，i 是从 0 开始的花圃编号。 */
const MINUTE = 60000;

export const FLOWERS = [
    { name: '微光铃', colors: ['白色', '蓝色'], duration: 30 * MINUTE, tier: '基础', meanings: ['初见的欢喜', '守候一盏微光'] },
    { name: '晨露百合', colors: ['粉色', '紫色'], duration: 30 * MINUTE, tier: '基础', meanings: ['温柔的问候', '藏在清晨的心愿'] },
    { name: '暖阳菊', colors: ['白色', '金色'], duration: 30 * MINUTE, tier: '基础', meanings: ['纯真的友谊', '向阳而生'] },
    { name: '月辉兰', colors: ['银色', '蓝色'], duration: 120 * MINUTE, tier: '进阶', meanings: ['月下的约定', '宁静与思念'] },
    { name: '霞焰蔷薇', colors: ['红色', '金色'], duration: 120 * MINUTE, tier: '进阶', meanings: ['勇敢的爱', '不落的晚霞'] },
    { name: '星河鸢尾', colors: ['蓝色', '紫色'], duration: 360 * MINUTE, tier: '珍稀', meanings: ['星辰指引归途', '梦想终会盛开'] },
];

// 序号与首次出现需求的生长阶段对应，存档也按此顺序记录三次增产机会。
export const CARE = ['浇水', '除草', '除虫'];
export const RECIPES = [
    { target: 3, materials: [1, 2], cost: 30 },
    { target: 4, materials: [5, 0], cost: 30 },
    { target: 5, materials: [6, 8], cost: 60 },
];
export const RULES = {
    seedPrice: 20, salePrice: 5, dyePrice: 10, plotPrice: 50,
    fertilizerPrice: 5, startFertilizer: 5,
    startPlots: 12, maxPlots: 24, perMaterial: 4, baseYield: 6,
    dailyGifts: 10, dailyPicks: 5, fast: 60,
};

export function flowerName(f: number): string {
    const flower = FLOWERS[Math.floor(f / 2)];
    return flower && isIndex(f, FLOWERS.length * 2) ? flower.colors[f % 2] + flower.name : '';
}

export interface Crop {
    s: number;
    f: number;
    start: number;
    end: number;
    care: boolean[];
    fertilizedStage?: number;
    picked: boolean;
    dyed: boolean;
    classic: boolean;
    beginner?: boolean;
}

export interface Player {
    id: number;
    name: string;
    coins: number;
    seeds: number[];
    plots: (Crop | null)[];
    bag: { own: number; gift: number; picked: number }[];
    /** 按花色记录首次收获的实际时间戳，0 表示未点亮。 */
    lit: number[];
    seen: boolean[];
    repeats: number[];
    free: number[];
    dye: number;
    fertilizer: number;
    display: number[];
    track: number;
    xp: number;
    classic: boolean;
    firstBellPlanted: boolean;
    friends: number[];
    wish: { f: number; n: number } | null;
    logs: string[];
    daily: { day: string; sent: number; received: number; picked: number };
}

export interface Result {
    ok: boolean;
    msg: string;
    confirm?: boolean;
    f?: number;
    n?: number;
    isNew?: boolean;
    firstSpecies?: boolean;
}

interface Save {
    version: 1;
    players: Player[];
    active: number;
    realStart: number;
    gameStart: number;
    speed: number;
}

function ok(msg: string): Result { return { ok: true, msg }; }
function fail(msg: string): Result { return { ok: false, msg }; }
function isIndex(n: number, length: number) { return Number.isInteger(n) && n >= 0 && n < length; }
function isCount(n: number) { return Number.isSafeInteger(n) && n >= 0; }
function isAmount(n: number) { return Number.isSafeInteger(n) && n > 0; }
function isFlag(value: boolean) { return typeof value === 'boolean'; }
function recipe(s: number) { return RECIPES.find(r => r.target === s); }

function dayAt(time: number): string {
    const d = new Date(time);
    return [d.getFullYear(), d.getMonth() + 1, d.getDate()].join('-');
}

function newDay(day: string) {
    return { day, sent: 0, received: 0, picked: 0 };
}

function newPlayer(id: number, name: string, day: string): Player {
    const species = FLOWERS.length;
    const colors = species * 2;
    return {
        id, name, coins: 200, seeds: [2, 2, 2, 0, 0, 0],
        plots: Array(RULES.startPlots).fill(null),
        bag: Array.from({ length: colors }, () => ({ own: 0, gift: 0, picked: 0 })),
        lit: Array(colors).fill(0),
        seen: Array.from({ length: colors }, (_, f) => f < 6),
        repeats: Array(species).fill(0), free: Array(species).fill(0), dye: 2, fertilizer: RULES.startFertilizer,
        display: [-1, -1, -1], track: 3, xp: 0, classic: false, firstBellPlanted: false,
        friends: [], wish: null, logs: [], daily: newDay(day),
    };
}

function newCrop(f: number, start: number, classic: boolean): Crop {
    const s = Math.floor(f / 2);
    return {
        s, f, start, end: start + FLOWERS[s].duration,
        care: CARE.map(() => false), picked: false, dyed: false, classic,
    };
}

/** 示例园只在新存档创建一次，以后和其他本地角色一样保存，切换角色不会重置库存。 */
function newSave(time: number): Save {
    const day = dayAt(time);
    const town = newPlayer(1001, '花间小镇', day);
    const peach = newPlayer(1002, '小桃', day);
    const summer = newPlayer(1003, '小满', day);
    town.friends.push(peach.id);
    peach.friends.push(town.id);
    peach.classic = true;
    peach.firstBellPlanted = true;
    peach.wish = { f: 0, n: 2 };
    peach.display = [1, 2, 5];
    peach.xp = 40;
    for (const f of [0, 1, 2, 5]) {
        peach.lit[f] = Math.max(1, time - 60 * MINUTE);
        peach.bag[f].own = 6;
    }
    // 有成熟的基础花可采，也有正在生长的花可供好友照料。
    [1, 2, 5, 0, 3, 4].forEach((f, i) => {
        peach.plots[i] = newCrop(f, time - [32, 31, 25, 18, 9, 1][i] * MINUTE, true);
    });
    return { version: 1, players: [town, peach, summer], active: town.id, realStart: time, gameStart: time, speed: 1 };
}

function validCrop(c: Crop | null) {
    return c === null || (
        isIndex(c.f, FLOWERS.length * 2) && Math.floor(c.f / 2) === c.s
        && Number.isFinite(c.start) && Number.isFinite(c.end) && c.start <= c.end
        && Array.isArray(c.care) && c.care.length === CARE.length && c.care.every(isFlag)
        && (c.fertilizedStage === undefined || isIndex(c.fertilizedStage, 4))
        && [c.picked, c.dyed, c.classic].every(isFlag)
        && (c.beginner === undefined || isFlag(c.beginner))
    );
}

function validPlayer(p: Player) {
    const species = FLOWERS.length;
    const colors = species * 2;
    return isAmount(p.id) && typeof p.name === 'string' && Array.isArray(p.friends) && p.friends.every(isAmount)
        && Array.isArray(p.logs) && p.logs.every(msg => typeof msg === 'string')
        && [p.coins, p.dye, p.xp, p.fertilizer].every(isCount) && isFlag(p.classic) && isFlag(p.firstBellPlanted)
        && (p.track === -1 || !!recipe(p.track))
        && Array.isArray(p.plots) && p.plots.length >= RULES.startPlots && p.plots.length <= RULES.maxPlots
        && p.plots.every(validCrop)
        && [p.seeds, p.free, p.repeats].every(a => Array.isArray(a) && a.length === species && a.every(isCount))
        && Array.isArray(p.seen) && p.seen.length === colors && p.seen.every(isFlag)
        && Array.isArray(p.lit) && p.lit.length === colors && p.lit.every(isCount)
        && Array.isArray(p.display) && p.display.length === 3
        && p.display.every(f => f === -1 || (isIndex(f, colors) && p.lit[f] > 0))
        && Array.isArray(p.bag) && p.bag.length === colors
        && p.bag.every(b => b && [b.own, b.gift, b.picked].every(isCount))
        && (p.wish === null || (isIndex(p.wish.f, colors) && isAmount(p.wish.n)))
        && p.daily && typeof p.daily.day === 'string'
        && [p.daily.sent, p.daily.received, p.daily.picked].every(isCount);
}

function readSave(raw: string): Save | null {
    try {
        const data: Save = JSON.parse(raw);
        if (data.version !== 1 || !Number.isFinite(data.realStart) || !Number.isFinite(data.gameStart)
            || (data.speed !== 1 && data.speed !== RULES.fast)
            || !Array.isArray(data.players)) return null;
        for (const p of data.players) {
            // 旧存档没有肥料字段。已用完的 0 袋不能在重进时补发。
            if (p.fertilizer === undefined) p.fertilizer = RULES.startFertilizer;
            if (!validPlayer(p)) return null;
        }
        const ids = new Set(data.players.map(p => p.id));
        if (ids.size !== data.players.length || !ids.has(data.active)) return null;
        for (const p of data.players) {
            if (!p.friends.every(id => id !== p.id && ids.has(id))) return null;
        }
        return data;
    } catch {
        return null;
    }
}

export class Garden {
    private data: Save;
    private clock: () => number;
    private random: () => number;
    private lastDay = '';
    private fresh: boolean;
    readonly invalidSave: boolean;

    constructor(saved?: string | null, clock = Date.now, random = Math.random) {
        this.clock = clock;
        this.random = random;
        const restored = saved ? readSave(saved) : null;
        this.invalidSave = !!saved && !restored;
        this.fresh = !saved;
        this.data = restored || newSave(clock());
        this.refreshDay();
    }

    /** 仅在新建花园时可选用。迎新花不占初始种子和第一次亲手播种的成长法术。 */
    welcomeGarden(): Result {
        const p = this.me;
        if (!this.fresh || p.id !== 1001 || p.xp || p.plots.some(Boolean)) return fail('仅限新花园领取');
        this.fresh = false;
        const time = this.now();
        const starters = [
            // 花圃、花色、已生长分钟
            [0, 1, 30], [3, 1, 30], [11, 1, 30],
            [5, 1, 24], [7, 3, 23],
            [4, 2, 10], [6, 3, 9], [8, 5, 8],
        ];
        for (const [i, f, age] of starters) {
            p.plots[i] = newCrop(f, time - age * MINUTE, false);
        }
        // 让迎新花分别演示缺水、长草和生虫。已照料过的部分计入原有增产次数。
        p.plots[5]!.care = [true, true, false];
        p.plots[6]!.care[0] = true;
        p.plots[7]!.care[1] = true;
        p.plots[8]!.care[1] = true;
        return ok('欢迎来到魔法花园，微光铃已经盛开了');
    }

    save(): string {
        this.refreshDay();
        return JSON.stringify(this.data);
    }

    get speed(): number { return this.data.speed; }
    get players(): Player[] { this.refreshDay(); return this.data.players; }
    get me(): Player { return this.player(this.data.active)!; }
    player(id: number): Player | undefined { return this.players.find(p => p.id === id); }

    // 只有生长进度使用游戏时钟。每日额度、首次培育时间始终按本机实际时间记录。
    private refreshDay() {
        const day = dayAt(this.clock());
        if (day === this.lastDay) return;
        for (const p of this.data.players) {
            if (p.daily.day !== day) p.daily = newDay(day);
        }
        this.lastDay = day;
    }

    private gameAt(time: number) {
        return this.data.gameStart + Math.max(0, time - this.data.realStart) * this.speed;
    }

    now(): number { return this.gameAt(this.clock()); }

    setSpeed(speed: number): Result {
        if (speed !== 1 && speed !== RULES.fast) return fail('请选择正常或试玩速度');
        const time = this.clock();
        this.data.gameStart = this.gameAt(time);
        this.data.realStart = time;
        this.data.speed = speed;
        return ok(speed === 1 ? '已恢复正常生长' : '已开启 ' + speed + ' 倍生长');
    }

    switchPlayer(id: number): Result {
        const p = this.player(id);
        if (!p) return fail('没有找到这位园丁');
        this.data.active = id;
        return ok('已切换到' + p.name);
    }

    stage(c: Crop, now = this.now()): number {
        if (c.end <= now || c.end <= c.start) return 4;
        // 按品种原生时长倒推已完成的生长量，提前终点就会立刻推进阶段。
        const duration = FLOWERS[c.s].duration;
        return Math.max(0, Math.floor(4 * (duration - (c.end - now)) / duration));
    }

    remaining(c: Crop): number { return Math.max(0, c.end - this.now()); }
    yieldOf(c: Crop): number { return RULES.baseYield + c.care.filter(Boolean).length - (c.picked ? 1 : 0); }
    count(p = this.me): number { return p.lit.filter(Boolean).length; }
    known(s: number, p = this.me): boolean { return !!(p.lit[s * 2] || p.lit[s * 2 + 1]); }

    total(f: number, p = this.me): number {
        const b = p.bag[f];
        return b ? b.own + b.gift + b.picked : 0;
    }

    private log(p: Player, msg: string) {
        p.logs.unshift(msg);
        if (p.logs.length > 32) p.logs.length = 32;
    }

    private grantSeeds(s: number, n: number) {
        const p = this.me;
        p.seeds[s] += n;
        p.seen[2 * s] = p.seen[2 * s + 1] = true;
    }

    buy(s: number, n = 1): Result {
        const p = this.me;
        if (!isIndex(s, 3)) return fail('商店只出售基础花种');
        if (!isAmount(n)) return fail('请输入正整数');
        if (p.coins < n * RULES.seedPrice) return fail('金币不足');
        p.coins -= n * RULES.seedPrice;
        this.grantSeeds(s, n);
        return ok('获得' + FLOWERS[s].name + '种子 ×' + n);
    }

    buyDye(n = 1): Result {
        const p = this.me;
        if (!isAmount(n)) return fail('请输入正整数');
        if (p.coins < n * RULES.dyePrice) return fail('金币不足');
        p.coins -= n * RULES.dyePrice;
        p.dye += n;
        return ok('获得染色剂 ×' + n);
    }

    buyFertilizer(n = 1): Result {
        const p = this.me;
        if (!isAmount(n)) return fail('请输入正整数');
        if (p.coins < n * RULES.fertilizerPrice) return fail('金币不足');
        p.coins -= n * RULES.fertilizerPrice;
        p.fertilizer += n;
        return ok('获得肥料 ×' + n);
    }

    expand(): Result {
        const p = this.me;
        if (p.plots.length >= RULES.maxPlots) return fail('花圃已全部开垦');
        if (p.coins < RULES.plotPrice) return fail('金币不足');
        p.coins -= RULES.plotPrice;
        p.plots.push(null);
        return ok('已开垦第 ' + p.plots.length + ' 块花圃');
    }

    canHelp(): boolean {
        const p = this.me;
        const available = p.bag.slice(0, 6).reduce((sum, b) => sum + b.own * RULES.salePrice, p.coins);
        return available < RULES.seedPrice && !p.seeds.slice(0, 3).some(Boolean)
            && !p.plots.some(c => c && c.s < 3);
    }

    help(): Result {
        if (!this.canHelp()) return fail('还能通过种植或出售基础花获得金币');
        this.grantSeeds(0, 1);
        return ok('花种商店送你一粒微光铃种子');
    }

    plant(i: number, s: number): Result {
        const p = this.me;
        if (!isIndex(i, p.plots.length)) return fail('请先开垦这块花圃');
        if (p.plots[i]) return fail('这里已经种了花');
        if (!isIndex(s, FLOWERS.length) || !p.seeds[s]) return fail('花种不足');
        const c = newCrop(s * 2 + (this.random() < 0.5 ? 0 : 1), this.now(), p.classic);
        if (s === 0 && !p.firstBellPlanted) {
            c.beginner = true;
            p.firstBellPlanted = true;
        }
        p.seeds[s]--;
        p.plots[i] = c;
        return ok('种下了' + FLOWERS[s].name);
    }

    canBoost(i: number): boolean {
        const c = this.me.plots[i];
        return !!(c && c.beginner && this.stage(c) < 4);
    }

    boost(i: number): Result {
        if (!this.canBoost(i)) return fail('成长法术仅限第一株微光铃');
        const c = this.me.plots[i]!;
        c.beginner = false;
        c.end = this.now();
        return ok('微光铃盛开了');
    }

    canFertilize(c: Crop, stage = this.stage(c)): boolean {
        return stage < 4 && (c.fertilizedStage === undefined || c.fertilizedStage < stage);
    }

    fertilize(i: number, ownerId = this.me.id): Result {
        const p = this.me;
        if (ownerId !== p.id) return fail('只能给自己种的花施肥');
        const c = p.plots[i];
        const now = this.now();
        if (!c || c.end <= now) return fail('只能给生长中的花施肥');
        const stage = this.stage(c, now);
        if (!this.canFertilize(c, stage)) return fail('这个阶段已经施过肥了');
        if (!p.fertilizer) return fail('肥料用完了，可以去花种商店补充');
        const saved = Math.min(FLOWERS[c.s].duration / 10, c.end - now);
        c.fertilizedStage = stage;
        c.end -= saved;
        p.fertilizer--;
        const seconds = Math.ceil(saved / 1000);
        const duration = (seconds >= 60 ? Math.floor(seconds / 60) + ' 分钟' : '')
            + (seconds % 60 ? seconds % 60 + ' 秒' : '');
        return { ok: true, msg: '施肥成功，节省 ' + duration, n: saved };
    }

    private careError(c: Crop, k: number): string | null {
        if (!isIndex(k, CARE.length)) return '请选择照料方式';
        const stage = this.stage(c);
        if (stage === 4) return '只能照料生长中的花';
        if (c.care[k]) return '这株花已经完成' + CARE[k];
        if (stage < k) return k === 1 ? '还没有长出杂草' : '还没有害虫';
        return null;
    }

    needsCare(c: Crop, k: number): boolean {
        return this.careError(c, k) === null;
    }

    care(i: number, actionIndex: number, ownerId = this.me.id): Result {
        const p = this.me;
        const owner = this.player(ownerId);
        if (!owner || (owner !== p && p.friends.indexOf(ownerId) < 0)) return fail('请先添加好友');
        const c = owner.plots[i];
        if (!c) return fail('只能照料生长中的花');
        const error = this.careError(c, actionIndex);
        if (error) return fail(error);
        c.care[actionIndex] = true;
        const action = CARE[actionIndex];
        if (owner !== p) {
            const note = '的第 ' + (i + 1) + ' 块花圃' + action + '，产量 +1';
            this.log(owner, p.name + '帮你' + note);
            this.log(p, '你帮' + owner.name + note);
        }
        return ok(action + '完成，产量 +1');
    }

    dye(i: number): Result {
        const p = this.me;
        const c = p.plots[i];
        if (!c || this.stage(c) !== 3) return fail('只有花蕾期可以染色');
        if (c.dyed) return fail('每株仅可染色一次');
        if (p.free[c.s]) p.free[c.s]--;
        else if (p.dye) p.dye--;
        else return fail('染色剂不足，可去花种商店购买');
        c.dyed = true;
        c.f ^= 1;
        return ok('已染成' + flowerName(c.f));
    }

    harvest(i: number): Result {
        const p = this.me;
        const c = p.plots[i];
        if (!c || this.stage(c) !== 4) return fail('这里还没有盛开的花');
        const { s, f } = c;
        const n = this.yieldOf(c);
        const isNew = !p.lit[f];
        const firstSpecies = !this.known(s, p);
        p.plots[i] = null;
        p.bag[f].own += n;
        p.seen[f] = true;
        p.xp += 10;
        let msg = '收获' + flowerName(f) + ' ×' + n;
        if (isNew) {
            p.lit[f] = Math.max(1, this.clock());
            p.repeats[s] = 0;
            this.log(p, '首次培育出' + flowerName(f));
            if (firstSpecies && s === 3 && p.track === 3) p.track = 5;
            if (this.count(p) === FLOWERS.length * 2) {
                this.log(p, '集齐全部花色，获得「花海守护者」称号和星光花冠');
            }
        } else if (!p.lit[f ^ 1] && ++p.repeats[s] === 3) {
            p.repeats[s] = 0;
            p.free[s]++;
            msg += '，免费染色 +1';
            this.log(p, '获得一次' + FLOWERS[s].name + '免费染色');
        }
        return { ok: true, msg, f, n, isNew, firstSpecies };
    }

    setDisplay(slot: number, f: number): Result {
        const p = this.me;
        if (!isIndex(slot, p.display.length)) return fail('请选择观赏位');
        if (f !== -1 && (!isIndex(f, p.lit.length) || !p.lit[f])) return fail('亲手收获后才能展示');
        p.display[slot] = f;
        return ok(f === -1 ? '已移出观赏位' : '已展示' + flowerName(f));
    }

    track(s: number): Result {
        if (s !== -1 && !recipe(s)) return fail('未找到配方');
        this.me.track = s;
        return ok(s === -1 ? '已取消追踪' : '正在追踪' + FLOWERS[s].name);
    }

    progress(s: number): number {
        const r = recipe(s);
        return r ? r.materials.reduce((sum, f) => sum + Math.min(RULES.perMaterial, this.total(f)), 0) : 0;
    }

    need(s: number): string[] {
        const r = recipe(s);
        if (!r) return ['未找到配方'];
        const missing: string[] = [];
        for (const f of r.materials) {
            const species = Math.floor(f / 2);
            if (!this.known(species)) missing.push('需亲手收获' + FLOWERS[species].name);
            const diff = RULES.perMaterial - this.total(f);
            if (diff > 0) missing.push('还缺' + flowerName(f) + ' ×' + diff);
        }
        if (this.me.coins < r.cost) missing.push('还缺 ' + (r.cost - this.me.coins) + ' 金币');
        return missing;
    }

    craft(s: number): Result {
        const r = recipe(s);
        const missing = this.need(s);
        if (!r || missing.length) return fail(missing.join('，'));
        const p = this.me;
        for (const f of r.materials) {
            const b = p.bag[f];
            const gift = Math.min(b.gift, RULES.perMaterial);
            const picked = Math.min(b.picked, RULES.perMaterial - gift);
            b.gift -= gift;
            b.picked -= picked;
            b.own -= RULES.perMaterial - gift - picked;
        }
        p.coins -= r.cost;
        this.grantSeeds(s, 1);
        return ok('合成成功，获得' + FLOWERS[s].name + '种子 ×1');
    }

    // 出售、赠送共用校验，二次确认也需重新检查库存及每日额度。
    private checkOwn(f: number, n: number, confirm: boolean): Result | null {
        const p = this.me;
        if (!isIndex(f, p.bag.length) || !isAmount(n)) return fail('请选择花色并输入正整数');
        if (n > p.bag[f].own) return fail('自种花朵不足');
        const r = recipe(p.track);
        if (!confirm && r && r.materials.indexOf(f) !== -1 && this.total(f) - n < RULES.perMaterial) {
            const diff = RULES.perMaterial - (this.total(f) - n);
            return {
                ok: false, confirm: true,
                msg: '继续后，合成' + FLOWERS[r.target].name + '将缺少 ' + diff + ' 朵' + flowerName(f) + '。仍要继续吗？',
            };
        }
        return null;
    }

    sell(f: number, n: number, confirm = false): Result {
        if (!isIndex(f, 6)) return fail('只可出售自种的基础花');
        const error = this.checkOwn(f, n, confirm);
        if (error) return error;
        const income = n * RULES.salePrice;
        this.me.bag[f].own -= n;
        this.me.coins += income;
        return ok('出售成功，金币 +' + income);
    }

    addFriend(id: number): Result {
        const p = this.me;
        const other = this.player(id);
        if (!other) return fail('未找到此编号的本地园丁');
        if (p === other) return fail('不能添加自己');
        if (p.friends.indexOf(id) !== -1) return fail('已经是好友了');
        p.friends.push(id);
        other.friends.push(p.id);
        this.log(p, '你和' + other.name + '成为了好友');
        this.log(other, '你和' + p.name + '成为了好友');
        return ok('已添加好友' + other.name);
    }

    setWish(f: number, n: number): Result {
        if (f === -1 && n === 0) {
            this.me.wish = null;
            return ok('已收起愿望');
        }
        if (!isIndex(f, this.me.bag.length) || !isAmount(n)) return fail('请选择花色和需要的朵数');
        this.me.wish = { f, n };
        return ok('已许愿' + flowerName(f) + ' ×' + n);
    }

    setClassic(on: boolean): Result {
        this.me.classic = on;
        return ok(on ? '已开启经典互动，新种的基础花可被采' : '已切换到互助模式');
    }

    gift(friendId: number, f: number, n: number, confirm = false): Result {
        const p = this.me;
        const friend = this.player(friendId);
        if (!friend || p.friends.indexOf(friendId) < 0) return fail('请先添加好友');
        if (!isAmount(n)) return fail('请输入正整数');
        if (p.daily.sent + n > RULES.dailyGifts) return fail('超过今日赠送额度');
        if (friend.daily.received + n > RULES.dailyGifts) return fail('超过好友今日接收额度');
        const error = this.checkOwn(f, n, confirm);
        if (error) return error;
        p.bag[f].own -= n;
        friend.bag[f].gift += n;
        friend.seen[f] = true;
        p.daily.sent += n;
        friend.daily.received += n;
        if (friend.wish && friend.wish.f === f) {
            friend.wish.n -= n;
            if (friend.wish.n <= 0) friend.wish = null;
        }
        const note = flowerName(f) + ' ×' + n;
        this.log(friend, p.name + '送给你' + note);
        this.log(p, '你送给' + friend.name + note);
        return ok('已送给' + friend.name + note);
    }

    canPick(friendId: number, i: number): Result {
        const p = this.me;
        const friend = this.player(friendId);
        if (!friend || p.friends.indexOf(friendId) < 0) return fail('请先添加好友');
        const c = friend.plots[i];
        if (!p.classic || !friend.classic) return fail('双方开启经典互动后才可采花');
        if (!c || this.stage(c) !== 4) return fail('花还没有盛开');
        if (!c.classic) return fail('本轮播种时未开启经典互动');
        if (c.s >= 3) return fail('进阶花和珍稀花受保护');
        if (!friend.lit[c.f]) return fail('主人首次培育的花色受保护');
        if (c.picked || this.yieldOf(c) <= 5) return fail('这株花已被采过');
        if (p.daily.picked >= RULES.dailyPicks) return fail('今日采花次数已用完');
        return ok('采一朵');
    }

    pick(friendId: number, i: number): Result {
        const check = this.canPick(friendId, i);
        if (!check.ok) return check;
        const p = this.me;
        const friend = this.player(friendId)!;
        const c = friend.plots[i]!;
        c.picked = true;
        p.bag[c.f].picked++;
        p.daily.picked++;
        p.seen[c.f] = true;
        this.log(friend, p.name + '采了一朵' + flowerName(c.f));
        this.log(p, '你从' + friend.name + '的花园采了一朵' + flowerName(c.f));
        return ok('采得' + flowerName(c.f) + ' ×1');
    }
}
