import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createFrameMeter } from '../../web/frame-meter.js';

test('mede apenas sequências únicas; arredonda FPS e registra p95 do intervalo', () => {
  const meter=createFrameMeter();
  assert.equal(meter.observe('1',100),null);
  assert.equal(meter.observe('1',120),null);
  assert.deepEqual(meter.observe('2',200),{samples:1,fps:10,p95:100});
  assert.deepEqual(meter.observe('3',400),{samples:2,fps:6.67,p95:200});
});

test('usa janela limitada e não mistura amostras após aba oculta', () => {
  const meter=createFrameMeter(2);
  meter.observe('1',0); meter.observe('2',50); meter.observe('3',70);
  assert.deepEqual(meter.observe('4',100),{samples:2,fps:40,p95:30});
  meter.reset();
  assert.equal(meter.observe('4',8000),null);
  assert.deepEqual(meter.observe('5',8020),{samples:1,fps:50,p95:20});
});

test('ignora sequência ausente e relógio inválido ou não monotônico', () => {
  const meter=createFrameMeter();
  assert.equal(meter.observe(null,0),null);
  assert.equal(meter.observe('1',NaN),null);
  assert.equal(meter.observe('1',100),null);
  assert.equal(meter.observe('2',90),null);
  assert.deepEqual(meter.observe('2',150),{samples:1,fps:20,p95:50});
});
