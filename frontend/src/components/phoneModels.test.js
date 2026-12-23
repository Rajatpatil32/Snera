import {matchesPhoneModel} from './phoneModels';
test('converter design and tags cannot override the fit options', () => {
  const item = {name:'iPhone 18 Pro Converter',tags:['iPhone 18 Pro'],sizes:['Black / iPhone 13 Pro']};
  expect(matchesPhoneModel(item,'iPhone 18 Pro')).toBe(false);
  expect(matchesPhoneModel(item,'iPhone 13 Series')).toBe(true);
  expect(matchesPhoneModel(item,'iPhone 13')).toBe(false);
});
test('Air, Pro Max and base models stay separate', () => {
  const item = {name:'iPhone 17 Case',sizes:['iPhone 17 Air','iPhone 17 Pro Max']};
  expect(matchesPhoneModel(item,'iPhone Air')).toBe(true);
  expect(matchesPhoneModel(item,'iPhone 17')).toBe(false);
  expect(matchesPhoneModel(item,'iPhone 17 Pro')).toBe(false);
  expect(matchesPhoneModel(item,'iPhone 17 Pro Max')).toBe(true);
});
