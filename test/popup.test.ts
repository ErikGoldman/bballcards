import test from 'node:test';
import assert from 'node:assert/strict';
import { placePopup, type Box } from '../src/ui/popupPlace.ts';

const phone = { width: 390, height: 844 }, card = (left: number): Box => ({ left, top: 630, width: 136, height: 188 });
const apart = (a: Box, b: Box) => a.left + a.width <= b.left || b.left + b.width <= a.left || a.top + a.height <= b.top || b.top + b.height <= a.top;

test('a popup stands over the middle of its card', () => {
  const place = placePopup(card(130), { width: 200, height: 60 }, phone, []);
  assert.equal(place.side, 'above');
  assert.equal(place.left + place.pointer, 198);
  assert.ok(place.top + 60 < 630);
});

test('over the outermost cards it stays on screen and still points at the card', () => {
  for (const left of [0, 254]) {
    const size = { width: 340, height: 80 }, place = placePopup(card(left), size, phone, []), tip = place.left + place.pointer;
    assert.ok(place.left >= 0 && place.left + size.width <= phone.width);
    assert.ok(tip > left && tip < left + 136);
    assert.ok(apart({ ...place, ...size }, card(left)));
  }
});

test('it goes below what is at the top of the screen', () => {
  assert.equal(placePopup({ left: 10, top: 20, width: 370, height: 50 }, { width: 300, height: 90 }, phone, []).side, 'below');
});

test('it moves beside the card rather than hide the players', () => {
  const desk = { width: 1440, height: 900 }, held: Box = { left: 600, top: 620, width: 200, height: 250 }, players: Box = { left: 0, top: 150, width: 1440, height: 420 };
  const size = { width: 300, height: 90 }, place = placePopup(held, size, desk, [players]);
  assert.equal(place.side, 'right');
  assert.ok(apart({ ...place, ...size }, players) && apart({ ...place, ...size }, held));
});

test('with no room anywhere it hides something else before the card', () => {
  const small = { width: 360, height: 640 }, held: Box = { left: 100, top: 480, width: 136, height: 146 };
  const size = { width: 340, height: 90 }, place = placePopup(held, size, small, [{ left: 0, top: 0, width: 360, height: 480 }]);
  assert.ok(apart({ ...place, ...size }, held));
});
