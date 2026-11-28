import { parseHHMM } from './time';

describe('parseHHMM', () => {
  test.each([
    ['00:00', 0],
    ['9:05', 545],
    ['23:59', 1439],
    [' 08:30 ', 510],
  ])('parses valid time %s', (value, expected) => {
    expect(parseHHMM(value)).toBe(expected);
  });

  test.each(['24:00', '12:60', '1:2', 'abc', ''])('rejects invalid time %s', (value) => {
    expect(parseHHMM(value)).toBeNull();
  });
});
