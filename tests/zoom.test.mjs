import test from 'node:test';
import assert from 'node:assert/strict';
import { GardenZoom, MAX_ZOOM } from '../assets/scripts/GardenZoom.ts';

const center = { x: 470, y: 780 };
const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-6, actual + ' ≠ ' + expected);

test('双指同时缩放和平移时，手指下的花保持在中点', () => {
    const z = new GardenZoom(940, 1672);
    const plant = { x: 483, y: 671 };
    const target = { x: 586, y: 708 };
    z.gesture(plant, target, 1.6);
    const p = z.toWorld(target.x, target.y);
    near(p.x, plant.x);
    near(p.y, plant.y);
    z.gesture(target, plant, 1/1.6);
    near(z.scale, 1);
    near(z.x, 0);
    near(z.y, 0);
});

test('连续滚轮输入累加，平滑缩放过程中可随时改为手势', () => {
    const z = new GardenZoom(940, 1672);
    z.adjust(.5, center);
    z.tick(.05);
    assert.ok(z.scale > 1 && z.scale < 1.5);
    z.adjust(.5, center);
    z.tick(.2);
    near(z.scale, 2);
    near(z.toWorld(470, 780).y, 780);
    z.adjust(.5, center);
    z.tick(.05);
    const current = z.scale;
    z.gesture(center, { x: 570, y: 780 });
    assert.equal(z.tick(.5), false);
    near(z.scale, current);
    near(z.toWorld(570, 780).x, 470);
});

test('超出边界时保留完整画面，长屏旋转时重新约束，复位清除平移', () => {
    const z = new GardenZoom(940, 1672);
    z.resize(2100);
    z.gesture(center, {x: 50000, y: -50000}, 10);
    near(z.scale, MAX_ZOOM);
    near(z.toWorld(0, 836 + 1050).x, 0);
    near(z.toWorld(0, 836 + 1050).y, 836 + 1050);
    z.resize(1672);
    near(z.toWorld(0, 1672).y, 1672);
    z.adjust(0, center);
    z.tick(1);
    near(z.scale, 1);
    near(z.x, 0);
    near(z.y, 0);
    z.adjust(-.5, center);
    z.tick(1);
    near(z.scale, 1);
});
