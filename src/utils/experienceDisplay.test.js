import { formatExperienceProgress } from './experienceDisplay';

test.each([
  [160699579, 199712365, 'numbers', '160699579 / 199712365'],
  [160699579, 199712365, 'percent', '80,465%'],
  [160699579, 199712365, undefined, '160699579 / 199712365'],
  [1300000, 10000000000, 'percent', '0,013%'],
  [1, 10000000000, 'percent', '<0,001%'],
  [0, 10000000000, 'percent', '0%'],
  ['9999999999999999', '10000000000000000', 'percent', '99,999%'],
  [10000000000, 10000000000, 'percent', '100%'],
  [10, 0, 'percent', '10 / 0'],
  [10, null, 'percent', '10 / —'],
])('formats %s of %s using %s', (experience, required, mode, expected) => {
  expect(formatExperienceProgress(experience, required, mode)).toBe(expected);
});
