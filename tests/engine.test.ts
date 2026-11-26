import assert from 'node:assert/strict'
import test from 'node:test'
import { Vector3 } from 'three'
import { OffAxisCamera } from '../src/engine/OffAxisCamera.ts'
import { OneEuroFilter } from '../src/engine/OneEuroFilter.ts'
import { RenderBudget } from '../src/engine/RenderBudget.ts'
import { EyeStabilizer } from '../src/engine/EyeStabilizer.ts'
import { measureEyes } from '../src/engine/HeadTracker.ts'

test('all four glass corners stay fixed across eye positions and aspect ratios', () => {
  const camera = new OffAxisCamera()
  for (const aspect of [0.55, 1, 1.8, 2.35]) {
    for (const eye of [{ x: 0, y: 0, z: 3 }, { x: 0.6, y: -0.45, z: 1.8 }, { x: -1.2, y: 0.5, z: 5 }]) {
      camera.projectFrom(eye, aspect)
      for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
          const corner = new Vector3(x * aspect, y, 0)
          const projected = corner.clone().project(camera)
          assert.ok(Math.abs(projected.x - x) < 1e-10)
          assert.ok(Math.abs(projected.y - y) < 1e-10)
          assert.ok(projected.unproject(camera).distanceTo(corner) < 1e-10)
        }
      }
    }
  }
})

test('foreground and background move in opposite directions while glass stays fixed', () => {
  const camera = new OffAxisCamera()
  camera.projectFrom({ x: 0.45, y: 0.35, z: 2.7 }, 1.6)
  const foreground = new Vector3(0, 0, 0.5).project(camera)
  const background = new Vector3(0, 0, -4).project(camera)
  assert.ok(foreground.x < 0 && foreground.y < 0)
  assert.ok(background.x > 0 && background.y > 0)
})

test('one euro filter rejects small noise and opens up for fast motion', () => {
  const filter = new OneEuroFilter()
  assert.equal(filter.filter(0, 0), 0)
  assert.ok(filter.filter(0.01, 1 / 30) < 0.004)
  assert.ok(filter.filter(1, 2 / 30) > 0.5)
  assert.equal(filter.filter(0.4, 1), 0.4)
  filter.reset()
  assert.equal(filter.filter(-0.2, 2), -0.2)
})

test('interpupillary distance estimates inverse depth and mirrors camera x', () => {
  const eyes = Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5 }))
  eyes[468] = { x: 0.28, y: 0.45 }
  eyes[473] = { x: 0.38, y: 0.45 }
  const far = measureEyes(eyes, 640, 480, 6.3)
  eyes[468] = { x: 0.23, y: 0.45 }
  eyes[473] = { x: 0.43, y: 0.45 }
  const near = measureEyes(eyes, 640, 480, 6.3)
  assert.ok(far && near && far.x > 0 && far.y > 0)
  assert.ok(Math.abs(far.z / near.z - 2) < 1e-10)
})

test('render budget drops on sustained slow frames and recovers after steady headroom', () => {
  const budget = new RenderBudget()
  budget.sample(100)
  for (let i = 0; i < 60; i++) budget.sample(1000 / 60)
  assert.equal(budget.scale, 1)
  for (let i = 0; i < 60; i++) budget.sample(33)
  assert.equal(budget.scale, 0.64)
  for (let i = 0; i < 100; i++) budget.sample(1000 / 60)
  assert.equal(budget.scale, 0.64)
  for (let i = 0; i < 300; i++) budget.sample(1000 / 60)
  assert.equal(budget.scale, 1)
})

test('a still head holds its pose through landmark noise and a one-frame depth spike', () => {
  const stabilizer = new EyeStabilizer()
  const rest = { x: 0, y: 0, z: 3.3 }
  assert.deepEqual(stabilizer.sample(rest, 0), rest)
  for (let i = 1; i <= 90; i++) {
    const sign = i % 2 ? 1 : -1
    const sample = { x: sign * 0.019, y: sign * 0.016, z: i === 30 ? 4.9 : 3.3 + sign * 0.11 }
    assert.deepEqual(stabilizer.sample(sample, i / 30), rest)
  }
})

test('a sustained lean and slide escape the noise band and settle without overshooting', () => {
  const stabilizer = new EyeStabilizer()
  stabilizer.sample({ x: 0, y: 0, z: 3.3 }, 0)
  let pose = stabilizer.sample({ x: 0.27, y: -0.18, z: 2.7 }, 1 / 30)
  for (let i = 2; i <= 14; i++) {
    pose = stabilizer.sample({ x: 0.27, y: -0.18, z: 2.7 }, i / 30)
    assert.ok(pose.z >= 2.7)
  }
  assert.ok(pose.z < 2.89 && pose.x > 0.21 && pose.y < -0.13)
})
