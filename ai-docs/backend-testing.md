# Backend testing

- Every new function / endpoint / hook / model logic has a test. Bug fix → first a test that reproduces it.
- Before finishing, both test suites and the typecheck must pass. Never disable tests to make them "pass".
- Test descriptions are in **English**.
- Arrange – Act – Assert: the value under test goes to a variable named **`result`**, the expected value to a
  variable named **`expected`**, and the assertion compares the two. No logic inside the assertion.
- Backend: `cd backend && ../.venv/Scripts/python.exe -m pytest -q`. Tests only use a temporary database
  (fixtures from `conftest.py`: `seed`, `client`, `sample_offers`). New endpoint = entry in `api/openapi.yaml`.
- Test function names and docstrings describe the behaviour.

## Example

```python
def test_only_b2b_offer_is_rejected(seed):
    uid, = seed(offer(tags=["B2B"]))

    rules.apply(config.load())

    result = db.get_offer(uid)["status"]
    expected = "rejected"
    assert result == expected
```
