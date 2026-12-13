# Frontend testing

- Every new function / endpoint / hook / model logic has a test. Bug fix → first a test that reproduces it.
- Before finishing, both test suites and the typecheck must pass. Never disable tests to make them "pass".
- Test descriptions are in **English**.
- Arrange – Act – Assert: the value under test goes to a variable named **`result`**, the expected value to a
  variable named **`expected`**, and the assertion compares the two. No logic inside the assertion.
- Frontend: `cd frontend && npm test` (Vitest + Testing Library + MSW) and `npm run typecheck`.
  The test sits next to the tested file: `Xxx.test.ts(x)`.
  On Windows run Vitest from a path with an upper-case drive letter (`C:\…`, not `c:\…`) – otherwise Vitest
  loads itself twice and every suite fails with "Vitest failed to find the runner".

## Example

```ts
it('stores the data under metaKeys.all', async () => {
	const { result: hook, client } = renderQueryHook(() => useMeta());
	await waitFor(() => expect(hook.current.isSuccess).toBe(true));

	const result = client.getQueryData(metaKeys.all);
	const expected = hook.current.data;

	expect(result).toEqual(expected);
});
```
