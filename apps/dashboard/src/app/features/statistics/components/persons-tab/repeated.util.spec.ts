import { repeatedOrdinals } from './repeated.util';

describe('repeatedOrdinals', () => {
  it('numbers the repeated items and leaves the unique ones without', () => {
    expect(repeatedOrdinals(['a', 'b', 'a', 'c', 'a'], (x) => x)).toEqual([
      '1 de 3',
      null,
      '2 de 3',
      null,
      '3 de 3',
    ]);
  });
});
