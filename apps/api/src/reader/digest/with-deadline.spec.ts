import { withDeadline } from './with-deadline';

describe('withDeadline', () => {
  it('answers the result in time and null when late', async () => {
    expect(await withDeadline(Promise.resolve(7), 50)).toBe(7);
    expect(
      await withDeadline(new Promise((resolve) => setTimeout(() => resolve(1), 200)), 10),
    ).toBeNull();
  });

  it('passes a rejection on', async () => {
    await expect(withDeadline(Promise.reject(new Error('x')), 50)).rejects.toThrow('x');
  });
});
